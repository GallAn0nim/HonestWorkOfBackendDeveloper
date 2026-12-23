import type { Point } from './honeycomb';

const COLUMNS = 3;
const HEX_HEIGHT_PER_WIDTH = 200 / 174;
const PHONE_GUTTER = 16;
const LENS_RADIUS_PER_HEX_HEIGHT = 0.75;
const desktop = matchMedia('(min-width: 1080px)');

interface CombLayout {
  lensRadius: number;
  centres: Point[];
}

export function layoutComb(
  world: HTMLElement,
  header: HTMLElement,
  comb: HTMLElement,
  hexes: HTMLElement[],
): CombLayout {
  const rows = hexes.length / COLUMNS;
  const gap = desktop.matches ? 7 : 6;
  const margins = getComputedStyle(world);
  const widthLeft = desktop.matches
    ? innerWidth - header.offsetWidth - parseFloat(margins.marginRight)
    : innerWidth - PHONE_GUTTER;
  const heightLeft = desktop.matches ? innerHeight - world.offsetTop - parseFloat(margins.marginBottom) : Infinity;
  const widestHex = desktop.matches ? 392 : 156;
  const widthFit = (widthLeft - (COLUMNS - 1) * gap) / COLUMNS;
  const heightFit = (heightLeft - (rows - 1) * gap) / (0.75 * (rows - 1) + 1) / HEX_HEIGHT_PER_WIDTH;
  const hexWidth = Math.min(widestHex, widthFit, heightFit);
  const hexHeight = hexWidth * HEX_HEIGHT_PER_WIDTH;
  const lensRadius = LENS_RADIUS_PER_HEX_HEIGHT * hexHeight;
  comb.dataset.mode = desktop.matches ? 'desktop' : 'phone';
  comb.style.setProperty('--hw', `${hexWidth}px`);
  comb.style.setProperty('--hh', `${hexHeight}px`);
  document.documentElement.style.setProperty('--lens-r', `${lensRadius}px`);
  comb.style.width = `${(COLUMNS - 1) * (hexWidth + gap) + hexWidth}px`;
  comb.style.height = `${(rows - 1) * (0.75 * hexHeight + gap) + hexHeight}px`;
  const centres = hexes.map((hex, index) => {
    const row = Math.floor(index / COLUMNS);
    const column = index % COLUMNS;
    const x = (column + (row % 2) / 2 - 0.5) * (hexWidth + gap);
    const y = row * (0.75 * hexHeight + gap);
    hex.style.left = `${x}px`;
    hex.style.top = `${y}px`;

    return { x: x + hexWidth / 2, y: y + hexHeight / 2 };
  });

  return { lensRadius, centres };
}
