import { findIn, itemAt } from '@/shared/lookups';
import type { Point } from './honeycomb';
import type { Module } from './module';

type LensOptions = {
  slots: (Module | null)[];
  hexes: HTMLElement[];
  world: HTMLElement;
  comb: HTMLElement;
  toggle: HTMLButtonElement;
  isAvailable(index: number): boolean;
  isDialogOpen(): boolean;
  onStart(): void;
  onStop(): void;
  open(index: number): void;
};

const TOUCH_LIFT = 80;
const KEY_STEP = 24;
const TAP_SLOP = 10;

const ARROW_DIRECTIONS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export function createLens({
  slots,
  hexes,
  world,
  comb,
  toggle,
  isAvailable,
  isDialogOpen,
  onStart,
  onStop,
  open,
}: LensOptions) {
  const ring = findIn<HTMLElement>(document, '.lens-ring');
  const toggleLabel = findIn<HTMLElement>(document, '.inspect-label');
  const position: Point = { x: 0, y: 0 };

  let radius = 0;
  let centres: Point[] = [];
  let inspecting = false;
  let activeIndex = -1;
  let held = false;
  let mouse: Point | null = null;
  let downAt: Point = { x: 0, y: 0 };
  let dragged = false;

  function isInspecting() {
    return inspecting;
  }

  function wasDragged() {
    return dragged;
  }

  function setActiveIndex(index: number) {
    if (index === activeIndex) {
      return;
    }

    if (activeIndex >= 0) {
      itemAt(slots, activeIndex).setActive(false);
      itemAt(hexes, activeIndex).classList.remove('active');
    }

    activeIndex = index;

    if (index >= 0) {
      itemAt(slots, index).setActive(true);
      itemAt(hexes, index).classList.add('active');
    }
  }

  function leaveHex() {
    setActiveIndex(-1);
  }

  function move(x: number, y: number) {
    position.x = Math.max(0, Math.min(innerWidth, x));
    position.y = Math.max(0, Math.min(innerHeight, y));
    const box = comb.getBoundingClientRect();
    const lensX = position.x - box.left;
    const lensY = position.y - box.top;
    comb.style.setProperty('--lens-x', `${lensX}px`);
    comb.style.setProperty('--lens-y', `${lensY}px`);
    ring.style.translate = `${position.x - radius}px ${position.y - radius}px`;

    if (isDialogOpen() || !inspecting) {
      return;
    }

    const hit = slots.findIndex(
      (_, index) =>
        isAvailable(index) && Math.hypot(itemAt(centres, index).x - lensX, itemAt(centres, index).y - lensY) <= radius,
    );
    setActiveIndex(hit);
  }

  function refresh() {
    if (activeIndex >= 0 && !isAvailable(activeIndex)) {
      leaveHex();
    }

    if (inspecting) {
      move(position.x, position.y);
    }
  }

  function fit(lensRadius: number, hexCentres: Point[]) {
    radius = lensRadius;
    centres = hexCentres;
    refresh();
  }

  function moveToCentre(index: number) {
    const centre = itemAt(centres, index);
    const box = comb.getBoundingClientRect();
    move(box.left + centre.x, box.top + centre.y);
  }

  function jumpTo(index: number) {
    if (index < 0) {
      return;
    }

    itemAt(hexes, index).scrollIntoView({ block: 'nearest' });
    moveToCentre(index);
  }

  function hold(index: number, duration: number) {
    held = true;
    jumpTo(index);
    setTimeout(() => {
      held = false;

      if (inspecting && !isDialogOpen() && mouse) {
        move(mouse.x, mouse.y);
      }
    }, duration);
  }

  function setInspecting(on: boolean, fromMouse = false) {
    if (on === inspecting) {
      return;
    }

    if (on) {
      onStart();
    }

    inspecting = on;
    document.body.classList.toggle('inspecting', on);
    world.inert = !on;
    toggle.setAttribute('aria-pressed', String(on));
    toggleLabel.textContent = on ? 'stop' : 'inspect';

    if (on && fromMouse && mouse) {
      move(mouse.x, mouse.y);
      return;
    }

    if (on) {
      jumpTo(slots.findIndex((_, index) => isAvailable(index)));
      return;
    }

    onStop();
    leaveHex();
  }

  function followPointer(event: PointerEvent) {
    if (event.pointerType === 'mouse') {
      mouse = { x: event.clientX, y: event.clientY };
    }

    if (!inspecting || isDialogOpen() || held) {
      return;
    }

    if (event.pointerType === 'mouse') {
      move(event.clientX, event.clientY);
      return;
    }

    if (!event.buttons) {
      return;
    }

    if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > TAP_SLOP) {
      dragged = true;
    }

    move(event.clientX, event.clientY - TOUCH_LIFT);
  }

  function startPointer(event: PointerEvent) {
    downAt = { x: event.clientX, y: event.clientY };
    dragged = false;

    if (inspecting && !isDialogOpen() && event.pointerType !== 'mouse' && !toggle.contains(event.target as Node)) {
      move(event.clientX, event.clientY - TOUCH_LIFT);
    }
  }

  function followKey(event: KeyboardEvent) {
    if (!inspecting || isDialogOpen() || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    const direction = ARROW_DIRECTIONS[event.key];

    if (direction) {
      event.preventDefault();
      move(position.x + direction.x * KEY_STEP, position.y + direction.y * KEY_STEP);
      return;
    }

    if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      open(activeIndex);
      return;
    }

    if (event.key === 'Escape') {
      setInspecting(false);
      toggle.focus();
    }
  }

  function followFocus(event: FocusEvent) {
    const index = hexes.indexOf(event.target as HTMLElement);

    if (index >= 0) {
      moveToCentre(index);
    }
  }

  toggle.addEventListener('click', (event) => setInspecting(!inspecting, event.detail > 0));
  comb.addEventListener('focusin', followFocus);
  addEventListener('pointermove', followPointer);
  addEventListener('pointerdown', startPointer);
  addEventListener('scroll', refresh, { passive: true });
  addEventListener('keydown', followKey);

  return { fit, hold, isInspecting, leaveHex, refresh, setInspecting, wasDragged };
}
