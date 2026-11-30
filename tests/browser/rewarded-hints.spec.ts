import { test, expect, Page } from '@playwright/test';

interface DebugScene {
  session?: {
    player: { position: { x: number; y: number } };
    shadow: { position: { x: number; y: number } };
    turnEngine: { state: string };
  };
  movesCount?: number;
  header?: {
    isInteractiveEnabled?: boolean;
  };
  hintModal?: {
    isVisible: () => boolean;
    revealedTier: number | null;
    statusMessage: string;
    balanceText?: { text: string };
    tierRows?: Array<{ tier: number; btnText: { text: string } }>;
    focusItems: Array<{
      id: string;
      getBounds: () => { x: number; y: number; width: number; height: number };
    }>;
    isAdInProgress: () => boolean;
  };
}

interface DebugGame {
  scene: {
    isActive: (k: string) => boolean;
    getScene: (k: string) => DebugScene | undefined;
  };
}

async function getHintModalSnapshot(page: Page) {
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
      balanceLabel: gs?.hintModal?.balanceText?.text ?? '',
      tierButtons:
        gs?.hintModal?.tierRows?.map((r) => ({ tier: r.tier, label: r.btnText.text })) ?? [],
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

test.describe('Global 3-Free-Credit & Poki Rewarded Hint System', () => {
  test('spends 1 credit each across Levels 1, 5, 10 -> hits NO FREE HINTS LEFT -> rewarded ad unlocks & failures + persistence', async ({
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

    // 1. LEVEL 1: Start with FREE HINTS REMAINING: 3 / 3 -> spend 1st free hint
    await page.goto('/?level=1');
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.evaluate(() => {
      const bridge = (window as unknown as { __POKI_BRIDGE__?: { setPokiBuildEnabled: (v: boolean) => void } })
        .__POKI_BRIDGE__;
      bridge?.setPokiBuildEnabled(true);
    });

    const canvas = page.locator('#game-container canvas');
    await canvas.click({ position: { x: 1014, y: 34 } }); // HUD HINT button
    await page.waitForTimeout(260);

    let snap = await getHintModalSnapshot(page);
    expect(snap.balanceLabel).toBe('FREE HINTS REMAINING: 3 / 3');
    expect(snap.tierButtons[0].label).toBe('USE FREE HINT');
    expect(snap.tierButtons[1].label).toBe('LOCKED');

    // Click Tier 1 rapidly twice -> should spend ONLY 1 credit (remaining = 2 / 3), ZERO ads!
    const t1 = snap.focusItems.find((i) => i.id === 'hint-tier-1')!;
    await canvas.click({ position: { x: t1.bounds.x, y: t1.bounds.y } });
    await canvas.click({ position: { x: t1.bounds.x, y: t1.bounds.y } });
    await page.waitForTimeout(220);

    snap = await getHintModalSnapshot(page);
    expect(snap.balanceLabel).toBe('FREE HINTS REMAINING: 2 / 3');
    expect(snap.revealedTier).toBe(1);
    expect(snap.tierButtons[0].label).toBe('HIDE HINT');
    expect(snap.tierButtons[1].label).toBe('USE FREE HINT');

    let pokiCalls = await page.evaluate(() => (window as unknown as { __POKI_CALLS__: string[] }).__POKI_CALLS__);
    expect(pokiCalls.filter((c) => c === 'rewardedBreak:start')).toHaveLength(0);

    // 2. Restart Level 1 & Refresh -> credits remain 2 / 3, Hint 01 shows REVEAL HINT cleanly at zero cost!
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.keyboard.press('r');
    await page.waitForTimeout(300);
    await page.reload();
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.keyboard.press('h');
    await page.waitForTimeout(240);
    snap = await getHintModalSnapshot(page);
    expect(snap.balanceLabel).toBe('FREE HINTS REMAINING: 2 / 3');
    expect(snap.tierButtons[0].label).toBe('REVEAL HINT');
    // Click REVEAL HINT -> reveals clue with STILL 2 / 3 credits remaining!
    await canvas.click({ position: { x: t1.bounds.x, y: t1.bounds.y } });
    await page.waitForTimeout(200);
    snap = await getHintModalSnapshot(page);
    expect(snap.revealedTier).toBe(1);
    expect(snap.balanceLabel).toBe('FREE HINTS REMAINING: 2 / 3');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(180);

    // 3. LEVEL 5: spend 2nd free hint -> 1 / 3 remaining
    await page.goto('/?level=5');
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.keyboard.press('h');
    await page.waitForTimeout(240);
    await canvas.click({ position: { x: t1.bounds.x, y: t1.bounds.y } });
    await page.waitForTimeout(220);
    snap = await getHintModalSnapshot(page);
    expect(snap.balanceLabel).toBe('FREE HINTS REMAINING: 1 / 3');
    await page.screenshot({ path: 'screenshots/hint-modal-desktop.png' });

    // 4. LEVEL 10: spend 3rd free hint -> NO FREE HINTS LEFT & Hint 02 switches to WATCH AD TO UNLOCK!
    await page.goto('/?level=10');
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.evaluate(() => {
      const bridge = (window as unknown as { __POKI_BRIDGE__?: { setPokiBuildEnabled: (v: boolean) => void } })
        .__POKI_BRIDGE__;
      bridge?.setPokiBuildEnabled(true);
    });
    await page.keyboard.press('h');
    await page.waitForTimeout(240);
    await canvas.click({ position: { x: t1.bounds.x, y: t1.bounds.y } });
    await page.waitForTimeout(220);

    snap = await getHintModalSnapshot(page);
    expect(snap.balanceLabel).toBe('NO FREE HINTS LEFT');
    expect(snap.tierButtons[0].label).toBe('HIDE HINT');
    expect(snap.tierButtons[1].label).toBe('WATCH AD TO UNLOCK');

    // Test failed/skipped ad (`false`) -> grants nothing, shows friendly notice
    await page.evaluate(() => {
      (window as unknown as { __SET_NEXT_AD_RESULT__: (v: boolean, ms?: number) => void }).__SET_NEXT_AD_RESULT__(
        false,
        40
      );
    });
    const t2 = snap.focusItems.find((i) => i.id === 'hint-tier-2')!;
    await canvas.click({ position: { x: t2.bounds.x, y: t2.bounds.y } });
    await page.waitForTimeout(200);
    snap = await getHintModalSnapshot(page);
    expect(snap.statusMessage).toContain('No video is available right now');
    expect(snap.tierButtons[1].label).toBe('WATCH AD TO UNLOCK');

    // Test successful rewarded ad (`true`) with double-click protection -> unlocks Hint 02 once!
    await page.evaluate(() => {
      (window as unknown as { __SET_NEXT_AD_RESULT__: (v: boolean, ms?: number) => void }).__SET_NEXT_AD_RESULT__(
        true,
        160
      );
    });
    await canvas.click({ position: { x: t2.bounds.x, y: t2.bounds.y } });
    await canvas.click({ position: { x: t2.bounds.x, y: t2.bounds.y } });
    await page.waitForTimeout(300);

    snap = await getHintModalSnapshot(page);
    expect(snap.revealedTier).toBe(2);
    expect(snap.tierButtons[1].label).toBe('HIDE HINT');
    expect(snap.tierButtons[2].label).toBe('WATCH AD TO UNLOCK');
    await page.screenshot({ path: 'screenshots/hint-modal-revealed.png' });

    // Confirm Poki lifecycle never emitted duplicate consecutive gameplayStop/gameplayStart
    pokiCalls = await page.evaluate(() => (window as unknown as { __POKI_CALLS__: string[] }).__POKI_CALLS__);
    expect(pokiCalls.filter((c) => c === 'rewardedBreak:start')).toHaveLength(2); // 1 false + 1 true
    const life = pokiCalls.filter((c) => c === 'gameplayStart' || c === 'gameplayStop');
    for (let i = 1; i < life.length; i++) {
      expect(life[i]).not.toBe(life[i - 1]);
    }

    // Close and verify clean gameplay resumption + persistent save across reload
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const saveCheck = await page.evaluate(() => {
      const raw = window.localStorage.getItem('the_other_side_save_v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(saveCheck.freeHintsRemaining).toBe(0);
    expect(saveCheck.rewardedHintUnlocks).toBe(1);
    expect(saveCheck.unlockedHints['1']).toEqual([1]);
    expect(saveCheck.unlockedHints['5']).toEqual([1]);
    expect(saveCheck.unlockedHints['10']).toEqual([1, 2]);
    expect(errors).toEqual([]);
  });

  test('spends all 3 free hints on Level 1, preserves checkpoint/state on Level 11, and handles non-Poki fallback cleanly', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/?level=1');
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.keyboard.press('h');
    await page.waitForTimeout(240);

    const box = await page.locator('#game-container canvas').boundingBox();
    expect(box).not.toBeNull();

    // Spend all 3 free hints right on Level 1 (non-Poki platform!)
    for (const id of ['hint-tier-1', 'hint-tier-2', 'hint-tier-3']) {
      const snap = await getHintModalSnapshot(page);
      const item = snap.focusItems.find((i) => i.id === id)!;
      await page.mouse.click(
        box!.x + item.bounds.x * (box!.width / 1280),
        box!.y + item.bounds.y * (box!.height / 720)
      );
      await page.waitForTimeout(220);
    }

    const afterThree = await getHintModalSnapshot(page);
    expect(afterThree.balanceLabel).toBe('NO FREE HINTS LEFT');
    expect(afterThree.revealedTier).toBe(3);

    // Move to Level 11, reach checkpoint (Right, Right), open HintModal -> WATCH AD TO UNLOCK on non-Poki grants nothing!
    await page.goto('/?level=11');
    await page.waitForFunction(
      () => (window as unknown as { __PHASER_GAME__?: DebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'),
      { timeout: 15000 }
    );
    await page.waitForTimeout(250);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(160);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);

    await page.keyboard.press('h');
    await page.waitForTimeout(250);
    const l11Snap = await getHintModalSnapshot(page);
    expect(l11Snap.balanceLabel).toBe('NO FREE HINTS LEFT');
    expect(l11Snap.tierButtons[0].label).toBe('WATCH AD TO UNLOCK');

    const t1 = l11Snap.focusItems.find((i) => i.id === 'hint-tier-1')!;
    const box11 = await page.locator('#game-container canvas').boundingBox();
    await page.mouse.click(
      box11!.x + t1.bounds.x * (box11!.width / 1280),
      box11!.y + t1.bounds.y * (box11!.height / 720)
    );
    await page.waitForTimeout(200);

    const nonPokiSnap = await getHintModalSnapshot(page);
    expect(nonPokiSnap.revealedTier).toBeNull();
    expect(nonPokiSnap.statusMessage).toContain('supported platforms');
    await page.screenshot({ path: 'screenshots/hint-modal-mobile.png' });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(220);
    const resumed = await getHintModalSnapshot(page);
    expect(resumed.turnState).toBe('PLAYING');
    expect(resumed.playerPos).toEqual({ x: 3, y: 2 });
    expect(resumed.movesCount).toBe(2);
    await expect(page.locator('#mobile-controls-root')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
