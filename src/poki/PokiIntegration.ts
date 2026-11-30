export interface PokiSDKInterface {
  init: () => Promise<void>;
  gameLoadingStart: () => void;
  gameLoadingFinished: () => void;
  gameplayStart: () => void;
  gameplayStop: () => void;
  commercialBreak: (fn?: () => void) => Promise<void>;
  rewardedBreak: (fn?: () => void) => Promise<boolean>;
  setDebug: (debug: boolean) => void;
}

declare global {
  interface Window {
    PokiSDK?: PokiSDKInterface;
  }
}

export type RewardedBreakStatus =
  | 'rewarded'
  | 'unavailable'
  | 'not_ready'
  | 'unsupported_platform'
  | 'in_progress'
  | 'error';

export interface RewardedBreakResult {
  rewarded: boolean;
  status: RewardedBreakStatus;
  message?: string;
}

export interface PokiIntegrationOptions {
  debug?: boolean;
  enableAdsInDev?: boolean;
  pokiBuild?: boolean;
}

export class PokiIntegration {
  private static instance: PokiIntegration | null = null;

  private isInitialized = false;
  private isAvailable = false;
  private isGameplayActive = false;
  private isAdPlaying = false;
  private isDevEnvironment = false;
  private enableAdsInDev = false;
  private isPokiBuild: boolean =
    typeof __IS_POKI_BUILD__ !== 'undefined' ? Boolean(__IS_POKI_BUILD__) : false;

  private loadingStarted = false;
  private loadingFinished = false;
  private sdkLoadingStartedSent = false;
  private sdkLoadingFinishedSent = false;
  private initPromise: Promise<void> | null = null;

