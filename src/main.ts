import '@/page/base.css';
import '@/page/page.css';
import '@/shared/module.css';
import '@/shared/help.css';
import '@/shared/speed.css';
import '@/shared/tabs.css';
import '@/shared/diagram.css';
import { createCacheModule } from '@/features/cache/cacheModule';
import { createLoginModule } from '@/features/login/loginModule';
import { createMaze } from '@/features/maze/mazeModule';
import { createObservabilityModule } from '@/features/observability/observabilityModule';
import { createQuoteModule } from '@/features/quotes/quoteModule';
import { createRaceModule } from '@/features/race/raceModule';
import { createSortingEngine } from '@/features/sorting/sortingModule';
import { createAccess } from '@/page/access';
import { keepHinting, unlockWhenEarned } from '@/page/bulb';
import { layoutComb } from '@/page/combLayout';
import { createHexDialog } from '@/page/hexDialog';
import { honeycomb, type Point } from '@/page/honeycomb';
import { createLens } from '@/page/lens';
import { createLights } from '@/page/lights';
import type { Module } from '@/page/module';
import { sendSignals } from '@/page/signals';
import { findIn, itemAt } from '@/shared/lookups';

const login = createLoginModule(changeSession);
const observability = createObservabilityModule();
const race = createRaceModule(openTrace);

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
const loginSlot = slots.indexOf(login);

const world = findIn<HTMLElement>(document, '.world');
const header = findIn<HTMLElement>(document, 'header');
const comb = findIn<HTMLElement>(document, '.comb');
const toggle = findIn<HTMLButtonElement>(document, '.inspect-btn');
const bulb = findIn<HTMLButtonElement>(document, '.bulb-btn');

let lit = false;
let centres: Point[] = [];

const hexes = slots.map(createHex);
comb.append(...hexes);

const access = createAccess({
  slots,
  hexes,
  login,
  onChange() {
    lens.refresh();

    if (lit) {
      setModulesActive(true);
    }
  },
  holdLens(duration) {
    lens.hold(loginSlot, duration);
  },
  signal,
});
const hexDialog = createHexDialog(
  () => lit,
  () => lens.refresh(),
);
const lens = createLens({
  slots,
  hexes,
  world,
  comb,
  toggle,
  isAvailable: access.isAvailable,
  isDialogOpen: hexDialog.isOpen,
  onStart() {
    setLit(false);
  },
  onStop: hexDialog.close,
  open: openHex,
});
const lights = createLights(comb, grid, signal);

function createHex(module: Module | null, index: number) {
  const hex = document.createElement('div');
  hex.className = 'hex';
  const inner = document.createElement('div');
  inner.className = 'hex-inner';
  hex.append(inner);
  hex.hidden = !module;

  if (!module) {
    return hex;
  }

  const status = module.element.querySelector('[role=status]');

  if (status) {
    status.id ||= `status-${index}`;
  }

  inner.append(module.element);
  hex.addEventListener('click', () => {
    if (!lens.wasDragged() && access.isAvailable(index)) {
      openHex(index);
    }
  });
  hex.addEventListener('keydown', (event) => {
    if (access.isAvailable(index) && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openHex(index);
    }
  });

  return hex;
}

function openHex(index: number) {
  if (!lens.isInspecting() && !lit) {
    return;
  }

  lens.leaveHex();
  hexDialog.open(itemAt(slots, index), itemAt(hexes, index));
}

function openTrace(runId: string) {
  observability.showTrace(runId);
  hexDialog.closeThen(() => openHex(slots.indexOf(observability)));
}

function changeSession(signedIn: boolean) {
  access.setSignedIn(signedIn);

  if (lit) {
    setModulesActive(true);
  }

  if (!hexDialog.isOpen()) {
    access.apply();
    return;
  }

  hexDialog.close();

  if (signedIn) {
    access.unlock();
    return;
  }

  access.lock();
}

function grid() {
  return honeycomb(hexes, loginSlot);
}

function signal(inward: boolean) {
  return sendSignals(comb, grid(), itemAt(centres, loginSlot), inward);
}

function layout() {
  const combLayout = layoutComb(world, header, comb, hexes);
  centres = combLayout.centres;
  lens.fit(combLayout.lensRadius, centres);

  if (lit) {
    lights.paintFull();
  }
}

function setLit(on: boolean) {
  if (on === lit) {
    return;
  }

  lit = on;
  bulb.setAttribute('aria-pressed', String(on));
  world.inert = !on && !lens.isInspecting();
  setModulesActive(on);
  lights.switchTo(on);
}

function setModulesActive(active: boolean) {
  slots.forEach((module, index) => {
    if (module) {
      module.setActive(active && access.isAvailable(index));
    }
  });
}

addEventListener('resize', layout);
bulb.addEventListener('click', () => {
  lens.setInspecting(false);
  setLit(!lit);
});

unlockWhenEarned(bulb);
keepHinting(toggle, () => !lens.isInspecting() && !lit);
keepHinting(bulb, () => !bulb.hidden && !lit);

findIn<HTMLElement>(document, '.inspect-bar').hidden = false;
access.apply();
layout();
