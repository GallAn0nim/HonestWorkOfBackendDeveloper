const SVG_NS = 'http://www.w3.org/2000/svg';
const DOT_RADIUS = 2.5;

type DotMove = {
  dot: SVGCircleElement;
  line: SVGPathElement;
  durationMs: number;
  isCurrent?: () => boolean;
};

export const PULSE: Keyframe[] = [{ stroke: '#eaffdc', filter: 'drop-shadow(0 0 6px rgba(178, 241, 140, 0.9))' }, {}];

export function addDot(layer: SVGGElement, line: SVGPathElement) {
  const dot = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('r', String(DOT_RADIUS));
  dot.classList.add('particle');
  placeDot(dot, line, 0);
  layer.append(dot);

  return dot;
}

export function moveDot({ dot, line, durationMs, isCurrent = () => true }: DotMove) {
  return new Promise<void>((resolve) => {
    const length = line.getTotalLength();
    const startedAt = performance.now();

    function frame(now: number) {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      placeDot(dot, line, progress * length);

      if (progress < 1 && isCurrent()) {
        requestAnimationFrame(frame);
        return;
      }

      resolve();
    }

    requestAnimationFrame(frame);
  });
}

function placeDot(dot: SVGCircleElement, line: SVGPathElement, distance: number) {
  const point = line.getPointAtLength(distance);
  dot.setAttribute('cx', String(point.x));
  dot.setAttribute('cy', String(point.y));
}
