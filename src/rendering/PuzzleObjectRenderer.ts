import Phaser from 'phaser';
import { BuiltLevelSession } from '../levels/LevelFactory';
import { GridPoint } from '../grid/GridPosition';
import { VisualEffectsManager } from './VisualEffectsManager';
import { PALETTE } from '../core/constants';
import type { PuzzleManager } from '../puzzles/PuzzleManager';
import { Canvas2DGraphicsAdapter } from './Canvas2DGraphicsAdapter';

export type ScreenCoordFn = (pos: GridPoint, isReal: boolean) => { x: number; y: number };

interface CachedLabelState {
  text: string;
  color: string;
  alpha: number;
  visible: boolean;
  x: number;
  y: number;
  fontSize: string;
}

export class PuzzleObjectRenderer {
  private vfx: VisualEffectsManager;
  private cellSize: number;
  private labelCache: Map<string, CachedLabelState> = new Map();
  private cachedLaserKey: string | null = null;
  private cachedLaserSession: BuiltLevelSession | null = null;
  private cachedLaserResult: ReturnType<PuzzleManager['simulateLasers']> | null = null;
  private cachedTurnKey: string | null = null;
  private cachedTurnSession: BuiltLevelSession | null = null;
  private turnStaticTexKey = '__puzzle_turn_static__';
  private turnStaticImage: Phaser.GameObjects.Image | null = null;
  private sawSpritePool: Phaser.GameObjects.Image[] = [];
  private sawBakedCellSize: number = -1;

  constructor(vfx: VisualEffectsManager, cellSize: number) {
    this.vfx = vfx;
    this.cellSize = cellSize;
  }

  public setCellSize(cellSize: number): void {
    if (this.cellSize !== cellSize) {
      this.cellSize = cellSize;
      this.labelCache.clear();
      this.cachedTurnKey = null;
      this.sawBakedCellSize = -1;
    }
  }

  public resetCache(): void {
    this.labelCache.clear();
    this.cachedLaserKey = null;
    this.cachedLaserSession = null;
    this.cachedLaserResult = null;
    this.cachedTurnKey = null;
    this.cachedTurnSession = null;
    if (this.turnStaticImage) {
      this.turnStaticImage.destroy();
      this.turnStaticImage = null;
    }
    for (const s of this.sawSpritePool) {
      s.destroy();
    }
    this.sawSpritePool = [];
    this.sawBakedCellSize = -1;
  }

  private syncTextLabel(
    key: string,
    label: Phaser.GameObjects.Text,
    x: number,
    y: number,
    text: string,
    color: string,
    alpha: number,
    visible: boolean,
    fontSize: string
  ): void {
    const prev = this.labelCache.get(key);
    if (!prev) {
      label.setPosition(x, y);
      label.setFontSize(fontSize);
      label.setText(text);
      label.setColor(color);
      label.setAlpha(alpha);
      label.setVisible(visible);
      this.labelCache.set(key, { text, color, alpha, visible, x, y, fontSize });
      return;
    }

    if (prev.x !== x || prev.y !== y) {
      label.setPosition(x, y);
      prev.x = x;
      prev.y = y;
    }
    if (prev.fontSize !== fontSize) {
      label.setFontSize(fontSize);
      prev.fontSize = fontSize;
    }
    if (prev.text !== text) {
      label.setText(text);
      prev.text = text;
    }
    if (prev.color !== color) {
      label.setColor(color);
      prev.color = color;
    }
    if (prev.alpha !== alpha) {
      label.setAlpha(alpha);
      prev.alpha = alpha;
    }
    if (prev.visible !== visible) {
      label.setVisible(visible);
      prev.visible = visible;
    }
  }

  /**
   * Renders exit doors with architectural doorway styling, subtle illumination, and visible EXIT typography
   */
  public static drawWallTile(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    cellSize: number,
    isReal: boolean
  ): void {
    const x = cx - cellSize / 2;
    const y = cy - cellSize / 2;
    g.fillStyle(isReal ? PALETTE.real.walls : PALETTE.shadow.walls, 1);
    g.fillRect(x, y, cellSize, cellSize);
    g.lineStyle(1, isReal ? 0x333333 : 0xdddddd, 0.4);
    g.strokeRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
  }

  public static drawStaticHazardTile(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    cellSize: number,
    isReal: boolean
  ): void {
    const color = isReal ? 0x171717 : 0xffffff;
    g.lineStyle(2.5, color, 0.9);
    const sz = cellSize * 0.42;
    g.lineBetween(cx - sz, cy - sz, cx + sz, cy + sz);
    g.lineBetween(cx - sz, cy + sz, cx + sz, cy - sz);
    g.strokeRect(cx - sz * 0.8, cy - sz * 0.8, sz * 1.6, sz * 1.6);
  }

  public static drawExitDoorway(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    cellSize: number,
    isReal: boolean,
    isUnlocked: boolean = true,
    pulsePhase: number = 0
  ): void {
    const s = cellSize * 0.82;
    const pulse = (Math.sin(pulsePhase) + 1) * 0.5;

    // 1. Subtle Active Illumination Glow
    if (isUnlocked) {
      g.lineStyle(2.5, 0x00e5ff, 0.25 + pulse * 0.35);
      g.strokeRoundedRect(cx - s / 2 - 2, cy - s / 2 - 2, s + 4, s + 4, 6);
    }

    // 2. Architectural Doorway Frame & Doorway Panel
    const frameCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
    const doorPanelCol = isReal ? 0x181818 : 0xeeeeee;
    const innerBorderCol = isReal ? 0x333333 : 0xcccccc;

    // Doorway panel base fill
    g.fillStyle(doorPanelCol, 1);
    g.fillRoundedRect(cx - s / 2, cy - s / 2, s, s, 4);

    // Outer door jamb frame
    g.lineStyle(2, frameCol, 0.95);
    g.strokeRoundedRect(cx - s / 2, cy - s / 2, s, s, 4);

    // Inner architectural doorway bevel
    g.lineStyle(1.5, innerBorderCol, 0.8);
    g.strokeRoundedRect(cx - s / 2 + 3, cy - s / 2 + 3, s - 6, s - 6, 3);

    // Threshold grounding bar
    g.fillStyle(frameCol, 1);
    g.fillRect(cx - s / 2, cy + s / 2 - 3, s, 3);

    // 3. Locked indicator (if locked)
    if (!isUnlocked) {
      g.lineStyle(2, isReal ? 0x555555 : 0x999999, 0.8);
      g.lineBetween(cx - s * 0.25, cy - s * 0.25, cx + s * 0.25, cy + s * 0.25);
      g.lineBetween(cx - s * 0.25, cy + s * 0.25, cx + s * 0.25, cy - s * 0.25);
    }
  }

