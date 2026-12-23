import { formatMs } from './observability';

export type TraceStatus = 'SUCCESS' | 'REJECTED' | 'PROCESSING' | 'QUEUED' | 'FAILED';
type StageState = 'idle' | 'active' | 'done' | 'failed';

export type TraceSpan = {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  linkedSpanId?: string;
  name: string;
  source: string;
  customer?: number;
  start: string;
  durationMs?: number;
  queueWaitMs?: number;
  outcome?: string;
  failed: boolean;
};

export type Journey = {
  customer: number;
  request?: TraceSpan;
  enqueue?: TraceSpan;
  processRequest?: TraceSpan;
  worker?: TraceSpan;
  database: TraceSpan[];
};

export type Bar = {
  label: string;
  source: string;
  depth: number;
  start: number;
  durationMs?: number;
  kind: 'span' | 'wait' | 'outcome';
  failed?: boolean;
  tone?: string;
};

export const ENQUEUE_SPAN = 'queue.enqueue';
export const WORKER_SPAN = 'worker.process';
const PURCHASED = 'purchased';

export function epochMs(iso: string) {
  const fraction = iso.match(/\.(\d+)/)?.[1] ?? '0';

  return Date.parse(iso.replace(/\.\d+/, '')) + Number(`0.${fraction}`) * 1000;
}

export function journeyOf(spans: TraceSpan[], customer: number): Journey {
  const enqueue = spans.find((span) => span.name === ENQUEUE_SPAN && span.customer === customer);
  const worker = spans.find((span) => span.name === WORKER_SPAN && span.customer === customer);

  return {
    customer,
    request: spans.find((span) => span.spanId === enqueue?.parentSpanId),
    enqueue,
    processRequest: spans.find((span) => span.spanId === worker?.linkedSpanId),
    worker,
    database: worker ? spans.filter((span) => span.parentSpanId === worker.spanId) : [],
  };
}

export function statusOf({ worker }: Journey): TraceStatus {
  if (!worker) {
    return 'QUEUED';
  }

  if (worker.failed) {
    return 'FAILED';
  }

  if (worker.durationMs === undefined) {
    return 'PROCESSING';
  }

  return worker.outcome === PURCHASED ? 'SUCCESS' : 'REJECTED';
}

export function barsOf({ customer, request, enqueue, processRequest, worker, database }: Journey): Bar[] {
  function spanBar(span: TraceSpan, label: string, depth: number): Bar {
    return {
      label,
      source: span.source,
      depth,
      start: epochMs(span.start),
      durationMs: span.durationMs,
      kind: 'span',
      failed: span.failed,
    };
  }

  const bars: Bar[] = [];

  if (request) {
    bars.push(spanBar(request, request.name, 0));
  }

  if (enqueue) {
    bars.push(spanBar(enqueue, `enqueue #${customer}`, 1));
  }

  if (worker?.queueWaitMs !== undefined) {
    bars.push({
      label: 'queue wait',
      source: 'QUEUE',
      depth: 1,
      start: epochMs(worker.start) - worker.queueWaitMs,
      durationMs: worker.queueWaitMs,
      kind: 'wait',
    });
  }

  if (processRequest) {
    bars.push(spanBar(processRequest, `${processRequest.name} · link`, 0));
  }

  if (worker) {
    bars.push(spanBar(worker, `dequeue + process #${customer}`, 1));
  }

  bars.push(...database.map((span) => spanBar(span, span.name, 2)));

  if (worker?.durationMs !== undefined && worker.outcome) {
    bars.push({
      label: `outcome: ${worker.outcome.replaceAll('_', ' ')}`,
      source: 'WORKER',
      depth: 2,
      start: epochMs(worker.start) + worker.durationMs,
      kind: 'outcome',
      tone: worker.outcome === PURCHASED ? 'ok' : 'warn',
    });
  }

  return bars;
}

type Stage = {
  state: StageState;
  caption: string;
};

const IDLE_STAGE: Stage = { state: 'idle', caption: '–' };
const FAILED_STAGE: Stage = { state: 'failed', caption: 'error' };

function requestStage({ request }: Journey): Stage {
  if (request?.durationMs === undefined) {
    return { state: 'active', caption: 'handling' };
  }

  return { state: 'done', caption: `accepted · ${formatMs(request.durationMs)}` };
}

function queueStage({ enqueue, worker }: Journey): Stage {
  if (worker) {
    return { state: 'done', caption: `waited ${formatMs(worker.queueWaitMs)}` };
  }

  if (enqueue) {
    return { state: 'active', caption: 'waiting' };
  }

  return IDLE_STAGE;
}

function workerStage({ worker }: Journey): Stage {
  if (!worker) {
    return IDLE_STAGE;
  }

  if (worker.failed) {
    return FAILED_STAGE;
  }

  if (worker.durationMs === undefined) {
    return { state: 'active', caption: 'processing' };
  }

  return { state: 'done', caption: `sequential · ${formatMs(worker.durationMs)}` };
}

function databaseStage({ database }: Journey): Stage {
  if (database.length === 0) {
    return IDLE_STAGE;
  }

  if (database.some((span) => span.failed)) {
    return FAILED_STAGE;
  }

  if (database.some((span) => span.durationMs === undefined)) {
    return { state: 'active', caption: 'querying' };
  }

  const databaseMs = database.reduce((sum, span) => sum + (span.durationMs ?? 0), 0);
  const work = database.length === 1 ? 'stock check' : 'stock check + order';

  return { state: 'done', caption: `${work} · ${formatMs(databaseMs)}` };
}

export function stagesOf(journey: Journey): Stage[] {
  return [requestStage(journey), queueStage(journey), workerStage(journey), databaseStage(journey)];
}
