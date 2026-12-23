import './style.css';
import { keepHinting, unlockWhenEarned } from './bulb';
import { layoutComb } from './combLayout';
import { honeycomb, type Point } from './honeycomb';
import { createLights } from './lights';
import { reducedMotion, sendSignals, SIGNAL_MS } from './signals';
import { createSortingEngine } from './sortingModule';
import { createMaze } from './mazeModule';
import { createLoginModule } from './loginModule';
import { createCacheModule } from './cacheModule';
import { createRaceModule } from './raceModule';
import { createObservabilityModule } from './observabilityModule';
import { createQuoteModule } from './quoteModule';
import { findIn, itemAt } from './lookups';

type Module = {
  element: HTMLElement;
  setActive(active: boolean): void;
};

let signedIn = false;
const login = createLoginModule((session) => {
  signedIn = session;

  if (lit) {
    setModulesActive(true);
  }

  if (!dialog.open) {
    applyAccess();
    return;
  }

  dialog.close();

  if (session) {
    revealModules(applyAccess());
    return;
  }

  lockModules();
});

const observability = createObservabilityModule();
const race = createRaceModule((runId) => {
  observability.showTrace(runId);
  dialog.addEventListener('close', () => openHex(observability, itemAt(hexes, slots.indexOf(observability))), {
    once: true,
  });
  dialog.close();
});

const slots: (Module | null)[] = [
  null,
  createMaze(),
  createSortingEngine(),
  createCacheModule(),
  login,
  race,
  null,
  createQuoteModule(),
  observability,
];

function isAvailable(index: number) {
  return slots[index] !== null && (signedIn || slots[index] === login);
}

const loginSlot = slots.indexOf(login);

const FADE_MS = 1000;
const LOCK_FADE_MS = 500;
const TOUCH_LIFT = 80;
const KEY_STEP = 24;
const TAP_SLOP = 10;
const ARROW_DIRECTIONS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const world = findIn<HTMLElement>(document, '.world');
const header = findIn<HTMLElement>(document, 'header');
const comb = findIn<HTMLElement>(document, '.comb');
const ring = findIn<HTMLElement>(document, '.lens-ring');
const toggle = findIn<HTMLButtonElement>(document, '.inspect-btn');
const toggleLabel = findIn<HTMLElement>(document, '.inspect-label');
const dialog = findIn<HTMLDialogElement>(document, '.open-hex');
const bigHex = findIn<HTMLElement>(dialog, '.hex-inner');
const bulb = findIn<HTMLButtonElement>(document, '.bulb-btn');

let statusIds = 0;
const hexes = slots.map((module, index) => {
  const hex = document.createElement('div');
  hex.className = 'hex';
  const inner = document.createElement('div');
  inner.className = 'hex-inner';
  hex.append(inner);
  hex.hidden = !module;

  if (module) {
    const status = module.element.querySelector('[role=status]');

    if (status) {
      status.id ||= `status-${statusIds++}`;
    }

    inner.append(module.element);
    hex.addEventListener('click', () => {
      if (!dragged && isAvailable(index)) {
        openHex(module, hex);
      }
    });
    hex.addEventListener('keydown', (event) => {
      if (isAvailable(index) && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        openHex(module, hex);
      }
    });
  }

  comb.append(hex);

  return hex;
});

function applyAccess() {
  const unlocked: HTMLElement[] = [];

  slots.forEach((module, index) => {
    if (!module) {
      return;
    }

    const hex = itemAt(hexes, index);
    const available = isAvailable(index);

    if (available && !hex.classList.contains('module')) {
      unlocked.push(module.element);
    }

    module.element.hidden = !available;
    hex.classList.toggle('module', available);

    if (!available) {
      hex.removeAttribute('tabindex');
      hex.removeAttribute('role');
      hex.removeAttribute('aria-label');
      hex.removeAttribute('aria-describedby');
      return;
    }

    hex.tabIndex = 0;
    hex.setAttribute('role', 'button');
    hex.setAttribute('aria-label', `Open ${module.element.getAttribute('aria-label')}`);
    const status = module.element.querySelector('[role=status]');

    if (status) {
      hex.setAttribute('aria-describedby', status.id);
    }
  });

  if (activeIndex >= 0 && !isAvailable(activeIndex)) {
    setActiveIndex(-1);
  }

  if (inspecting && !dialog.open) {
    moveLens(lens.x, lens.y);
  }

  if (lit) {
    setModulesActive(true);
  }

  return unlocked;
}