  public renderExit(
    g: Phaser.GameObjects.Graphics,
    pos: GridPoint,
    isReal: boolean,
    getScreenCoords: ScreenCoordFn,
    exitLabels: Map<string, Phaser.GameObjects.Text>,
    isCharacterPresent: boolean = false,
    isUnlocked: boolean = true
  ): void {
    const coords = getScreenCoords(pos, isReal);
    PuzzleObjectRenderer.drawExitDoorway(
      g,
      coords.x,
      coords.y,
      this.cellSize,
      isReal,
      isUnlocked,
      this.vfx.exitPulsePhase
    );

    // 4. Centered "EXIT" Typography Label
    const labelKey = isReal ? 'real_exit' : 'shadow_exit';
    let label = exitLabels.get(labelKey);
    const fontSizeNum = Math.max(13, Math.round(this.cellSize * 0.26));
    const fontSize = `${fontSizeNum}px`;
    if (!label) {
      label = (g.scene as Phaser.Scene).add.text(coords.x, coords.y, 'EXIT', {
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace, sans-serif',
        fontSize,
        fontStyle: 'bold',
        color: isReal ? '#FFFFFF' : '#000000',
        align: 'center',
      }).setOrigin(0.5, 0.5).setDepth(18);
      exitLabels.set(labelKey, label);
    }

    const textColor = !isUnlocked
      ? (isReal ? '#777777' : '#888888')
      : (isReal ? '#FFFFFF' : '#000000');
    const alpha = isCharacterPresent ? 0.25 : (isUnlocked ? 1.0 : 0.65);
    this.syncTextLabel(labelKey, label, coords.x, coords.y, 'EXIT', textColor, alpha, true, fontSize);
  }

  private buildTurnStaticKey(session: BuiltLevelSession): string {
    const pm = session.puzzleManager;
    let key = `${session.definition.id}|${this.cellSize}`;
    for (const cp of session.checkpoints) key += `|CP:${cp.isRealVisited ? 1 : 0}${cp.isShadowVisited ? 1 : 0}${cp.isActivated ? 1 : 0}`;
    for (const cf of pm.getAllCollapsingFloors()) key += `|CF:${cf.floorState}`;
    for (const p of pm.getAllPressurePlates()) key += `|PP:${p.isPressed ? 1 : 0}`;
    for (const sw of pm.getAllSwitches()) key += `|SW:${sw.isActive ? 1 : 0}`;
    for (const d of pm.getAllDoors()) key += `|DR:${d.isOpen ? 1 : 0}`;
    for (const dw of pm.getAllDestructibleWalls()) key += `|DW:${dw.isDestroyed ? 1 : 0}`;
    for (const mb of pm.getAllMovableBlocks()) key += `|MB:${mb.position.x},${mb.position.y}`;
    for (const lm of pm.getAllLaserMirrors()) key += `|LM:${lm.orientation}`;
    for (const le of pm.getAllLaserEmitters()) key += `|LE:${le.isActive ? 1 : 0}`;
    for (const lr of pm.getAllLaserReceivers()) key += `|LR:${lr.isPowered ? 1 : 0}`;
    return key;
  }

  private renderStaticTurnLayerToTexture(
    scene: Phaser.Scene,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn
  ): boolean {
    const texMgr = scene.textures;
    if (!texMgr || typeof texMgr.createCanvas !== 'function' || typeof document === 'undefined') {
      return false;
    }

    const w = scene.scale?.width || 1280;
    const h = scene.scale?.height || 720;

    let canvasTex = texMgr.exists(this.turnStaticTexKey)
      ? (texMgr.get(this.turnStaticTexKey) as Phaser.Textures.CanvasTexture)
      : null;

    if (!canvasTex || canvasTex.width !== w || canvasTex.height !== h) {
      if (canvasTex) {
        texMgr.remove(this.turnStaticTexKey);
      }
      canvasTex = texMgr.createCanvas(this.turnStaticTexKey, w, h);
    }
    if (!canvasTex) return false;

    if (!this.turnStaticImage || !this.turnStaticImage.scene) {
      this.turnStaticImage = scene.add.image(0, 0, this.turnStaticTexKey).setOrigin(0, 0).setDepth(14);
    }

    const turnKey = this.buildTurnStaticKey(session);
    if (this.cachedTurnSession === session && this.cachedTurnKey === turnKey) {
      return true;
    }

    const ctx = canvasTex.getContext();
    ctx.clearRect(0, 0, w, h);
    const ag = new Canvas2DGraphicsAdapter(ctx).asGraphics();

    // Draw turn-state static elements onto cached CanvasTexture (0 per-frame WebGL tessellation)
    const rExit = getScreenCoords(GridPoint.from(session.definition.realExit), true);
    const sExit = getScreenCoords(GridPoint.from(session.definition.shadowExit), false);
    PuzzleObjectRenderer.drawExitDoorway(ag, rExit.x, rExit.y, this.cellSize, true, true, 0);
    PuzzleObjectRenderer.drawExitDoorway(ag, sExit.x, sExit.y, this.cellSize, false, true, 0);

    for (const cp of session.checkpoints) {
      const rCoords = getScreenCoords(cp.realPosition, true);
      const sCoords = getScreenCoords(cp.shadowPosition, false);
      PuzzleObjectRenderer.drawCheckpointAsset(ag, rCoords.x, rCoords.y, this.cellSize, true, cp.isRealVisited || cp.isActivated, cp.isActivated, 0);
      PuzzleObjectRenderer.drawCheckpointAsset(ag, sCoords.x, sCoords.y, this.cellSize, false, cp.isShadowVisited || cp.isActivated, cp.isActivated, 0);
    }

    this.renderCollapsingFloorsStaticOnly(ag, session, getScreenCoords);
    this.renderPressurePlates(ag, session, getScreenCoords);
    this.renderSwitches(ag, session, getScreenCoords);
    this.renderDoors(ag, session, getScreenCoords);
    this.renderDestructibleWalls(ag, session, getScreenCoords);
    this.renderMovableBlocks(ag, session, getScreenCoords);
    this.renderLaserMirrors(ag, session, getScreenCoords);
    this.renderLaserEmitters(ag, session, getScreenCoords);
    this.renderLaserReceivers(ag, session, getScreenCoords);

    canvasTex.refresh();
    this.cachedTurnSession = session;
    this.cachedTurnKey = turnKey;
    return true;
  }

