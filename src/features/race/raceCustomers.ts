import type { Mode } from './raceDiagram';

type Seat = {
  x: number;
  y: number;
};

type Seating = {
  seats: Seat[];
  rows: number[];
  radius: number;
};

const AREA = { left: 12, width: 44, middle: 50.5, height: 33 };
const MIN_COLUMNS = 5;
const MAX_ROW_GAP = 11;
const MAX_RADIUS = 3;
const RADIUS_PER_GAP = 0.4;

export function seatCustomers(customers: number): Seating {
  const columns = Math.max(MIN_COLUMNS, Math.ceil(Math.sqrt(customers)));
  const rowCount = Math.ceil(customers / columns);
  const columnGap = AREA.width / (columns - 1);
  const rowGap = Math.min(MAX_ROW_GAP, AREA.height / Math.max(1, rowCount - 1));
  const top = AREA.middle - (rowGap * (rowCount - 1)) / 2;
  const seats = Array.from({ length: customers }, (_, index) => ({
    x: AREA.left + (index % columns) * columnGap,
    y: top + Math.floor(index / columns) * rowGap,
  }));

  return {
    seats,
    rows: Array.from({ length: rowCount }, (_, row) => top + row * rowGap),
    radius: Math.min(MAX_RADIUS, RADIUS_PER_GAP * Math.min(columnGap, rowGap)),
  };
}

export function customerDots({ seats, radius }: Seating) {
  return seats.map(({ x, y }) => `<circle class="client" cx="${x}" cy="${y}" r="${radius}"/>`).join('');
}

export function customerLanes(mode: Mode, { seats, rows }: Seating) {
  if (mode === 'queue') {
    return seats.map(({ x, y }) => `<path class="route" d="M${x} ${y} L62 52 H80"/>`).join('');
  }

  const [meetingX, end] = mode === 'unsafe' ? ['118', '118 52'] : ['110', '110 52 H126'];
  const lanes = rows.map((y) => `<path class="flow" d="M60 ${y} C86 ${y} 90 52 ${meetingX} 52"/>`);
  const routes = seats.map(({ x, y }) => `<path class="route" d="M${x} ${y} H60 C86 ${y} 90 52 ${end}"/>`);

  return [...lanes, ...routes].join('');
}
