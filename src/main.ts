import Phaser from 'phaser';
import { createGameConfig } from './core/config';
import { pokiBridge } from './poki/PokiIntegration';
import { BackdropRenderer } from './rendering/BackdropRenderer';

export function initializeGame(): Phaser.Game {
  return new Phaser.Game(createGameConfig());
}

function registerOfflineServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!window.location.protocol.startsWith('http')) return;
  // Register only in production bundles after window load to avoid competing with initial boot
  const metaEnv = (import.meta as unknown as { env?: { DEV?: boolean } }).env;
  if (metaEnv?.DEV) return;

  window.addEventListener(
    'load',
    () => {
      try {
        void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
          // Graceful non-blocking fallback in strict sandboxed iframes
        });
      } catch {
        // Non-blocking fallback
      }
    },
    { once: true }
  );
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'DOMContentLoaded',
    async () => {
      if ((window as any).__PHASER_GAME__) return;

      // Start ambient dual-world backdrop filling mobile/display edges
      BackdropRenderer.init();
      registerOfflineServiceWorker();

      // Initialize Poki SDK concurrently so slow ad/CDN networks never block first paint
      void pokiBridge.init();
      if ((window as any).__PHASER_GAME__) return;

      const game = initializeGame();
      (window as any).__PHASER_GAME__ = game;
      (window as any).game = game;

      // Refresh Phaser scale manager on browser resize or device rotation
      let lastContainerW = 0;
      let lastContainerH = 0;
      const checkResize = () => {
        if (!game || !game.scale) return;
        game.scale.refresh();
      };

      let resizeTimer1: number | null = null;
      let resizeTimer2: number | null = null;
      const triggerResponsiveUpdate = () => {
        checkResize();
        if (resizeTimer1) window.clearTimeout(resizeTimer1);
        if (resizeTimer2) window.clearTimeout(resizeTimer2);
        // Schedule follow-ups to catch delayed mobile layout reflows (e.g. Android Chrome address bar and orientation animation)
        resizeTimer1 = window.setTimeout(checkResize, 150);
        resizeTimer2 = window.setTimeout(checkResize, 400);
      };

      window.addEventListener('resize', triggerResponsiveUpdate, { passive: true });
      window.addEventListener('orientationchange', triggerResponsiveUpdate, { passive: true });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', triggerResponsiveUpdate, { passive: true });
      }

      // Modern layout observer for container bounds
      const container = document.getElementById('game-container');
      if (container && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (entry) {
            const w = Math.round(entry.contentRect.width);
            const h = Math.round(entry.contentRect.height);
            if (w === lastContainerW && h === lastContainerH) return;
            lastContainerW = w;
            lastContainerH = h;
          }
          checkResize();
        });
        ro.observe(container);
      }
    },
    { once: true }
  );
}