function grid() {
  return honeycomb(hexes, loginSlot);
}

function signal(inward: boolean) {
  return sendSignals(comb, grid(), itemAt(centres, loginSlot), inward);
}

let holdingLens = false;

function holdLens(duration: number) {
  holdingLens = true;
  jumpTo(loginSlot);
  setTimeout(() => {
    holdingLens = false;

    if (inspecting && !dialog.open && mouse) {
      moveLens(mouse.x, mouse.y);
    }
  }, duration);
}

function revealModules(unlocked: HTMLElement[]) {
  holdLens(SIGNAL_MS + FADE_MS);

  if (reducedMotion.matches) {
    return;
  }

  signal(false);
  unlocked.forEach((element) =>
    element.animate([{ opacity: 0, transform: 'scale(0.92)' }, {}], {
      duration: FADE_MS,
      delay: SIGNAL_MS,
      easing: 'ease-out',
      fill: 'backwards',
    }),
  );
}

function lockModules() {
  if (reducedMotion.matches) {
    applyAccess();
    return;
  }

  const locked = SIGNAL_MS + FADE_MS;
  holdLens(locked + LOCK_FADE_MS);
  signal(true);
  const fades = slots
    .filter((module): module is Module => module !== null && module !== login && !module.element.hidden)
    .map((module) =>
      module.element.animate([{}, { opacity: 0, transform: 'scale(0.92)' }], {
        duration: FADE_MS,
        delay: SIGNAL_MS,
        easing: 'ease-in',
        fill: 'forwards',
      }),
    );
  login.element.animate([{ opacity: 0 }, { opacity: 0, offset: locked / (locked + LOCK_FADE_MS) }, { opacity: 1 }], {
    duration: locked + LOCK_FADE_MS,
  });
  setTimeout(() => {
    applyAccess();
    fades.forEach((fade) => fade.cancel());
  }, locked);
}

let lensRadius = 0;
let centres: Point[] = [];

function layout() {
  ({ lensRadius, centres } = layoutComb(world, header, comb, hexes));

  if (inspecting) {
    moveLens(lens.x, lens.y);
  }

  if (lit) {
    lights.paintFull();
  }
}
addEventListener('resize', layout);

let inspecting = false;
const lens: Point = { x: 0, y: 0 };
let activeIndex = -1;

function moveLens(x: number, y: number) {
  lens.x = Math.max(0, Math.min(innerWidth, x));
  lens.y = Math.max(0, Math.min(innerHeight, y));
  const box = comb.getBoundingClientRect();
  const lensX = lens.x - box.left;
  const lensY = lens.y - box.top;
  comb.style.setProperty('--lens-x', `${lensX}px`);
  comb.style.setProperty('--lens-y', `${lensY}px`);
  ring.style.translate = `${lens.x - lensRadius}px ${lens.y - lensRadius}px`;

  if (dialog.open || !inspecting) {
    return;
  }

  const hit = slots.findIndex(
    (_, index) =>
      isAvailable(index) &&
      Math.hypot(itemAt(centres, index).x - lensX, itemAt(centres, index).y - lensY) <= lensRadius,
  );
  setActiveIndex(hit);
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

function centreOf(index: number) {
  const centre = itemAt(centres, index);
  const box = comb.getBoundingClientRect();

  return { x: box.left + centre.x, y: box.top + centre.y };
}

function jumpTo(index: number) {
  if (index < 0) {
    return;
  }

  itemAt(hexes, index).scrollIntoView({ block: 'nearest' });
  const centre = centreOf(index);
  moveLens(centre.x, centre.y);
}

let mouse: Point | null = null;

function setInspecting(on: boolean, fromMouse = false) {
  if (on === inspecting) {
    return;
  }

  if (on) {
    setLit(false);
  }

  inspecting = on;
  document.body.classList.toggle('inspecting', on);
  world.inert = !on;
  toggle.setAttribute('aria-pressed', String(on));
  toggleLabel.textContent = on ? 'stop' : 'inspect';

  if (on && fromMouse && mouse) {
    moveLens(mouse.x, mouse.y);
    return;
  }

  if (on) {
    jumpTo(slots.findIndex((_, index) => isAvailable(index)));
    return;
  }

  if (dialog.open) {
    dialog.close();
  }

  setActiveIndex(-1);
}

toggle.addEventListener('click', (event) => setInspecting(!inspecting, event.detail > 0));

let downAt = { x: 0, y: 0 };
let dragged = false;
addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse') {
    mouse = { x: event.clientX, y: event.clientY };
  }

  if (!inspecting || dialog.open || holdingLens) {
    return;
  }

  if (event.pointerType === 'mouse') {
    moveLens(event.clientX, event.clientY);
    return;
  }

  if (!event.buttons) {
    return;
  }

  if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > TAP_SLOP) {
    dragged = true;
  }

  moveLens(event.clientX, event.clientY - TOUCH_LIFT);
});
addEventListener('pointerdown', (event) => {
  downAt = { x: event.clientX, y: event.clientY };
  dragged = false;

  if (inspecting && !dialog.open && event.pointerType !== 'mouse' && !toggle.contains(event.target as Node)) {
    moveLens(event.clientX, event.clientY - TOUCH_LIFT);
  }
});
addEventListener(
  'scroll',
  () => {
    if (inspecting) {
      moveLens(lens.x, lens.y);
    }
  },
  { passive: true },
);

