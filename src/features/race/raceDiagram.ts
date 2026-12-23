import { findIn, itemAt } from '@/shared/lookups';
import { addDot, moveDot, PULSE } from '@/shared/movingDot';
import { customerDots, customerLanes, seatCustomers } from './raceCustomers';
import { CHANNEL_SLOTS } from './raceMarkup';
import { wait } from './wait';

export type Mode = 'unsafe' | 'atomic' | 'queue';
export type RaceSettings = {
  customers: number;
  comics: number;
};

export type RaceState = 'idle' | 'racing' | 'queued' | 'consistent' | 'oversold';

const MODES: Mode[] = ['unsafe', 'atomic', 'queue'];
const HOP_MS = 350;
const FLASH_MS = 300;

export function createRaceDiagram(diagram: SVGSVGElement) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const channelSlots = [...diagram.querySelectorAll<SVGRectElement>('.slot')];
  const dots = findIn<SVGGElement>(diagram, '.particles');
  let clients: SVGCircleElement[] = [];
  let settings: RaceSettings = { customers: 0, comics: 0 };

  function setUp(raceSettings: RaceSettings) {
    settings = raceSettings;
    const seating = seatCustomers(settings.customers);
    findIn(diagram, '.clients').innerHTML = customerDots(seating);
    clients = [...diagram.querySelectorAll<SVGCircleElement>('.client')];
    MODES.forEach((mode) => {
      findIn(diagram, `.stage-${mode} .lanes`).innerHTML = customerLanes(mode, seating);
    });
    diagram.setAttribute(
      'aria-label',
      `${settings.customers} customers race for ${settings.comics} limited edition comic`,
    );
  }

  function showMode(mode: Mode) {
    diagram.dataset.mode = mode;
  }

  function showState(state: RaceState) {
    diagram.dataset.state = state;
  }

  function showComics(count: number) {
    findIn(diagram, '.comic-count').textContent = String(count);
  }

  function showChannel(queued: number) {
    channelSlots.forEach((slot, index) =>
      slot.classList.toggle('filled', index < Math.ceil((queued * CHANNEL_SLOTS) / settings.customers)),
    );
    findIn(diagram, '.channel-label').textContent = queued ? `CHANNEL (${queued})` : 'CHANNEL';
  }

  function takeFirstFromChannel(queued: number) {
    showChannel(queued - 1);
    itemAt(channelSlots, 0).classList.remove('filled');
  }

  function showPurchases(purchases: boolean[]) {
    purchases.forEach((bought, index) =>
      itemAt(clients, index).setAttribute('class', `client ${bought ? 'won' : 'lost'}`),
    );
  }

  function clear() {
    dots.replaceChildren();
    clients.forEach((client) => client.setAttribute('class', 'client'));
    showChannel(0);
    showComics(settings.comics);
  }

  async function travel(line: SVGPathElement, isCurrent: () => boolean) {
    if (reducedMotion.matches || !isCurrent()) {
      return;
    }

    const dot = addDot(dots, line);
    await moveDot({ dot, line, durationMs: HOP_MS, isCurrent });
    dot.remove();
  }

  async function sendEveryone(mode: Mode, isCurrent: () => boolean) {
    clients.forEach((client) => client.classList.add('sent'));
    const routes = [...diagram.querySelectorAll<SVGPathElement>(`.stage-${mode} .route`)];
    await Promise.all(routes.map((route) => travel(route, isCurrent)));
  }

  function send(line: string, isCurrent: () => boolean) {
    return travel(findIn<SVGPathElement>(diagram, line), isCurrent);
  }

  async function flash(part: string, isCurrent: () => boolean) {
    if (!isCurrent()) {
      return;
    }

    if (!reducedMotion.matches) {
      findIn(diagram, part).animate(PULSE, { duration: FLASH_MS });
    }

    await wait(FLASH_MS);
  }

  return {
    clear,
    flash,
    send,
    sendEveryone,
    setUp,
    showChannel,
    showComics,
    showMode,
    showPurchases,
    showState,
    takeFirstFromChannel,
  };
}
