import { api } from '@/shared/api';
import { findIn, itemAt } from '@/shared/lookups';
import { logRow } from './logsPanel';
import {
  formatSpanMs,
  formatTimestamp,
  icons,
  panelTools,
  POLL_MS,
  SHORT_TRACE_LENGTH,
  type LogEntry,
} from './observability';
import {
  barsOf,
  ENQUEUE_SPAN,
  epochMs,
  journeyOf,
  stagesOf,
  statusOf,
  WORKER_SPAN,
  type Bar,
  type Journey,
  type TraceSpan,
  type TraceStatus,
} from './traceJourney';
import './trace.css';

type TraceRun = {
  runId: string;
  startedAt: string;
  requests: number;
  finished: number;
};

type TraceDetail = {
  runId: string;
  spans: TraceSpan[];
  logs: LogEntry[];
};

type TraceEvents = {
  onFailure(error: unknown): void;
  onOpenLogs(traceId: string): void;
};

const TRACES_URL = '/api/observability/traces';
const MIN_SPAN_PERCENT = 0.6;
const STATUS_TONE: Record<TraceStatus, string> = {
  SUCCESS: 'ok',
  REJECTED: 'warn',
  PROCESSING: 'muted',
  QUEUED: 'muted',
  FAILED: 'bad',
};
const STAGES = ['HTTP', 'CHANNEL', 'WORKER', 'DATABASE'];
const OUTCOME_TEXT: Record<TraceStatus, string> = {
  SUCCESS: 'purchased',
  REJECTED: 'out of stock · expected',
  PROCESSING: 'in the worker',
  QUEUED: 'in the channel',
  FAILED: 'processing error',
};

export const traceMarkup = `
  <section class="obs-panel obs-scroll obs-trace open-only" data-panel="trace">
    <div class="obs-panel-head">
      <div><h3>Queue trace</h3><p data-k="trace-note">Run a QUEUE race in 06 / RACE to record a trace.</p></div>
      <div class="obs-toolbar">
        <select data-f="run" aria-label="Race run"></select>
        <button type="button" class="obs-icon" data-a="trace-logs" aria-label="Open in Logs" title="Open in Logs">${icons.logs}</button>
        <button type="button" class="obs-icon" data-a="trace-reset" aria-label="Reset trace view" title="Reset trace view">↻</button>
      </div>
    </div>
    <div class="trace-requests" role="group" aria-label="Requests"></div>
    <div class="obs-stats">
      <div><span>REQUEST</span><b data-k="trace-request">–</b><small data-k="trace-id">–</small></div>
      <div><span>STATUS</span><b data-k="trace-status">–</b><small data-k="trace-outcome">–</small></div>
      <div><span>LIFECYCLE</span><b data-k="trace-lifecycle">–</b><small>enqueue → outcome</small></div>
      <div><span>QUEUE WAIT</span><b data-k="trace-wait">–</b><small>enqueue → dequeue</small></div>
      <div><span>WORKER</span><b data-k="trace-worker">–</b><small>processing</small></div>
    </div>
    <ol class="trace-flow" aria-label="Pipeline">${STAGES.map((stage) => `<li data-state="idle"><b>${stage}</b><small>–</small></li>`).join('')}</ol>
    <p class="trace-handoff" data-k="trace-handoff"></p>
    <div class="obs-card">
      <div class="obs-card-head"><h3>Timeline</h3><span class="obs-note" data-k="trace-total"></span></div>
      <ol class="trace-waterfall" aria-label="Spans of the selected request"></ol>
    </div>
    <div class="obs-card">
      <div class="obs-card-head"><h3>Correlated logs</h3><span class="obs-note" data-k="trace-log-count"></span></div>
      <ol class="obs-log trace-log" aria-label="Logs of the selected request"></ol>
    </div>
  </section>`;

function isSpan(span?: TraceSpan): span is TraceSpan {
  return span !== undefined;
}

function barTiming(bar: Bar, origin: number, running: boolean) {
  if (bar.kind === 'outcome') {
    return `+${formatSpanMs(bar.start - origin)}`;
  }

  if (running) {
    return 'running';
  }

  return formatSpanMs(bar.durationMs);
}

