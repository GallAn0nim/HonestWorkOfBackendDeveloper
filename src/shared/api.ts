export class ApiError extends Error {
  readonly status: number;
  readonly detail?: string;

  constructor(status: number, body: { errors?: Record<string, string[]>; detail?: string } | null) {
    super(`API ${status}`);
    this.status = status;
    this.detail = Object.values(body?.errors ?? {})[0]?.[0] ?? body?.detail;
  }
}

export class UnreachableError extends Error {}

export async function api<T>(path: string, signal: AbortSignal, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  }).catch((error: unknown) => {
    throw new UnreachableError('API unreachable', { cause: error });
  });

  if (!response.ok) {
    throw new ApiError(response.status, await response.json().catch(() => null));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}
