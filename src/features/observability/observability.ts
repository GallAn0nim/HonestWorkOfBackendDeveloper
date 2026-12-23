import { findIn } from '@/shared/lookups';

type Level = 'INFO' | 'WARN' | 'ERROR';

export type LogEntry = {
  id: number;
  timestamp: string;
  level: Level;
  module: string;
  message: string;
  traceId?: string;
  spanId?: string;
};

export const POLL_MS = 2000;
export const MAX_ROWS = 500;
export const SHORT_TRACE_LENGTH = 8;

export const icons = {
  logs: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  metrics:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4v-7H4zM10 20h4V9h-4zM16 20h4V4h-4z"/></svg>',
  trace:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 5h9M7 10h8M10 15h11M5 20h6"/></svg>',
  pause:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path class="pause-bars" d="M9 5v14M15 5v14"/><path class="play" d="M7 5l12 7-12 7z"/></svg>',
  clear:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
};

export function formatCount(value: number) {
  return value.toLocaleString('en-US');
}

export function formatMs(value?: number) {
  return value === undefined ? '–' : `${value < 10 ? value.toFixed(1) : Math.round(value)} ms`;
}

export function formatPercent(value?: number) {
  return value === undefined ? '–' : `${value.toFixed(1)} %`;
}

export function formatClock(date: Date) {
  return date.toTimeString().slice(0, 8);
}

export function formatTimestamp(date: Date) {
  return `${formatClock(date)}.${String(date.getMilliseconds()).padStart(3, '0')}`;
}

export function formatSpanMs(value?: number) {
  return value !== undefined && value < 1 ? `${value.toFixed(2)} ms` : formatMs(value);
}

export function panelTools(element: HTMLElement) {
  function find<T extends Element = Element>(selector: string) {
    return findIn<T>(element, selector);
  }

  function put(key: string, text: string) {
    find(`[data-k="${key}"]`).textContent = text;
  }

  return { find, put };
}