export function createTracePanel(element: HTMLElement, { onFailure, onOpenLogs }: TraceEvents) {
  const { find, put } = panelTools(element);
  const tracePanel = find<HTMLElement>('.obs-trace');
  const runSelect = find<HTMLSelectElement>('[data-f=run]');
  const requestGroup = find<HTMLElement>('.trace-requests');
  const flowStages = [...element.querySelectorAll<HTMLLIElement>('.trace-flow li')];
  const waterfall = find<HTMLOListElement>('.trace-waterfall');
  const traceLog = find<HTMLOListElement>('.trace-log');
  let pinnedRun: string | null = null;
  let customer = 0;
  let trace: TraceDetail | null = null;
  let drawnTrace = '';
  let listedRuns = '';

  function fillRuns(runs: TraceRun[]) {
    const options = [
      new Option('Latest run', ''),
      ...runs.map(
        (run) =>
          new Option(
            `${formatTimestamp(new Date(run.startedAt))} · ${run.finished}/${run.requests} processed`,
            run.runId,
          ),
      ),
    ];
    const listed = options.map((option) => `${option.value} ${option.text}`).join('|');

    if (listed !== listedRuns) {
      listedRuns = listed;
      runSelect.replaceChildren(...options);
    }

    runSelect.value = pinnedRun ?? '';
  }

  function drawRequests(spans: TraceSpan[], customers: number[]) {
    if (requestGroup.children.length !== customers.length) {
      requestGroup.replaceChildren(
        ...customers.map(() => {
          const button = document.createElement('button');
          button.type = 'button';

          return button;
        }),
      );
    }

    [...requestGroup.querySelectorAll('button')].forEach((button, index) => {
      const number = itemAt(customers, index);
      const status = statusOf(journeyOf(spans, number));
      button.dataset.customer = String(number);
      button.textContent = String(number).padStart(2, '0');
      button.className = STATUS_TONE[status];
      button.title = status;
      button.setAttribute('aria-label', `Request ${number}: ${status}`);
      button.setAttribute('aria-pressed', String(number === customer));
    });
  }

  function drawSummary(journey: Journey) {
    const { enqueue, worker } = journey;
    const status = statusOf(journey);
    const lifecycleMs =
      enqueue && worker?.durationMs !== undefined
        ? epochMs(worker.start) + worker.durationMs - epochMs(enqueue.start)
        : undefined;
    put('trace-request', `#${String(journey.customer).padStart(2, '0')}`);
    put('trace-id', enqueue ? `trace ${enqueue.traceId.slice(0, SHORT_TRACE_LENGTH)}` : '–');
    find<HTMLElement>('[data-k="trace-id"]').title = enqueue
      ? `traceId ${enqueue.traceId} · spanId ${enqueue.spanId}`
      : '';
    put('trace-status', status);
    find('[data-k="trace-status"]').className = STATUS_TONE[status];
    put('trace-outcome', OUTCOME_TEXT[status]);
    put('trace-lifecycle', formatSpanMs(lifecycleMs));
    put('trace-wait', formatSpanMs(worker?.queueWaitMs));
    put('trace-worker', formatSpanMs(worker?.durationMs));
  }

  function drawFlow(journey: Journey) {
    stagesOf(journey).forEach((stage, index) => {
      const flowStage = itemAt(flowStages, index);
      flowStage.dataset.state = stage.state;
      findIn(flowStage, 'small').textContent = stage.caption;
    });

    const { request, worker } = journey;

    if (!request) {
      put('trace-handoff', 'Async handoff: POST /api/race/queue still running.');
      return;
    }

    const decided =
      worker?.durationMs === undefined
        ? 'business outcome pending'
        : `worker decided at +${formatSpanMs(epochMs(worker.start) + worker.durationMs - epochMs(request.start))}`;
    put('trace-handoff', `Async handoff: HTTP accepted at +${formatSpanMs(request.durationMs)} · ${decided}`);
  }

  function drawWaterfall(journey: Journey) {
    const bars = barsOf(journey);
    const origin = Math.min(...bars.map((bar) => bar.start));
    const end = Math.max(...bars.map((bar) => bar.start + (bar.durationMs ?? 0)));
    const total = Math.max(end - origin, Number.EPSILON);
    put('trace-total', `${formatSpanMs(end - origin)} shown`);
    waterfall.replaceChildren(
      ...bars.map((bar) => {
        const row = document.createElement('li');
        const left = ((bar.start - origin) / total) * 100;
        const running = bar.kind === 'span' && bar.durationMs === undefined;
        const width =
          bar.kind === 'outcome' || running
            ? 100 - left
            : Math.max(MIN_SPAN_PERCENT, ((bar.durationMs ?? 0) / total) * 100);
        row.dataset.source = bar.source;
        row.dataset.kind = running ? 'running' : bar.kind;
        row.toggleAttribute('data-failed', bar.failed === true);

        if (bar.tone) {
          row.classList.add(bar.tone);
        }

        row.style.setProperty('--depth', String(bar.depth));
        row.title = `${bar.source} · starts at +${formatSpanMs(bar.start - origin)}`;
        row.innerHTML =
          '<span class="name"></span><span class="track"><span class="bar"></span></span><span class="ms"></span>';
        findIn(row, '.name').textContent = bar.label;
        findIn<HTMLElement>(row, '.bar').style.cssText = `left: ${left}%; width: ${Math.min(width, 100 - left)}%`;
        findIn(row, '.ms').textContent = barTiming(bar, origin, running);

        return row;
      }),
    );
  }

  function drawTraceLogs(logs: LogEntry[], { request, enqueue, processRequest, worker, database }: Journey) {
    const sources = new Map(
      [request, enqueue, processRequest, worker, ...database].filter(isSpan).map((span) => [span.spanId, span.source]),
    );
    const rows = logs.flatMap((entry) => {
      const source = sources.get(entry.spanId ?? '');

      return source ? [logRow(entry, source)] : [];
    });
    traceLog.replaceChildren(...rows);
    put('trace-log-count', `${rows.length} entries`);
  }

  function drawTrace(detail: TraceDetail | null) {
    const signature = `${JSON.stringify(detail)} ${customer}`;

    if (signature === drawnTrace) {
      return;
    }

    drawnTrace = signature;
    trace = detail;
    const enqueues = detail?.spans.filter((span) => span.name === ENQUEUE_SPAN) ?? [];
    const customers = enqueues.flatMap((span) => span.customer ?? []).sort((first, second) => first - second);
    tracePanel.toggleAttribute('data-empty', customers.length === 0);

    if (!detail || customers.length === 0) {
      put('trace-note', 'Run a QUEUE race in 06 / RACE to record a trace.');
      requestGroup.replaceChildren();
      return;
    }

    if (!customers.includes(customer)) {
      customer = itemAt(customers, 0);
    }

    const finished = detail.spans.filter((span) => span.name === WORKER_SPAN && span.durationMs !== undefined).length;
    put(
      'trace-note',
      `Run ${detail.runId.slice(0, SHORT_TRACE_LENGTH)} · ${finished}/${customers.length} processed · read-only, races start in 06 / RACE`,
    );
    const journey = journeyOf(detail.spans, customer);
    drawRequests(detail.spans, customers);
    drawSummary(journey);
    drawFlow(journey);
    drawWaterfall(journey);
    drawTraceLogs(detail.logs, journey);
  }

  async function refresh() {
    const runs = await api<TraceRun[]>(TRACES_URL, AbortSignal.timeout(POLL_MS));

    if (pinnedRun && !runs.some((run) => run.runId === pinnedRun)) {
      pinnedRun = null;
    }

    fillRuns(runs);
    const runId = pinnedRun ?? runs[0]?.runId;
    drawTrace(runId ? await api<TraceDetail>(`${TRACES_URL}/${runId}`, AbortSignal.timeout(POLL_MS)) : null);
  }

  function load() {
    refresh().catch(onFailure);
  }

  function reset() {
    pinnedRun = null;
    customer = 0;
    drawnTrace = '';
    load();
  }

  function openLogs() {
    const traceId = trace && journeyOf(trace.spans, customer).enqueue?.traceId;

    if (!traceId) {
      return;
    }

    onOpenLogs(traceId);
  }

  function pin(runId: string) {
    pinnedRun = runId;
    drawnTrace = '';
  }

  find('[data-a=trace-reset]').addEventListener('click', reset);
  find('[data-a=trace-logs]').addEventListener('click', openLogs);
  runSelect.addEventListener('change', () => {
    pinnedRun = runSelect.value || null;
    load();
  });
  requestGroup.addEventListener('click', (event) => {
    const number = (event.target as Element).closest<HTMLElement>('[data-customer]')?.dataset.customer;

    if (number !== undefined && trace) {
      customer = Number(number);
      drawTrace(trace);
    }
  });

  return { load, pin, refresh };
}
