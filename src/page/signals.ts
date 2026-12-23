import { itemAt, present } from '@/shared/lookups';
import type { Honeycomb, Point } from './honeycomb';

export const SIGNAL_MS = 1000;
const TRAIL_MS = 450;
const FAR_FADE = 0.75;
const SPARK_SEGMENTS = 4;
const SPARK_JITTER = 3;
const OUTER_CORNER_LINKS = 2;
const SVG_NS = 'http://www.w3.org/2000/svg';
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export type SignalRun = {
  points: Point[];
  links: Set<number>[];
  at(id: number): number;
};

function sparkTree(points: Point[], links: Set<number>[], starts: number[]) {
  const arrival = new Map<number, number>();
  const parent = new Map<number, number>();
  const reached = new Set<number>();
  starts.forEach((id) => arrival.set(id, 0));

  while (reached.size < arrival.size) {
    const pending = [...arrival].filter(([id]) => !reached.has(id));
    const [current, time] = pending.reduce((earliest, corner) => (corner[1] < earliest[1] ? corner : earliest));
    const from = itemAt(points, current);
    reached.add(current);

    for (const next of itemAt(links, current)) {
      const to = itemAt(points, next);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const reach = time + length * (0.4 + Math.random() * 1.2);

      if (!reached.has(next) && reach < (arrival.get(next) ?? Infinity)) {
        arrival.set(next, reach);
        parent.set(next, current);
      }
    }
  }

  return { arrival, parent };
}

function drawSpark(layer: SVGSVGElement, from: Point, to: Point, delay: number, duration: number, strength: number) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const normal = { x: (from.y - to.y) / length, y: (to.x - from.x) / length };
  const zigzag = Array.from({ length: SPARK_SEGMENTS + 1 }, (_, step) => {
    const along = step / SPARK_SEGMENTS;
    const offset = step === 0 || step === SPARK_SEGMENTS ? 0 : (Math.random() * 2 - 1) * SPARK_JITTER;

    return `${from.x + (to.x - from.x) * along + normal.x * offset},${from.y + (to.y - from.y) * along + normal.y * offset}`;
  });
  const spark = document.createElementNS(SVG_NS, 'polyline');
  spark.setAttribute('points', zigzag.join(' '));
  spark.setAttribute('pathLength', '1');
  spark.classList.add('spark');
  layer.append(spark);
  const total = duration + TRAIL_MS;
  const drawn = duration / total;

  return spark.animate(
    [
      { strokeDashoffset: 1, opacity: strength },
      { strokeDashoffset: 0, opacity: strength, offset: drawn },
      { strokeDashoffset: 0, opacity: 0.3 * strength, offset: drawn + (1 - drawn) * 0.3 },
      { strokeDashoffset: 0, opacity: 0.8 * strength, offset: drawn + (1 - drawn) * 0.5 },
      { strokeDashoffset: 0, opacity: 0 },
    ],
    { duration: total, delay },
  ).finished;
}

function flashCorner(layer: SVGSVGElement, corner: Point, delay: number, strength: number) {
  const flash = document.createElementNS(SVG_NS, 'circle');
  flash.setAttribute('cx', String(corner.x));
  flash.setAttribute('cy', String(corner.y));
  flash.setAttribute('r', '3.5');
  flash.classList.add('particle');
  flash.style.opacity = '0';
  layer.append(flash);

  return flash.animate([{ opacity: 0 }, { opacity: strength, offset: 0.15 }, { opacity: 0 }], {
    duration: TRAIL_MS,
    delay,
  }).finished;
}

export function sendSignals(
  comb: HTMLElement,
  { points, links, starts }: Honeycomb,
  centre: Point,
  inward: boolean,
): SignalRun {
  const { arrival, parent } = sparkTree(points, links, starts);
  const scale = SIGNAL_MS / Math.max(...arrival.values());
  function at(id: number) {
    const time = present(arrival.get(id), 'arrival time') * scale;

    return inward ? SIGNAL_MS - time : time;
  }

  const farthest = Math.max(...points.map((point) => Math.hypot(point.x - centre.x, point.y - centre.y)));
  function strength(from: Point, to: Point) {
    return 1 - (FAR_FADE * Math.hypot((from.x + to.x) / 2 - centre.x, (from.y + to.y) / 2 - centre.y)) / farthest;
  }

  const layer = document.createElementNS(SVG_NS, 'svg');
  layer.classList.add('signals');
  comb.append(layer);

  const sparks = [...parent].map(([id, towardCentre]) => {
    const from = inward ? id : towardCentre;
    const to = inward ? towardCentre : id;
    const start = itemAt(points, from);
    const end = itemAt(points, to);

    return drawSpark(layer, start, end, at(from), Math.abs(at(to) - at(from)), strength(start, end));
  });
  const flashes = points.flatMap((corner, id) =>
    itemAt(links, id).size === OUTER_CORNER_LINKS ? [flashCorner(layer, corner, at(id), strength(corner, corner))] : [],
  );

  Promise.allSettled([...sparks, ...flashes]).then(() => layer.remove());

  return { points, links, at };
}
