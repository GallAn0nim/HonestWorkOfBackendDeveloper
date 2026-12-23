import { LIGHT_COLOR } from './lights';

const BULB_CLICKS = 50;
const BULB_VISIBLE_MS = 5 * 60_000;
const BULB_TICK_MS = 1000;
const HINT_MIN_MS = 3000;
const HINT_MAX_MS = 6000;
const HINT_GLOW_MS = 1400;

export function unlockWhenEarned(bulb: HTMLButtonElement) {
  const bulbLock = new AbortController();
  let clicks = 0;
  let visibleMs = 0;

  function unlockBulb() {
    bulb.hidden = false;
    clearInterval(visibleTimer);
    bulbLock.abort();
  }

  const visibleTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') {
      return;
    }

    visibleMs += BULB_TICK_MS;

    if (visibleMs >= BULB_VISIBLE_MS) {
      unlockBulb();
    }
  }, BULB_TICK_MS);

  addEventListener(
    'click',
    () => {
      clicks += 1;

      if (clicks >= BULB_CLICKS) {
        unlockBulb();
      }
    },
    { capture: true, signal: bulbLock.signal },
  );

  addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey && event.altKey && event.shiftKey && event.code === 'KeyO') {
        unlockBulb();
      }
    },
    { signal: bulbLock.signal },
  );
}

export function keepHinting(button: HTMLButtonElement, idle: () => boolean) {
  setTimeout(
    () => {
      if (idle()) {
        button.animate(
          [
            {
              offset: 0.5,
              color: `rgb(${LIGHT_COLOR})`,
              borderColor: `rgba(${LIGHT_COLOR}, 0.6)`,
              boxShadow: `0 0 12px rgba(${LIGHT_COLOR}, 0.35)`,
            },
          ],
          { duration: HINT_GLOW_MS, easing: 'ease-in-out' },
        );
      }

      keepHinting(button, idle);
    },
    HINT_MIN_MS + Math.random() * (HINT_MAX_MS - HINT_MIN_MS),
  );
}
