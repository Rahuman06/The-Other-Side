/**
 * BackdropRenderer.ts
 *
 * Premium Dual-World Cinematic Background Engine for THE OTHER SIDE.
 *
 * Implements a continuous 5-layer animated environment covering the entire device viewport
 * (100vw x 100vh) across mobile phones, tablets, and widescreen displays:
 *  - Layer 1: Base Environment — Pure #FFFFFF Real World & deep obsidian #101010 Shadow World.
 *  - Layer 2: Atmospheric Gradients & Caustic Light Rays — Flowing diagonal sunlight shafts on the left;
 *             deep nebular currents & soft cyan ribbons on the right.
 *  - Layer 3: Multi-Layer Floating Particles & Motes — Soft floating dust, silver motes & glowing orbs (left);
 *             deep embers, luminous cyan sparks with halos & micro-stars (right).
 *  - Layer 4: Light Waves & Constellation Ripples — Expanding caustic water ripples (left);
 *             subtle energy trails & pulsing constellation nodes (right).
 *  - Layer 5: Central Energy Boundary — 1px sacred threshold with harmonic cyan breathing,
 *             gliding vertical light nodes, lateral ambient aura, and cross-boundary energy motes.
 *
 * Features:
 *  - 'menu' mode: Rich, living, continuous 60 FPS cinematic environment.
 *  - 'game' mode: Clean, calm solid dual-world extension matching in-game palette for zero puzzle distraction.
 *  - Object pooling with zero per-frame garbage collection allocations.
 *  - Reduced motion accessibility support (`prefers-reduced-motion`).
 *  - Tab visibility power-saving: pauses automatically when hidden, resumes without time jumps.
 *  - Instantaneous synchronous modal dimming (matching Phaser's 0.75 alpha dark overlay).
 */

import { PerformanceMonitor } from '../core/PerformanceMonitor';

export type BackdropMode = 'menu' | 'game';

export interface DualWorldThemeState {
  leftBrightness: number; // 0.0 (black) to 1.0 (pure white #FFFFFF)
  rightBrightness: number; // 0.0 (black) to 1.0 (shadow dark #101010)
  dividerAlpha: number; // 0.0 to 1.0
}

interface LightRay {
  x: number; // relative to halfW (0..1)
  width: number; // relative to canvas width
  speed: number;
  alpha: number;
  baseAlpha: number;
  phase: number;
}

interface Particle {
  x: number; // 0.0 to 1.0 relative to canvas width
  y: number; // 0.0 to 1.0 relative to canvas height
  vx: number;
  vy: number;
  baseRadius: number;
  alpha: number;
  baseAlpha: number;
  phase: number;
  swaySpeed: number;
  isRealSide: boolean;
  colorType: 'dust' | 'orb' | 'shadow' | 'cyan' | 'white' | 'boundary';
}

interface ThresholdNode {
  y: number; // 0.0 to 1.0 relative to canvas height
  speed: number;
  size: number;
  trailLength: number;
  alpha: number;
}

interface LightWave {
  x: number; // relative to canvas width
  y: number; // relative to canvas height
  radius: number;
  maxRadius: number;
  speed: number;
  alpha: number;
}

interface ConstellationPoint {
  x: number;
  y: number;
  baseAlpha: number;
  phase: number;
  radius: number;
}

interface ShadowTrail {
  x: number; // relative to canvas width (0.53 .. 0.98)
  y: number; // relative to canvas height
  vy: number;
  length: number;
  alpha: number;
  phase: number;
}

interface GeometricNode {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  size: number;
  rotation: number;
  vRot: number;
  phase: number;
  isRealSide: boolean;
}

export class BackdropRenderer {
  private static instance: BackdropRenderer | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private isRunning: boolean = false;
  private animFrameId: number | null = null;

  private mode: BackdropMode = 'menu';

  private themeState: DualWorldThemeState = {
    leftBrightness: 1.0,
    rightBrightness: 1.0,
    dividerAlpha: 0.7,
  };

  private isDimmed: boolean = false;
  private isReducedMotion: boolean = false;
  private isUserReducedMotion: boolean = false;
  private isTabVisible: boolean = true;
  private lastTime: number = 0;
  private lastRenderTime: number = 0;
  private dpr: number = 1;
  private isTouchOnlyMobile: boolean = false;

  // Cached DOM & static gradient objects (avoid per-frame reflow/allocations)
  private cachedPhaserCanvas: HTMLCanvasElement | null = null;
  private cachedVpRect = { x: 0, y: 0, w: 1280, h: 720, hasSurround: false };
  private vpDirty: boolean = true;
  private resizeObserver: ResizeObserver | null = null;
  private lastFastPathKey: string = '';
  private cachedEdgeWashKey: string = '';
  private cachedEdgeWashGrad: CanvasGradient | null = null;
  private cachedAuraKey: string = '';
  private cachedAuraGrad: CanvasGradient | null = null;
  private baseBgCanvas: HTMLCanvasElement | null = null;
  private cachedBaseBgKey: string = '';

  // Layer 2: Light Rays
  private lightRays: LightRay[] = [];

  // Layer 3: Particles & Motes + Shadow Trails
  private particles: Particle[] = [];
  private shadowTrails: ShadowTrail[] = [];
  private geometricNodes: GeometricNode[] = [];

  // Layer 4: Waves & Constellations
  private lightWaves: LightWave[] = [];
  private constellationPoints: ConstellationPoint[] = [];

  // Layer 5: Central Threshold Light Nodes
  private thresholdNodes: ThresholdNode[] = [];

  private constructor() {}

  public static getInstance(): BackdropRenderer {
    if (!BackdropRenderer.instance) {
      BackdropRenderer.instance = new BackdropRenderer();
    }
    return BackdropRenderer.instance;
  }

