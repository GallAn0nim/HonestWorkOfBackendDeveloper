import { api } from './api';

const API_TIMEOUT_MS = 2000;

export function createSettingsLoader<Settings>(url: string) {
  let loading: Promise<Settings> | null = null;

  return function load() {
    loading ??= api<Settings>(url, AbortSignal.timeout(API_TIMEOUT_MS)).catch((error: unknown) => {
      loading = null;
      throw error;
    });

    return loading;
  };
}

export function setting(key: string) {
  return `<span data-setting="${key}">–</span>`;
}

export function showSettings(element: Element, values: Record<string, string | number>) {
  Object.entries(values).forEach(([key, value]) =>
    element.querySelectorAll(`[data-setting="${key}"]`).forEach((place) => {
      place.textContent = String(value);
    }),
  );
}
