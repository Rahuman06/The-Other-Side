export type QualityTier = 'HIGH' | 'BALANCED' | 'PERFORMANCE';

export interface QualityProfile {
  tier: QualityTier;
  ambientMotesPerWorld: number;
  particleMultiplier: number;
  maxActiveParticles: number;
  enableLaserJitter: boolean;
  enableAmbientSparks: boolean;
  backdropMinFrameMs: number;
  backdropParticleScale: number;
}

const PROFILES: Record<QualityTier, QualityProfile> = {
  HIGH: {
    tier: 'HIGH',
    ambientMotesPerWorld: 24,
    particleMultiplier: 1.0,
    maxActiveParticles: 96,
    enableLaserJitter: true,
    enableAmbientSparks: true,
    backdropMinFrameMs: 16,
    backdropParticleScale: 1.0,
  },
  BALANCED: {
    tier: 'BALANCED',
    ambientMotesPerWorld: 10,
    particleMultiplier: 0.55,
    maxActiveParticles: 48,
    enableLaserJitter: true,
    enableAmbientSparks: true,
    backdropMinFrameMs: 33, // ~30 Hz ambient backdrop while game runs up to 60+ FPS
    backdropParticleScale: 0.55,
  },
  PERFORMANCE: {
    tier: 'PERFORMANCE',
    ambientMotesPerWorld: 0,
    particleMultiplier: 0.25,
    maxActiveParticles: 24,
    enableLaserJitter: false,
    enableAmbientSparks: false,
    backdropMinFrameMs: 50, // ~20 Hz ambient backdrop to free mobile GPU/CPU
    backdropParticleScale: 0.25,
  },
};

/**
 * Lightweight frame-time monitor with conservative hysteresis.
 * Adapts decorative VFX density based on genuine measured frame timings,
 * never altering puzzle logic, character movement, hazard telegraphs, exits, or checkpoints.
 */
export class PerformanceMonitor {
  private static instance: PerformanceMonitor | null = null;

  private tier: QualityTier = 'HIGH';
  private windowSumMs: number = 0;
  private windowCount: number = 0;
  private slowWindows: number = 0;
  private fastWindows: number = 0;
  private lastTransitionAt: number = -10000;
  private listeners: Set<(profile: QualityProfile) => void> = new Set();

  private constructor() {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(pointer: fine)').matches
    ) {
      this.tier = 'BALANCED';
    }
  }

  public static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  public getTier(): QualityTier {
    return this.tier;
  }

  public getProfile(): QualityProfile {
    return PROFILES[this.tier];
  }

  public subscribe(fn: (profile: QualityProfile) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  /**
   * Resets rolling measurement window cleanly on tab resume or scene transition
   * so one-time load/pause hitches do not trigger false downgrades.
   */
  public resetWindow(): void {
    this.windowSumMs = 0;
    this.windowCount = 0;
    this.slowWindows = 0;
    this.fastWindows = 0;
  }

  public recordFrame(deltaMs: number, nowMs: number = performance.now()): void {
    // Ignore pause/background spikes (> 140ms) or tiny sub-1ms duplicates
    if (!Number.isFinite(deltaMs) || deltaMs < 1 || deltaMs > 140) return;

    this.windowSumMs += deltaMs;
    this.windowCount++;

    // Evaluate every ~30 frames (~0.5s - 1.0s) for responsive mobile adaptation
    if (this.windowCount < 30) return;

    const avgMs = this.windowSumMs / this.windowCount;
    this.windowSumMs = 0;
    this.windowCount = 0;

    // Enforce cooldown to prevent rapid oscillation
    const elapsedSinceChange = nowMs - this.lastTransitionAt;

    if (this.tier === 'HIGH') {
      if (avgMs > 22) {
        this.slowWindows++;
        this.fastWindows = 0;
        if (this.slowWindows >= 2 && elapsedSinceChange > 2000) {
          this.setTier('BALANCED', nowMs);
        }
      } else {
        this.slowWindows = 0;
      }
    } else if (this.tier === 'BALANCED') {
      if (avgMs > 32) {
        this.slowWindows++;
        this.fastWindows = 0;
        if (this.slowWindows >= 2 && elapsedSinceChange > 2500) {
          this.setTier('PERFORMANCE', nowMs);
        }
      } else if (avgMs < 17.5) {
        this.fastWindows++;
        this.slowWindows = 0;
        if (this.fastWindows >= 6 && elapsedSinceChange > 8000) {
          this.setTier('HIGH', nowMs);
        }
      } else {
        this.slowWindows = 0;
        this.fastWindows = 0;
      }
    } else {
      // PERFORMANCE
      if (avgMs < 24) {
        this.fastWindows++;
        if (this.fastWindows >= 6 && elapsedSinceChange > 8000) {
          this.setTier('BALANCED', nowMs);
        }
      } else {
        this.fastWindows = 0;
      }
    }
  }

  private setTier(next: QualityTier, nowMs: number): void {
    if (this.tier === next) return;
    this.tier = next;
    this.slowWindows = 0;
    this.fastWindows = 0;
    this.lastTransitionAt = nowMs;
    const profile = PROFILES[next];
    for (const fn of this.listeners) {
      try {
        fn(profile);
      } catch {
        // Non-blocking listener
      }
    }
  }
}