  private renderCollapsingFloorsStaticOnly(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const cf of session.puzzleManager.getAllCollapsingFloors()) {
      const isReal = cf.world === 'real';
      const coords = getScreenCoords(cf.position, isReal);
      PuzzleObjectRenderer.drawCollapsingFloorAsset(g, coords.x, coords.y, this.cellSize, isReal, cf.floorState);
    }
  }

  /**
   * Renders all active dynamic puzzle objects
   */
  public renderDynamicElements(
    g: Phaser.GameObjects.Graphics,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn,
    bombLabels: Map<string, Phaser.GameObjects.Text>,
    exitLabels: Map<string, Phaser.GameObjects.Text>
  ): void {
    g.clear();

    const pAtExit = session.player.position.equals(GridPoint.from(session.definition.realExit));
    const sAtExit = session.shadow.position.equals(GridPoint.from(session.definition.shadowExit));

    const usedCachedTurnLayer = Boolean(g.scene) && this.renderStaticTurnLayerToTexture(g.scene, session, getScreenCoords);

    if (usedCachedTurnLayer) {
      // Sync EXIT labels + subtle cyan exit glow + collapsing floor cracked pebble effects only
      this.syncExitLabelAndPulse(g, GridPoint.from(session.definition.realExit), true, getScreenCoords, exitLabels, pAtExit, true);
      this.syncExitLabelAndPulse(g, GridPoint.from(session.definition.shadowExit), false, getScreenCoords, exitLabels, sAtExit, true);

      for (const cf of session.puzzleManager.getAllCollapsingFloors()) {
        if (cf.floorState === 'CRACKED' && Math.random() < 0.05) {
          const isReal = cf.world === 'real';
          const coords = getScreenCoords(cf.position, isReal);
          this.vfx.spawnCrumblingDebris(coords.x, coords.y, isReal);
        }
      }
      for (const cp of session.checkpoints) {
        if (cp.isActivated) {
          const rCoords = getScreenCoords(cp.realPosition, true);
          const sCoords = getScreenCoords(cp.shadowPosition, false);
          const pulse = (Math.sin(this.vfx.exitPulsePhase * 1.5) + 1) * 0.5;
          const r = this.cellSize * 0.32;
          g.lineStyle(2, 0x00e5ff, 0.4 + pulse * 0.5);
          g.strokeCircle(rCoords.x, rCoords.y, r * (0.6 + pulse * 0.3));
          g.strokeCircle(sCoords.x, sCoords.y, r * (0.6 + pulse * 0.3));
        }
      }
    } else {
      // Full fallback path (used cleanly in Node mocks / headless environments without Canvas2D)
      this.renderExit(g, GridPoint.from(session.definition.realExit), true, getScreenCoords, exitLabels, pAtExit, true);
      this.renderExit(g, GridPoint.from(session.definition.shadowExit), false, getScreenCoords, exitLabels, sAtExit, true);
      this.renderCheckpoints(g, session, getScreenCoords);
      this.renderCollapsingFloors(g, session, getScreenCoords);
      this.renderPressurePlates(g, session, getScreenCoords);
      this.renderSwitches(g, session, getScreenCoords);
      this.renderDoors(g, session, getScreenCoords);
      this.renderDestructibleWalls(g, session, getScreenCoords);
      this.renderMovableBlocks(g, session, getScreenCoords);
      this.renderLaserMirrors(g, session, getScreenCoords);
      this.renderLaserEmitters(g, session, getScreenCoords);
      this.renderLaserReceivers(g, session, getScreenCoords);
    }

    // 9. Magnetic Fields (animated wave rings)
    this.renderMagneticFields(g, session, getScreenCoords);

    // 10. Portals (dual counter-rotating swirls)
    this.renderPortals(g, session, getScreenCoords);

    // 11. Time Locks (bezel + rotating sweep / idle hands)
    this.renderTimeLocks(g, session, getScreenCoords);

    // 15. Active Laser Beams
    this.renderLaserBeams(g, session, getScreenCoords);

    // 16. Moving Saw Blades
    this.renderMovingHazards(g, session, getScreenCoords);

    // 17. Bombs (rendered on top with countdown labels)
    this.renderBombs(g, session, getScreenCoords, bombLabels);
  }

  private syncExitLabelAndPulse(
    g: Phaser.GameObjects.Graphics,
    pos: GridPoint,
    isReal: boolean,
    getScreenCoords: ScreenCoordFn,
    exitLabels: Map<string, Phaser.GameObjects.Text>,
    isCharacterPresent: boolean,
    isUnlocked: boolean
  ): void {
    const coords = getScreenCoords(pos, isReal);
    if (isUnlocked) {
      const s = this.cellSize * 0.82;
      const pulse = (Math.sin(this.vfx.exitPulsePhase) + 1) * 0.5;
      g.lineStyle(2.5, 0x00e5ff, 0.25 + pulse * 0.35);
      g.strokeRoundedRect(coords.x - s / 2 - 2, coords.y - s / 2 - 2, s + 4, s + 4, 6);
    }

    const labelKey = isReal ? 'real_exit' : 'shadow_exit';
    let label = exitLabels.get(labelKey);
    const fontSizeNum = Math.max(13, Math.round(this.cellSize * 0.26));
    const fontSize = `${fontSizeNum}px`;
    if (!label) {
      label = (g.scene as Phaser.Scene).add.text(coords.x, coords.y, 'EXIT', {
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace, sans-serif',
        fontSize,
        fontStyle: 'bold',
        color: isReal ? '#FFFFFF' : '#000000',
        align: 'center',
      }).setOrigin(0.5, 0.5).setDepth(18);
      exitLabels.set(labelKey, label);
    }

    const textColor = !isUnlocked
      ? (isReal ? '#777777' : '#888888')
      : (isReal ? '#FFFFFF' : '#000000');
    const alpha = isCharacterPresent ? 0.25 : (isUnlocked ? 1.0 : 0.65);
    this.syncTextLabel(labelKey, label, coords.x, coords.y, 'EXIT', textColor, alpha, true, fontSize);
  }

  // --- 1. Checkpoints ---
  private renderCheckpoints(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const cp of session.checkpoints) {
      const rCoords = getScreenCoords(cp.realPosition, true);
      const sCoords = getScreenCoords(cp.shadowPosition, false);

      const rActive = cp.isRealVisited || cp.isActivated;
      const sActive = cp.isShadowVisited || cp.isActivated;

      this.drawCheckpointPillar(g, rCoords.x, rCoords.y, true, rActive, cp.isActivated);
      this.drawCheckpointPillar(g, sCoords.x, sCoords.y, false, sActive, cp.isActivated);
    }
  }

  public static drawCheckpointAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    visited: boolean,
    activated: boolean,
    exitPulsePhase: number = 0
  ): void {
    const col = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
    const accentCol = 0x00e5ff;
    const r = cellSize * 0.32;

    // Grounding runic circle
    g.lineStyle(1.5, col, visited ? 0.9 : 0.4);
    g.strokeCircle(x, y, r);

    // Four cardinal runic tick marks
    const tickLen = 4;
    g.lineStyle(2, col, visited ? 0.95 : 0.4);
    g.lineBetween(x, y - r - tickLen, x, y - r + tickLen);
    g.lineBetween(x, y + r - tickLen, x, y + r + tickLen);
    g.lineBetween(x - r - tickLen, y, x - r + tickLen, y);
    g.lineBetween(x + r - tickLen, y, x + r + tickLen, y);

    if (activated) {
      // Fully synchronized paired beacon
      const pulse = (Math.sin(exitPulsePhase * 1.5) + 1) * 0.5;
      g.lineStyle(2, accentCol, 0.4 + pulse * 0.5);
      g.strokeCircle(x, y, r * (0.6 + pulse * 0.3));

      g.fillStyle(accentCol, 0.9);
      g.fillCircle(x, y, r * 0.35);

      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(x, y, r * 0.18);
    } else if (visited) {
      // Visited by one world
      g.fillStyle(col, 0.85);
      g.fillCircle(x, y, r * 0.35);
    } else {
      // Inactive hollow core
      g.lineStyle(1, col, 0.3);
      g.strokeCircle(x, y, r * 0.4);
    }
  }

  private drawCheckpointPillar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    isReal: boolean,
    visited: boolean,
    activated: boolean
  ): void {
    PuzzleObjectRenderer.drawCheckpointAsset(g, x, y, this.cellSize, isReal, visited, activated, this.vfx.exitPulsePhase);
  }

  // --- 2. Pressure Plates ---
  public static drawPressurePlateAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isPressed: boolean
  ): void {
    const size = cellSize * 0.56;
    const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
    const fillCol = isReal ? 0xd0d0d0 : 0x303030;
    const pressedFill = isReal ? 0x999999 : 0x555555;
    const accentCol = 0x00e5ff;

    if (!isPressed) {
      g.lineStyle(1, strokeCol, 0.4);
      g.strokeRoundedRect(x - size / 2 - 2, y - size / 2 - 2, size + 4, size + 4, 4);

      g.fillStyle(fillCol, 0.95);
      g.fillRoundedRect(x - size / 2, y - size / 2 - 2, size, size, 3);
      g.lineStyle(1.5, strokeCol, 0.9);
      g.strokeRoundedRect(x - size / 2, y - size / 2 - 2, size, size, 3);

      g.lineStyle(1, strokeCol, 0.5);
      g.strokeRect(x - size * 0.2, y - size * 0.2 - 2, size * 0.4, size * 0.4);
    } else {
      g.fillStyle(pressedFill, 1);
      g.fillRoundedRect(x - size / 2, y - size / 2 + 1, size, size, 2);
      g.lineStyle(2, accentCol, 0.9);
      g.strokeRoundedRect(x - size / 2, y - size / 2 + 1, size, size, 2);

      g.fillStyle(accentCol, 0.85);
      g.fillRect(x - size * 0.15, y - size * 0.15 + 1, size * 0.3, size * 0.3);
    }
  }

  private renderPressurePlates(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const plate of session.puzzleManager.getAllPressurePlates()) {
      const isReal = plate.world === 'real';
      const coords = getScreenCoords(plate.position, isReal);
      PuzzleObjectRenderer.drawPressurePlateAsset(g, coords.x, coords.y, this.cellSize, isReal, plate.isPressed);
    }
  }

  // --- 3. Switches ---
  public static drawSwitchAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isActive: boolean
  ): void {
    const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
    const accentCol = 0x00e5ff;
    const s = cellSize * 0.36;

    // Industrial switch housing base
    g.fillStyle(isReal ? 0xdddddd : 0x222222, 1);
    g.fillRoundedRect(x - s, y - s, s * 2, s * 2, 4);
    g.lineStyle(2, strokeCol, 0.95);
    g.strokeRoundedRect(x - s, y - s, s * 2, s * 2, 4);

    // Status indicator LED
    const ledColor = isActive ? accentCol : (isReal ? 0x777777 : 0x444444);
    g.fillStyle(ledColor, 1);
    g.fillCircle(x + s * 0.5, y - s * 0.5, 3.5);
    if (isActive) {
      g.lineStyle(1.5, accentCol, 0.5);
      g.strokeCircle(x + s * 0.5, y - s * 0.5, 6);
    }

    // Mechanical toggle lever arm
    const armLen = s * 0.9;
    const angle = isActive ? -Math.PI / 4 : (Math.PI * 3) / 4;
    const lx = x + Math.cos(angle) * armLen;
    const ly = y + Math.sin(angle) * armLen;

    g.lineStyle(3, strokeCol, 1);
    g.lineBetween(x, y, lx, ly);

    // Lever knob
    g.fillStyle(isActive ? accentCol : strokeCol, 1);
    g.fillCircle(lx, ly, 4);

    // Center pivot bolt
    g.fillStyle(strokeCol, 1);
    g.fillCircle(x, y, 3);
  }

  private renderSwitches(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const sw of session.puzzleManager.getAllSwitches()) {
      const isReal = sw.world === 'real';
      const coords = getScreenCoords(sw.position, isReal);
      PuzzleObjectRenderer.drawSwitchAsset(g, coords.x, coords.y, this.cellSize, isReal, sw.isActive);
    }
  }

  // --- 4. Doors ---
  public static drawDoorAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isOpen: boolean
  ): void {
    const size = cellSize * 0.84;
    const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
    const fillCol = isReal ? 0x222222 : 0xd8d8d8;
    const accentCol = 0x00e5ff;

    if (!isOpen) {
      g.fillStyle(fillCol, 0.98);
      g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 4);
      g.lineStyle(2, strokeCol, 1);
      g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 4);

      const barH = 6;
      g.fillStyle(isReal ? 0x111111 : 0xffffff, 1);
      g.fillRect(x - size / 2 + 4, y - barH / 2, size - 8, barH);

      g.lineStyle(1.5, isReal ? 0x444444 : 0xbbbbbb, 0.8);
      g.lineBetween(x - size * 0.35, y - size * 0.25, x, y - size * 0.15);
      g.lineBetween(x, y - size * 0.15, x + size * 0.35, y - size * 0.25);
      g.lineBetween(x - size * 0.35, y + size * 0.25, x, y + size * 0.15);
      g.lineBetween(x, y + size * 0.15, x + size * 0.35, y + size * 0.25);

      g.fillStyle(strokeCol, 1);
      g.fillRect(x - 5, y - 7, 10, 14);
    } else {
      g.lineStyle(2, strokeCol, 0.4);
      g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 4);

      const leafW = 6;
      g.fillStyle(strokeCol, 0.7);
      g.fillRect(x - size / 2, y - size / 2, leafW, size);
      g.fillRect(x + size / 2 - leafW, y - size / 2, leafW, size);

      g.lineStyle(1.5, accentCol, 0.5);
      g.strokeCircle(x, y, 4);
    }
  }

  private renderDoors(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const door of session.puzzleManager.getAllDoors()) {
      const isReal = door.world === 'real';
      const coords = getScreenCoords(door.position, isReal);
      PuzzleObjectRenderer.drawDoorAsset(g, coords.x, coords.y, this.cellSize, isReal, door.isOpen);
    }
  }

  // --- 5. Destructible Walls ---
  public static drawDestructibleWallAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean
  ): void {
    const size = cellSize * 0.88;
    const fillCol = isReal ? 0x222222 : 0xdddddd;
    const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;

    g.fillStyle(fillCol, 1);
    g.fillRect(x - size / 2, y - size / 2, size, size);

    // Restored clean 4-quadrant segmented texture pattern from approved baseline
    g.lineStyle(1.5, strokeCol, 0.7);
    g.strokeRect(x - size / 2, y - size / 2, size, size);
    g.lineBetween(x - size / 2, y, x + size / 2, y);
    g.lineBetween(x, y - size / 2, x, y + size / 2);
  }

  private renderDestructibleWalls(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const dw of session.puzzleManager.getAllDestructibleWalls()) {
      if (dw.isDestroyed) continue;
      const isReal = dw.world === 'real';
      const coords = getScreenCoords(dw.position, isReal);
      PuzzleObjectRenderer.drawDestructibleWallAsset(g, coords.x, coords.y, this.cellSize, isReal);
    }
  }

  // --- 6. Bombs ---
  public static drawBombAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isArmed: boolean
  ): { fuseEndX: number; fuseEndY: number } {
    const r = cellSize * 0.33;
    const shellCol = isReal ? 0x1a1a1a : 0xf0f0f0;
    const rimCol = isReal ? 0x444444 : 0xcccccc;
    g.fillStyle(shellCol, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(2.5, rimCol, 1);
    g.strokeCircle(x, y, r);

    const neckW = r * 0.6;
    const neckH = 5;
    g.fillStyle(rimCol, 1);
    g.fillRect(x - neckW / 2, y - r - neckH + 1, neckW, neckH);

    const fuseStartX = x;
    const fuseStartY = y - r - neckH + 1;
    const fuseEndX = x + 8;
    const fuseEndY = fuseStartY - 8;

    if (isArmed) {
      g.lineStyle(2, 0x886633, 1);
      g.beginPath();
      g.moveTo(fuseStartX, fuseStartY);
      g.lineTo(x + 3, fuseStartY - 4);
      g.lineTo(fuseEndX, fuseEndY);
      g.strokePath();
    }

    return { fuseEndX, fuseEndY };
  }

  private renderBombs(
    g: Phaser.GameObjects.Graphics,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn,
    bombLabels: Map<string, Phaser.GameObjects.Text>
  ): void {
    for (const b of session.puzzleManager.getAllBombs()) {
      const isReal = b.world === 'real';
      const coords = getScreenCoords(b.position, isReal);

      if (!b.isDetonated) {
        // 1. Blast danger zone visualization when active
        if (b.isActive) {
          const blastPts = b.getBlastCoordinates();
          const pulse = (Math.sin(this.vfx.exitPulsePhase * 3) + 1) * 0.5;
          const dangerCol = isReal ? 0xcc2200 : 0xff4422;

          for (const pt of blastPts) {
            const bScreen = getScreenCoords(pt, isReal);
            const halfCell = this.cellSize * 0.46;
            g.lineStyle(1.5, dangerCol, 0.25 + pulse * 0.35);
            g.strokeRect(bScreen.x - halfCell, bScreen.y - halfCell, halfCell * 2, halfCell * 2);
          }
        }

        // 2-4. Shell, fuse cap, and burning fuse
        const { fuseEndX, fuseEndY } = PuzzleObjectRenderer.drawBombAsset(
          g,
          coords.x,
          coords.y,
          this.cellSize,
          isReal,
          b.isActive
        );
        if (b.isActive) {
          this.vfx.spawnFuseSpark(fuseEndX, fuseEndY, isReal);
        }

        // 5. High-contrast countdown typography
        let label = bombLabels.get(b.id);
        if (!label) {
          label = session.player.position ? (g.scene as Phaser.Scene).add.text(coords.x, coords.y, '', {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '16px',
            fontStyle: 'bold',
            color: isReal ? '#FFFFFF' : '#000000',
          }).setOrigin(0.5).setDepth(20) : null!;
          if (label) bombLabels.set(b.id, label);
        }
        if (label) {
          this.syncTextLabel(
            `bomb_${b.id}`,
            label,
            coords.x,
            coords.y,
            b.isActive ? String(b.countdown) : String(b.initialTimer),
            b.isActive ? '#FF3333' : (isReal ? '#FFFFFF' : '#000000'),
            1,
            true,
            '16px'
          );
        }
      } else {
        const label = bombLabels.get(b.id);
        if (label) {
          this.syncTextLabel(`bomb_${b.id}`, label, coords.x, coords.y, '', '#FFFFFF', 0, false, '16px');
        }
      }
    }
  }

  // --- 7. Portals ---
  public static drawPortalAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isCorrupted: boolean,
    outerAngle: number = 0,
    innerAngle: number = 0
  ): void {
    const r = cellSize * 0.36;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;

    if (isCorrupted) {
      const corruptionCol = 0xff0055;
      g.lineStyle(2.5, corruptionCol, 0.95);
      g.strokeCircle(x, y, r);

      const spikes = 6;
      for (let i = 0; i < spikes; i++) {
        const a = (i * Math.PI * 2) / spikes + outerAngle * 1.5;
        const x1 = x + Math.cos(a) * (r * 0.9);
        const y1 = y + Math.sin(a) * (r * 0.9);
        const x2 = x + Math.cos(a) * (r * 1.25);
        const y2 = y + Math.sin(a) * (r * 1.25);
        g.lineStyle(2, corruptionCol, 0.8);
        g.lineBetween(x1, y1, x2, y2);
      }

      g.fillStyle(0x1a000d, 1);
      g.fillCircle(x, y, r * 0.65);
      g.fillStyle(corruptionCol, 0.7);
      g.fillCircle(x, y, r * 0.25);
    } else {
      g.lineStyle(2.5, col, 0.9);
      g.strokeCircle(x, y, r);

      const arms = 4;
      for (let i = 0; i < arms; i++) {
        const a = (i * Math.PI * 2) / arms + outerAngle;
        const x1 = x + Math.cos(a) * (r * 0.4);
        const y1 = y + Math.sin(a) * (r * 0.4);
        const x2 = x + Math.cos(a + 0.6) * (r * 0.9);
        const y2 = y + Math.sin(a + 0.6) * (r * 0.9);
        g.lineStyle(1.5, col, 0.6);
        g.lineBetween(x1, y1, x2, y2);
      }

      for (let i = 0; i < arms; i++) {
        const a = (i * Math.PI * 2) / arms + innerAngle;
        const x1 = x + Math.cos(a) * (r * 0.15);
        const y1 = y + Math.sin(a) * (r * 0.15);
        const x2 = x + Math.cos(a - 0.5) * (r * 0.45);
        const y2 = y + Math.sin(a - 0.5) * (r * 0.45);
        g.lineStyle(2, 0x00e5ff, 0.75);
        g.lineBetween(x1, y1, x2, y2);
      }

      g.fillStyle(isReal ? 0x050505 : 0xf8f8f8, 0.95);
      g.fillCircle(x, y, r * 0.28);
    }
  }

  private renderPortals(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const p of session.puzzleManager.getAllPortals()) {
      if (!p.isActive) continue;
      const isReal = p.world === 'real';
      const coords = getScreenCoords(p.position, isReal);
      PuzzleObjectRenderer.drawPortalAsset(
        g,
        coords.x,
        coords.y,
        this.cellSize,
        isReal,
        p.isCorrupted,
        this.vfx.portalVortexAngle,
        this.vfx.portalInnerAngle
      );
      this.vfx.spawnPortalIngestionMote(coords.x, coords.y, isReal, p.isCorrupted);
    }
  }

  // --- 8. Collapsing Floors ---
  public static drawCollapsingFloorAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    floorState: 'INTACT' | 'CRACKED' | 'COLLAPSED'
  ): void {
    const s = cellSize * 0.46;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;

    if (floorState === 'COLLAPSED') {
      g.fillStyle(isReal ? 0x101010 : 0xe0e0e0, 0.95);
      g.fillRect(x - s, y - s, s * 2, s * 2);
      g.lineStyle(2, col, 0.6);
      g.strokeRect(x - s, y - s, s * 2, s * 2);

      g.lineStyle(1.5, isReal ? 0x333333 : 0xcccccc, 0.8);
      g.beginPath();
      g.moveTo(x - s, y - s);
      g.lineTo(x - s * 0.5, y - s * 0.7);
      g.lineTo(x + s * 0.2, y - s);
      g.lineTo(x + s, y - s * 0.6);
      g.strokePath();
    } else if (floorState === 'CRACKED') {
      g.lineStyle(2, col, 0.85);
      g.beginPath();
      g.moveTo(x - s * 0.8, y - s * 0.7);
      g.lineTo(x - s * 0.1, y - s * 0.1);
      g.lineTo(x + s * 0.7, y - s * 0.6);
      g.moveTo(x - s * 0.1, y - s * 0.1);
      g.lineTo(x - s * 0.4, y + s * 0.7);
      g.moveTo(x - s * 0.1, y - s * 0.1);
      g.lineTo(x + s * 0.8, y + s * 0.4);
      g.strokePath();
    } else {
      g.lineStyle(1, col, 0.22);
      g.strokeRect(x - s * 0.75, y - s * 0.75, s * 1.5, s * 1.5);
    }
  }

  private renderCollapsingFloors(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const cf of session.puzzleManager.getAllCollapsingFloors()) {
      const isReal = cf.world === 'real';
      const coords = getScreenCoords(cf.position, isReal);
      PuzzleObjectRenderer.drawCollapsingFloorAsset(g, coords.x, coords.y, this.cellSize, isReal, cf.floorState);

      if (cf.floorState === 'CRACKED' && Math.random() < 0.05) {
        this.vfx.spawnCrumblingDebris(coords.x, coords.y, isReal);
      }
    }
  }

  // --- 9. Moving Saw Blades ---
  public static drawSawBladeAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    angleOffset: number = 0
  ): void {
    const r = cellSize * 0.35;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
    const teeth = 8;

    g.lineStyle(1.5, col, 0.25);
    g.strokeCircle(x, y, r * 1.15);

    g.fillStyle(isReal ? 0x222222 : 0xdddddd, 0.95);
    g.fillCircle(x, y, r);
    g.lineStyle(2, col, 1);
    g.strokeCircle(x, y, r);

    for (let i = 0; i < teeth; i++) {
      const a = (i * Math.PI * 2) / teeth + angleOffset;
      const toothTipA = a + 0.22;
      const xRoot = x + Math.cos(a) * (r * 0.85);
      const yRoot = y + Math.sin(a) * (r * 0.85);
      const xTip = x + Math.cos(toothTipA) * (r * 1.25);
      const yTip = y + Math.sin(toothTipA) * (r * 1.25);
      const xBack = x + Math.cos(a + 0.38) * (r * 0.95);
      const yBack = y + Math.sin(a + 0.38) * (r * 0.95);

      g.fillStyle(col, 1);
      g.beginPath();
      g.moveTo(xRoot, yRoot);
      g.lineTo(xTip, yTip);
      g.lineTo(xBack, yBack);
      g.closePath();
      g.fillPath();
    }

    g.fillStyle(isReal ? 0x444444 : 0xaaaaaa, 1);
    g.fillCircle(x, y, r * 0.38);
    g.lineStyle(1.5, col, 1);
    g.strokeCircle(x, y, r * 0.38);

    g.fillStyle(col, 1);
    g.fillCircle(x, y, r * 0.12);
  }

  private ensureSawTextures(scene: Phaser.Scene): boolean {
    const texMgr = scene.textures;
    if (!texMgr || typeof texMgr.createCanvas !== 'function' || typeof document === 'undefined') {
      return false;
    }
    if (this.sawBakedCellSize === this.cellSize && texMgr.exists('__saw_blade_real__') && texMgr.exists('__saw_blade_shadow__')) {
      return true;
    }

    const texSz = Math.ceil(this.cellSize * 1.1) + 4;
    const bake = (key: string, isReal: boolean) => {
      if (texMgr.exists(key)) texMgr.remove(key);
      const ct = texMgr.createCanvas(key, texSz, texSz);
      if (!ct) return false;
      const ctx = ct.getContext();
      ctx.clearRect(0, 0, texSz, texSz);
      const ag = new Canvas2DGraphicsAdapter(ctx).asGraphics();
      PuzzleObjectRenderer.drawSawBladeAsset(ag, texSz / 2, texSz / 2, this.cellSize, isReal, 0);
      ct.refresh();
      return true;
    };

    const okR = bake('__saw_blade_real__', true);
    const okS = bake('__saw_blade_shadow__', false);
    if (okR && okS) {
      this.sawBakedCellSize = this.cellSize;
      return true;
    }
    return false;
  }

  private renderMovingHazards(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    const saws = session.puzzleManager.getAllMovingHazards();
    const useSprites = saws.length > 0 && Boolean(g.scene) && this.ensureSawTextures(g.scene);

    if (useSprites) {
      for (let i = 0; i < saws.length; i++) {
        const saw = saws[i];
        const isReal = saw.world === 'real';
        const coords = getScreenCoords(saw.position, isReal);
        const key = isReal ? '__saw_blade_real__' : '__saw_blade_shadow__';
        let spr = this.sawSpritePool[i];
        if (!spr || !spr.scene) {
          spr = g.scene.add.image(coords.x, coords.y, key).setDepth(16);
          this.sawSpritePool[i] = spr;
        } else {
          if (spr.texture.key !== key) spr.setTexture(key);
          spr.setPosition(coords.x, coords.y);
          spr.setVisible(true);
        }
        spr.setRotation(this.vfx.sawRotationAngle);
        this.vfx.spawnSawSparks(coords.x, coords.y, isReal);
      }
      for (let i = saws.length; i < this.sawSpritePool.length; i++) {
        this.sawSpritePool[i].setVisible(false);
      }
      return;
    }

    for (let i = 0; i < this.sawSpritePool.length; i++) {
      this.sawSpritePool[i].setVisible(false);
    }
    for (const saw of saws) {
      const isReal = saw.world === 'real';
      const coords = getScreenCoords(saw.position, isReal);
      PuzzleObjectRenderer.drawSawBladeAsset(g, coords.x, coords.y, this.cellSize, isReal, this.vfx.sawRotationAngle);
      this.vfx.spawnSawSparks(coords.x, coords.y, isReal);
    }
  }

  // --- 10. Laser Receivers ---
  public static drawLaserReceiverAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isPowered: boolean
  ): void {
    const s = cellSize * 0.38;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
    const accentCol = 0x00e5ff;

    g.fillStyle(isReal ? 0x222222 : 0xdddddd, 0.9);
    g.fillRoundedRect(x - s, y - s, s * 2, s * 2, 5);
    g.lineStyle(2, col, 0.95);
    g.strokeRoundedRect(x - s, y - s, s * 2, s * 2, 5);

    g.lineStyle(1.5, isPowered ? accentCol : col, isPowered ? 1 : 0.4);
    g.strokeCircle(x, y, s * 0.65);

    if (isPowered) {
      g.fillStyle(accentCol, 0.9);
      g.fillCircle(x, y, s * 0.4);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(x, y, s * 0.2);

      g.lineStyle(2.5, accentCol, 0.4);
      g.strokeCircle(x, y, s * 0.9);
    } else {
      g.fillStyle(col, 0.35);
      g.fillCircle(x, y, s * 0.25);
    }
  }

  private renderLaserReceivers(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const rx of session.puzzleManager.getAllLaserReceivers()) {
      const isReal = rx.world === 'real';
      const coords = getScreenCoords(rx.position, isReal);
      PuzzleObjectRenderer.drawLaserReceiverAsset(g, coords.x, coords.y, this.cellSize, isReal, rx.isPowered);
    }
  }

  // --- 11. Laser Mirrors ---
  public static drawLaserMirrorAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    orientation: '/' | '\\'
  ): void {
    const s = cellSize * 0.38;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
    const mirrorCol = 0x00e5ff;

    g.lineStyle(1.5, col, 0.45);
    g.strokeCircle(x, y, s * 0.85);

    let x1 = x - s;
    let y1 = y + s;
    let x2 = x + s;
    let y2 = y - s;
    if (orientation === '\\') {
      x1 = x - s;
      y1 = y - s;
      x2 = x + s;
      y2 = y + s;
    }

    g.lineStyle(5, isReal ? 0x111111 : 0xffffff, 0.95);
    g.lineBetween(x1, y1, x2, y2);

    g.lineStyle(3, mirrorCol, 0.95);
    g.lineBetween(x1, y1, x2, y2);

    g.lineStyle(1.5, 0xffffff, 0.9);
    g.lineBetween(
      x - s * 0.3,
      y - (orientation === '/' ? -s * 0.3 : s * 0.3),
      x + s * 0.3,
      y - (orientation === '/' ? s * 0.3 : -s * 0.3)
    );

    g.fillStyle(col, 1);
    g.fillCircle(x, y, 4);
  }

  private renderLaserMirrors(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const lm of session.puzzleManager.getAllLaserMirrors()) {
      const isReal = lm.world === 'real';
      const coords = getScreenCoords(lm.position, isReal);
      PuzzleObjectRenderer.drawLaserMirrorAsset(g, coords.x, coords.y, this.cellSize, isReal, lm.orientation);
    }
  }

  // --- 12. Laser Emitters ---
  public static drawLaserEmitterAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isActive: boolean,
    direction: 'up' | 'down' | 'left' | 'right'
  ): void {
    const r = cellSize * 0.34;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
    const accentCol = 0x00e5ff;

    g.fillStyle(isReal ? 0x222222 : 0xdddddd, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(2, col, 0.95);
    g.strokeCircle(x, y, r);

    const nozzleLen = cellSize * 0.42;
    let nx = x;
    let ny = y;
    switch (direction) {
      case 'up': ny -= nozzleLen; break;
      case 'down': ny += nozzleLen; break;
      case 'left': nx -= nozzleLen; break;
      case 'right': nx += nozzleLen; break;
    }

    g.lineStyle(4, col, 1);
    g.lineBetween(x, y, nx, ny);

    g.lineStyle(2, isActive ? accentCol : 0x666666, 1);
    g.lineBetween(x, y, nx, ny);

    g.fillStyle(isActive ? accentCol : col, 1);
    g.fillCircle(x, y, r * 0.4);
  }

  private renderLaserEmitters(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const emitter of session.puzzleManager.getAllLaserEmitters()) {
      const isReal = emitter.world === 'real';
      const coords = getScreenCoords(emitter.position, isReal);
      PuzzleObjectRenderer.drawLaserEmitterAsset(
        g,
        coords.x,
        coords.y,
        this.cellSize,
        isReal,
        emitter.isActive,
        emitter.direction
      );
    }
  }

  public static drawLaserBeamSegment(
    g: Phaser.GameObjects.Graphics,
    fX: number,
    fY: number,
    tX: number,
    tY: number
  ): void {
    g.lineStyle(6, 0x00e5ff, 0.28);
    g.lineBetween(fX, fY, tX, tY);

    g.lineStyle(3, 0x00e5ff, 0.75);
    g.lineBetween(fX, fY, tX, tY);

    g.lineStyle(1.5, 0xffffff, 1);
    g.lineBetween(fX, fY, tX, tY);

    g.fillStyle(0x00e5ff, 0.85);
    g.fillCircle(tX, tY, 4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(tX, tY, 2);
  }

  // --- 13. Active Laser Beams ---
  private buildLaserStateKey(session: BuiltLevelSession): string {
    const pm = session.puzzleManager;
    let key = `${session.player.position.x},${session.player.position.y}|${session.shadow.position.x},${session.shadow.position.y}`;
    for (const e of pm.getAllLaserEmitters()) key += `|E:${e.isActive ? 1 : 0}`;
    for (const m of pm.getAllLaserMirrors()) key += `|M:${m.orientation}`;
    for (const d of pm.getAllDoors()) key += `|D:${d.isOpen ? 1 : 0}`;
    for (const w of pm.getAllDestructibleWalls()) key += `|W:${w.isDestroyed ? 1 : 0}`;
    for (const b of pm.getAllMovableBlocks()) key += `|B:${b.position.x},${b.position.y}`;
    for (const p of pm.getAllPortals()) key += `|P:${p.isActive ? 1 : 0},${p.position.x},${p.position.y},${p.targetPosition.x},${p.targetPosition.y}`;
    return key;
  }

  private renderLaserBeams(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    const emitters = session.puzzleManager.getAllLaserEmitters();
    if (emitters.length === 0) return;

    const laserKey = this.buildLaserStateKey(session);
    if (!this.cachedLaserResult || this.cachedLaserSession !== session || this.cachedLaserKey !== laserKey) {
      this.cachedLaserResult = session.puzzleManager.simulateLasers(
        session.player.position,
        session.shadow.position
      );
      this.cachedLaserSession = session;
      this.cachedLaserKey = laserKey;
    }
    const laserSim = this.cachedLaserResult;

    const jx = this.vfx.laserJitterX;
    const jy = this.vfx.laserJitterY;

    for (const seg of laserSim.beamSegments) {
      const isReal = seg.world === 'real';
      const fromCoords = getScreenCoords(seg.from, isReal);
      const toCoords = getScreenCoords(seg.to, isReal);

      const fX = fromCoords.x + jx;
      const fY = fromCoords.y + jy;
      const tX = toCoords.x + jx;
      const tY = toCoords.y + jy;

      PuzzleObjectRenderer.drawLaserBeamSegment(g, fX, fY, tX, tY);

      // Spark bursts on impact
      if (Math.random() < 0.2) {
        this.vfx.spawnSparkBurst(tX, tY, 3, 0x00e5ff);
      }
    }
  }

  // --- 14. Time Locks ---
  public static drawTimeLockAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean,
    isActive: boolean,
    timeLockPhase: number = 0
  ): void {
    const r = cellSize * 0.38;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
    const temporalCol = 0x00e5ff;

    g.lineStyle(2, col, 0.9);
    g.strokeCircle(x, y, r);

    const teeth = 8;
    for (let i = 0; i < teeth; i++) {
      const a = (i * Math.PI * 2) / teeth;
      const x1 = x + Math.cos(a) * (r * 0.9);
      const y1 = y + Math.sin(a) * (r * 0.9);
      const x2 = x + Math.cos(a) * (r * 1.15);
      const y2 = y + Math.sin(a) * (r * 1.15);
      g.lineStyle(1.5, col, 0.5);
      g.lineBetween(x1, y1, x2, y2);
    }

    if (isActive) {
      g.fillStyle(temporalCol, 0.2);
      g.fillCircle(x, y, r * 1.3);
      g.lineStyle(1.5, temporalCol, 0.6);
      g.strokeCircle(x, y, r * 1.3);

      const hx = x + Math.cos(timeLockPhase) * (r * 0.75);
      const hy = y + Math.sin(timeLockPhase) * (r * 0.75);

      g.lineStyle(2, temporalCol, 1);
      g.lineBetween(x, y, hx, hy);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(hx, hy, 2.5);
    } else {
      g.lineStyle(1.5, col, 0.4);
      g.lineBetween(x, y, x, y - r * 0.65);
      g.lineBetween(x, y, x + r * 0.45, y);
    }

    g.fillStyle(col, 1);
    g.fillCircle(x, y, 3);
  }

  private renderTimeLocks(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const tl of session.puzzleManager.getAllTimeLocks()) {
      const isReal = tl.world === 'real';
      const coords = getScreenCoords(tl.position, isReal);
      PuzzleObjectRenderer.drawTimeLockAsset(g, coords.x, coords.y, this.cellSize, isReal, tl.isActive, this.vfx.timeLockPhase);
    }
  }

  // --- 15. Movable Blocks ---
  public static drawMovableBlockAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    isReal: boolean
  ): void {
    const s = cellSize * 0.42;
    const fillCol = isReal ? 0x2b2b2b : 0xd2d2d2;
    const strokeCol = isReal ? 0xffffff : 0x111111;

    g.fillStyle(fillCol, 0.98);
    g.fillRoundedRect(x - s, y - s, s * 2, s * 2, 5);
    g.lineStyle(2, strokeCol, 0.95);
    g.strokeRoundedRect(x - s, y - s, s * 2, s * 2, 5);

    const bSz = s * 0.35;
    g.fillStyle(isReal ? 0x444444 : 0x999999, 1);
    g.fillRect(x - s, y - s, bSz, bSz);
    g.fillRect(x + s - bSz, y - s, bSz, bSz);
    g.fillRect(x - s, y + s - bSz, bSz, bSz);
    g.fillRect(x + s - bSz, y + s - bSz, bSz, bSz);

    g.lineStyle(2, isReal ? 0x00e5ff : 0xff3366, 1);
    g.strokeRect(x - s * 0.35, y - s * 0.35, s * 0.7, s * 0.7);
  }

  private renderMovableBlocks(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const mb of session.puzzleManager.getAllMovableBlocks()) {
      const isReal = mb.world === 'real';
      const coords = getScreenCoords(mb.position, isReal);
      PuzzleObjectRenderer.drawMovableBlockAsset(g, coords.x, coords.y, this.cellSize, isReal);
    }
  }

  // --- 16. Magnetic Fields ---
  public static drawMagneticFieldAsset(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cellSize: number,
    polarity: 'ATTRACT' | 'REPEL',
    magneticPulsePhase: number = 0.8
  ): void {
    const s = cellSize * 0.38;
    const isAttract = polarity === 'ATTRACT';
    const col = isAttract ? 0x00e5ff : 0xff9900;

    g.lineStyle(2, col, 0.95);
    g.strokeCircle(x, y, s);

    const pulse = (Math.sin(magneticPulsePhase) + 1) * 0.5;
    const r1 = s * (0.5 + pulse * 0.5);
    const r2 = s * (0.8 + (1 - pulse) * 0.5);

    g.lineStyle(1.5, col, 0.3 + pulse * 0.5);
    g.strokeCircle(x, y, r1);

    g.lineStyle(1, col, 0.2 + (1 - pulse) * 0.4);
    g.strokeCircle(x, y, r2);

    g.fillStyle(col, 0.8);
    g.fillCircle(x, y, s * 0.25);
  }

  private renderMagneticFields(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const mf of session.puzzleManager.getAllMagneticFields()) {
      if (!mf.isActive) continue;
      const isReal = mf.world === 'real';
      const coords = getScreenCoords(mf.position, isReal);
      PuzzleObjectRenderer.drawMagneticFieldAsset(
        g,
        coords.x,
        coords.y,
        this.cellSize,
        mf.polarity,
        this.vfx.magneticPulsePhase
      );
    }
  }
}
