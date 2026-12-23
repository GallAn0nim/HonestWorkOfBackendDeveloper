import { findIn, itemAt } from './lookups';

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
const NORMAL_SPEED = SPEEDS.indexOf(1);

export const speedControl = `
  <div class="speed open-only" role="group" aria-label="Animation speed">
    <button type="button" class="round" data-speed="-1" aria-label="Slower">−</button>
    <output class="speed-value">1×</output>
    <button type="button" class="round" data-speed="1" aria-label="Faster">+</button>
  </div>`;

export function createSpeed(control: HTMLElement, onChange: () => void) {
  const value = findIn(control, 'output');
  const buttons = control.querySelectorAll<HTMLButtonElement>('[data-speed]');
  let index = NORMAL_SPEED;

  function show() {
    value.textContent = `${SPEEDS[index]}×`;
    buttons.forEach((button) => {
      const next = index + Number(button.dataset.speed);
      button.disabled = next < 0 || next >= SPEEDS.length;
    });
  }

  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      index += Number(button.dataset.speed);
      show();
      onChange();
    });
  });
  show();

  return { interval: (baseMs: number) => baseMs / itemAt(SPEEDS, index) };
}
