import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ALL_LEVELS } from '@/levels/levelsData';
import { LEVEL_HINTS, getHintsForLevel } from '@/hints/levelHints';
import { StorageManager, INITIAL_FREE_HINT_CREDITS } from '@/storage/StorageManager';
import { PokiIntegration } from '@/poki/PokiIntegration';
import { InputController } from '@/systems/InputController';
import { KeyboardNavManager } from '@/ui/KeyboardNavManager';
import { Header } from '@/ui/Header';

describe('Rewarded Hint System — Content, Persistence, Poki SDK & Input', () => {
  describe('All 20 Levels Progressive Hints', () => {
    it('provides 3 distinct, non-empty, non-duplicated progressive clues for every level 1..20', () => {
      expect(LEVEL_HINTS).toHaveLength(20);
      expect(ALL_LEVELS).toHaveLength(20);

      const seenSmall = new Set<string>();
      const seenDirectional = new Set<string>();
      const seenStrong = new Set<string>();

      for (const level of ALL_LEVELS) {
        const entry = getHintsForLevel(level.id);
        expect(entry, `Missing hints for level ${level.id}`).toBeDefined();
        expect(entry!.smallClue.trim().length).toBeGreaterThan(25);
        expect(entry!.directionalClue.trim().length).toBeGreaterThan(30);
        expect(entry!.strongClue.trim().length).toBeGreaterThan(35);

        // No identical clues within same level
        expect(entry!.smallClue).not.toBe(entry!.directionalClue);
        expect(entry!.directionalClue).not.toBe(entry!.strongClue);
        expect(entry!.smallClue).not.toBe(entry!.strongClue);

        // No repeated clues across levels
        expect(seenSmall.has(entry!.smallClue)).toBe(false);
        expect(seenDirectional.has(entry!.directionalClue)).toBe(false);
        expect(seenStrong.has(entry!.strongClue)).toBe(false);

        seenSmall.add(entry!.smallClue);
        seenDirectional.add(entry!.directionalClue);
        seenStrong.add(entry!.strongClue);
      }
    });
  });

  describe('StorageManager Hint Persistence & Isolation', () => {
    let mockStore: Record<string, string>;
    let mockStorage: Storage;

    beforeEach(() => {
      mockStore = {};
      mockStorage = {
        getItem: vi.fn((k: string) => mockStore[k] ?? null),
        setItem: vi.fn((k: string, v: string) => {
          mockStore[k] = v;
        }),
        removeItem: vi.fn((k: string) => {
          delete mockStore[k];
        }),
        clear: vi.fn(() => {
          mockStore = {};
        }),
        key: vi.fn(() => null),
        length: 0,
      };
    });

    it('persists unlocked hints per level across reloads without resetting level progression', () => {
      const storage = new StorageManager(mockStorage);
      storage.recordLevelCompletion(1, 4);

      const res1 = storage.unlockLevelHint(7, 1);
      expect(res1.newlyUnlocked).toBe(true);
      expect(storage.isHintUnlocked(7, 1)).toBe(true);
      expect(storage.isHintUnlocked(7, 2)).toBe(false);
      expect(storage.isHintUnlocked(8, 1)).toBe(false); // Isolated per level

      // Reload simulation with a fresh StorageManager reading same storage
      const reloaded = new StorageManager(mockStorage);
      expect(reloaded.getUnlockedHintsForLevel(7)).toEqual([1]);
      expect(reloaded.getUnlockedHintsForLevel(8)).toEqual([]);
      expect(reloaded.getProgress().completedLevels).toEqual([1]);
      expect(reloaded.getProgress().bestMoves[1]).toBe(4);
    });

    it('prevents duplicate unlocks for the same level & hint tier', () => {
      const storage = new StorageManager(mockStorage);
      expect(storage.unlockLevelHint(3, 1).newlyUnlocked).toBe(true);
      expect(storage.unlockLevelHint(3, 1).newlyUnlocked).toBe(false);
      expect(storage.getUnlockedHintsForLevel(3)).toEqual([1]);
    });

    it('sanitizes malformed unlockedHints and corrupted credit counts gracefully during migration', () => {
      mockStore['the_other_side_save_v1'] = JSON.stringify({
        saveVersion: 1,
        unlockedLevel: 2,
        freeHintsRemaining: 99,
        rewardedHintUnlocks: -4,
        unlockedHints: {
          1: [1, 1, 99, 'bad', 2],
          999: [1],
          2: 'invalid',
        },
        revealedHints: {
          1: [1, 3], // 3 is not unlocked, should be stripped
        },
      });
      const storage = new StorageManager(mockStorage);
      expect(storage.getUnlockedHintsForLevel(1)).toEqual([1, 2]);
      expect(storage.getRevealedHintsForLevel(1)).toEqual([1]);
      expect(storage.getUnlockedHintsForLevel(2)).toEqual([]);
      expect(storage.getFreeHintsRemaining()).toBe(INITIAL_FREE_HINT_CREDITS);
      expect(storage.getHintBalance().rewardedUnlocks).toBe(0);
    });

    it('grants exactly 3 shared free hint credits across all 20 levels and never re-grants on refresh or level progression', () => {
      const storage = new StorageManager(mockStorage);
      expect(storage.getHintBalance()).toEqual({
        totalGranted: 3,
        remaining: 3,
        rewardedUnlocks: 0,
      });

      // Spend 1 free hint on Levels 1, 5, and 10
      expect(storage.useFreeHintCredit(1, 1).success).toBe(true);
      expect(storage.getFreeHintsRemaining()).toBe(2);

      // Re-using/revealing already unlocked hint must NOT consume a credit
      const repeatSame = storage.useFreeHintCredit(1, 1);
      expect(repeatSame.success).toBe(true);
      expect(repeatSame.newlyUnlocked).toBe(false);
      expect(storage.getFreeHintsRemaining()).toBe(2);

      // Simulate completing Level 1 and moving forward — credits must NOT reset
      storage.recordLevelCompletion(1, 4);
      expect(storage.getFreeHintsRemaining()).toBe(2);

      // Simulate browser refresh after spending 1 hint -> still 2 credits remaining
      const afterRefresh = new StorageManager(mockStorage);
      expect(afterRefresh.getFreeHintsRemaining()).toBe(2);
      expect(afterRefresh.isHintUnlocked(1, 1)).toBe(true);
      expect(afterRefresh.isHintRevealed(1, 1)).toBe(true);

      // Spend 2nd on Level 5, 3rd on Level 10
      expect(afterRefresh.useFreeHintCredit(5, 1).success).toBe(true);
      expect(afterRefresh.getFreeHintsRemaining()).toBe(1);
      expect(afterRefresh.useFreeHintCredit(10, 1).success).toBe(true);
      expect(afterRefresh.getFreeHintsRemaining()).toBe(0);

      // Fourth attempt via free credit fails safely without going negative
      const fourthAttempt = afterRefresh.useFreeHintCredit(12, 1);
      expect(fourthAttempt.success).toBe(false);
      expect(afterRefresh.getFreeHintsRemaining()).toBe(0);
      expect(afterRefresh.isHintUnlocked(12, 1)).toBe(false);

      // Rewarded ad unlock after exhaustion increments rewardedHintUnlocks only once
      const adRes = afterRefresh.unlockHintViaRewardedAd(12, 1);
      expect(adRes.newlyUnlocked).toBe(true);
      expect(afterRefresh.isHintUnlocked(12, 1)).toBe(true);
      expect(afterRefresh.getHintBalance()).toEqual({
        totalGranted: 3,
        remaining: 0,
        rewardedUnlocks: 1,
      });
    });

    it('supports spending all 3 shared free hint credits on Level 1 cleanly', () => {
      const storage = new StorageManager(mockStorage);
      expect(storage.useFreeHintCredit(1, 1).success).toBe(true);
      expect(storage.useFreeHintCredit(1, 2).success).toBe(true);
      expect(storage.useFreeHintCredit(1, 3).success).toBe(true);
      expect(storage.getFreeHintsRemaining()).toBe(0);
      expect(storage.getUnlockedHintsForLevel(1)).toEqual([1, 2, 3]);
    });
  });

  describe('PokiIntegration Rewarded Break Verification & Lifecycle', () => {
    const originalWindow = globalThis.window;
    let adapter: PokiIntegration;

    beforeEach(() => {
      (globalThis as unknown as { window: unknown }).window = {
        location: { hostname: 'games.poki.com' },
      };
      adapter = PokiIntegration.getInstance();
      const priv = adapter as unknown as {
        isInitialized: boolean;
        isAvailable: boolean;
        isGameplayActive: boolean;
        isAdPlaying: boolean;
        isPokiBuild: boolean;
        enableAdsInDev: boolean;
      };
      priv.isInitialized = false;
      priv.isAvailable = false;
      priv.isGameplayActive = false;
      priv.isAdPlaying = false;
      priv.isPokiBuild = false;
      priv.enableAdsInDev = false;
    });

    afterEach(() => {
      (globalThis as unknown as { window: unknown }).window = originalWindow;
    });

    it('blocks rewarded ads cleanly on non-Poki builds without faking rewards', async () => {
      const rewardedSpy = vi.fn().mockResolvedValue(true);
      (globalThis.window as unknown as { PokiSDK: unknown }).PokiSDK = {
        init: vi.fn().mockResolvedValue(undefined),
        gameLoadingStart: vi.fn(),
        gameLoadingFinished: vi.fn(),
        gameplayStart: vi.fn(),
        gameplayStop: vi.fn(),
        commercialBreak: vi.fn(),
        rewardedBreak: rewardedSpy,
        setDebug: vi.fn(),
      };

      await adapter.init({ pokiBuild: false });
      expect(adapter.isRewardedAdPlatformSupported()).toBe(false);

      const res = await adapter.requestRewardedBreak();
      expect(res.rewarded).toBe(false);
      expect(res.status).toBe('unsupported_platform');
      expect(rewardedSpy).not.toHaveBeenCalled();
    });

    it('rejects rewarded request if Poki SDK is not ready yet', async () => {
      adapter.setPokiBuildEnabled(true);
      const res = await adapter.requestRewardedBreak();
      expect(res.rewarded).toBe(false);
      expect(res.status).toBe('not_ready');
    });

    it('grants reward strictly when PokiSDK.rewardedBreak resolves boolean true and prevents concurrent calls', async () => {
      let resolveBreak!: (v: boolean) => void;
      const rewardedBreakSpy = vi.fn(
        (onStart?: () => void) =>
          new Promise<boolean>((resolve) => {
            onStart?.();
            resolveBreak = resolve;
          })
      );
      const stopSpy = vi.fn();

      (globalThis.window as unknown as { PokiSDK: unknown }).PokiSDK = {
        init: vi.fn().mockResolvedValue(undefined),
        gameLoadingStart: vi.fn(),
        gameLoadingFinished: vi.fn(),
        gameplayStart: vi.fn(),
        gameplayStop: stopSpy,
        commercialBreak: vi.fn(),
        rewardedBreak: rewardedBreakSpy,
        setDebug: vi.fn(),
      };

      await adapter.init({ pokiBuild: true });
      adapter.gameplayStart();

      const onPause = vi.fn();
      const onResume = vi.fn();

      const firstPromise = adapter.requestRewardedBreak(onPause, onResume);
      // Duplicate concurrent click while video request is pending
      const secondResult = await adapter.requestRewardedBreak(onPause, onResume);
      expect(secondResult.rewarded).toBe(false);
      expect(secondResult.status).toBe('in_progress');
      expect(rewardedBreakSpy).toHaveBeenCalledTimes(1);

      resolveBreak(true);
      const firstResult = await firstPromise;
      expect(firstResult.rewarded).toBe(true);
      expect(firstResult.status).toBe('rewarded');
      expect(stopSpy).toHaveBeenCalledTimes(1);
      expect(onPause).toHaveBeenCalledTimes(1);
      expect(onResume).toHaveBeenCalledTimes(1);
      expect(adapter.isAdActive()).toBe(false);
    });

    it('never grants reward when PokiSDK.rewardedBreak returns false, non-boolean, or throws', async () => {
      const stopSpy = vi.fn();
      const onPause = vi.fn();
      const onResume = vi.fn();

      const mockSdk = {
        init: vi.fn().mockResolvedValue(undefined),
        gameLoadingStart: vi.fn(),
        gameLoadingFinished: vi.fn(),
        gameplayStart: vi.fn(),
        gameplayStop: stopSpy,
        commercialBreak: vi.fn(),
        rewardedBreak: vi.fn().mockResolvedValue(false),
        setDebug: vi.fn(),
      };
      (globalThis.window as unknown as { PokiSDK: unknown }).PokiSDK = mockSdk;

      await adapter.init({ pokiBuild: true });

      const failedRes = await adapter.requestRewardedBreak(onPause, onResume);
      expect(failedRes.rewarded).toBe(false);
      expect(failedRes.status).toBe('unavailable');
      expect(onResume).toHaveBeenCalledTimes(1);
      expect(adapter.isAdActive()).toBe(false);

      // Even a truthy string must NOT pass strict boolean check
      mockSdk.rewardedBreak.mockResolvedValueOnce('true' as unknown as boolean);
      const nonBoolRes = await adapter.requestRewardedBreak(onPause, onResume);
      expect(nonBoolRes.rewarded).toBe(false);

      // Thrown error leaves ad state clean & resumes audio
      mockSdk.rewardedBreak.mockRejectedValueOnce(new Error('Network error'));
      const errRes = await adapter.requestRewardedBreak(onPause, onResume);
      expect(errRes.rewarded).toBe(false);
      expect(errRes.status).toBe('error');
      expect(adapter.isAdActive()).toBe(false);
      expect(onResume).toHaveBeenCalledTimes(3);
    });
  });

  describe('InputController H shortcut & Header HINT button', () => {
    it('triggers onHint via H key only when enabled and modal focus is untrapped', () => {
      while (KeyboardNavManager.getInstance().getActiveContext()) {
        KeyboardNavManager.getInstance().popContext();
      }
      const onHint = vi.fn();
      const ctrl = new InputController({ onDirection: vi.fn(), onHint });

      expect(ctrl.handleKeyDown({ key: 'h' })).toBe(true);
      expect(onHint).toHaveBeenCalledTimes(1);

      ctrl.setEnabled(false);
      expect(ctrl.handleKeyDown({ key: 'h' })).toBe(false);
      expect(onHint).toHaveBeenCalledTimes(1);
    });

    it('creates optional HINT button in Header and disables/enables it cleanly', () => {
      const mockContainer = { add: vi.fn(), destroy: vi.fn(), setDepth: vi.fn() };
      const zones: Array<{ setInteractive: ReturnType<typeof vi.fn>; disableInteractive: ReturnType<typeof vi.fn> }> = [];
      const mockScene = {
        add: {
          container: vi.fn().mockReturnValue(mockContainer),
          graphics: vi.fn().mockReturnValue({
            fillStyle: vi.fn().mockReturnThis(),
            fillRect: vi.fn().mockReturnThis(),
            lineStyle: vi.fn().mockReturnThis(),
            lineBetween: vi.fn().mockReturnThis(),
            strokeRoundedRect: vi.fn().mockReturnThis(),
          }),
          text: vi.fn().mockReturnValue({
            setOrigin: vi.fn().mockReturnThis(),
            setText: vi.fn().mockReturnThis(),
            setColor: vi.fn().mockReturnThis(),
          }),
          zone: vi.fn().mockImplementation(() => {
            const z = {
              setOrigin: vi.fn().mockReturnThis(),
              setInteractive: vi.fn().mockReturnThis(),
              disableInteractive: vi.fn().mockReturnThis(),
              on: vi.fn().mockReturnThis(),
            };
            zones.push(z);
            return z;
          }),
        },
      };

      const header = new Header(
        mockScene as unknown as Phaser.Scene,
        1280,
        { chapter: 'THE CONNECTION', levelNumber: 7, totalLevels: 20, levelName: 'Through the Other Side' },
        { onPause: vi.fn(), onRestart: vi.fn(), onHint: vi.fn() }
      );

      expect(zones).toHaveLength(3); // HINT + RESTART + PAUSE
      header.setHeaderInteractive(false);
      zones.forEach((z) => expect(z.disableInteractive).toHaveBeenCalledTimes(1));
      header.setHeaderInteractive(true);
      zones.forEach((z) => expect(z.setInteractive).toHaveBeenCalled());
      header.destroy();
    });
  });
});
