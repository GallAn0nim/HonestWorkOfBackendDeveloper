import { api } from '@/shared/api';
import { failureText } from '@/shared/failureText';
import { helpButtons, helpPopovers } from '@/shared/help';
import { findIn, itemAt, present } from '@/shared/lookups';
import { createLogsPanel, logsMarkup } from './logsPanel';
import { createMetricsPanel, metricsMarkup, type MetricsSnapshot } from './metricsPanel';
import { icons, MAX_ROWS, POLL_MS } from './observability';
import { createTracePanel, traceMarkup } from './tracePanel';
import './observability.css';

const METRICS_URL = '/api/observability/metrics';
const HISTOGRAM_BARS = 24;
const MIN_BAR_PERCENT = 4;
const CELL_RANGE_SECONDS = 60;

const views = [
  { id: 'logs', label: 'LOGS', icon: icons.logs },
  { id: 'metrics', label: 'METRICS', icon: icons.metrics },
  { id: 'trace', label: 'TRACE', icon: icons.trace },
];

const markup = `
  <div class="mod-head">
    <span>09 / OBSERVABILITY</span>
    ${helpButtons('obs', 'Observability')}
  </div>
  <div class="mod-title"><span class="alg">Observability</span></div>
  <div class="obs-tiles cell-only" aria-hidden="true">${views.map((view) => `<span data-tile="${view.id}">${view.icon}${view.label}</span>`).join('')}</div>
  <div class="bars obs-histogram cell-only" aria-hidden="true">${'<span></span>'.repeat(HISTOGRAM_BARS)}</div>
  <div class="obs-tabs tabs open-only" role="group" aria-label="View">
    ${views.map((view) => `<button type="button" data-view="${view.id}" aria-pressed="false">${view.icon}${view.label}</button>`).join('')}
  </div>${logsMarkup}${metricsMarkup}${traceMarkup}
  <div class="mod-status cell-only"><span class="status obs-live" role="status">● LIVE</span><span class="status-short" aria-hidden="true">● LIVE</span></div>
  ${helpPopovers(
    'obs',
    '<p>A live look inside the API behind this page: the logs it writes, how fast every endpoint answers and a trace of each queued race. Use the other hexes and watch them show up here.</p>',
    `
    <p>Logs: every ILogger entry written by the API goes through a custom logger provider into a ${MAX_ROWS}-entry in-memory buffer and streams here over Server-Sent Events.</p>
    <p>Metrics: a MeterListener reads ASP.NET Core's own http.server.request.duration histogram and aggregates it per route template.</p>
    <p>Trace: an ActivityListener records the System.Diagnostics activities of QUEUE races. Each channel message carries its enqueue ActivityContext, so the worker span continues that trace and links back to the process request.</p>
    <p class="info-foot">Real requests from every hex · no Prometheus, no Grafana</p>`,
  )}`;

export function createObservabilityModule() {
  const element = document.createElement('section');
  element.className = 'mod mod-obs';
  element.setAttribute('aria-label', 'Observability');
  element.innerHTML = markup;

  const status = findIn(element, '.status');
  const statusShort = findIn(element, '.status-short');
  const bars = [...element.querySelectorAll<HTMLElement>('.obs-histogram span')];
  let view = itemAt(views, 0).id;
  let timer = 0;

  const logs = createLogsPanel(element);
  const metrics = createMetricsPanel(element, () => {
    if (timer) {
      refresh();
    }
  });
  const trace = createTracePanel(element, {
    onFailure: (error) => setStatus(failureText(error)),
    onOpenLogs(traceId) {
      logs.searchFor(traceId);
      selectView('logs');
    },
  });

  function isOpen() {
    return 'open' in element.dataset;
  }

  function setStatus(failure = '') {
    status.textContent = failure || '● LIVE';
    statusShort.textContent = failure ? '✕ FAILED' : '● LIVE';

    if (failure) {
      element.dataset.result = 'failed';
      return;
    }

    delete element.dataset.result;
  }

  function selectView(next: string) {
    view = next;
    element
      .querySelectorAll<HTMLButtonElement>('[data-view]')
      .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === next)));
    element.querySelectorAll<HTMLElement>('[data-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== next;
    });
    element
      .querySelectorAll<HTMLElement>('[data-tile]')
      .forEach((tile) => tile.classList.toggle('selected', tile.dataset.tile === next));
    logs.settle();

    if (next === 'metrics') {
      metrics.redraw();
    }

    if (next === 'trace' && timer) {
      trace.load();
    }
  }

  function drawHistogram(series: number[]) {
    const recent = series.slice(-HISTOGRAM_BARS);
    const highest = Math.max(1, ...recent);
    bars.forEach((bar, index) => {
      bar.style.height = `${Math.max(MIN_BAR_PERCENT, (100 * (recent[index] ?? 0)) / highest)}%`;
    });
  }

  async function refresh() {
    const seconds = isOpen() ? metrics.range() : CELL_RANGE_SECONDS;

    try {
      const snapshot = await api<MetricsSnapshot>(`${METRICS_URL}?seconds=${seconds}`, AbortSignal.timeout(POLL_MS));
      setStatus();

      if (isOpen()) {
        metrics.show(snapshot);

        if (view === 'trace') {
          await trace.refresh();
        }

        return;
      }

      drawHistogram(snapshot.rps);
    } catch (error) {
      setStatus(failureText(error));
    }
  }

  element
    .querySelectorAll<HTMLButtonElement>('[data-view]')
    .forEach((button) => button.addEventListener('click', () => selectView(present(button.dataset.view, 'data-view'))));

  selectView(view);
  drawHistogram([]);

  return {
    element,
    showTrace(runId: string) {
      trace.pin(runId);
      selectView('trace');
    },
    setActive(active: boolean) {
      if (!active) {
        clearInterval(timer);
        timer = 0;
        logs.disconnect();
        return;
      }

      if (isOpen()) {
        logs.connect();
      }

      if (!timer) {
        timer = setInterval(refresh, POLL_MS);
      }

      refresh();
    },
  };
}
