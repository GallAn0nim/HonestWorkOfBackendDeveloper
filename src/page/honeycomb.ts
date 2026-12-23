import { itemAt } from '@/shared/lookups';

const HEX_VERTICES = [
  { x: 0.5, y: 0 },
  { x: 1, y: 0.25 },
  { x: 1, y: 0.75 },
  { x: 0.5, y: 1 },
  { x: 0, y: 0.75 },
  { x: 0, y: 0.25 },
];
const MERGE_DISTANCE = 20;

export type Point = {
  x: number;
  y: number;
};

export type Edge = {
  from: number;
  to: number;
};

export type Honeycomb = {
  points: Point[];
  links: Set<number>[];
  starts: number[];
};

function vertexOf(hex: HTMLElement, corner: Point): Point {
  return { x: hex.offsetLeft + corner.x * hex.offsetWidth, y: hex.offsetTop + corner.y * hex.offsetHeight };
}

export function honeycomb(hexes: HTMLElement[], source: number): Honeycomb {
  const groups: Point[][] = [];
  const links: Set<number>[] = [];

  function groupOf(point: Point) {
    const found = groups.findIndex((group) => {
      const first = itemAt(group, 0);

      return Math.hypot(first.x - point.x, first.y - point.y) < MERGE_DISTANCE;
    });

    if (found >= 0) {
      itemAt(groups, found).push(point);
      return found;
    }

    groups.push([point]);
    links.push(new Set());

    return groups.length - 1;
  }

  const corners = hexes.map((hex) => (hex.hidden ? [] : HEX_VERTICES.map((corner) => groupOf(vertexOf(hex, corner)))));
  corners.forEach((ids) =>
    ids.forEach((id, vertex) => {
      const next = itemAt(ids, (vertex + 1) % ids.length);
      itemAt(links, id).add(next);
      itemAt(links, next).add(id);
    }),
  );
  const points = groups.map((group) => ({
    x: group.reduce((sum, point) => sum + point.x, 0) / group.length,
    y: group.reduce((sum, point) => sum + point.y, 0) / group.length,
  }));

  return { points, links, starts: itemAt(corners, source) };
}

export function edgesOf(links: Set<number>[]): Edge[] {
  return links.flatMap((next, id) => [...next].filter((other) => other > id).map((other) => ({ from: id, to: other })));
}
