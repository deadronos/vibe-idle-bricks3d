import { simulateStep } from './kernel';
import type { SimInput } from './kernel';

self.onmessage = (event: MessageEvent<SimInput>) => {
  try {
    self.postMessage({ ok: true, value: simulateStep(event.data) });
  } catch (error) {
    self.postMessage({
      ok: false,
      error: {
        name: error instanceof Error ? error.name : 'Error',
        message: error instanceof Error ? error.message : String(error),
      },
    });
  }
};
