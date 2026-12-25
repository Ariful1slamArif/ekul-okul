/** Thinks about hints away from the main thread, so the game never stutters. */
import { think } from './core/hint.ts';
import type { HintAsk, HintReply } from './core/hint.ts';

self.onmessage = (e: MessageEvent<HintAsk>) => {
  const reply: HintReply = think(e.data);
  (self as unknown as Worker).postMessage(reply);
};
