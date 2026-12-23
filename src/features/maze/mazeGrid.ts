import { findIn } from '@/shared/lookups';
import type { Maze } from './maze';

export function createMazeGrid(grid: HTMLElement) {
  const drawing = findIn(grid, 'svg');
  const walls = findIn(drawing, 'path');
  let cells: HTMLElement[] = [];

  function fit({ width, height }: Maze) {
    drawing.setAttribute('viewBox', `0 0 ${width} ${height}`);
    grid.style.setProperty('--columns', String(width));
    grid.style.aspectRatio = `${width} / ${height}`;

    if (cells.length !== width * height) {
      cells.forEach((cell) => cell.remove());
      cells = Array.from({ length: width * height }, () => document.createElement('span'));
      grid.prepend(...cells);
    }
  }

  function drawWalls(path: string) {
    walls.setAttribute('d', path);
  }

  function eachCell(paint: (cell: HTMLElement, index: number) => void) {
    cells.forEach(paint);
  }

  return { drawWalls, eachCell, fit };
}
