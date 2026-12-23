import { itemAt, present } from '@/shared/lookups';
import { edgesOf, type Edge, type Honeycomb, type Point } from './honeycomb';
import { reducedMotion, SIGNAL_MS, type SignalRun } from './signals';

const LIGHT_FADE_MS = 600;
const DARK_VEIL = 0.98;
const LIT_VEIL = 0;
const EDGE_GLOWS = [
  { width: 1.5, blur: 0, alpha: 0.8 },
  { width: 3, blur: 6, alpha: 0.6 },
  { width: 6, blur: 24, alpha: 0.25 },
];
export const LIGHT_COLOR = '178, 241, 140';

export function createLights(comb: HTMLElement, grid: () => Honeycomb, signal: (inward: boolean) => SignalRun) {
  let lightsFrame = 0;
  const lightsCanvas = document.createElement('canvas');
  lightsCanvas.className = 'lights';
  comb.append(lightsCanvas);
  const lights = present(lightsCanvas.getContext('2d'), '2d context');
  const edgeStrokes = document.createElement('canvas');
  const strokes = present(edgeStrokes.getContext('2d'), '2d context');

  function strokeEdges(
    points: Point[],
    edges: Edge[],
    brightness: (index: number) => number,
    width: number,
    reach: number,
  ) {
    edgeStrokes.width = lightsCanvas.width;
    edgeStrokes.height = lightsCanvas.height;
    strokes.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, reach * devicePixelRatio, reach * devicePixelRatio);
    strokes.lineWidth = width;
    strokes.lineCap = 'round';
    edges.forEach((edge, index) => {
      const from = itemAt(points, edge.from);
      const to = itemAt(points, edge.to);
      strokes.globalAlpha = brightness(index);
      strokes.beginPath();
      strokes.moveTo(from.x, from.y);
      strokes.lineTo(to.x, to.y);
      strokes.stroke();
    });
  }

  function shine(blur: number, color: string) {
    const offset = edgeStrokes.width;
    lights.save();
    lights.setTransform(1, 0, 0, 1, 0, 0);
    lights.shadowOffsetX = offset;
    lights.shadowBlur = blur * devicePixelRatio;
    lights.shadowColor = color;
    lights.drawImage(edgeStrokes, -offset, 0);
    lights.restore();
  }

  function paintLights(points: Point[], edges: Edge[], brightness: (index: number) => number) {
    const width = comb.offsetWidth;
    const height = comb.offsetHeight;
    const reach = Math.max(...EDGE_GLOWS.map((glow) => glow.width / 2 + 1.5 * glow.blur));
    const lightLevel = edges.reduce((sum, _, index) => sum + brightness(index), 0) / edges.length;
    comb.style.setProperty('--light-reach', `${reach}px`);
    lightsCanvas.width = (width + 2 * reach) * devicePixelRatio;
    lightsCanvas.height = (height + 2 * reach) * devicePixelRatio;
    lights.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, reach * devicePixelRatio, reach * devicePixelRatio);
    lights.fillStyle = `rgba(0, 0, 0, ${DARK_VEIL - (DARK_VEIL - LIT_VEIL) * lightLevel})`;
    lights.fillRect(0, 0, width, height);
    EDGE_GLOWS.forEach((glow) => {
      strokeEdges(points, edges, brightness, glow.width, reach);
      shine(glow.blur, `rgba(${LIGHT_COLOR}, ${glow.alpha})`);
    });
  }

  function paintFull() {
    const { points, links } = grid();
    paintLights(points, edgesOf(links), () => 1);
  }

  function switchTo(on: boolean) {
    cancelAnimationFrame(lightsFrame);

    if (reducedMotion.matches) {
      paintFull();
      comb.classList.toggle('lit', on);
      return;
    }

    const { points, links, at } = signal(!on);
    const edges = edgesOf(links);
    const startsAt = edges.map((edge) => Math.min(at(edge.from), at(edge.to)));
    const start = performance.now();
    function frame() {
      const elapsed = performance.now() - start;
      paintLights(points, edges, (index) => {
        const progress = Math.min(1, Math.max(0, (elapsed - itemAt(startsAt, index)) / LIGHT_FADE_MS));

        return on ? progress : 1 - progress;
      });

      if (elapsed < SIGNAL_MS + LIGHT_FADE_MS) {
        lightsFrame = requestAnimationFrame(frame);
        return;
      }

      comb.classList.toggle('lit', on);
    }

    frame();
    comb.classList.add('lit');
  }

  return { paintFull, switchTo };
}