  private constructor() {
    this.isDevEnvironment =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.endsWith('.local'));
  }

  public static getInstance(): PokiIntegration {
    if (!PokiIntegration.instance) {
      PokiIntegration.instance = new PokiIntegration();
    }
    return PokiIntegration.instance;
  }

  /**
   * Initializes the Poki SDK v2.
   * Resolves cleanly even if the SDK fails to load or is adblocked, ensuring gameplay is never blocked.
   */
  public async init(options: PokiIntegrationOptions = {}): Promise<void> {
    if (options.pokiBuild !== undefined) {
      this.isPokiBuild = Boolean(options.pokiBuild);
    }
    if (options.enableAdsInDev !== undefined) {
      this.enableAdsInDev = Boolean(options.enableAdsInDev);
    }
    if (this.isInitialized) return;
    if (this.initPromise) return this.initPromise;

    if (typeof window === 'undefined' || !window.PokiSDK) {
      console.debug('[PokiIntegration] Running in standalone/fallback mode (PokiSDK script not loaded)');
      this.isInitialized = true;
      this.isAvailable = false;
      return;
    }

    this.initPromise = (async () => {
      try {
        if (options.debug !== undefined) {
          window.PokiSDK!.setDebug(options.debug);
        }

        // Guard slow/stalled SDK network init with a bounded timeout so game boot never hangs
        const sdkTimeoutMs = 1500;
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        const didInit = await Promise.race<boolean>([
          window.PokiSDK!.init().then(() => true),
          new Promise<boolean>((resolve) => {
            timeoutId = setTimeout(() => resolve(false), sdkTimeoutMs);
          }),
        ]);
        if (timeoutId !== null) clearTimeout(timeoutId);

        this.isInitialized = true;
        this.isAvailable = didInit;
        if (didInit) {
          console.debug('[PokiIntegration] Poki SDK v2 successfully initialized');
          this.syncBufferedLifecycleEvents();
        } else {
          console.debug('[PokiIntegration] PokiSDK init timed out; continuing in non-blocking mode');
        }
      } catch (err) {
        // Something went wrong (ad blocker, network issue), but game must load anyway!
        console.debug('[PokiIntegration] PokiSDK init failed or adblocked; continuing in offline mode:', err);
        this.isInitialized = true;
        this.isAvailable = false;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  private syncBufferedLifecycleEvents(): void {
    if (!this.isAvailable || !window.PokiSDK) return;
    try {
      if (this.loadingStarted && !this.sdkLoadingStartedSent) {
        this.sdkLoadingStartedSent = true;
        window.PokiSDK.gameLoadingStart();
      }
      if (this.loadingFinished && !this.sdkLoadingFinishedSent) {
        this.sdkLoadingFinishedSent = true;
        window.PokiSDK.gameLoadingFinished();
      }
      if (this.isGameplayActive) {
        window.PokiSDK.gameplayStart();
      }
    } catch (err) {
      console.debug('[PokiIntegration] lifecycle sync error:', err);
    }
  }

  public gameLoadingStart(): void {
    if (this.loadingStarted) return;
    this.loadingStarted = true;

    if (this.isAvailable && window.PokiSDK && !this.sdkLoadingStartedSent) {
      this.sdkLoadingStartedSent = true;
      try {
        window.PokiSDK.gameLoadingStart();
      } catch (err) {
        console.debug('[PokiIntegration] gameLoadingStart error:', err);
      }
    }
  }

  public gameLoadingFinished(): void {
    if (this.loadingFinished) return;
    this.loadingFinished = true;

    if (this.isAvailable && window.PokiSDK && !this.sdkLoadingFinishedSent) {
      this.sdkLoadingFinishedSent = true;
      try {
        window.PokiSDK.gameLoadingFinished();
      } catch (err) {
        console.debug('[PokiIntegration] gameLoadingFinished error:', err);
      }
    }
  }

  /**
   * Fires when active gameplay resumes or starts on user input.
   * Prevents consecutive duplicate gameplayStart calls.
   */
  public gameplayStart(): void {
    if (this.isGameplayActive) return; // Prevent duplicate consecutive calls
    this.isGameplayActive = true;

    if (this.isAvailable && window.PokiSDK) {
      try {
        window.PokiSDK.gameplayStart();
      } catch (err) {
        console.debug('[PokiIntegration] gameplayStart error:', err);
      }
    }
  }

  /**
   * Fires when active gameplay stops (pause modal, level complete, death, menu return).
   * Prevents consecutive duplicate gameplayStop calls.
   */
  public gameplayStop(): void {
    if (!this.isGameplayActive) return; // Prevent duplicate consecutive calls
    this.isGameplayActive = false;

    if (this.isAvailable && window.PokiSDK) {
      try {
        window.PokiSDK.gameplayStop();
      } catch (err) {
        console.debug('[PokiIntegration] gameplayStop error:', err);
      }
    }
  }

  /**
   * Midroll commercial break at natural level transitions.
   * Pauses audio and gameplay during the ad, then resumes cleanly.
   */
  public setEnableAdsInDev(enabled: boolean): void {
    this.enableAdsInDev = enabled;
  }

  public setPokiBuildEnabled(enabled: boolean): void {
    this.isPokiBuild = Boolean(enabled);
  }

  /**
   * Explicitly reflects whether rewarded hint ads are supported on this build/platform.
   * Non-Poki builds (GitHub Pages, Netlify, local dev) return false unless explicitly enabled.
   */
  public isRewardedAdPlatformSupported(): boolean {
    return this.isPokiBuild || this.enableAdsInDev;
  }

  public isAdActive(): boolean {
    return this.isAdPlaying;
  }

  public async commercialBreak(
    onPause?: () => void,
    onResume?: () => void
  ): Promise<void> {
    if (this.isAdPlaying) return;

    // Disabled in local dev unless explicitly enabled
    if (this.isDevEnvironment && !this.enableAdsInDev) {
      console.debug('[PokiIntegration] Commercial break skipped in local development');
      return;
    }

    if (!this.isAvailable || !window.PokiSDK) {
      return;
    }

    this.isAdPlaying = true;
    this.gameplayStop();

    let pausedByAdStart = false;
    const ensurePaused = () => {
      if (!pausedByAdStart) {
        pausedByAdStart = true;
        onPause?.();
      }
    };

    try {
      await window.PokiSDK.commercialBreak(() => {
        ensurePaused();
      });
    } catch (err) {
      console.debug('[PokiIntegration] commercialBreak error or dismissed:', err);
    } finally {
      this.isAdPlaying = false;
      if (pausedByAdStart) {
        onResume?.();
      }
    }
  }

  /**
   * Rewarded video ad request with full status & strict reward verification.
   * Only returns `{ rewarded: true, status: 'rewarded' }` when official PokiSDK.rewardedBreak()
   * strictly resolves to boolean `true`.
   */
  public async requestRewardedBreak(
    onPause?: () => void,
    onResume?: () => void
  ): Promise<RewardedBreakResult> {
    if (this.isAdPlaying) {
      return {
        rewarded: false,
        status: 'in_progress',
        message: 'A video request is already in progress.',
      };
    }

    if (!this.isRewardedAdPlatformSupported()) {
      return {
        rewarded: false,
        status: 'unsupported_platform',
        message: 'Hint videos are only available on supported platforms (Poki).',
      };
    }

    if (!this.isInitialized) {
      return {
        rewarded: false,
        status: 'not_ready',
        message: 'Ad service is not ready yet. Please try again in a moment.',
      };
    }

    if (
      !this.isAvailable ||
      typeof window === 'undefined' ||
      !window.PokiSDK ||
      typeof window.PokiSDK.rewardedBreak !== 'function'
    ) {
      return {
        rewarded: false,
        status: 'unavailable',
        message: 'No video is available right now. Please try again later.',
      };
    }

    this.isAdPlaying = true;
    this.gameplayStop();

    let pausedCalled = false;
    const ensurePaused = () => {
      if (!pausedCalled) {
        pausedCalled = true;
        onPause?.();
      }
    };

    try {
      ensurePaused();
      const rawSuccess = await window.PokiSDK.rewardedBreak(() => {
        ensurePaused();
      });

      if (rawSuccess === true) {
        return {
          rewarded: true,
          status: 'rewarded',
        };
      }

      return {
        rewarded: false,
        status: 'unavailable',
        message: 'No video is available right now. Please try again later.',
      };
    } catch (err) {
      console.debug('[PokiIntegration] rewardedBreak error:', err);
      return {
        rewarded: false,
        status: 'error',
        message: 'No video is available right now. Please try again later.',
      };
    } finally {
      this.isAdPlaying = false;
      onResume?.();
    }
  }

  /**
   * Rewarded video ad for optional in-game hints.
   * Returns strict boolean true ONLY when PokiSDK.rewardedBreak() succeeds.
   */
  public async rewardedBreak(
    onPause?: () => void,
    onResume?: () => void
  ): Promise<boolean> {
    const result = await this.requestRewardedBreak(onPause, onResume);
    return result.rewarded === true;
  }

  public get isSDKAvailable(): boolean {
    return this.isAvailable;
  }

  public get isPlaying(): boolean {
    return this.isGameplayActive;
  }
}

// Global exported singleton
export const pokiBridge = PokiIntegration.getInstance();
if (typeof window !== 'undefined') {
  (window as unknown as { __POKI_BRIDGE__?: PokiIntegration }).__POKI_BRIDGE__ = pokiBridge;
}
