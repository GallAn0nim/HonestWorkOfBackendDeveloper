import { findIn } from '@/shared/lookups';
import type { Module } from './module';

export function createHexDialog(isLit: () => boolean, onClosed: () => void) {
  const dialog = findIn<HTMLDialogElement>(document, '.open-hex');
  const bigHex = findIn<HTMLElement>(dialog, '.hex-inner');
  let openFrom: { module: Module; hex: HTMLElement } | null = null;

  function isOpen() {
    return dialog.open;
  }

  function open(module: Module, hex: HTMLElement) {
    openFrom = { module, hex };
    dialog.setAttribute('aria-label', module.element.getAttribute('aria-label') ?? 'Module');
    bigHex.append(module.element);
    module.element.dataset.open = '';
    dialog.showModal();
    module.setActive(true);
  }

  function close() {
    dialog.close();
  }

  function closeThen(next: () => void) {
    dialog.addEventListener('close', next, { once: true });
    dialog.close();
  }

  function returnModule() {
    if (!openFrom) {
      return;
    }

    const { module, hex } = openFrom;
    openFrom = null;
    module.setActive(isLit());
    delete module.element.dataset.open;
    findIn(hex, '.hex-inner').append(module.element);
    hex.focus({ preventScroll: true });
    onClosed();
  }

  dialog.addEventListener('close', returnModule);
  findIn(dialog, '.close-hex').addEventListener('click', close);

  return { close, closeThen, isOpen, open };
}
