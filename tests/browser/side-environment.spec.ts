import { test, expect } from '@playwright/test';

const ENV_VIEWPORTS = [
  { name: 'desktop-1366x768', width: 1366, height: 768 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080 },
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'ultrawide-2560x1080', width: 2560, height: 1080 },
  { name: 'tablet-1024x768', width: 1024, height: 768 },
  { name: 'mobile-landscape-844x390', width: 844, height: 390 },
  { name: 'mobile-portrait-390x844', width: 390, height: 844 },
];

type PhaserDebugGame = {
  scene: {
    getScene: (key: string) => Record<string, unknown> | undefined;
    isActive: (key: string) => boolean;
  };
};

test.describe('Full-Screen Environment, Viewport Border & Preserved Game Dimensions', () => {
  test('preserves exact 16:9 game dimensions across viewports and captures side environment screenshots', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('/?level=6');
    await page.waitForFunction(() =>
      Boolean((window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'))
    );

    for (const vp of ENV_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(350);

      const metrics = await page.evaluate(() => {
        const gameCanvas = document.querySelector('#game-container canvas') as HTMLCanvasElement | null;
        const backdropCanvas = document.getElementById('backdrop-canvas') as HTMLCanvasElement | null;
        if (!gameCanvas || !backdropCanvas) return null;

        const rect = gameCanvas.getBoundingClientRect();
        const style = getComputedStyle(backdropCanvas);
        return {
          internalW: gameCanvas.width,
          internalH: gameCanvas.height,
          rectW: rect.width,
          rectH: rect.height,
          rectLeft: rect.left,
          rectTop: rect.top,
          aspect: rect.width / Math.max(1, rect.height),
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          overflowY: document.documentElement.scrollHeight > window.innerHeight,
          pointerEvents: style.pointerEvents,
          backdropW: backdropCanvas.getBoundingClientRect().width,
          backdropH: backdropCanvas.getBoundingClientRect().height,
        };
      });

      expect(metrics, `Missing canvas metrics on ${vp.name}`).not.toBeNull();
      // Preserve exact logical game resolution 1280x720 and exact 16:9 aspect ratio
      expect(metrics!.internalW).toBe(1280);
      expect(metrics!.internalH).toBe(720);
      expect(Math.abs(metrics!.aspect - 16 / 9)).toBeLessThan(0.02);
      expect(metrics!.overflowX).toBe(false);
      expect(metrics!.overflowY).toBe(false);
      expect(metrics!.pointerEvents).toBe('none');
      expect(metrics!.backdropW).toBeGreaterThanOrEqual(vp.width - 1);
      expect(metrics!.backdropH).toBeGreaterThanOrEqual(vp.height - 1);

      await page.screenshot({ path: `screenshots/env-${vp.name}.png` });
    }

    expect(errors).toHaveLength(0);
  });

  test('verifies left and right side environments animate continuously during gameplay without blocking input', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/?level=1');
    await page.waitForFunction(() =>
      Boolean((window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.isActive('GameScene'))
    );
    await page.waitForTimeout(350);

    // Verify surrounding left/right side panels animate over time in BackdropRenderer without touching gameplay
    const sampleBackdropSides = async () =>
      page.evaluate(() => {
        const bg = document.getElementById('backdrop-canvas') as HTMLCanvasElement | null;
        if (!bg) return null;
        const ctx = bg.getContext('2d');
        if (!ctx) return null;
        const leftData = ctx.getImageData(0, 0, Math.max(10, Math.floor(bg.width * 0.08)), bg.height).data;
        const rightStart = Math.floor(bg.width * 0.92);
        const rightData = ctx.getImageData(rightStart, 0, Math.max(10, bg.width - rightStart), bg.height).data;
        let leftSum = 0;
        let rightSum = 0;
        for (let i = 0; i < leftData.length; i += 16) leftSum += leftData[i] + leftData[i + 1] + leftData[i + 2];
        for (let i = 0; i < rightData.length; i += 16) rightSum += rightData[i] + rightData[i + 1] + rightData[i + 2];
        return { leftSum, rightSum };
      });

    const t0 = await sampleBackdropSides();
    await page.waitForTimeout(550);
    const t1 = await sampleBackdropSides();

    expect(t0).not.toBeNull();
    expect(t1).not.toBeNull();
    expect(t1!.leftSum).not.toBe(t0!.leftSum);
    expect(t1!.rightSum).not.toBe(t0!.rightSum);

    // Verify game controls remain 100% responsive (solve Level 1 via keyboard & mobile right button)
    await page.locator('#btn-mobile-right').tap();
    await page.waitForTimeout(200);
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(220);
    }
    await page.waitForTimeout(320);

    const won = await page.evaluate(() =>
      Boolean(
        (
          (window as unknown as { __PHASER_GAME__?: PhaserDebugGame }).__PHASER_GAME__?.scene.getScene('GameScene') as {
            winModal?: { isVisible: () => boolean };
          }
        )?.winModal?.isVisible()
      )
    );
    expect(won).toBe(true);
  });
});