  public static setMode(mode: BackdropMode): void {
    const instance = BackdropRenderer.getInstance();
    if (instance.mode !== mode) {
      instance.mode = mode;
      instance.vpDirty = true;
      instance.lastFastPathKey = '';
      instance.lastRenderTime = 0;
    }
  }

  public static getMode(): BackdropMode {
    const instance = BackdropRenderer.getInstance();
    return instance.mode;
  }

  public static setDimmed(dimmed: boolean): void {
    const instance = BackdropRenderer.getInstance();
    if (instance.isDimmed !== dimmed) {
      instance.isDimmed = dimmed;
      instance.lastRenderTime = 0;
    }
  }

  public static setReducedMotion(reduced: boolean): void {
    const instance = BackdropRenderer.getInstance();
    instance.isUserReducedMotion = reduced;
  }

  public static init(): BackdropRenderer {
    const instance = BackdropRenderer.getInstance();
    instance.start();
    return instance;
  }

  public static setThemeState(state: Partial<DualWorldThemeState>): void {
    const instance = BackdropRenderer.getInstance();
    if (state.leftBrightness !== undefined) instance.themeState.leftBrightness = state.leftBrightness;
    if (state.rightBrightness !== undefined) instance.themeState.rightBrightness = state.rightBrightness;
    if (state.dividerAlpha !== undefined) instance.themeState.dividerAlpha = state.dividerAlpha;
  }

  public static resetThemeState(): void {
    const instance = BackdropRenderer.getInstance();
    instance.themeState.leftBrightness = 1.0;
    instance.themeState.rightBrightness = 1.0;
    instance.themeState.dividerAlpha = 0.7;
  }

  public start(): void {
    if (typeof window === 'undefined') return;

    this.canvas = document.getElementById('backdrop-canvas') as HTMLCanvasElement;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.id = 'backdrop-canvas';
      document.body.prepend(this.canvas);
    }

    this.ctx = this.canvas.getContext('2d', { alpha: false });
    if (!this.ctx) return;

    // Accessibility motion preference check
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.isReducedMotion = motionQuery.matches;
    motionQuery.addEventListener('change', (e) => {
      this.isReducedMotion = e.matches;
    });

    // Tab visibility handling
    document.addEventListener('visibilitychange', () => {
      this.isTabVisible = !document.hidden;
      if (this.isTabVisible) {
        this.lastTime = performance.now();
        this.lastRenderTime = 0;
        this.vpDirty = true;
      }
    });

    this.isTouchOnlyMobile =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !window.matchMedia('(pointer: fine)').matches;

    this.initPools();
    this.handleResize();

