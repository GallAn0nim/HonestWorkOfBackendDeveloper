import { ApiError, UnreachableError } from './api';

export const UNREACHABLE = '✕ API UNREACHABLE';
const GATEWAY_STATUSES = [502, 503, 504];

export function failureText(error: unknown) {
  if (error instanceof UnreachableError || error instanceof DOMException) {
    return UNREACHABLE;
  }

  if (!(error instanceof ApiError)) {
    return '✕ ERROR';
  }

  if (GATEWAY_STATUSES.includes(error.status)) {
    return UNREACHABLE;
  }

  if (error.status === 401) {
    return '✕ SIGNED OUT: SIGN IN AGAIN';
  }

  if (error.status === 429) {
    return error.detail ?? '✕ TOO MANY REQUESTS: WAIT A MINUTE';
  }

  return error.detail ?? `✕ API ERROR ${error.status}`;
}
