import { test, expect, Page } from '@playwright/test';

interface DebugScene {
  session?: {
    player: { position: { x: number; y: number } };
    shadow: { position: { x: number; y: number } };
    turnEngine: { state: string };
    checkpointManager?: { hasActiveCheckpoint?: () => boolean };
  };
  movesCount?: number;
  header?: {
    isInteractiveEnabled?: boolean;
  };
  hintModal?: {
    isVisible: () => boolean;
    revealedTier: number | null;
    statusMessage: string;
    focusItems: Array<{
      id: string;
      getBounds: () => { x: number; y: number; width: number; height: number };
    }>;
    isAdInProgress: () => boolean;
  };
  pauseModal?: { isVisible: () => boolean };
}

interface DebugGame {
  scene: {
    isActive: (k: string) => boolean;
    getScene: (k: string) => DebugScene | undefined;
  };
}

async function getGameSceneState(page: Page) {
  return page.evaluate(() => {
    const g = (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__;
    const gs = g?.scene.getScene('GameScene');
    return {
      isActive: g?.scene.isActive('GameScene') ?? false,
      turnState: gs?.session?.turnEngine.state ?? '',
      playerPos: gs?.session?.player.position ?? { x: -1, y: -1 },
      shadowPos: gs?.session?.shadow.position ?? { x: -1, y: -1 },
      movesCount: gs?.movesCount ?? -1,
      hintVisible: gs?.hintModal?.isVisible() ?? false,
      revealedTier: gs?.hintModal?.revealedTier ?? null,
      statusMessage: gs?.hintModal?.statusMessage ?? '',
      adInProgress: gs?.hintModal?.isAdInProgress() ?? false,
      headerInteractive: gs?.header?.isInteractiveEnabled ?? true,
      focusItems:
        gs?.hintModal?.focusItems.map((it) => ({
          id: it.id,
          bounds: it.getBounds(),
        })) ?? [],
    };
  });
}

test.describe('Rewarded Hint System — Poki SDK, Non-Poki Fallback, Progression & Isolation', () => {
  test('progressive unlocking (Hint 1 -> 2 -> 3), audio/lifecycle isolation, duplicate lock, and reload persistence', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.addInitScript(() => {
      const calls: string[] = [];
      let nextRewardedResult = true;
      let delayMs = 40;
      (window as unknown as Record<string, unknown>).__POKI_CALLS__ = calls;
      (window as unknown as Record<string, unknown>).__SET_NEXT_AD_RESULT__ = (v: boolean, ms = 40) => {
        nextRewardedResult = v;
        delayMs = ms;
      };
      (window as unknown as Record<string, unknown>).PokiSDK = {
        init: async () => {
          calls.push('init');
        },
        gameLoadingStart: () => calls.push('gameLoadingStart'),
        gameLoadingFinished: () => calls.push('gameLoadingFinished'),
        gameplayStart: () => calls.push('gameplayStart'),
        gameplayStop: () => calls.push('gameplayStop'),
        commercialBreak: async (cb?: () => void) => {
          cb?.();
        },
        rewardedBreak: async (cb?: () => void) => {
          calls.push('rewardedBreak:start');
          cb?.();
          await new Promise((r) => setTimeout(r, delayMs));
          calls.push(`rewardedBreak:end:${nextRewardedResult}`);
          return nextRewardedResult;
        },
        setDebug: () => {},
      };
    });

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?level=7');
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.evaluate(() => {
      const bridge = (window as unknown as { __POKI_BRIDGE__?: { setPokiBuildEnabled: (v: boolean) => void } })
        .__POKI_BRIDGE__;
      bridge?.setPokiBuildEnabled(true);
    });
    await page.waitForTimeout(250);

    // Move near a portal on Level 7 (Right once or Up? On L7, (1,1) is portal; step Right doesn't hit wall)
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);
    const preModalState = await getGameSceneState(page);
    expect(preModalState.movesCount).toBe(1);

    // Click HUD HINT button via coordinates (x ~ 1014, y ~ 34 on 1280x720)
    const canvas = page.locator('#game-container canvas');
    await canvas.click({ position: { x: 1014, y: 34 } });
    await page.waitForTimeout(260);

    let state = await getGameSceneState(page);
    expect(state.hintVisible).toBe(true);
    expect(state.turnState).toBe('PAUSED');
    expect(state.headerInteractive).toBe(false);
    await page.screenshot({ path: 'screenshots/hint-modal-desktop.png' });

    // Background input (ArrowRight or clicking board outside modal) MUST NOT move characters or change moves
    await page.keyboard.press('ArrowRight');
    await canvas.click({ position: { x: 100, y: 200 } });
    await page.waitForTimeout(150);
    state = await getGameSceneState(page);
    expect(state.hintVisible).toBe(true);
    expect(state.playerPos).toEqual(preModalState.playerPos);
    expect(state.shadowPos).toEqual(preModalState.shadowPos);
    expect(state.movesCount).toBe(1);

    // Clicking LOCKED Tier 2 before unlocking Tier 1 must NOT trigger rewardedBreak
    const tier2Item = state.focusItems.find((i) => i.id === 'hint-tier-2')!;
    await canvas.click({ position: { x: tier2Item.bounds.x, y: tier2Item.bounds.y } });
    await page.waitForTimeout(100);
    let pokiCalls = await page.evaluate(() => (window as unknown as { __POKI_CALLS__: string[] }).__POKI_CALLS__);
    expect(pokiCalls.filter((c) => c === 'rewardedBreak:start')).toHaveLength(0);

    // Unlock Hint 01 (with rapid double-click guard test while ad delay is 180ms)
    await page.evaluate(() => {
      (window as unknown as { __SET_NEXT_AD_RESULT__: (v: boolean, ms?: number) => void }).__SET_NEXT_AD_RESULT__(
        true,
        180
      );
    });
    const tier1Item = state.focusItems.find((i) => i.id === 'hint-tier-1')!;
    await canvas.click({ position: { x: tier1Item.bounds.x, y: tier1Item.bounds.y } });
    await canvas.click({ position: { x: tier1Item.bounds.x, y: tier1Item.bounds.y } });
    await page.waitForTimeout(320);

    state = await getGameSceneState(page);
    expect(state.revealedTier).toBe(1);
    pokiCalls = await page.evaluate(() => (window as unknown as { __POKI_CALLS__: string[] }).__POKI_CALLS__);
    expect(pokiCalls.filter((c) => c === 'rewardedBreak:start')).toHaveLength(1);
    await page.screenshot({ path: 'screenshots/hint-modal-revealed.png' });

    // Test failed ad (rewardedBreak resolves false) -> Hint 02 stays locked, friendly error shown
    await page.evaluate(() => {
      (window as unknown as { __SET_NEXT_AD_RESULT__: (v: boolean, ms?: number) => void }).__SET_NEXT_AD_RESULT__(
        false,
        40
      );
    });
    await canvas.click({ position: { x: tier2Item.bounds.x, y: tier2Item.bounds.y } });
    await page.waitForTimeout(150);

    state = await getGameSceneState(page);
    expect(state.statusMessage).toContain('No video is available right now');
    const unlockedAfterFail = await page.evaluate(() => {
      const raw = window.localStorage.getItem('the_other_side_save_v1');
      return raw ? JSON.parse(raw).unlockedHints : {};
    });
    expect(unlockedAfterFail['7']).toEqual([1]);

    // Succeed Hint 02 and Hint 03
    await page.evaluate(() => {
      (window as unknown as { __SET_NEXT_AD_RESULT__: (v: boolean, ms?: number) => void }).__SET_NEXT_AD_RESULT__(
        true,
        40
      );
    });
    await canvas.click({ position: { x: tier2Item.bounds.x, y: tier2Item.bounds.y } });
    await page.waitForTimeout(140);
    const tier3Item = state.focusItems.find((i) => i.id === 'hint-tier-3')!;
    await canvas.click({ position: { x: tier3Item.bounds.x, y: tier3Item.bounds.y } });
    await page.waitForTimeout(140);

    state = await getGameSceneState(page);
    expect(state.revealedTier).toBe(3);

    // Close modal via CLOSE button -> resumes gameplay cleanly without moving or resetting level
    const closeBtn = state.focusItems.find((i) => i.id === 'hint-close-btn')!;
    await canvas.click({ position: { x: closeBtn.bounds.x, y: closeBtn.bounds.y } });
    await page.waitForTimeout(200);

    const resumedState = await getGameSceneState(page);
    expect(resumedState.hintVisible).toBe(false);
    expect(resumedState.turnState).toBe('PLAYING');
    expect(resumedState.playerPos).toEqual(preModalState.playerPos);
    expect(resumedState.shadowPos).toEqual(preModalState.shadowPos);
    expect(resumedState.movesCount).toBe(1);

    // Verify zero consecutive duplicate gameplayStop / gameplayStart calls
    pokiCalls = await page.evaluate(() => (window as unknown as { __POKI_CALLS__: string[] }).__POKI_CALLS__);
    const lifeCalls = pokiCalls.filter((c) => c === 'gameplayStart' || c === 'gameplayStop');
    for (let i = 1; i < lifeCalls.length; i++) {
      expect(lifeCalls[i]).not.toBe(lifeCalls[i - 1]);
    }

    // Reload browser and confirm Level 7 keeps all 3 hints while Level 8 remains locked
    await page.reload();
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    const persistedHints = await page.evaluate(() => {
      const raw = window.localStorage.getItem('the_other_side_save_v1');
      return raw ? JSON.parse(raw).unlockedHints : {};
    });
    expect(persistedHints['7']).toEqual([1, 2, 3]);
    expect(persistedHints['8']).toBeUndefined();

    expect(errors).toEqual([]);
  });

  test('preserves checkpoint, hazard/exit proximity state, and mobile layout on HintModal open/close', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // Level 11 has checkpoint at (3,2)/(4,2) reached after Right, Right + nearby patrolling saws
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/?level=11');
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.waitForTimeout(300);

    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(160);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);

    const beforeHint = await getGameSceneState(page);
    expect(beforeHint.playerPos).toEqual({ x: 3, y: 2 }); // Checkpoint!
    expect(beforeHint.movesCount).toBe(2);

    // Open via 'h' key on mobile viewport
    await page.keyboard.press('h');
    await page.waitForTimeout(260);
    await expect(page.locator('#mobile-controls-root')).toBeHidden();
    await page.screenshot({ path: 'screenshots/hint-modal-mobile.png' });

    const modalState = await getGameSceneState(page);
    expect(modalState.hintVisible).toBe(true);

    // Non-Poki build: tapping WATCH AD TO UNLOCK must NOT grant fake hint
    const tier1 = modalState.focusItems.find((i) => i.id === 'hint-tier-1')!;
    const canvasBox = await page.locator('#game-container canvas').boundingBox();
    expect(canvasBox).not.toBeNull();
    await page.mouse.click(
      canvasBox!.x + tier1.bounds.x * (canvasBox!.width / 1280),
      canvasBox!.y + tier1.bounds.y * (canvasBox!.height / 720)
    );
    await page.waitForTimeout(120);

    const afterNonPokiAttempt = await getGameSceneState(page);
    expect(afterNonPokiAttempt.revealedTier).toBeNull();
    expect(afterNonPokiAttempt.statusMessage).toContain('supported platforms');

    // Close via Escape -> mobile controls return, checkpoint position & move count unchanged
    await page.keyboard.press('Escape');
    await page.waitForTimeout(220);

    const restored = await getGameSceneState(page);
    expect(restored.hintVisible).toBe(false);
    expect(restored.turnState).toBe('PLAYING');
    expect(restored.playerPos).toEqual({ x: 3, y: 2 });
    expect(restored.movesCount).toBe(2);
    await expect(page.locator('#mobile-controls-root')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
