import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PerformanceMonitor } from '../../src/core/PerformanceMonitor';
import { SoundEffects } from '../../src/audio/SoundEffects';

describe('Performance Optimization Systems', () => {
  beforeEach(() => {
    const mon = PerformanceMonitor.getInstance();
    (mon as unknown as { tier: string }).tier = 'HIGH';
    (mon as unknown as { lastTransitionAt: number }).lastTransitionAt = -10000;
    mon.resetWindow();
  });

  it('adapts quality tiers strictly from sustained measured frame deltas with cooldown hysteresis', () => {
    const mon = PerformanceMonitor.getInstance();
    expect(mon.getTier()).toBe('HIGH');

    // Single brief spike window (30 frames) does not downgrade
    for (let i = 0; i < 30; i++) mon.recordFrame(34, 1000 + i * 34);
    expect(mon.getTier()).toBe('HIGH');

    // Second consecutive slow window (>22ms avg) downgrades HIGH -> BALANCED
    for (let i = 0; i < 30; i++) mon.recordFrame(34, 4000 + i * 34);
    expect(mon.getTier()).toBe('BALANCED');
    expect(mon.getProfile().backdropMinFrameMs).toBe(33);

    // Pause spikes > 140ms are ignored
    for (let i = 0; i < 80; i++) mon.recordFrame(250, 5000 + i * 250);
    expect(mon.getTier()).toBe('BALANCED');

    // Two slow >32ms windows past cooldown downgrade BALANCED -> PERFORMANCE
    for (let i = 0; i < 30; i++) mon.recordFrame(42, 8000 + i * 42);
    for (let i = 0; i < 30; i++) mon.recordFrame(42, 11000 + i * 42);
    expect(mon.getTier()).toBe('PERFORMANCE');
    expect(mon.getProfile().ambientMotesPerWorld).toBe(0);
    expect(mon.getProfile().enableLaserJitter).toBe(false);
  });

  it('recovers quality tier conservatively after sustained fast frames', () => {
    const mon = PerformanceMonitor.getInstance();
    (mon as unknown as { tier: string; lastTransitionAt: number }).tier = 'PERFORMANCE';
    (mon as unknown as { lastTransitionAt: number }).lastTransitionAt = 0;

    // Require 6 sustained fast windows past 8s cooldown to upgrade PERFORMANCE -> BALANCED
    for (let w = 0; w < 6; w++) {
      for (let i = 0; i < 30; i++) {
        mon.recordFrame(16.6, 10000 + w * 1000 + i * 16.6);
      }
    }
    expect(mon.getTier()).toBe('BALANCED');
  });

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
