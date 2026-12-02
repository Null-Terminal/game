import { WorkerClient, WorkerPool } from "#lib/worker-pool";
import { createEchoWorkerUrl, type EchoRequest } from "#lib/worker-pool/tests/echo-worker";

export async function retireIdleWorker() {
  const url = createEchoWorkerUrl();
  const pool = new WorkerPool(1, { idleTimeout: 30 });

  let created = 0;
  let terminated = 0;

  class EchoWorker extends WorkerClient<EchoRequest, number> {
    readonly worker = trackedWorker(url, () => terminated++);

    constructor() {
      super();
      created++;
    }
  }

  try {
    const first = await pool.run(EchoWorker, { value: 1 });
    const second = await pool.run(EchoWorker, { value: 2 });
    const reusedBeforeTimeout = created === 1;

    await delay(80);

    const retiredAfterTimeout = terminated === 1;
    const third = await pool.run(EchoWorker, { value: 3 });

    return {
      values: [first, second, third],
      reusedBeforeTimeout,
      retiredAfterTimeout,
      created
    };

  } finally {
    pool.destroy();
    URL.revokeObjectURL(url);
  }
}

export async function keepIdleWorkerWithoutTimeout() {
  const url = createEchoWorkerUrl();
  const pool = new WorkerPool(1, { idleTimeout: null });

  let created = 0;
  let terminated = 0;

  class EchoWorker extends WorkerClient<EchoRequest, number> {
    readonly worker = trackedWorker(url, () => terminated++);

    constructor() {
      super();
      created++;
    }
  }

  try {
    const first = await pool.run(EchoWorker, { value: 1 });
    await delay(80);

    const aliveWhileIdle = terminated === 0;
    const second = await pool.run(EchoWorker, { value: 2 });

    pool.destroy();

    return { values: [first, second], aliveWhileIdle, created, terminated };

  } finally {
    pool.destroy();
    URL.revokeObjectURL(url);
  }
}

export async function keepBusyWorker() {
  const url = createEchoWorkerUrl();
  const pool = new WorkerPool(1, { idleTimeout: 30 });

  let created = 0;
  let terminated = 0;

  class EchoWorker extends WorkerClient<EchoRequest, number> {
    readonly worker = trackedWorker(url, () => terminated++);

    constructor() {
      super();
      created++;
    }
  }

  try {
    const first = pool.run(EchoWorker, { value: 1, delay: 300 });
    const second = pool.run(EchoWorker, { value: 2 });

    await delay(80);

    const aliveWhileBusy = terminated === 0;
    const values = await Promise.all([first, second]);
    const reusedForQueuedJob = created === 1;

    await delay(80);

    return { values, aliveWhileBusy, reusedForQueuedJob, retiredAfterQueue: terminated === 1 };

  } finally {
    pool.destroy();
    URL.revokeObjectURL(url);
  }
}

function trackedWorker(url: string, onTerminate: () => void) {
  const worker = new Worker(url);
  const terminate = worker.terminate.bind(worker);

  worker.terminate = () => {
    onTerminate();
    terminate();
  };

  return worker;
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
