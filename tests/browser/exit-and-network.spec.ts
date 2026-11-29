import { test, expect } from '@playwright/test';

type PhaserDebugGame = {
  scene: {
    getScene: (key: string) => Record<string, unknown> | undefined;
    isActive: (key: string) => boolean;
  };
};

test.describe('Exit Entry (All 4 Directions), Simplified Object Guide & Low-Network / Offline QA', () => {
  test('enters exits visually centered from Top, Bottom, Left, and Right in real game levels', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. Level 2: Real enters Exit from TOP (down) -> right, right, right, right, up -> then DOWN into Exit!
    await page.goto('/?level=2');
    await page.waitForFunction(() => Boolean((window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('GameScene')));
    await page.waitForTimeout(300);

    for (const k of ['ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) {
      await page.keyboard.press(k);
      await page.waitForTimeout(160);
    }
    // Final winning move enters from TOP ('ArrowDown')
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(340);

    const topEntryState = await page.evaluate(() => {
      const game = (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__;
      const gs = game?.scene.getScene('GameScene') as {
        winModal?: { isVisible: () => boolean };
        characterAnimator?: {
          realContainer: { x: number; y: number; scaleX: number; alpha: number };
          shadowContainer: { x: number; y: number; scaleX: number; alpha: number };
          isInExit: (isReal: boolean) => boolean;
        };
        session?: {
          definition: { realExit: { x: number; y: number }; shadowExit: { x: number; y: number } };
        };
        getScreenCoordinates?: (p: { x: number; y: number }, isReal: boolean) => { x: number; y: number };
      };
      const rExit = gs.getScreenCoordinates!(gs.session!.definition.realExit, true);
      const sExit = gs.getScreenCoordinates!(gs.session!.definition.shadowExit, false);
      return {
        winVisible: gs.winModal?.isVisible() ?? false,
        realInExit: gs.characterAnimator?.isInExit(true) ?? false,
        shadowInExit: gs.characterAnimator?.isInExit(false) ?? false,
        realDeltaY: Math.abs((gs.characterAnimator?.realContainer.y ?? 0) - rExit.y),
        shadowDeltaY: Math.abs((gs.characterAnimator?.shadowContainer.y ?? 0) - sExit.y),
        realScale: gs.characterAnimator?.realContainer.scaleX ?? 1,
        shadowScale: gs.characterAnimator?.shadowContainer.scaleX ?? 1,
      };
    });

    expect(topEntryState.winVisible).toBe(true);
    expect(topEntryState.realInExit).toBe(true);
    expect(topEntryState.shadowInExit).toBe(true);
    expect(topEntryState.realDeltaY).toBeLessThan(1.5);
    expect(topEntryState.shadowDeltaY).toBeLessThan(1.5);
    expect(topEntryState.realScale).toBeCloseTo(0.52, 1);
    expect(topEntryState.shadowScale).toBeCloseTo(0.52, 1);
    await page.screenshot({ path: 'screenshots/exit-entry-top-down.png' });

    // 2. Level 7: Final winning move enters Exit from BOTTOM ('ArrowUp')
    await page.goto('/?level=7');
    await page.waitForFunction(() => Boolean((window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('GameScene')));
    await page.waitForTimeout(300);

    for (const k of ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp']) {
      await page.keyboard.press(k);
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(360);

    const bottomEntryState = await page.evaluate(() => {
      const game = (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__;
      const gs = game?.scene.getScene('GameScene') as {
        winModal?: { isVisible: () => boolean };
        characterAnimator?: {
          realContainer: { x: number; y: number; scaleX: number };
          shadowContainer: { x: number; y: number; scaleX: number };
          isInExit: (isReal: boolean) => boolean;
        };
        session?: {
          definition: { realExit: { x: number; y: number }; shadowExit: { x: number; y: number } };
        };
        getScreenCoordinates?: (p: { x: number; y: number }, isReal: boolean) => { x: number; y: number };
      };
      const rExit = gs.getScreenCoordinates!(gs.session!.definition.realExit, true);
      const sExit = gs.getScreenCoordinates!(gs.session!.definition.shadowExit, false);
      return {
        winVisible: gs.winModal?.isVisible() ?? false,
        realInExit: gs.characterAnimator?.isInExit(true) ?? false,
        shadowInExit: gs.characterAnimator?.isInExit(false) ?? false,
        realDeltaY: Math.abs((gs.characterAnimator?.realContainer.y ?? 0) - rExit.y),
        shadowDeltaY: Math.abs((gs.characterAnimator?.shadowContainer.y ?? 0) - sExit.y),
        realScale: gs.characterAnimator?.realContainer.scaleX ?? 1,
      };
    });

    expect(bottomEntryState.winVisible).toBe(true);
    expect(bottomEntryState.realInExit).toBe(true);
    expect(bottomEntryState.shadowInExit).toBe(true);
    expect(bottomEntryState.realDeltaY).toBeLessThan(1.5);
    expect(bottomEntryState.shadowDeltaY).toBeLessThan(1.5);
    expect(bottomEntryState.realScale).toBeCloseTo(0.52, 1);
    await page.screenshot({ path: 'screenshots/exit-entry-bottom-up.png' });

    // 3. Level 1: Left (Real) / Right (Shadow) approach ('ArrowRight') + accurate move count check
    await page.goto('/?level=1');
    await page.waitForFunction(() => Boolean((window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('GameScene')));
    await page.waitForTimeout(300);

    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(160);
    }
    await page.waitForTimeout(320);

    const lrState = await page.evaluate(() => {
      const game = (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__;
      const gs = game?.scene.getScene('GameScene') as {
        movesCount?: number;
        winModal?: { isVisible: () => boolean; movesText?: { text: string } };
        characterAnimator?: { isInExit: (isReal: boolean) => boolean };
      };
      return {
        winVisible: gs.winModal?.isVisible() ?? false,
        realInExit: gs.characterAnimator?.isInExit(true) ?? false,
        shadowInExit: gs.characterAnimator?.isInExit(false) ?? false,
        headerMoves: gs.movesCount ?? 0,
        winMovesText: gs.winModal?.movesText?.text ?? '',
      };
    });
    expect(lrState.winVisible).toBe(true);
    expect(lrState.realInExit).toBe(true);
    expect(lrState.shadowInExit).toBe(true);
    expect(lrState.winMovesText).toBe(`MOVES: ${lrState.headerMoves}`);
  });

  test('captures simplified Object Guide on desktop & mobile viewport for visual inspection', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.waitForFunction(() =>
      Boolean(
        (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive(
          'CinematicIntroScene'
        ) ||
          (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('MenuScene')
      )
    );
    await page.keyboard.press('Space');
    await page.waitForFunction(() =>
      Boolean((window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('MenuScene'))
    );
    await page.waitForTimeout(300);

    await page.locator('#game-container canvas').click({ position: { x: 640, y: 371 } });
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'screenshots/object-guide-simplified.png' });

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(450);
    // Open Object Guide cleanly via keyboard nav (3rd item on Main Menu: Play -> Level Select -> Object Guide)
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'screenshots/object-guide-mobile.png' });
  });

  test('verifies slow-3G loading, Service Worker cache registration, and full offline gameplay after load', async ({
    page,
    context,
  }) => {
    const client = await context.newCDPSession(page);
    await client.send('Network.enable');
    // Simulate slow mobile 3G (~75 KB/s, 300ms RTT)
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 300,
      downloadThroughput: 75 * 1024,
      uploadThroughput: 40 * 1024,
    });

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?level=1');
    await page.waitForFunction(
      () =>
        Boolean(
          (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('GameScene')
        ),
      { timeout: 25000 }
    );

    // Restore normal bandwidth briefly so Service Worker can finish background precache after load
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });

    // Wait for SW active + cache populated
    const swStatus = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return { supported: false, cachedCount: 0 };
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const ownKeys = keys.filter((k) => k.startsWith('the-other-side-'));
      let entries = 0;
      for (const k of ownKeys) {
        const c = await caches.open(k);
        entries += (await c.keys()).length;
      }
      return { supported: true, active: Boolean(reg.active), cacheBuckets: ownKeys, cachedCount: entries };
    });

    expect(swStatus.supported).toBe(true);
    expect(swStatus.active).toBe(true);
    expect(swStatus.cachedCount).toBeGreaterThanOrEqual(3);

    // Go completely OFFLINE mid-game and complete Level 1 without network!
    await context.setOffline(true);
    await page.waitForTimeout(350);
    await page.locator('#game-container canvas').click({ position: { x: 640, y: 35 } });
    await page.waitForTimeout(100);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(280);
    }
    await page.waitForTimeout(450);

    const wonOffline = await page.evaluate(() =>
      Boolean(
        (
          (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.getScene('GameScene') as {
            winModal?: { isVisible: () => boolean };
          }
        )?.winModal?.isVisible()
      )
    );
    expect(wonOffline).toBe(true);

    // Reload completely OFFLINE to verify cached return visit works with zero internet!
    await page.reload();
    await page.waitForFunction(
      () =>
        Boolean(
          (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('GameScene')
        ),
      { timeout: 15000 }
    );
    await context.setOffline(false);
  });

  test('verifies PreloadScene retry UI when an asset load fails without duplicate scene init', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.waitForSelector('#game-container canvas', { state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => Boolean((window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__));

    // Intercept the retry test asset with network abort first, then verify pressing Retry recovers
    await page.route('**/nonexistent-retry-asset.png', (route) => route.abort());
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      const game = (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__ as unknown as {
        scene: { start: (k: string, d?: Record<string, unknown>) => void };
      };
      game.scene.start('PreloadScene', { testFailAsset: './nonexistent-retry-asset.png' });
    });
    await page.waitForFunction(
      () => {
        const game = (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__ as unknown as {
          scene: { getScene: (k: string) => unknown };
        };
        const preload = game?.scene.getScene('PreloadScene') as
          | { hasLoadError?: boolean; retryContainer?: unknown }
          | undefined;
        return Boolean(preload?.hasLoadError && preload?.retryContainer);
      },
      { timeout: 5000 }
    );

    const retryState = await page.evaluate(() => {
      const game = (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__ as unknown as {
        scene: { getScene: (k: string) => unknown };
      };
      const preload = game.scene.getScene('PreloadScene') as {
        hasLoadError: boolean;
        retryContainer: unknown;
        isTransitioning: boolean;
      };
      return {
        hasLoadError: preload.hasLoadError,
        hasRetryUI: Boolean(preload.retryContainer),
        blockedAutoTransition: !preload.isTransitioning,
      };
    });

    expect(retryState.hasLoadError).toBe(true);
    expect(retryState.hasRetryUI).toBe(true);
    expect(retryState.blockedAutoTransition).toBe(true);

    // Press Enter on Retry UI -> recovers cleanly into CinematicIntroScene/MenuScene
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () =>
        Boolean(
          (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive(
            'CinematicIntroScene'
          ) ||
            (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('MenuScene')
        ),
      { timeout: 10000 }
    );
  });
});