    window.addEventListener('resize', () => this.handleResize(), { passive: true });
    window.addEventListener('orientationchange', () => this.handleResize(), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.handleResize(), { passive: true });
    }
    if (typeof ResizeObserver !== 'undefined') {
      const container = document.getElementById('game-container');
      if (container) {
        this.resizeObserver = new ResizeObserver(() => {
          this.vpDirty = true;
          this.lastFastPathKey = '';
        });
        this.resizeObserver.observe(container);
      }
    }

    this.isRunning = true;
    this.lastTime = performance.now();
    this.lastRenderTime = 0;
    this.loop = this.loop.bind(this);
    this.animFrameId = requestAnimationFrame(this.loop);
  }

  private handleResize(): void {
    if (!this.canvas || !this.ctx) return;
    const w = window.innerWidth || document.documentElement.clientWidth || 1280;
    const h = window.innerHeight || document.documentElement.clientHeight || 720;
    this.dpr = this.isTouchOnlyMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    this.vpDirty = true;
    this.lastFastPathKey = '';
    this.cachedEdgeWashKey = '';
    this.cachedAuraKey = '';
    this.cachedBaseBgKey = '';
  }

  private getGameViewportRect(canvasW: number, canvasH: number): {
    x: number;
    y: number;
    w: number;
    h: number;
    hasSurround: boolean;
  } {
    if (!this.vpDirty && this.cachedPhaserCanvas && this.cachedPhaserCanvas.isConnected) {
      return this.cachedVpRect;
    }
    if (typeof document === 'undefined') {
      this.cachedVpRect = { x: 0, y: 0, w: canvasW, h: canvasH, hasSurround: false };
      this.vpDirty = false;
      return this.cachedVpRect;
    }

    if (!this.cachedPhaserCanvas || !this.cachedPhaserCanvas.isConnected) {
      this.cachedPhaserCanvas = document.querySelector('#game-container canvas') as HTMLCanvasElement | null;
      if (this.cachedPhaserCanvas && this.resizeObserver) {
        this.resizeObserver.observe(this.cachedPhaserCanvas);
      }
    }
    if (!this.cachedPhaserCanvas) {
      this.cachedVpRect = { x: 0, y: 0, w: canvasW, h: canvasH, hasSurround: false };
      // Keep vpDirty true until Phaser canvas mounts
      return this.cachedVpRect;
    }

    const rect = this.cachedPhaserCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      this.cachedVpRect = { x: 0, y: 0, w: canvasW, h: canvasH, hasSurround: false };
      return this.cachedVpRect;
    }

    const x = Math.round(rect.left * this.dpr);
    const y = Math.round(rect.top * this.dpr);
    const w = Math.round(rect.width * this.dpr);
    const h = Math.round(rect.height * this.dpr);
    const hasSurround = x >= 2 || y >= 2 || canvasW - (x + w) >= 2 || canvasH - (y + h) >= 2;

    this.cachedVpRect = { x, y, w, h, hasSurround };
    this.vpDirty = false;
    return this.cachedVpRect;
  }

  /**
   * Initializes all pre-allocated object pools once (zero per-frame allocations)
   */
  private initPools(): void {
    // 1. Layer 2: Light Rays (Real World)
    this.lightRays = [
      { x: 0.12, width: 0.16, speed: 0.00004, alpha: 0.045, baseAlpha: 0.045, phase: 0 },
      { x: 0.28, width: 0.22, speed: 0.00003, alpha: 0.038, baseAlpha: 0.038, phase: 2.1 },
      { x: 0.40, width: 0.14, speed: 0.00005, alpha: 0.05, baseAlpha: 0.05, phase: 4.3 },
    ];

    // 2. Layer 3: Particles & Motes
    this.particles = [];

    // Real World: 34 particles (dust + soft glowing orbs)
    for (let i = 0; i < 34; i++) {
      const isOrb = i < 6;
      this.particles.push({
        x: Math.random() * 0.47, // strictly in left half
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.0001,
        vy: -0.00012 - Math.random() * 0.00018, // gentle upward drift
        baseRadius: isOrb ? 4.5 + Math.random() * 4.0 : 1.2 + Math.random() * 2.0,
        alpha: isOrb ? 0.06 + Math.random() * 0.08 : 0.15 + Math.random() * 0.2,
        baseAlpha: isOrb ? 0.08 : 0.2,
        phase: Math.random() * Math.PI * 2,
        swaySpeed: 0.0008 + Math.random() * 0.0006,
        isRealSide: true,
        colorType: isOrb ? 'orb' : 'dust',
      });
    }

    // Shadow World: 42 particles (embers, cyan sparks, star motes)
    for (let i = 0; i < 42; i++) {
      const typeRand = Math.random();
      const colorType: 'shadow' | 'cyan' | 'white' =
        typeRand < 0.45 ? 'cyan' : typeRand < 0.75 ? 'shadow' : 'white';

      const isCyan = colorType === 'cyan';
      this.particles.push({
        x: 0.53 + Math.random() * 0.46, // strictly in right half
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.00012,
        vy: -0.00014 - Math.random() * 0.00022,
        baseRadius: isCyan ? 1.6 + Math.random() * 1.8 : 1.2 + Math.random() * 1.6,
        alpha: isCyan ? 0.4 + Math.random() * 0.35 : 0.2 + Math.random() * 0.3,
        baseAlpha: isCyan ? 0.55 : 0.35,
        phase: Math.random() * Math.PI * 2,
        swaySpeed: 0.001 + Math.random() * 0.0008,
        isRealSide: false,
        colorType,
      });
    }

    // Boundary Cross-World Energy Motes: 12 particles orbiting the center divider
    for (let i = 0; i < 12; i++) {
      this.particles.push({
        x: 0.5,
        y: Math.random(),
        vx: 0,
        vy: -0.00016 - Math.random() * 0.00018,
        baseRadius: 1.8 + Math.random() * 1.4,
        alpha: 0.5,
        baseAlpha: 0.55,
        phase: (i / 12) * Math.PI * 2,
        swaySpeed: 0.0014 + (i % 3) * 0.0004,
        isRealSide: false,
        colorType: 'boundary',
      });
    }

    // 3. Layer 4: Waves (Real) & Constellations (Shadow)
    this.lightWaves = [
      { x: 0.22, y: 0.55, radius: 40, maxRadius: 380, speed: 0.00012, alpha: 0.035 },
      { x: 0.35, y: 0.72, radius: 180, maxRadius: 420, speed: 0.0001, alpha: 0.03 },
    ];

    this.constellationPoints = [
      { x: 0.62, y: 0.25, baseAlpha: 0.4, phase: 0.2, radius: 2.0 },
      { x: 0.74, y: 0.38, baseAlpha: 0.5, phase: 1.8, radius: 2.2 },
      { x: 0.68, y: 0.62, baseAlpha: 0.45, phase: 3.4, radius: 1.8 },
      { x: 0.85, y: 0.52, baseAlpha: 0.55, phase: 4.9, radius: 2.4 },
      { x: 0.82, y: 0.78, baseAlpha: 0.4, phase: 2.6, radius: 2.0 },
      { x: 0.92, y: 0.32, baseAlpha: 0.48, phase: 5.7, radius: 1.9 },
    ];

    // 4. Layer 5: Threshold Traveling Light Nodes (Center Line)
    this.thresholdNodes = [
      { y: 0.15, speed: 0.00018, size: 3.2, trailLength: 85, alpha: 0.9 },
      { y: 0.65, speed: -0.00014, size: 2.8, trailLength: 70, alpha: 0.85 },
      { y: 0.9, speed: 0.00012, size: 2.4, trailLength: 60, alpha: 0.75 },
    ];

    // 5. Shadow World Subtle Energy Trails (for continuous dark surroundings)
    this.shadowTrails = [];
    for (let i = 0; i < 8; i++) {
      this.shadowTrails.push({
        x: 0.54 + (i / 8) * 0.42,
        y: Math.random(),
        vy: -0.00022 - (i % 3) * 0.00008,
        length: 22 + (i % 4) * 9,
        alpha: 0.14 + (i % 3) * 0.05,
        phase: i * 0.85,
      });
    }

    // 6. Minimalist Dual-World Geometric Ambient Lattice Nodes
    this.geometricNodes = [
      { x: 0.08, y: 0.24, size: 18, rotation: 0.2, vRot: 0.00012, phase: 0.1, isRealSide: true },
      { x: 0.24, y: 0.78, size: 22, rotation: 0.9, vRot: -0.0001, phase: 1.7, isRealSide: true },
      { x: 0.41, y: 0.16, size: 14, rotation: 0.5, vRot: 0.00015, phase: 3.1, isRealSide: true },
      { x: 0.14, y: 0.52, size: 16, rotation: 1.1, vRot: -0.00013, phase: 4.4, isRealSide: true },
      { x: 0.92, y: 0.26, size: 18, rotation: 0.4, vRot: -0.00012, phase: 0.8, isRealSide: false },
      { x: 0.76, y: 0.80, size: 22, rotation: 1.2, vRot: 0.0001, phase: 2.5, isRealSide: false },
      { x: 0.59, y: 0.15, size: 14, rotation: 0.7, vRot: -0.00015, phase: 3.9, isRealSide: false },
      { x: 0.86, y: 0.54, size: 16, rotation: 0.1, vRot: 0.00013, phase: 5.2, isRealSide: false },
    ];
  }

  private loop(now: number): void {
    if (!this.isRunning) return;

    if (!this.isTabVisible) {
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    const profile = PerformanceMonitor.getInstance().getProfile();
    const minFrameMs =
      this.mode === 'game'
        ? this.isTouchOnlyMobile
          ? Math.max(66, profile.backdropMinFrameMs)
          : Math.max(45, profile.backdropMinFrameMs)
        : this.isTouchOnlyMobile
          ? Math.max(33, profile.backdropMinFrameMs)
          : profile.backdropMinFrameMs;

    if (this.lastRenderTime > 0 && now - this.lastRenderTime < minFrameMs) {
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    const dt = Math.min(now - this.lastTime, 100);
    this.lastTime = now;
    this.lastRenderTime = now;

    const pScale =
      this.isTouchOnlyMobile && this.mode === 'game'
        ? Math.min(0.45, profile.backdropParticleScale)
        : profile.backdropParticleScale;
    this.render(now, dt, pScale);
    this.animFrameId = requestAnimationFrame(this.loop);
  }

  private render(now: number, dt: number, particleScale: number = 1.0): void {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    const halfW = Math.floor(w / 2);

    const { leftBrightness, rightBrightness, dividerAlpha } = this.themeState;
    const reduced = this.isReducedMotion || this.isUserReducedMotion;

    // Instantaneous modal dimming (keep subtle atmospheric depth rather than flat grey/black)
    const dimFactor = this.isDimmed ? 0.3 : 1.0;
    const vp = this.getGameViewportRect(w, h);
    const isGame = this.mode === 'game';

    // Fast path: full-bleed exact 16:9 gameplay screen with zero surrounding area
    if (isGame && !vp.hasSurround) {
      const leftVal = Math.round(255 * leftBrightness * dimFactor);
      const rightVal = Math.round(16 * rightBrightness * dimFactor);
      const key = `${w}:${h}:${leftVal}:${rightVal}:${dividerAlpha.toFixed(2)}:${dimFactor}`;
      if (this.lastFastPathKey === key) {
        return;
      }
      this.lastFastPathKey = key;

      ctx.fillStyle = `rgb(${leftVal}, ${leftVal}, ${leftVal})`;
      ctx.fillRect(0, 0, halfW, h);

      ctx.fillStyle = `rgb(${rightVal}, ${rightVal}, ${rightVal})`;
      ctx.fillRect(halfW, 0, w - halfW, h);

      if (dividerAlpha > 0.01) {
        ctx.strokeStyle = `rgba(51, 51, 51, ${(0.7 * dividerAlpha * dimFactor).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, Math.round(this.dpr));
        ctx.beginPath();
        ctx.moveTo(halfW, 0);
        ctx.lineTo(halfW, h);
        ctx.stroke();
      }
      return;
    }

    this.lastFastPathKey = '';
    const animateAtmosphere = !reduced;

    // =========================================================================
    // LAYER 1: BASE ENVIRONMENT (BOTH WORLDS)
    // =========================================================================

    const leftVal = Math.round(255 * leftBrightness * dimFactor);
    ctx.fillStyle = `rgb(${leftVal}, ${leftVal}, ${leftVal})`;
    ctx.fillRect(0, 0, halfW, h);

    const rightVal = Math.round(16 * rightBrightness * dimFactor);
    ctx.fillStyle = `rgb(${rightVal}, ${rightVal}, ${rightVal})`;
    ctx.fillRect(halfW, 0, w - halfW, h);

    // Clip surrounding atmosphere outside the game canvas during gameplay for zero distraction & optimal fill
    if (isGame && vp.hasSurround) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(vp.x, vp.y, vp.w, vp.h);
      ctx.clip('evenodd');
    }

    const surroundScale = isGame ? 0.85 : 1.0;
    const activeAlpha = (this.isDimmed ? 0.45 : 1.0) * surroundScale;

    if (isGame || this.isTouchOnlyMobile) {
      // Pre-bake base radial & edge-wash gradients once per dimensions/brightness to eliminate GPU fill stalls on mobile
      const baseKey = `${w}:${h}:${leftVal}:${rightVal}:${activeAlpha.toFixed(2)}`;
      if (this.cachedBaseBgKey !== baseKey) {
        if (!this.baseBgCanvas) {
          this.baseBgCanvas = document.createElement('canvas');
        }
        this.baseBgCanvas.width = w;
        this.baseBgCanvas.height = h;
        const bctx = this.baseBgCanvas.getContext('2d', { alpha: false });
        if (bctx) {
          bctx.fillStyle = `rgb(${leftVal}, ${leftVal}, ${leftVal})`;
          bctx.fillRect(0, 0, halfW, h);
          bctx.fillStyle = `rgb(${rightVal}, ${rightVal}, ${rightVal})`;
          bctx.fillRect(halfW, 0, w - halfW, h);

          if (leftBrightness > 0.1) {
            const gradR = Math.max(halfW, h) * 0.78;
            const realGrad = bctx.createRadialGradient(halfW * 0.4, h * 0.45, 10, halfW * 0.4, h * 0.45, gradR);
            realGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.55 * activeAlpha).toFixed(3)})`);
            realGrad.addColorStop(0.55, `rgba(241, 245, 249, ${(0.38 * activeAlpha).toFixed(3)})`);
            realGrad.addColorStop(1, `rgba(218, 226, 236, ${(0.41 * activeAlpha).toFixed(3)})`);
            bctx.fillStyle = realGrad;
            bctx.fillRect(0, 0, halfW, h);

            const edgeWash = bctx.createLinearGradient(0, 0, halfW, 0);
            edgeWash.addColorStop(0, `rgba(203, 213, 225, ${(0.28 * activeAlpha).toFixed(3)})`);
            edgeWash.addColorStop(0.65, `rgba(241, 245, 249, ${(0.08 * activeAlpha).toFixed(3)})`);
            edgeWash.addColorStop(1, 'rgba(255, 255, 255, 0)');
            bctx.fillStyle = edgeWash;
            bctx.fillRect(0, 0, halfW, h);
          }

          if (rightBrightness > 0.1) {
            const sGradR = Math.max(w - halfW, h) * 0.78;
            const shadowGrad = bctx.createRadialGradient(
              halfW + (w - halfW) * 0.56,
              h * 0.5,
              16,
              halfW + (w - halfW) * 0.56,
              h * 0.5,
              sGradR
            );
            shadowGrad.addColorStop(0, `rgba(14, 34, 48, ${(0.48 * activeAlpha).toFixed(3)})`);
            shadowGrad.addColorStop(0.55, `rgba(13, 18, 28, ${(0.28 * activeAlpha).toFixed(3)})`);
            shadowGrad.addColorStop(1, 'rgba(6, 8, 12, 0)');
            bctx.fillStyle = shadowGrad;
            bctx.fillRect(halfW, 0, w - halfW, h);
          }
          this.cachedBaseBgKey = baseKey;
        }
      }
      if (this.baseBgCanvas) {
        ctx.drawImage(this.baseBgCanvas, 0, 0);
      }
    } else {
      // 1a. Left Side — Soft flowing light drift & cool alabaster depth
      if (leftBrightness > 0.1) {
        const lx = animateAtmosphere
          ? halfW * 0.42 + Math.cos(now * 0.0004) * (halfW * 0.1)
          : halfW * 0.4;
        const ly = animateAtmosphere
          ? h * 0.45 + Math.sin(now * 0.0003) * (h * 0.08)
          : h * 0.45;
        const gradR = Math.max(halfW, h) * 0.78;
        const pulse = animateAtmosphere ? 0.5 + 0.5 * Math.sin(now * 0.00055) : 0.5;

        const realGrad = ctx.createRadialGradient(lx, ly, 10, lx, ly, gradR);
        realGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.55 * activeAlpha).toFixed(3)})`);
        realGrad.addColorStop(0.55, `rgba(241, 245, 249, ${(0.38 * activeAlpha).toFixed(3)})`);
        realGrad.addColorStop(1, `rgba(218, 226, 236, ${((0.35 + pulse * 0.12) * activeAlpha).toFixed(3)})`);

        ctx.fillStyle = realGrad;
        ctx.fillRect(0, 0, halfW, h);

        // Soft ambient edge wash from outer left boundary (cached gradient)
        const edgeKey = `${halfW}:${activeAlpha.toFixed(3)}`;
        if (this.cachedEdgeWashKey !== edgeKey || !this.cachedEdgeWashGrad) {
          const edgeWash = ctx.createLinearGradient(0, 0, halfW, 0);
          edgeWash.addColorStop(0, `rgba(203, 213, 225, ${(0.28 * activeAlpha).toFixed(3)})`);
          edgeWash.addColorStop(0.65, `rgba(241, 245, 249, ${(0.08 * activeAlpha).toFixed(3)})`);
          edgeWash.addColorStop(1, 'rgba(255, 255, 255, 0)');
          this.cachedEdgeWashGrad = edgeWash;
          this.cachedEdgeWashKey = edgeKey;
        }
        ctx.fillStyle = this.cachedEdgeWashGrad;
        ctx.fillRect(0, 0, halfW, h);
      }

      // 1b. Right Side — Deep noir charcoal nebula drift & subtle cyan underglow
      if (rightBrightness > 0.1) {
        const sx = animateAtmosphere
          ? halfW + (w - halfW) * 0.56 + Math.sin(now * 0.00035) * (halfW * 0.12)
          : halfW + (w - halfW) * 0.56;
        const sy = animateAtmosphere
          ? h * 0.5 + Math.cos(now * 0.00045) * (h * 0.1)
          : h * 0.5;
        const sGradR = Math.max(w - halfW, h) * 0.78;
        const pulse = animateAtmosphere ? 0.5 + 0.5 * Math.sin(now * 0.0007 + 1.4) : 0.5;

        const shadowGrad = ctx.createRadialGradient(sx, sy, 16, sx, sy, sGradR);
        shadowGrad.addColorStop(0, `rgba(14, 34, 48, ${((0.42 + pulse * 0.12) * activeAlpha).toFixed(3)})`);
        shadowGrad.addColorStop(0.55, `rgba(13, 18, 28, ${(0.28 * activeAlpha).toFixed(3)})`);
        shadowGrad.addColorStop(1, 'rgba(6, 8, 12, 0)');

        ctx.fillStyle = shadowGrad;
        ctx.fillRect(halfW, 0, w - halfW, h);
      }
    }

    // =========================================================================
    // LAYER 2: FLOWING LIGHT RAYS, ENERGY WAVES & MINIMAL GEOMETRIC PATTERNS
    // =========================================================================

    if (animateAtmosphere) {
      // Real World: Flowing diagonal sunlight shafts
      if (leftBrightness > 0.15) {
        for (let i = 0; i < this.lightRays.length; i++) {
          const ray = this.lightRays[i];
          ray.x += ray.speed * dt;
          if (ray.x > 0.54) ray.x = -0.18;

          const rayAlpha =
            (ray.baseAlpha * 1.35 + Math.sin(now * 0.0012 + ray.phase) * 0.015) *
            leftBrightness *
            activeAlpha;
          const rayX = ray.x * halfW;
          const rayW = ray.width * halfW;

          const rayGrad = ctx.createLinearGradient(rayX, 0, rayX + rayW * 1.4, h);
          rayGrad.addColorStop(0, `rgba(255, 255, 255, ${(rayAlpha * 1.3).toFixed(3)})`);
          rayGrad.addColorStop(0.5, `rgba(226, 232, 240, ${(rayAlpha * 0.85).toFixed(3)})`);
          rayGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(rayX, 0);
          ctx.lineTo(rayX + rayW, 0);
          ctx.lineTo(rayX + rayW * 0.6 + h * 0.25, h);
          ctx.lineTo(rayX - rayW * 0.4 + h * 0.25, h);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Shadow World: Soft undulating cyan energy waves
      if (rightBrightness > 0.15) {
        ctx.strokeStyle = `rgba(0, 229, 255, ${(0.045 * rightBrightness * activeAlpha).toFixed(3)})`;
        ctx.lineWidth = Math.max(20, Math.round(32 * (w / 1280)));

        const waveY1 = h * 0.34 + Math.sin(now * 0.00085) * 42;
        const waveY2 = h * 0.68 + Math.cos(now * 0.00075) * 48;

        ctx.beginPath();
        ctx.moveTo(halfW, waveY1);
        ctx.bezierCurveTo(
          halfW + (w - halfW) * 0.35,
          waveY1 - 48,
          halfW + (w - halfW) * 0.7,
          waveY1 + 48,
          w,
          waveY1 - 18
        );
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(halfW, waveY2);
        ctx.bezierCurveTo(
          halfW + (w - halfW) * 0.4,
          waveY2 + 54,
          halfW + (w - halfW) * 0.75,
          waveY2 - 36,
          w,
          waveY2 + 26
        );
        ctx.stroke();
      }
    }

    // Minimalist Dual-World Geometric Pattern Motifs (kept ultra-subtle)
    for (let i = 0; i < this.geometricNodes.length; i++) {
      const gn = this.geometricNodes[i];
      if (animateAtmosphere) {
        gn.rotation += gn.vRot * dt;
      }
      if (gn.isRealSide && leftBrightness <= 0.15) continue;
      if (!gn.isRealSide && rightBrightness <= 0.15) continue;

      const gx = gn.x * w;
      const gy = gn.y * h;
      const r = gn.size * this.dpr;
      const breath = animateAtmosphere ? 0.7 + 0.3 * Math.sin(now * 0.001 + gn.phase) : 0.85;

      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(gn.rotation);
      ctx.strokeStyle = gn.isRealSide
        ? `rgba(15, 23, 42, ${(0.045 * breath * leftBrightness * activeAlpha).toFixed(3)})`
        : `rgba(0, 229, 255, ${(0.055 * breath * rightBrightness * activeAlpha).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, this.dpr * 0.9);
      ctx.strokeRect(-r / 2, -r / 2, r, r);
      ctx.restore();
    }

    // =========================================================================
    // LAYER 3: FLOATING PARTICLES, ORBS, CYAN SPARKS & SHADOW TRAILS
    // =========================================================================

    if (animateAtmosphere) {
      const particleLimit = Math.max(8, Math.round(this.particles.length * particleScale));
      for (let i = 0; i < particleLimit; i++) {
        const p = this.particles[i];

        p.y += p.vy * (dt / 16.6);
        p.x += p.vx * (dt / 16.6);

        if (p.y < -0.05) {
          p.y = 1.05;
          if (p.colorType === 'boundary') {
            p.x = 0.5;
          } else {
            p.x = p.isRealSide ? Math.random() * 0.47 : 0.53 + Math.random() * 0.46;
          }
        } else if (p.y > 1.05) {
          p.y = -0.05;
        }

        if (p.colorType === 'boundary') {
          const orbitOffset = Math.sin(p.phase + now * p.swaySpeed) * 0.035;
          const px = (0.5 + orbitOffset) * w;
          const py = p.y * h;
          const isLeft = px < halfW;
          const baseA = p.alpha * activeAlpha;

          if (isLeft && leftBrightness > 0.1) {
            ctx.fillStyle = `rgba(30, 41, 59, ${(baseA * leftBrightness * 0.55).toFixed(3)})`;
          } else if (!isLeft && rightBrightness > 0.1) {
            ctx.fillStyle = `rgba(0, 229, 255, ${(baseA * rightBrightness * 0.8).toFixed(3)})`;
          } else {
            continue;
          }

          ctx.beginPath();
          ctx.arc(px, py, p.baseRadius * this.dpr, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        if (p.isRealSide && leftBrightness > 0.1) {
          const px = (p.x + Math.sin(now * p.swaySpeed + p.phase) * 0.012) * w;
          const py = p.y * h;
          if (px >= halfW - 2) continue;

          const a = p.alpha * leftBrightness * activeAlpha;
          if (p.colorType === 'orb') {
            const r = p.baseRadius * this.dpr * (1.0 + 0.25 * Math.sin(now * 0.002 + p.phase));
            ctx.fillStyle = `rgba(203, 213, 225, ${(a * 0.35).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(148, 163, 184, ${(a * 0.65).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, r * 0.52, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(100, 116, 139, ${(a * 0.85).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.baseRadius * this.dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (!p.isRealSide && rightBrightness > 0.1) {
          const px = (p.x + Math.sin(now * p.swaySpeed + p.phase) * 0.015) * w;
          const py = p.y * h;
          if (px <= halfW + 2) continue;

          const a = p.alpha * rightBrightness * activeAlpha;
          if (p.colorType === 'cyan') {
            ctx.fillStyle = `rgba(0, 229, 255, ${a.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.baseRadius * this.dpr, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(0, 229, 255, ${(a * 0.2).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.baseRadius * 2.2 * this.dpr, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.colorType === 'white') {
            ctx.fillStyle = `rgba(255, 255, 255, ${(a * 0.85).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.baseRadius * this.dpr, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(71, 85, 105, ${(a * 0.6).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, p.baseRadius * this.dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Faint vertical glowing Shadow trails in surrounding right field
      if (rightBrightness > 0.15) {
        const trailCount = Math.max(2, Math.round(this.shadowTrails.length * particleScale));
        for (let i = 0; i < trailCount; i++) {
          const st = this.shadowTrails[i];
          st.y += st.vy * (dt / 16.6);
          if (st.y < -0.1) st.y = 1.1;

          const tx = (st.x + Math.sin(now * 0.0007 + st.phase) * 0.008) * w;
          const ty = st.y * h;
          const tLen = st.length * this.dpr;
          const ta = st.alpha * rightBrightness * activeAlpha;

          const tGrad = ctx.createLinearGradient(tx, ty - tLen, tx, ty);
          tGrad.addColorStop(0, 'rgba(0, 229, 255, 0)');
          tGrad.addColorStop(1, `rgba(0, 229, 255, ${ta.toFixed(3)})`);
          ctx.strokeStyle = tGrad;
          ctx.lineWidth = Math.max(1, 1.2 * this.dpr);
          ctx.beginPath();
          ctx.moveTo(tx, ty - tLen);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
      }
    }

    // =========================================================================
    // LAYER 4: LIGHT WAVES (REAL) & CONSTELLATION POINTS (SHADOW)
    // =========================================================================

    if (animateAtmosphere && activeAlpha > 0.25) {
      if (leftBrightness > 0.2) {
        for (let i = 0; i < this.lightWaves.length; i++) {
          const wave = this.lightWaves[i];
          wave.radius += wave.speed * w * (dt / 16.6);
          if (wave.radius > wave.maxRadius) {
            wave.radius = 20;
          }

          const progress = wave.radius / wave.maxRadius;
          const waveA = wave.alpha * Math.sin(progress * Math.PI) * leftBrightness * activeAlpha;

          ctx.strokeStyle = `rgba(148, 163, 184, ${waveA.toFixed(3)})`;
          ctx.lineWidth = Math.max(1, this.dpr);
          ctx.beginPath();
          ctx.arc(wave.x * halfW, wave.y * h, wave.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      if (rightBrightness > 0.2) {
        const points = this.constellationPoints;
        for (let i = 0; i < points.length; i++) {
          const pt = points[i];
          const px = pt.x * w;
          const py = pt.y * h;
          const ptA =
            (pt.baseAlpha + Math.sin(now * 0.0016 + pt.phase) * 0.2) * rightBrightness * activeAlpha;

          ctx.fillStyle = `rgba(0, 229, 255, ${ptA.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, pt.radius * this.dpr, 0, Math.PI * 2);
          ctx.fill();

          if (i < points.length - 1) {
            const next = points[i + 1];
            ctx.strokeStyle = `rgba(0, 229, 255, ${(ptA * 0.14).toFixed(3)})`;
            ctx.lineWidth = 0.8 * this.dpr;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(next.x * w, next.y * h);
            ctx.stroke();
          }
        }
      }
    }

    // =========================================================================
    // LAYER 5: CENTRAL ENERGY BOUNDARY — TWO REALITIES CONNECTED
    // =========================================================================

    if (dividerAlpha > 0.01) {
      const alpha = 0.7 * dividerAlpha * (this.isDimmed ? 0.4 : 1.0);

      ctx.strokeStyle = `rgba(51, 51, 51, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, Math.round(this.dpr));
      ctx.beginPath();
      ctx.moveTo(halfW, 0);
      ctx.lineTo(halfW, h);
      ctx.stroke();

      if (animateAtmosphere && activeAlpha > 0.25) {
        const breathA = (0.32 + 0.22 * Math.sin(now * 0.0018)) * dividerAlpha * activeAlpha;
        ctx.strokeStyle = `rgba(0, 229, 255, ${breathA.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, Math.round(2 * this.dpr));
        ctx.beginPath();
        ctx.moveTo(halfW, 0);
        ctx.lineTo(halfW, h);
        ctx.stroke();

        const auraKey = `${halfW}:${this.dpr}:${activeAlpha.toFixed(3)}`;
        if (this.cachedAuraKey !== auraKey || !this.cachedAuraGrad) {
          const auraGrad = ctx.createLinearGradient(halfW - 14 * this.dpr, 0, halfW + 14 * this.dpr, 0);
          auraGrad.addColorStop(0, 'rgba(0, 229, 255, 0)');
          auraGrad.addColorStop(0.5, `rgba(0, 229, 255, ${(0.07 * activeAlpha).toFixed(3)})`);
          auraGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
          this.cachedAuraGrad = auraGrad;
          this.cachedAuraKey = auraKey;
        }

        ctx.fillStyle = this.cachedAuraGrad;
        ctx.fillRect(halfW - 14 * this.dpr, 0, 28 * this.dpr, h);

        for (let i = 0; i < this.thresholdNodes.length; i++) {
          const node = this.thresholdNodes[i];
          node.y += node.speed * (dt / 16.6);
          if (node.y > 1.1) node.y = -0.1;
          else if (node.y < -0.1) node.y = 1.1;

          const ny = node.y * h;
          const nodeAlpha = node.alpha * dividerAlpha * activeAlpha;

          const trailH = node.trailLength * (h / 720);
          const trailGrad = ctx.createLinearGradient(halfW, ny - trailH / 2, halfW, ny + trailH / 2);
          trailGrad.addColorStop(0, 'rgba(0, 229, 255, 0)');
          trailGrad.addColorStop(0.5, `rgba(0, 229, 255, ${(nodeAlpha * 0.85).toFixed(3)})`);
          trailGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');

          ctx.strokeStyle = trailGrad;
          ctx.lineWidth = Math.max(2, Math.round(2.5 * this.dpr));
          ctx.beginPath();
          ctx.moveTo(halfW, ny - trailH / 2);
          ctx.lineTo(halfW, ny + trailH / 2);
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(halfW, ny, node.size * 0.65 * this.dpr, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(0, 229, 255, ${(nodeAlpha * 0.5).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(halfW, ny, node.size * 1.8 * this.dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (isGame && vp.hasSurround) {
      ctx.restore();
    }

    // =========================================================================
    // LAYER 6: PROFESSIONAL GAME VIEWPORT BORDER (STRICTLY OUTSIDE GAME CANVAS)
    // =========================================================================
    if (vp.hasSurround && leftBrightness > 0.15 && rightBrightness > 0.15) {
      this.renderViewportBorder(ctx, w, h, halfW, vp, now, animateAtmosphere);
    }
  }

  private renderViewportBorder(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    halfW: number,
    vp: { x: number; y: number; w: number; h: number },
    now: number,
    animate: boolean
  ): void {
    const pad = Math.max(1, Math.round(1.5 * this.dpr));
    const bx = Math.max(0.5, vp.x - pad);
    const by = Math.max(0.5, vp.y - pad);
    const br = Math.min(canvasW - 0.5, vp.x + vp.w + pad);
    const bb = Math.min(canvasH - 0.5, vp.y + vp.h + pad);
    const dimMod = this.isDimmed ? 0.5 : 1.0;
    const breath = animate ? 0.85 + 0.15 * Math.sin(now * 0.0016) : 0.9;

    ctx.save();
    // Clip strictly outside the playable canvas so zero game pixels can ever be covered
    ctx.beginPath();
    ctx.rect(0, 0, canvasW, canvasH);
    ctx.rect(vp.x, vp.y, vp.w, vp.h);
    ctx.clip('evenodd');

    // 1. Soft restrained outer halo separating viewport from surrounding animated space
    ctx.lineWidth = Math.max(3, Math.round(5 * this.dpr));
    ctx.strokeStyle = `rgba(15, 23, 42, ${(0.09 * dimMod).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(halfW, by);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx, bb);
    ctx.lineTo(halfW, bb);
    ctx.stroke();

    ctx.strokeStyle = `rgba(0, 229, 255, ${(0.11 * breath * dimMod).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(halfW, by);
    ctx.lineTo(br, by);
    ctx.lineTo(br, bb);
    ctx.lineTo(halfW, bb);
    ctx.stroke();

    // 2. Crisp dual-world architectural outer border frame
    ctx.lineWidth = Math.max(1.2, 1.8 * this.dpr);
    ctx.strokeStyle = `rgba(24, 34, 48, ${(0.72 * dimMod).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(halfW, by);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx, bb);
    ctx.lineTo(halfW, bb);
    ctx.stroke();

    ctx.strokeStyle = `rgba(226, 232, 240, ${(0.42 * dimMod).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(halfW, by);
    ctx.lineTo(br, by);
    ctx.lineTo(br, bb);
    ctx.lineTo(halfW, bb);
    ctx.stroke();

    // 3. Subtle cyan inner accent along perimeter
    ctx.lineWidth = Math.max(1, this.dpr);
    ctx.strokeStyle = `rgba(0, 229, 255, ${(0.24 * breath * dimMod).toFixed(3)})`;
    ctx.strokeRect(bx, by, br - bx, bb - by);

    // 4. Precision corner brackets
    const cornerLen = Math.round(12 * this.dpr);
    const drawCorner = (cx: number, cy: number, dx: number, dy: number, isRealSide: boolean) => {
      ctx.strokeStyle = isRealSide
        ? `rgba(15, 23, 42, ${(0.88 * dimMod).toFixed(3)})`
        : `rgba(0, 229, 255, ${(0.78 * breath * dimMod).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, 2.2 * this.dpr);
      ctx.beginPath();
      ctx.moveTo(cx + dx * cornerLen, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * cornerLen);
      ctx.stroke();
    };
    drawCorner(bx, by, 1, 1, true);
    drawCorner(bx, bb, 1, -1, true);
    drawCorner(br, by, -1, 1, false);
    drawCorner(br, bb, -1, -1, false);

    // 5. Restrained central split bridge markers on top & bottom frame edges
    const tickRadius = Math.max(1.8, 2.2 * this.dpr);
    ctx.fillStyle = `rgba(0, 229, 255, ${(0.65 * breath * dimMod).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(halfW, by, tickRadius, 0, Math.PI * 2);
    ctx.arc(halfW, bb, tickRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  public stop(): void {
    this.isRunning = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }
}
