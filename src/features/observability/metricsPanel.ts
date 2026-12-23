import { findIn, itemAt } from '@/shared/lookups';
import { formatClock, formatCount, formatMs, formatPercent, panelTools } from './observability';
import './metrics.css';

type EndpointMetrics = {
  method: string;
  route: string;
  requests: number;
  rps: number;
  p50Ms?: number;
  p95Ms?: number;
  errorRate?: number;
  rpsSeries?: number[];
};

export type MetricsSnapshot = {
  overview: { requests: number; rps: number; averageMs?: number; p95Ms?: number; errorRate?: number };
  rps: number[];
  endpoints: EndpointMetrics[];
};

const RANGES = [
  { seconds: 60, label: '1m' },
  { seconds: 300, label: '5m' },
  { seconds: 900, label: '15m' },
];
const CHART = { height: 150, left: 34, right: 68, top: 14, bottom: 24 };
const CHART_TICKS = 5;
const CLOCK_TICK_PX = 80;
const CHART_HEADROOM = 1.2;
const MIN_CHART_RPS = 5;
const WARN_ERROR_RATE = 1;
const COMPARE_SLOTS = 4;

export const metricsMarkup = `
  <section class="obs-panel obs-scroll open-only" data-panel="metrics">
    <div class="obs-stats">
      <div><span>REQUESTS</span><b data-k="requests">–</b><small>total</small></div>
      <div><span>RPS</span><b data-k="rps">–</b><small>req/s</small></div>
      <div><span>AVG LATENCY</span><b data-k="average">–</b><small>in range</small></div>
      <div><span>P95 LATENCY</span><b data-k="p95">–</b><small>in range</small></div>
      <div><span>5XX RATE</span><b data-k="errors">–</b><small>in range</small></div>
    </div>
    <div class="obs-card">
      <div class="obs-card-head">
        <h3>Requests per second (RPS)</h3>
        <div class="obs-ranges" role="group" aria-label="Time range">
          ${RANGES.map((range) => `<button type="button" data-range="${range.seconds}" aria-pressed="false">${range.label}</button>`).join('')}
        </div>
      </div>
      <svg class="obs-chart" height="${CHART.height}" role="img" aria-label="Requests per second over the selected range">
        <g class="grid"></g>
        <path class="area"/>
        <path class="line"/>
        <circle class="tip" r="3.5"/>
        <text class="tip-label" text-anchor="end"></text>
        <g class="series">${Array.from({ length: COMPARE_SLOTS }, (_, slot) => `<path class="series-line series-${slot}"/>`).join('')}</g>
      </svg>
      <div class="obs-legend"></div>
    </div>
    <div class="obs-card">
      <div class="obs-card-head"><h3>Endpoint performance</h3><span class="obs-note" data-k="compare"></span></div>
      <div class="obs-table">
        <table>
          <thead><tr><th>ROUTE</th><th>METHOD</th><th>REQUESTS</th><th>RPS</th><th>P50</th><th>P95</th><th>ERROR RATE</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </div>
  </section>`;

function compareNote(count: number, full: boolean) {
  if (full) {
    return `max ${COMPARE_SLOTS} selected`;
  }

  if (count > 0) {
    return `${count} / ${COMPARE_SLOTS} on chart`;
  }

  return 'select rows to compare';
}

function keyOf(endpoint: EndpointMetrics) {
  return `${endpoint.method} ${endpoint.route}`;
}

function errorClass(rate?: number) {
  if (rate === undefined) {
    return 'muted';
  }

  if (rate === 0) {
    return 'ok';
  }

  return rate < WARN_ERROR_RATE ? 'warn' : 'bad';
}

function niceCeiling(value: number) {
  const magnitude = 10 ** Math.floor(Math.log10(value));

  return [1, 2, 5, 10].map((step) => step * magnitude).find((candidate) => candidate >= value) ?? 10 * magnitude;
}