addEventListener('keydown', (event) => {
  if (!inspecting || dialog.open || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }

  const direction = ARROW_DIRECTIONS[event.key];

  if (direction) {
    event.preventDefault();
    moveLens(lens.x + direction.x * KEY_STEP, lens.y + direction.y * KEY_STEP);
    return;
  }

  if (event.key === 'Enter' && activeIndex >= 0) {
    event.preventDefault();
    openHex(itemAt(slots, activeIndex), itemAt(hexes, activeIndex));
    return;
  }

  if (event.key === 'Escape') {
    setInspecting(false);
    toggle.focus();
  }
});

comb.addEventListener('focusin', (event) => {
  const index = hexes.indexOf(event.target as HTMLDivElement);

  if (index >= 0) {
    const centre = centreOf(index);
    moveLens(centre.x, centre.y);
  }
});

let openFrom: { module: Module; hex: HTMLElement } | null = null;

function openHex(module: Module, hex: HTMLElement) {
  if (!inspecting && !lit) {
    return;
  }

  openFrom = { module, hex };
  setActiveIndex(-1);
  dialog.setAttribute('aria-label', module.element.getAttribute('aria-label') ?? 'Module');
  bigHex.append(module.element);
  module.element.dataset.open = '';
  dialog.showModal();
  module.setActive(true);
}

dialog.addEventListener('close', () => {
  if (!openFrom) {
    return;
  }

  const { module, hex } = openFrom;
  openFrom = null;
  module.setActive(lit);
  delete module.element.dataset.open;
  findIn(hex, '.hex-inner').append(module.element);
  hex.focus({ preventScroll: true });

  if (inspecting) {
    moveLens(lens.x, lens.y);
  }
});
findIn(dialog, '.close-hex').addEventListener('click', () => dialog.close());

let lit = false;
const lights = createLights(comb, grid, signal);

function setLit(on: boolean) {
  if (on === lit) {
    return;
  }

  lit = on;
  bulb.setAttribute('aria-pressed', String(on));
  world.inert = !on && !inspecting;
  setModulesActive(on);
  lights.switchTo(on);
}

function setModulesActive(active: boolean) {
  slots.forEach((module, index) => {
    if (module) {
      module.setActive(active && isAvailable(index));
    }
  });
}

bulb.addEventListener('click', () => {
  setInspecting(false);
  setLit(!lit);
});

unlockWhenEarned(bulb);
keepHinting(toggle, () => !inspecting && !lit);
keepHinting(bulb, () => !bulb.hidden && !lit);

findIn<HTMLElement>(document, '.inspect-bar').hidden = false;
applyAccess();
layout();
