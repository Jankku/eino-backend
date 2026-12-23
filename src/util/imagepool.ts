import { MessageChannel, type MessagePort, Worker } from 'node:worker_threads';
import type { ShareImageInput } from './shareimage.ts';
import { isCompiled } from './compiled.ts';
import { ErrorWithStatus } from './errorhandler.ts';
import type { ImageJob, ImageResult } from './imageworker.ts';

// The pool itself failed, rather than the image it was given.
export class ImagePoolError extends Error {}

const workerFailed = (error: unknown) =>
  new ImagePoolError(`Image worker failed: ${String(error)}`, { cause: error });

type RenderTask = {
  job: ImageJob;
  promise: Promise<Buffer>;
  resolve: (image: Buffer) => void;
  reject: (error: unknown) => void;
};

const queue: RenderTask[] = [];
let active: RenderTask | undefined;
let worker: Worker | undefined;
let port: MessagePort | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let closing = false;

const rejectPending = (error: unknown) => {
  active?.reject(error);
  active = undefined;
  for (const task of queue.splice(0)) task.reject(error);
};

const releaseWorker = () => {
  clearTimeout(idleTimer);
  const current = worker;
  worker = undefined;
  port?.close();
  port = undefined;
  return current?.terminate();
};

const startWorker = () => {
  const { port1, port2 } = new MessageChannel();
  let current: Worker;
  try {
    // The worker is a separate entry point of a compiled executable.
    const workerPath = isCompiled
      ? './util/imageworker.ts'
      : new URL('imageworker.ts', import.meta.url);
    current = new Worker(workerPath, {
      workerData: { port: port2 },
      transferList: [port2],
    });
  } catch (error) {
    port1.close();
    port2.close();
    throw error;
  }
  worker = current;
  port = port1;
  // Render results use a dedicated port, separate from the runtime's own messages.
  port1.on('message', (result: ImageResult) => {
    if (worker !== current || !active) return;
    const task = active;
    active = undefined;
    if ('error' in result) task.reject(result.error);
    else task.resolve(Buffer.from(result.image));
    runNext();
  });
  current.once('error', (error) => {
    if (worker !== current) return;
    rejectPending(workerFailed(error));
    void releaseWorker();
  });
  current.once('exit', (code) => {
    if (worker !== current) return;
    rejectPending(new ImagePoolError(`Image worker exited unexpectedly (${code})`));
    void releaseWorker();
  });
};

const runNext = () => {
  clearTimeout(idleTimer);
  active = queue.shift();
  if (!active) {
    worker?.unref();
    port?.unref();
    idleTimer = setTimeout(() => void releaseWorker(), 60_000);
    idleTimer.unref();
    return;
  }
  try {
    if (!worker) startWorker();
    worker!.ref();
    port!.ref();
    port!.postMessage(active.job);
  } catch (error) {
    rejectPending(workerFailed(error));
    void releaseWorker();
  }
};

const enqueue = (job: ImageJob): Promise<Buffer> => {
  if (closing) return Promise.reject(new ImagePoolError('Image worker is closed'));
  if (queue.length >= 8) {
    return Promise.reject(
      new ErrorWithStatus(503, 'image_error', 'Image processing is busy; try again later'),
    );
  }
  const { promise, resolve, reject } = Promise.withResolvers<Buffer>();
  queue.push({ job, promise, resolve, reject });
  if (!active) runNext();
  return promise;
};

export const renderShareImage = (input: ShareImageInput) => enqueue({ type: 'share', input });

export const renderProfilePicture = (image: Uint8Array) =>
  enqueue({ type: 'profilePicture', image });

export const closeImagePool = async (): Promise<void> => {
  closing = true;
  // The pool closes after the HTTP server, so queued jobs belong to disconnected
  // requests. Rejecting them stops their handlers before they write shares.
  const error = new ImagePoolError('Image worker is closed');
  for (const task of queue.splice(0)) task.reject(error);
  // Let native canvas calls finish before terminating their worker.
  await active?.promise.catch(() => {});
  await releaseWorker();
};
