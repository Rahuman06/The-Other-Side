import { describe, it, expect, vi } from 'vitest';
import { SoundEffects } from '../../src/audio/SoundEffects';

describe('Safe Stabilization Fixes', () => {
  it('prevents SoundEffects.trackVoice double-decrement when both onended and timeout fire', () => {
    vi.useFakeTimers();
    try {
      const sfx = new SoundEffects(false);
      const fakeOsc = { onended: null as null | (() => void) } as unknown as AudioScheduledSourceNode;
      const trackVoice = (sfx as unknown as {
        trackVoice: (osc: AudioScheduledSourceNode, dur: number) => void;
      }).trackVoice.bind(sfx);

      // Pretend a prior long voice is active
      (sfx as unknown as { activeVoices: number }).activeVoices = 1;
      trackVoice(fakeOsc, 0.1);
      expect(sfx.getActiveVoiceCount()).toBe(2);

      // Firing onended releases only the tracked voice (2 -> 1), and fallback timer does not double-decrement
      fakeOsc.onended?.(new Event('ended'));
      expect(sfx.getActiveVoiceCount()).toBe(1);

      vi.advanceTimersByTime(500);
      expect(sfx.getActiveVoiceCount()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
