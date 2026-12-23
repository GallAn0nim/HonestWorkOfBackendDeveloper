import { api } from '@/shared/api';
import { failureText } from '@/shared/failureText';
import { findIn } from '@/shared/lookups';
import { wait } from '@/shared/wait';
import { createRaceDiagram, type Mode, type RaceState } from './raceDiagram';
import { COMICS, CUSTOMERS, raceMarkup } from './raceMarkup';
import './race.css';

type QueuedRace = {
  runId: string;
  queued: number;
};

type RaceResult = {
  success: number;
  rejected: number;
  orders: number;
  stockLeft: number;
  durationMs: number;
  purchases: boolean[];
};

const API_TIMEOUT_MS = 7000;
const LOOP_MS = 2000;
const RESULT_MS = 1500;

const CONSISTENT_DETAIL: Record<Mode, string> = {
  unsafe: 'Every customer read the stock before anyone wrote it.',
  atomic: 'PostgreSQL allowed one purchase.',
  queue: 'Single consumer processed all requests sequentially.',
};

export function createRaceModule(onTrace: (runId: string) => void) {
  const element = document.createElement('section');
  element.className = 'mod mod-race';
  element.setAttribute('aria-label', 'Limited Edition Comics');
  element.innerHTML = raceMarkup;

  function find<T extends Element = Element>(selector: string) {
    return findIn<T>(element, selector);
  }

  const diagram = createRaceDiagram(find<SVGSVGElement>('.race-flow'));
  const modeButtons = [...element.querySelectorAll<HTMLButtonElement>('[data-mode]')];
  const raceButton = find<HTMLButtonElement>('[data-a=race]');
  const traceButton = find<HTMLButtonElement>('[data-a=trace]');
  const status = find('.status');
  const statusShort = find('.status-short');

  let mode: Mode = 'unsafe';
  let run = 0;
  let loop = 0;
  let loops = 0;
  let tracedRun: string | null = null;

  function isOpen() {
    return 'open' in element.dataset;
  }

  function put(key: string, text: string) {
    find(`[data-k="${key}"]`).textContent = text;
  }

  function setStatus(text: string, short: string, detail: string, failed: boolean) {
    status.textContent = text;
    statusShort.textContent = short;
    find('.detail').textContent = detail;

    if (failed) {
      element.dataset.result = 'failed';
      return;
    }

    delete element.dataset.result;
  }

  function setState(state: RaceState) {
    diagram.showState(state);
    raceButton.disabled = state === 'racing' || state === 'queued';
  }

  function clear() {
    run++;
    setState('idle');
    diagram.clear();
    ['success', 'rejected', 'orders'].forEach((key) => put(key, '–'));
    put('stock', String(COMICS));
    find('.race-chip').textContent = '';
    setStatus('READY', 'READY', `${CUSTOMERS} requests will hit the API at once.`, false);
  }

  function selectMode(next: Mode) {
    mode = next;
    traceButton.hidden = next !== 'queue' || !tracedRun;
    diagram.showMode(next);
    modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === next)));
    clear();
  }

  function showResult(result: RaceResult) {
    const consistent = result.success === result.orders && result.orders + result.stockLeft === COMICS;
    setState(consistent ? 'consistent' : 'oversold');
    diagram.showPurchases(result.purchases);
    put('success', String(result.success));
    put('rejected', String(result.rejected));
    put('orders', String(result.orders));
    put('stock', String(result.stockLeft));
    diagram.showComics(result.orders);
    find('.race-chip').textContent = `${result.durationMs.toFixed(1)} ms`;

    if (consistent) {
      setStatus('CONSISTENT', 'CONSISTENT', CONSISTENT_DETAIL[mode], false);
      return;
    }

    setStatus(
      `OVERSOLD: ${result.orders} ORDERS FOR ${COMICS} COMIC`,
      'OVERSOLD',
      'Race condition reproduced. Inventory is inconsistent.',
      true,
    );
  }

  async function playQueue(isCurrent: () => boolean, signal: AbortSignal) {
    const [{ runId, queued }] = await Promise.all([
      api<QueuedRace>('/api/race/queue', signal, {}),
      diagram.sendEveryone('queue', isCurrent),
    ]);
    tracedRun = runId;
    traceButton.hidden = false;

    if (isCurrent()) {
      diagram.showChannel(queued);
      setState('queued');
      setStatus(`QUEUED ${queued} ORDERS`, 'QUEUED', 'POST /api/race/queue/{id}/process starts one worker.', false);
    }

    const [result] = await Promise.all([
      api<RaceResult>(`/api/race/queue/${runId}/process`, signal, {}),
      diagram.flash('.stage-queue .box', isCurrent),
    ]);

    if (isCurrent()) {
      diagram.takeFirstFromChannel(queued);
    }

    await diagram.send('.stage-queue .to-worker', isCurrent);
    await diagram.flash('.stage-queue .worker', isCurrent);

    return result;
  }

  async function playDirect(direct: Mode, isCurrent: () => boolean, signal: AbortSignal) {
    const [result] = await Promise.all([
      api<RaceResult>(`/api/race/${direct}`, signal, {}),
      diagram.sendEveryone(direct, isCurrent),
    ]);
    await diagram.flash(`.stage-${direct} .box`, isCurrent);

    return result;
  }

  async function play(isCurrent: () => boolean, signal: AbortSignal) {
    const played = mode;
    const result =
      played === 'queue' ? await playQueue(isCurrent, signal) : await playDirect(played, isCurrent, signal);
    await diagram.send(`.stage-${played} .out`, isCurrent);
    await diagram.flash('.cover', isCurrent);

    return result;
  }

  async function race() {
    clear();
    const current = run;

    function isCurrent() {
      return current === run;
    }

    setState('racing');
    setStatus('RACING…', 'RACING', `${CUSTOMERS} customers want ${COMICS} comic.`, false);

    try {
      const result = await play(isCurrent, AbortSignal.timeout(API_TIMEOUT_MS));

      if (isCurrent()) {
        showResult(result);
      }
    } catch (error) {
      if (isCurrent()) {
        setState('idle');
        setStatus(failureText(error), '✕ FAILED', '', true);
      }
    }
  }

  async function loopRaces(id: number) {
    while (id === loop) {
      const startedAt = performance.now();
      await race();
      await wait(RESULT_MS);

      if (id !== loop) {
        return;
      }

      clear();
      await wait(LOOP_MS - (performance.now() - startedAt));
    }
  }

  modeButtons.forEach((button) => button.addEventListener('click', () => selectMode(button.dataset.mode as Mode)));
  raceButton.addEventListener('click', race);
  find('[data-a=reset]').addEventListener('click', clear);
  traceButton.addEventListener('click', () => {
    if (tracedRun) {
      onTrace(tracedRun);
    }
  });

  selectMode(mode);

  return {
    element,
    setActive(active: boolean) {
      if (active && !isOpen() && !loop) {
        loop = ++loops;
        loopRaces(loop);
      }

      if (!active && loop) {
        loop = 0;
        clear();
      }
    },
  };
}
