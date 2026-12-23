import { helpButtons, helpPopovers } from '@/shared/help';
import { itemAt } from '@/shared/lookups';

type Seat = {
  x: number;
  y: number;
};

export const CUSTOMERS = 20;
export const COMICS = 1;
export const CHANNEL_SLOTS = 6;
const CLIENT_COLUMNS = 5;
const ROWS = [34, 45, 56, 67];

const seats: Seat[] = Array.from({ length: CUSTOMERS }, (_, index) => ({
  x: 12 + (index % CLIENT_COLUMNS) * 11,
  y: itemAt(ROWS, Math.floor(index / CLIENT_COLUMNS)),
}));

const clients = seats.map(({ x, y }) => `<circle class="client" cx="${x}" cy="${y}" r="3"/>`).join('');

function fan(targetX: number) {
  return ROWS.map((y) => `<path class="flow" d="M60 ${y} C86 ${y} 90 52 ${targetX} 52"/>`).join('');
}

function routes(route: (seat: Seat) => string) {
  return seats.map((seat) => `<path class="route" d="${route(seat)}"/>`).join('');
}

function fanRoute(end: string) {
  return ({ x, y }: Seat) => `M${x} ${y} H60 C86 ${y} 90 52 ${end}`;
}

const slots = Array.from(
  { length: CHANNEL_SLOTS },
  (_, index) =>
    `<rect class="slot${index === 0 ? ' head' : ''}" x="${84 + index * 13}" y="46" width="10" height="12" rx="2"/>`,
).join('');

const icons = {
  unsafe:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17h.01"/></svg>',
  atomic:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
  queue:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>',
};

export const raceMarkup = `
  <div class="mod-head">
    <span class="cell-only">06 / RACE</span><span class="open-only">06 / RACE CONDITION</span>
    ${helpButtons('race', 'Race Condition')}
  </div>
  <div class="mod-title open-only"><span class="alg">Limited Edition Comics</span></div>
  <p class="race-subtitle open-only">${CUSTOMERS} concurrent customers. ${COMICS} copy left. Different strategies.</p>
  <div class="race-modes tabs open-only" role="group" aria-label="Strategy">
    <button type="button" data-mode="unsafe" aria-pressed="true">${icons.unsafe}UNSAFE</button>
    <button type="button" data-mode="atomic" aria-pressed="false">${icons.atomic}ATOMIC</button>
    <button type="button" data-mode="queue" aria-pressed="false">${icons.queue}QUEUE</button>
  </div>
  <svg class="race-flow diagram" viewBox="-8 0 330 100" role="img" aria-label="${CUSTOMERS} customers race for ${COMICS} limited edition comic">
    <defs><marker id="race-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 6 3 0 6Z"/></marker></defs>
    <g class="clients">${clients}</g>
    <text x="34" y="86" text-anchor="middle">${CUSTOMERS} CLIENTS</text>
    <g class="stage stage-unsafe">
      ${fan(118)}
      ${routes(fanRoute('118 52'))}
      <rect class="box" x="112" y="40" width="96" height="24" rx="4"/>
      <text class="box-label" x="160" y="55" text-anchor="middle">READ → WRITE</text>
      <path class="flow out" d="M208 52 H254" marker-end="url(#race-arrow)"/>
    </g>
    <g class="stage stage-atomic">
      ${fan(110)}
      ${routes(fanRoute('110 52 H126'))}
      <path class="flow" d="M110 52 H126"/>
      <rect class="tag-box" x="104" y="8" width="112" height="18" rx="3"/>
      <text x="160" y="21" text-anchor="middle">CHECK + UPDATE</text>
      <rect class="box" x="126" y="32" width="68" height="40" rx="4"/>
      <g class="icon"><ellipse cx="160" cy="42" rx="7" ry="2.5"/><path d="M153 42v10c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V42M153 47c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/></g>
      <text class="box-label" x="160" y="66" text-anchor="middle">ATOMIC</text>
      <path class="flow out" d="M194 52 H254" marker-end="url(#race-arrow)"/>
    </g>
    <g class="stage stage-queue">
      <path class="flow" d="M62 52 H78" marker-end="url(#race-arrow)"/>
      ${routes(({ x, y }) => `M${x} ${y} L62 52 H80`)}
      <text class="channel-label" x="122" y="38" text-anchor="middle">CHANNEL</text>
      <rect class="box" x="80" y="42" width="84" height="20" rx="4"/>
      ${slots}
      <path class="flow to-worker" d="M166 52 H180" marker-end="url(#race-arrow)"/>
      <text x="199" y="32" text-anchor="middle">WORKER</text>
      <rect class="box worker" x="184" y="38" width="30" height="28" rx="4"/>
      <g class="icon"><circle cx="199" cy="52" r="5"/><circle cx="199" cy="52" r="1.5"/></g>
      <path class="flow out" d="M216 52 H254" marker-end="url(#race-arrow)"/>
    </g>
    <rect class="cover" x="270" y="32" width="30" height="40" rx="2"/>
    <path class="spine" d="M275 32 V72"/>
    <text class="comic-count" x="287.5" y="56" text-anchor="middle">${COMICS}</text>
    <text x="285" y="86" text-anchor="middle">COMICS</text>
    <g class="particles"></g>
  </svg>
  <div class="counters open-only">
    <div><span>SUCCESS</span><b data-k="success"></b></div>
    <div><span>REJECTED</span><b data-k="rejected"></b></div>
    <div><span>ORDERS</span><b data-k="orders"></b></div>
    <div><span>STOCK</span><b data-k="stock"></b></div>
  </div>
  <div class="mod-status">
    <span class="race-line"><span class="status" role="status"></span><span class="race-chip open-only"></span></span>
    <span class="status-short" aria-hidden="true"></span>
    <span class="detail open-only"></span>
  </div>
  <div class="mod-actions open-only">
    <button type="button" class="race-btn" data-a="race">▷ Race ×${CUSTOMERS}</button>
    <button type="button" class="round" data-a="reset" aria-label="Reset" title="Reset">↻</button>
    <button type="button" data-a="trace" hidden>Trace in 09 ↗</button>
  </div>
  ${helpPopovers(
    'race',
    `<p>${CUSTOMERS} customers try to buy the last ${COMICS} copy of a comic at the same moment. Pick a strategy and race them to see which one sells the same copy more than once.</p>`,
    `
    <p>Unsafe reads the stock, waits until all ${CUSTOMERS} customers have read it, then writes, so every one of them sees a copy left.</p>
    <p>Atomic decides in one PostgreSQL statement: UPDATE … WHERE "Stock" &gt; 0.</p>
    <p>Queue writes every request to a channel, then POST /api/race/queue/{id}/process drains it with one consumer.</p>
    <p class="info-foot">Real PostgreSQL rows · every race sells a fresh comic</p>`,
  )}`;
