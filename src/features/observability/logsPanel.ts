import { api } from '@/shared/api';
import { findIn } from '@/shared/lookups';
import {
  formatCount,
  formatTimestamp,
  icons,
  MAX_ROWS,
  panelTools,
  POLL_MS,
  SHORT_TRACE_LENGTH,
  type LogEntry,
} from './observability';
import './logs.css';

const LOGS_URL = '/api/observability/logs';
const LOG_HISTORY_URL = '/api/observability/logs/history';
const LOG_PAGE_SIZE = 50;
const OLDER_SLACK_PX = 120;
const FOLLOW_SLACK_PX = 24;
const LEVELS: LogEntry['level'][] = ['INFO', 'WARN', 'ERROR'];

export const logsMarkup = `
  <section class="obs-panel open-only" data-panel="logs">
    <div class="obs-panel-head">
      <div><h3>Application Logs</h3><p>Live stream · All modules · Structured logs</p></div>
      <div class="obs-stream"><span class="obs-chip" data-k="stream">● LIVE</span><span data-k="entries">0 entries</span></div>
    </div>
    <div class="obs-toolbar">
      <input type="search" data-f="search" placeholder="Search logs…" aria-label="Search logs">
      <select data-f="module" aria-label="Module"><option value="">All modules</option></select>
      <select data-f="level" aria-label="Level"><option value="">All levels</option>${LEVELS.map((level) => `<option>${level}</option>`).join('')}</select>
      <button type="button" class="obs-icon" data-a="pause" aria-pressed="false" aria-label="Pause stream" title="Pause stream">${icons.pause}</button>
      <button type="button" class="obs-icon" data-a="clear" aria-label="Clear logs" title="Clear logs">${icons.clear}</button>
    </div>
    <ol class="obs-log" role="log" aria-label="Application logs" tabindex="0"></ol>
  </section>`;

export function logRow(entry: LogEntry, source = entry.module) {
  const row = document.createElement('li');
  row.dataset.level = entry.level;
  const parts = [
    { className: 'time', text: formatTimestamp(new Date(entry.timestamp)) },
    { className: 'level', text: entry.level },
    { className: 'source', text: `[${source}]` },
    { className: 'message', text: entry.message },
  ];
  row.append(
    ...parts.map(({ className, text }) => {
      const part = document.createElement('span');
      part.className = className;
      part.textContent = text;

      return part;
    }),
  );
  if (entry.traceId) {
    const trace = document.createElement('span');
    trace.className = 'trace';
    trace.textContent = ` trace=${entry.traceId.slice(0, SHORT_TRACE_LENGTH)}`;
    trace.title = `traceId ${entry.traceId} · spanId ${entry.spanId}`;
    findIn(row, '.message').append(trace);
  }

  return row;
}