export function createMetricsPanel(element: HTMLElement, onRange: () => void) {
  const { find, put } = panelTools(element);
  const chart = find<SVGSVGElement>('.obs-chart');
  const tableBody = find<HTMLTableSectionElement>('.obs-table tbody');
  const legend = find<HTMLElement>('.obs-legend');
  const tableRows = new Map<string, HTMLTableRowElement>();
  const compared: (string | null)[] = Array(COMPARE_SLOTS).fill(null);
  let lastSnapshot: MetricsSnapshot | null = null;
  const totalLabel = document.createElement('span');
  totalLabel.className = 'legend-total';
  totalLabel.textContent = 'all traffic';
  let range = itemAt(RANGES, 0).seconds;

  function setPath(selector: string, path: string) {
    const target = findIn<SVGPathElement>(chart, selector);
    target.setAttribute('d', path);
    target.style.setProperty('d', `path("${path}")`);
  }

  function plotWidth() {
    return chart.clientWidth - CHART.left - CHART.right;
  }

  function drawGrid(top: number) {
    const plotHeight = CHART.height - CHART.top - CHART.bottom;
    const clockTicks = Math.max(1, Math.min(CHART_TICKS, Math.floor(plotWidth() / CLOCK_TICK_PX)));
    const now = Date.now();
    const yTicks = Array.from({ length: CHART_TICKS + 1 }, (_, index) => {
      const y = CHART.top + plotHeight - (index / CHART_TICKS) * plotHeight;

      return `<line x1="${CHART.left}" x2="${CHART.left + plotWidth()}" y1="${y}" y2="${y}"/><text x="${CHART.left - 6}" y="${y + 4}" text-anchor="end">${(top * index) / CHART_TICKS}</text>`;
    });
    const xTicks = Array.from({ length: clockTicks + 1 }, (_, index) => {
      const x = CHART.left + (index / clockTicks) * plotWidth();
      const time = new Date(now - range * 1000 * (1 - index / clockTicks));

      return `<text x="${x}" y="${CHART.height - 6}" text-anchor="middle">${formatClock(time)}</text>`;
    });
    find('.obs-chart .grid').innerHTML = yTicks.join('') + xTicks.join('');
  }

  function pointsOf(series: number[], top: number) {
    const plotHeight = CHART.height - CHART.top - CHART.bottom;

    return series.map((value, index) => ({
      x: CHART.left + (index / (series.length - 1)) * plotWidth(),
      y: CHART.top + plotHeight - (value / top) * plotHeight,
    }));
  }

  function lineThrough(points: { x: number; y: number }[]) {
    return points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
      .join(' ');
  }

  function drawChart({ rps: series, endpoints }: MetricsSnapshot) {
    const top = niceCeiling(Math.max(MIN_CHART_RPS, ...series) * CHART_HEADROOM);
    const points = pointsOf(series, top);
    const line = lineThrough(points);
    const baseline = CHART.height - CHART.bottom;
    const first = itemAt(points, 0);
    const last = itemAt(points, points.length - 1);
    const area = `${line} L${last.x} ${baseline} L${first.x} ${baseline} Z`;

    drawGrid(top);
    setPath('.line', line);
    setPath('.area', area);
    compared.forEach((key, slot) => {
      const endpoint = endpoints.find((candidate) => keyOf(candidate) === key);
      setPath(`.series-${slot}`, key ? lineThrough(pointsOf(endpoint?.rpsSeries ?? series.map(() => 0), top)) : '');
    });
    findIn(chart, '.tip').setAttribute('cx', String(last.x));
    findIn(chart, '.tip').setAttribute('cy', String(last.y));
    const label = findIn(chart, '.tip-label');
    label.setAttribute('x', String(chart.clientWidth - 2));
    label.setAttribute('y', String(Math.max(CHART.top + 8, last.y - 8)));
    label.textContent = `${itemAt(series, series.length - 1).toFixed(1)} rps`;
  }

  function createRow(endpoint: EndpointMetrics) {
    const row = document.createElement('tr');
    row.dataset.key = keyOf(endpoint);
    row.innerHTML =
      '<td><button type="button" class="route-toggle" aria-pressed="false"><span class="dot"></span><span class="route"></span></button></td><td><span class="method"></span></td><td></td><td></td><td></td><td></td><td><span></span></td>';
    findIn(row, '.route').textContent = endpoint.route;
    const method = findIn(row, '.method');
    method.textContent = endpoint.method;
    method.classList.add(`method-${endpoint.method.toLowerCase()}`);

    return row;
  }

  function fillRow(row: HTMLTableRowElement, endpoint: EndpointMetrics) {
    const { cells } = row;
    itemAt(cells, 2).textContent = formatCount(endpoint.requests);
    itemAt(cells, 3).textContent = endpoint.rps.toFixed(1);
    itemAt(cells, 4).textContent = formatMs(endpoint.p50Ms);
    itemAt(cells, 5).textContent = formatMs(endpoint.p95Ms);
    const errors = findIn(itemAt(cells, 6), 'span');
    errors.textContent = formatPercent(endpoint.errorRate);
    errors.className = errorClass(endpoint.errorRate);
  }

  function drawTable(endpoints: EndpointMetrics[]) {
    const ordered = endpoints.map((endpoint) => {
      const key = keyOf(endpoint);
      const row = tableRows.get(key) ?? createRow(endpoint);
      tableRows.set(key, row);
      fillRow(row, endpoint);

      return row;
    });

    if (ordered.some((row, index) => tableBody.children[index] !== row)) {
      tableBody.replaceChildren(...ordered);
    }
  }

  function paintComparison() {
    const full = compared.every((key) => key !== null);
    const count = compared.filter((key) => key !== null).length;
    tableRows.forEach((row, key) => {
      const slot = compared.indexOf(key);
      const toggle = findIn(row, '.route-toggle');
      toggle.setAttribute('aria-pressed', String(slot >= 0));
      toggle.setAttribute('aria-disabled', String(slot < 0 && full));
      findIn(row, '.dot').className = slot >= 0 ? `dot series-${slot}` : 'dot';
    });
    chart.toggleAttribute('data-compare', count > 0);
    put('compare', compareNote(count, full));
    const chips = compared.flatMap((key, slot) => {
      if (!key) {
        return [];
      }

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chip series-${slot}`;
      chip.dataset.key = key;
      chip.setAttribute('aria-label', `Remove ${key} from chart`);
      chip.innerHTML = '<span class="dot"></span><span></span> ✕';
      itemAt(chip.children, 1).textContent = key;

      return [chip];
    });
    legend.replaceChildren(...(count ? [totalLabel, ...chips] : []));

    if (lastSnapshot && chart.clientWidth) {
      drawChart(lastSnapshot);
    }
  }

  function toggleCompared(key: string) {
    const slot = compared.indexOf(key);

    if (slot >= 0) {
      compared[slot] = null;
      paintComparison();
      return;
    }

    const free = compared.indexOf(null);

    if (free < 0) {
      return;
    }

    compared[free] = key;
    paintComparison();
  }

  function show(snapshot: MetricsSnapshot) {
    const { overview } = snapshot;
    put('requests', formatCount(overview.requests));
    put('rps', overview.rps.toFixed(1));
    put('average', formatMs(overview.averageMs));
    put('p95', formatMs(overview.p95Ms));
    put('errors', formatPercent(overview.errorRate));
    lastSnapshot = snapshot;
    drawTable(snapshot.endpoints);
    paintComparison();
  }

  function selectRange(seconds: number) {
    range = seconds;
    element
      .querySelectorAll<HTMLButtonElement>('[data-range]')
      .forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.range) === seconds)));

    onRange();
  }

  element
    .querySelectorAll<HTMLButtonElement>('[data-range]')
    .forEach((button) => button.addEventListener('click', () => selectRange(Number(button.dataset.range))));
  tableBody.addEventListener('click', (event) => {
    const key = (event.target as Element).closest<HTMLElement>('tr')?.dataset.key;

    if (key) {
      toggleCompared(key);
    }
  });
  legend.addEventListener('click', (event) => {
    const key = (event.target as Element).closest<HTMLElement>('.chip')?.dataset.key;

    if (key) {
      toggleCompared(key);
    }
  });

  selectRange(range);
  paintComparison();

  return { show, redraw: paintComparison, range: () => range };
}
