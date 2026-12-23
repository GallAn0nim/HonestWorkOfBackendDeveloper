import { itemAt } from '@/shared/lookups';
import type { Module } from './module';
import { reducedMotion, SIGNAL_MS } from './signals';

type AccessOptions = {
  slots: (Module | null)[];
  hexes: HTMLElement[];
  login: Module;
  onChange(): void;
  holdLens(duration: number): void;
  signal(inward: boolean): void;
};

const FADE_MS = 1000;
const LOCK_FADE_MS = 500;

export function createAccess({ slots, hexes, login, onChange, holdLens, signal }: AccessOptions) {
  let signedIn = false;

  function setSignedIn(session: boolean) {
    signedIn = session;
  }

  function isAvailable(index: number) {
    return slots[index] !== null && (signedIn || slots[index] === login);
  }

  function apply() {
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

    onChange();

    return unlocked;
  }

  function unlock() {
    const unlocked = apply();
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

  function lock() {
    if (reducedMotion.matches) {
      apply();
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
      apply();
      fades.forEach((fade) => fade.cancel());
    }, locked);
  }

  return { apply, isAvailable, lock, setSignedIn, unlock };
}