export function createLogsPanel(element: HTMLElement) {
  const { find, put } = panelTools(element);
  const log = find<HTMLOListElement>('.obs-log');
  const search = find<HTMLInputElement>('[data-f=search]');
  const moduleFilter = find<HTMLSelectElement>('[data-f=module]');
  const levelFilter = find<HTMLSelectElement>('[data-f=level]');
  const pauseButton = find<HTMLButtonElement>('[data-a=pause]');
  let stream: EventSource | null = null;
  let paused = false;
  let following = true;
  let pending: LogEntry[] = [];
  let incoming: LogEntry[] = [];
  let hasOlder = false;
  let loadingOlder = false;
  let history = 0;
  let rows: { entry: LogEntry; row: HTMLLIElement }[] = [];
  const modules = new Set<string>();

  function matches(entry: LogEntry) {
    const query = search.value.trim().toLowerCase();

    if (levelFilter.value && entry.level !== levelFilter.value) {
      return false;
    }

    if (moduleFilter.value && entry.module !== moduleFilter.value) {
      return false;
    }

    return !query || `${entry.module} ${entry.message} ${entry.traceId ?? ''}`.toLowerCase().includes(query);
  }

  function applyFilters() {
    rows.forEach(({ entry, row }) => {
      row.hidden = !matches(entry);
    });
    settle();
  }

  function scrollToNewest() {
    if (following) {
      log.scrollTop = 0;
    }
  }

  function addModule(name: string) {
    if (modules.has(name)) {
      return;
    }

    modules.add(name);
    const option = document.createElement('option');
    option.textContent = name;
    const after = [...moduleFilter.options].slice(1).find((existing) => existing.value.localeCompare(name) > 0);
    moduleFilter.insertBefore(option, after ?? null);
  }

  function showEntries(entries: LogEntry[]) {
    entries.forEach((entry) => addModule(entry.module));
    const added = entries.map((entry) => ({ entry, row: logRow(entry) }));
    added.forEach(({ entry, row }) => {
      row.hidden = !matches(entry);
    });
    const heightBefore = log.scrollHeight;
    log.prepend(...added.map(({ row }) => row).reverse());

    if (following) {
      log.scrollTop = 0;
    } else {
      log.scrollTop += log.scrollHeight - heightBefore;
    }

    rows.push(...added);
    const trimmed = rows.splice(0, Math.max(0, rows.length - MAX_ROWS));
    trimmed.forEach(({ row }) => row.remove());
    hasOlder ||= trimmed.length > 0;
    put('entries', `${formatCount(rows.length)} entries`);
  }

  function showOlder(entries: LogEntry[]) {
    entries.forEach((entry) => addModule(entry.module));
    const added = entries.map((entry) => ({ entry, row: logRow(entry) }));
    added.forEach(({ entry, row }) => {
      row.hidden = !matches(entry);
    });
    log.append(...added.map(({ row }) => row));
    rows.unshift(...added.reverse());
    put('entries', `${formatCount(rows.length)} entries`);
  }

  async function loadOlder() {
    if (loadingOlder || !hasOlder) {
      return;
    }

    loadingOlder = true;
    const requested = history;
    const oldest = rows[0];
    const before = oldest ? `&before=${oldest.entry.id}` : '';
    const entries = await api<LogEntry[]>(
      `${LOG_HISTORY_URL}?size=${LOG_PAGE_SIZE}${before}`,
      AbortSignal.timeout(POLL_MS),
    ).catch(() => null);
    loadingOlder = false;

    if (requested !== history) {
      return;
    }

    if (!entries) {
      put('stream', '✕ HISTORY UNAVAILABLE');
      return;
    }

    hasOlder = entries.length === LOG_PAGE_SIZE;
    showOlder(entries);
    loadOlderIfNear();
  }

  function loadOlderIfNear() {
    if (log.clientHeight && log.scrollTop + log.clientHeight >= log.scrollHeight - OLDER_SLACK_PX) {
      loadOlder();
    }
  }

  function flushIncoming() {
    showEntries(incoming);
    incoming = [];
  }

  function receive(entry: LogEntry) {
    if (!paused) {
      if (!incoming.length) {
        requestAnimationFrame(flushIncoming);
      }

      incoming.push(entry);
      return;
    }

    pending.push(entry);
    pending.splice(0, Math.max(0, pending.length - MAX_ROWS));
    put('stream', `❚❚ PAUSED · ${pending.length} new`);
  }

  function clearLogs() {
    rows.forEach(({ row }) => row.remove());
    rows = [];
    pending = [];
    incoming = [];
    hasOlder = false;
    history++;
    following = true;
    put('entries', '0 entries');
    showStreamState();
  }

  function showStreamState() {
    if (paused) {
      put('stream', `❚❚ PAUSED · ${pending.length} new`);
      return;
    }

    put('stream', stream?.readyState === EventSource.OPEN ? '● LIVE' : '○ CONNECTING');
  }

  function setPaused(next: boolean) {
    paused = next;
    pauseButton.setAttribute('aria-pressed', String(next));
    pauseButton.setAttribute('aria-label', next ? 'Resume stream' : 'Pause stream');
    pauseButton.title = next ? 'Resume stream' : 'Pause stream';

    if (!next) {
      showEntries(pending);
      pending = [];
    }

    showStreamState();
  }

  function connect() {
    if (stream) {
      return;
    }

    stream = new EventSource(LOGS_URL);
    stream.addEventListener('open', showStreamState);
    stream.addEventListener('ready', () => {
      clearLogs();
      hasOlder = true;
      loadOlder();
    });
    stream.addEventListener('log', (event) => receive(JSON.parse((event as MessageEvent<string>).data)));
    stream.addEventListener('error', () => {
      if (stream?.readyState === EventSource.CLOSED) {
        disconnect();
        put('stream', '✕ OFFLINE');
        return;
      }

      showStreamState();
    });
    showStreamState();
    element.closest('dialog')?.addEventListener('close', disconnect, { once: true });
  }

  function disconnect() {
    stream?.close();
    stream = null;
  }

  function settle() {
    scrollToNewest();
    loadOlderIfNear();
  }

  function searchFor(text: string) {
    search.value = text;
    moduleFilter.value = '';
    levelFilter.value = '';
    following = true;
    applyFilters();
  }

  [search, moduleFilter, levelFilter].forEach((filter) => filter.addEventListener('input', applyFilters));
  pauseButton.addEventListener('click', () => setPaused(!paused));
  find('[data-a=clear]').addEventListener('click', clearLogs);
  log.addEventListener(
    'scroll',
    () => {
      following = log.scrollTop <= FOLLOW_SLACK_PX;
      loadOlderIfNear();
    },
    { passive: true },
  );

  return { connect, disconnect, settle, searchFor };
}
