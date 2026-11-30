import Phaser from 'phaser';
import { BuiltLevelSession } from '../levels/LevelFactory';
import { GridPoint } from '../grid/GridPosition';
import { VisualEffectsManager } from './VisualEffectsManager';
import { PALETTE } from '../core/constants';
import { PerformanceMonitor } from '../core/PerformanceMonitor';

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
  private cachedLaserSegments: ReadonlyArray<{ world: 'real' | 'shadow'; from: GridPoint; to: GridPoint }> = [];
  private sawSprites: Map<string, Phaser.GameObjects.Image> = new Map();

  constructor(vfx: VisualEffectsManager, cellSize: number) {
    this.vfx = vfx;
    this.cellSize = cellSize;
  }

  public setCellSize(cellSize: number): void {
    if (this.cellSize !== cellSize) {
      this.cellSize = cellSize;
      this.labelCache.clear();
      this.clearSawSprites();
    }
  }

  private clearSawSprites(): void {
    for (const img of this.sawSprites.values()) {
      img.destroy();
    }
    this.sawSprites.clear();
  }

  public resetCache(): void {
    this.labelCache.clear();
    this.cachedLaserSegments = [];
    this.clearSawSprites();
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
   * Renders exit doorway panels and labels (cached state layer)
   */
  public renderExit(
    g: Phaser.GameObjects.Graphics,
    pos: GridPoint,
    isReal: boolean,
    getScreenCoords: ScreenCoordFn,
    exitLabels: Map<string, Phaser.GameObjects.Text>,
    isCharacterPresent: boolean = false,
    isUnlocked: boolean = true,
    includePulse: boolean = false
  ): void {
    const coords = getScreenCoords(pos, isReal);
    const s = this.cellSize * 0.82;

    if (includePulse && isUnlocked) {
      const pulse = (Math.sin(this.vfx.exitPulsePhase) + 1) * 0.5;
      g.lineStyle(2.5, 0x00e5ff, 0.25 + pulse * 0.35);
      g.strokeRoundedRect(coords.x - s / 2 - 2, coords.y - s / 2 - 2, s + 4, s + 4, 6);
    }

    // Architectural Doorway Frame & Doorway Panel
    const frameCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
    const doorPanelCol = isReal ? 0x181818 : 0xeeeeee;
    const innerBorderCol = isReal ? 0x333333 : 0xcccccc;

    g.fillStyle(doorPanelCol, 1);
    g.fillRoundedRect(coords.x - s / 2, coords.y - s / 2, s, s, 4);

    g.lineStyle(2, frameCol, 0.95);
    g.strokeRoundedRect(coords.x - s / 2, coords.y - s / 2, s, s, 4);

    g.lineStyle(1.5, innerBorderCol, 0.8);
    g.strokeRoundedRect(coords.x - s / 2 + 3, coords.y - s / 2 + 3, s - 6, s - 6, 3);

    g.fillStyle(frameCol, 1);
    g.fillRect(coords.x - s / 2, coords.y + s / 2 - 3, s, 3);

    if (!isUnlocked) {
      g.lineStyle(2, isReal ? 0x555555 : 0x999999, 0.8);
      g.lineBetween(coords.x - s * 0.25, coords.y - s * 0.25, coords.x + s * 0.25, coords.y + s * 0.25);
      g.lineBetween(coords.x - s * 0.25, coords.y + s * 0.25, coords.x + s * 0.25, coords.y - s * 0.25);
    }

    const labelKey = isReal ? 'real_exit' : 'shadow_exit';
    let label = exitLabels.get(labelKey);
    const fontSizeNum = Math.max(13, Math.round(this.cellSize * 0.26));
    const fontSize = `${fontSizeNum}px`;
    if (!label) {
      label = (g.scene as Phaser.Scene)
        .add.text(coords.x, coords.y, 'EXIT', {
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace, sans-serif',
          fontSize,
          fontStyle: 'bold',
          color: isReal ? '#FFFFFF' : '#000000',
          align: 'center',
        })
        .setOrigin(0.5, 0.5)
        .setDepth(18);
      exitLabels.set(labelKey, label);
    }

    const textColor = !isUnlocked ? (isReal ? '#777777' : '#888888') : isReal ? '#FFFFFF' : '#000000';
    const alpha = isCharacterPresent ? 0.25 : isUnlocked ? 1.0 : 0.65;
    this.syncTextLabel(labelKey, label, coords.x, coords.y, 'EXIT', textColor, alpha, true, fontSize);
  }

  /**
   * Renders state-driven puzzle geometry (rebuilt only on level init, move, surprise, inversion, or resize)
   */
  public renderStateElements(
    stateG: Phaser.GameObjects.Graphics,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn,
    bombLabels: Map<string, Phaser.GameObjects.Text>,
    exitLabels: Map<string, Phaser.GameObjects.Text>
  ): void {
    stateG.clear();

    const pAtExit = session.player.position.equals(GridPoint.from(session.definition.realExit));
    const sAtExit = session.shadow.position.equals(GridPoint.from(session.definition.shadowExit));

    this.renderExit(stateG, GridPoint.from(session.definition.realExit), true, getScreenCoords, exitLabels, pAtExit, true, false);
    this.renderExit(stateG, GridPoint.from(session.definition.shadowExit), false, getScreenCoords, exitLabels, sAtExit, true, false);

    this.renderCheckpoints(stateG, session, getScreenCoords);
    this.renderCollapsingFloors(stateG, session, getScreenCoords);
    this.renderPressurePlates(stateG, session, getScreenCoords);
    this.renderSwitches(stateG, session, getScreenCoords);
    this.renderDoors(stateG, session, getScreenCoords);
    this.renderDestructibleWalls(stateG, session, getScreenCoords);
    this.renderMovableBlocks(stateG, session, getScreenCoords);
    this.renderMagneticFieldBases(stateG, session, getScreenCoords);
    this.renderTimeLocksStatic(stateG, session, getScreenCoords);
    this.renderLaserMirrors(stateG, session, getScreenCoords);
    this.renderLaserEmitters(stateG, session, getScreenCoords);
    this.renderLaserReceivers(stateG, session, getScreenCoords);
    this.renderBombBodiesAndLabels(stateG, session, getScreenCoords, bombLabels);

    // Cache laser beam raycast segments once per state change rather than 60-144x/sec
    const emitters = session.puzzleManager.getAllLaserEmitters();
    if (emitters.length > 0) {
      const laserSim = session.puzzleManager.simulateLasers(
        session.player.position,
        session.shadow.position
      );
      this.cachedLaserSegments = laserSim.beamSegments;
    } else {
      this.cachedLaserSegments = [];
    }
  }

  /**
   * Renders lightweight per-frame animated puzzle elements (saws, portals, active beams, pulses)
   */
  public renderAnimatedElements(
    animG: Phaser.GameObjects.Graphics,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn,
    clearFirst: boolean = true
  ): void {
    if (clearFirst) {
      animG.clear();
    }

    // 1. Unlocked exit cyan illumination pulse (rect outline avoids per-frame rounded-corner earcut)
    const exitPulse = (Math.sin(this.vfx.exitPulsePhase) + 1) * 0.5;
    const sExit = this.cellSize * 0.82;
    const realExitCoords = getScreenCoords(GridPoint.from(session.definition.realExit), true);
    const shadowExitCoords = getScreenCoords(GridPoint.from(session.definition.shadowExit), false);
    animG.lineStyle(2.5, 0x00e5ff, 0.25 + exitPulse * 0.35);
    animG.strokeRect(realExitCoords.x - sExit / 2 - 2, realExitCoords.y - sExit / 2 - 2, sExit + 4, sExit + 4);
    animG.strokeRect(shadowExitCoords.x - sExit / 2 - 2, shadowExitCoords.y - sExit / 2 - 2, sExit + 4, sExit + 4);

    // 2. Activated checkpoint cyan beacon ring
    for (const cp of session.checkpoints) {
      if (!cp.isActivated) continue;
      const pulse = (Math.sin(this.vfx.exitPulsePhase * 1.5) + 1) * 0.5;
      const r = this.cellSize * 0.32;
      const rc = getScreenCoords(cp.realPosition, true);
      const sc = getScreenCoords(cp.shadowPosition, false);
      animG.lineStyle(2, 0x00e5ff, 0.4 + pulse * 0.5);
      animG.strokeCircle(rc.x, rc.y, r * (0.6 + pulse * 0.3));
      animG.strokeCircle(sc.x, sc.y, r * (0.6 + pulse * 0.3));
    }

    // 3. Occasional crumbling pebble on CRACKED floors
    const profile = PerformanceMonitor.getInstance().getProfile();
    if (profile.enableAmbientSparks) {
      for (const cf of session.puzzleManager.getAllCollapsingFloors()) {
        if (cf.floorState === 'CRACKED' && Math.random() < 0.05) {
          const coords = getScreenCoords(cf.position, cf.world === 'real');
          this.vfx.spawnCrumblingDebris(coords.x, coords.y, cf.world === 'real');
        }
      }
    }

    // 4. Magnetic pulse waves
    this.renderMagneticFields(animG, session, getScreenCoords);

    // 5. Portals (spinning vortex)
    this.renderPortals(animG, session, getScreenCoords);

    // 6. Active Time Locks (sweeping hand)
    this.renderTimeLocksAnimated(animG, session, getScreenCoords);

    // 7. Cached Active Laser Beams
    this.renderLaserBeams(animG, session, getScreenCoords);

    // 8. Moving Saw Blades
    this.renderMovingHazards(animG, session, getScreenCoords);

    // 9. Active bomb blast zone & fuse sparks
    this.renderActiveBombEffects(animG, session, getScreenCoords);
  }

  /**
   * Backward-compatible combined dynamic renderer (used when only one Graphics layer is provided)
   */
  public renderDynamicElements(
    g: Phaser.GameObjects.Graphics,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn,
    bombLabels: Map<string, Phaser.GameObjects.Text>,
    exitLabels: Map<string, Phaser.GameObjects.Text>
  ): void {
    this.renderStateElements(g, session, getScreenCoords, bombLabels, exitLabels);
    this.renderAnimatedElements(g, session, getScreenCoords, false);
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

  private drawCheckpointPillar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    isReal: boolean,
    visited: boolean,
    activated: boolean
  ): void {
    const col = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
    const accentCol = 0x00e5ff;
    const r = this.cellSize * 0.32;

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

  // --- 2. Pressure Plates ---
  private renderPressurePlates(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const plate of session.puzzleManager.getAllPressurePlates()) {
      const isReal = plate.world === 'real';
      const coords = getScreenCoords(plate.position, isReal);
      const size = this.cellSize * 0.56;

      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const fillCol = isReal ? 0xd0d0d0 : 0x303030;
      const pressedFill = isReal ? 0x999999 : 0x555555;
      const accentCol = 0x00e5ff;

      if (!plate.isPressed) {
        // Raised 3D beveled appearance (unpressed)
        // Recessed floor trench
        g.lineStyle(1, strokeCol, 0.4);
        g.strokeRoundedRect(coords.x - size / 2 - 2, coords.y - size / 2 - 2, size + 4, size + 4, 4);

        // Raised plate top
        g.fillStyle(fillCol, 0.95);
        g.fillRoundedRect(coords.x - size / 2, coords.y - size / 2 - 2, size, size, 3);
        g.lineStyle(1.5, strokeCol, 0.9);
        g.strokeRoundedRect(coords.x - size / 2, coords.y - size / 2 - 2, size, size, 3);

        // Center contact diamond
        g.lineStyle(1, strokeCol, 0.5);
        g.strokeRect(coords.x - size * 0.2, coords.y - size * 0.2 - 2, size * 0.4, size * 0.4);
      } else {
        // Pressed: sunken flush into floor recess
        g.fillStyle(pressedFill, 1);
        g.fillRoundedRect(coords.x - size / 2, coords.y - size / 2 + 1, size, size, 2);
        g.lineStyle(2, accentCol, 0.9);
        g.strokeRoundedRect(coords.x - size / 2, coords.y - size / 2 + 1, size, size, 2);

        // Active energized contact pads
        g.fillStyle(accentCol, 0.85);
        g.fillRect(coords.x - size * 0.15, coords.y - size * 0.15 + 1, size * 0.3, size * 0.3);
      }
    }
  }

  // --- 3. Switches ---
  private renderSwitches(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const sw of session.puzzleManager.getAllSwitches()) {
      const isReal = sw.world === 'real';
      const coords = getScreenCoords(sw.position, isReal);
      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const accentCol = 0x00e5ff;
      const s = this.cellSize * 0.36;

      // Industrial switch housing base
      g.fillStyle(isReal ? 0xdddddd : 0x222222, 1);
      g.fillRoundedRect(coords.x - s, coords.y - s, s * 2, s * 2, 4);
      g.lineStyle(2, strokeCol, 0.95);
      g.strokeRoundedRect(coords.x - s, coords.y - s, s * 2, s * 2, 4);

      // Status indicator LED
      const ledColor = sw.isActive ? accentCol : (isReal ? 0x777777 : 0x444444);
      g.fillStyle(ledColor, 1);
      g.fillCircle(coords.x + s * 0.5, coords.y - s * 0.5, 3.5);
      if (sw.isActive) {
        g.lineStyle(1.5, accentCol, 0.5);
        g.strokeCircle(coords.x + s * 0.5, coords.y - s * 0.5, 6);
      }

      // Mechanical toggle lever arm
      const armLen = s * 0.9;
      const angle = sw.isActive ? -Math.PI / 4 : (Math.PI * 3) / 4;
      const lx = coords.x + Math.cos(angle) * armLen;
      const ly = coords.y + Math.sin(angle) * armLen;

      g.lineStyle(3, strokeCol, 1);
      g.lineBetween(coords.x, coords.y, lx, ly);

      // Lever knob
      g.fillStyle(sw.isActive ? accentCol : strokeCol, 1);
      g.fillCircle(lx, ly, 4);

      // Center pivot bolt
      g.fillStyle(strokeCol, 1);
      g.fillCircle(coords.x, coords.y, 3);
    }
  }

  // --- 4. Doors ---
  private renderDoors(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const door of session.puzzleManager.getAllDoors()) {
      const isReal = door.world === 'real';
      const coords = getScreenCoords(door.position, isReal);
      const size = this.cellSize * 0.84;
      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const fillCol = isReal ? 0x222222 : 0xd8d8d8;
      const accentCol = 0x00e5ff;

      if (!door.isOpen) {
        // Closed: Heavy blast door with interlocking horizontal chevrons
        g.fillStyle(fillCol, 0.98);
        g.fillRoundedRect(coords.x - size / 2, coords.y - size / 2, size, size, 4);
        g.lineStyle(2, strokeCol, 1);
        g.strokeRoundedRect(coords.x - size / 2, coords.y - size / 2, size, size, 4);

        // Security locking bar & bolts
        const barH = 6;
        g.fillStyle(isReal ? 0x111111 : 0xffffff, 1);
        g.fillRect(coords.x - size / 2 + 4, coords.y - barH / 2, size - 8, barH);

        // Interlocking chevrons
        g.lineStyle(1.5, isReal ? 0x444444 : 0xbbbbbb, 0.8);
        g.lineBetween(coords.x - size * 0.35, coords.y - size * 0.25, coords.x, coords.y - size * 0.15);
        g.lineBetween(coords.x, coords.y - size * 0.15, coords.x + size * 0.35, coords.y - size * 0.25);
        g.lineBetween(coords.x - size * 0.35, coords.y + size * 0.25, coords.x, coords.y + size * 0.15);
        g.lineBetween(coords.x, coords.y + size * 0.15, coords.x + size * 0.35, coords.y + size * 0.25);

        // Central lock clamp
        g.fillStyle(strokeCol, 1);
        g.fillRect(coords.x - 5, coords.y - 7, 10, 14);
      } else {
        // Open: Retracted into frame jambs with clear doorway passage
        g.lineStyle(2, strokeCol, 0.4);
        g.strokeRoundedRect(coords.x - size / 2, coords.y - size / 2, size, size, 4);

        // Retracted side door leaves
        const leafW = 6;
        g.fillStyle(strokeCol, 0.7);
        g.fillRect(coords.x - size / 2, coords.y - size / 2, leafW, size);
        g.fillRect(coords.x + size / 2 - leafW, coords.y - size / 2, leafW, size);

        // Green/cyan threshold clearance indicator
        g.lineStyle(1.5, accentCol, 0.5);
        g.strokeCircle(coords.x, coords.y, 4);
      }
    }
  }

  // --- 5. Destructible Walls ---
  private renderDestructibleWalls(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const dw of session.puzzleManager.getAllDestructibleWalls()) {
      if (dw.isDestroyed) continue;
      const isReal = dw.world === 'real';
      const coords = getScreenCoords(dw.position, isReal);
      const size = this.cellSize * 0.88;
      const fillCol = isReal ? 0x222222 : 0xdddddd;
      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;

      g.fillStyle(fillCol, 1);
      g.fillRect(coords.x - size / 2, coords.y - size / 2, size, size);

      // Restored clean 4-quadrant segmented texture pattern from approved baseline
      g.lineStyle(1.5, strokeCol, 0.7);
      g.strokeRect(coords.x - size / 2, coords.y - size / 2, size, size);
      g.lineBetween(coords.x - size / 2, coords.y, coords.x + size / 2, coords.y);
      g.lineBetween(coords.x, coords.y - size / 2, coords.x, coords.y + size / 2);
    }
  }

  // --- 6. Bombs (Static Shells + Diffed Countdown Labels, and Active Fuse Effects) ---
  private renderBombBodiesAndLabels(
    g: Phaser.GameObjects.Graphics,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn,
    bombLabels: Map<string, Phaser.GameObjects.Text>
  ): void {
    for (const b of session.puzzleManager.getAllBombs()) {
      const isReal = b.world === 'real';
      const coords = getScreenCoords(b.position, isReal);
      const r = this.cellSize * 0.33;

      if (!b.isDetonated) {
        const shellCol = isReal ? 0x1a1a1a : 0xf0f0f0;
        const rimCol = isReal ? 0x444444 : 0xcccccc;
        g.fillStyle(shellCol, 1);
        g.fillCircle(coords.x, coords.y, r);
        g.lineStyle(2.5, rimCol, 1);
        g.strokeCircle(coords.x, coords.y, r);

        const neckW = r * 0.6;
        const neckH = 5;
        g.fillStyle(rimCol, 1);
        g.fillRect(coords.x - neckW / 2, coords.y - r - neckH + 1, neckW, neckH);

        let label = bombLabels.get(b.id);
        if (!label) {
          label = session.player.position
            ? (g.scene as Phaser.Scene)
                .add.text(coords.x, coords.y, '', {
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                  fontSize: '16px',
                  fontStyle: 'bold',
                  color: isReal ? '#FFFFFF' : '#000000',
                })
                .setOrigin(0.5)
                .setDepth(20)
            : null!;
          if (label) bombLabels.set(b.id, label);
        }
        if (label) {
          this.syncTextLabel(
            `bomb_${b.id}`,
            label,
            coords.x,
            coords.y,
            b.isActive ? String(b.countdown) : String(b.initialTimer),
            b.isActive ? '#FF3333' : isReal ? '#FFFFFF' : '#000000',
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

  private renderActiveBombEffects(
    g: Phaser.GameObjects.Graphics,
    session: BuiltLevelSession,
    getScreenCoords: ScreenCoordFn
  ): void {
    const profile = PerformanceMonitor.getInstance().getProfile();
    for (const b of session.puzzleManager.getAllBombs()) {
      if (b.isDetonated || !b.isActive) continue;
      const isReal = b.world === 'real';
      const coords = getScreenCoords(b.position, isReal);
      const r = this.cellSize * 0.33;

      const blastPts = b.getBlastCoordinates();
      const pulse = (Math.sin(this.vfx.exitPulsePhase * 3) + 1) * 0.5;
      const dangerCol = isReal ? 0xcc2200 : 0xff4422;

      for (const pt of blastPts) {
        const bScreen = getScreenCoords(pt, isReal);
        const halfCell = this.cellSize * 0.46;
        g.lineStyle(1.5, dangerCol, 0.25 + pulse * 0.35);
        g.strokeRect(bScreen.x - halfCell, bScreen.y - halfCell, halfCell * 2, halfCell * 2);
      }

      const fuseStartX = coords.x;
      const fuseStartY = coords.y - r - 4;
      const fuseEndX = coords.x + 8;
      const fuseEndY = fuseStartY - 8;

      g.lineStyle(2, 0x886633, 1);
      g.beginPath();
      g.moveTo(fuseStartX, fuseStartY);
      g.lineTo(coords.x + 3, fuseStartY - 4);
      g.lineTo(fuseEndX, fuseEndY);
      g.strokePath();

      if (profile.enableAmbientSparks) {
        this.vfx.spawnFuseSpark(fuseEndX, fuseEndY, isReal);
      }
    }
  }

  // --- 7. Portals ---
  private renderPortals(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    const profile = PerformanceMonitor.getInstance().getProfile();
    for (const p of session.puzzleManager.getAllPortals()) {
      if (!p.isActive) continue;
      const isReal = p.world === 'real';
      const coords = getScreenCoords(p.position, isReal);
      const r = this.cellSize * 0.36;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;

      if (p.isCorrupted) {
        // Corrupted portal: Erratic jagged spikes, void singularity, unstable magenta pulse
        const corruptionCol = 0xff0055;
        g.lineStyle(2.5, corruptionCol, 0.95);
        g.strokeCircle(coords.x, coords.y, r);

        // Fractured spike perimeter
        const spikes = 6;
        for (let i = 0; i < spikes; i++) {
          const a = (i * Math.PI * 2) / spikes + this.vfx.portalVortexAngle * 1.5;
          const x1 = coords.x + Math.cos(a) * (r * 0.9);
          const y1 = coords.y + Math.sin(a) * (r * 0.9);
          const x2 = coords.x + Math.cos(a) * (r * 1.25);
          const y2 = coords.y + Math.sin(a) * (r * 1.25);
          g.lineStyle(2, corruptionCol, 0.8);
          g.lineBetween(x1, y1, x2, y2);
        }

        // Inner void core
        g.fillStyle(0x1a000d, 1);
        g.fillCircle(coords.x, coords.y, r * 0.65);
        g.fillStyle(corruptionCol, 0.7);
        g.fillCircle(coords.x, coords.y, r * 0.25);

        if (profile.enableAmbientSparks) {
          this.vfx.spawnPortalIngestionMote(coords.x, coords.y, isReal, true);
        }
      } else {
        // Standard paired portal: Cosmic rune ring & dual counter-rotating vortex swirls
        // Outer runic rim
        g.lineStyle(2.5, col, 0.9);
        g.strokeCircle(coords.x, coords.y, r);

        // Outer clockwise vortex spiral
        const arms = 4;
        for (let i = 0; i < arms; i++) {
          const a = (i * Math.PI * 2) / arms + this.vfx.portalVortexAngle;
          const x1 = coords.x + Math.cos(a) * (r * 0.4);
          const y1 = coords.y + Math.sin(a) * (r * 0.4);
          const x2 = coords.x + Math.cos(a + 0.6) * (r * 0.9);
          const y2 = coords.y + Math.sin(a + 0.6) * (r * 0.9);
          g.lineStyle(1.5, col, 0.6);
          g.lineBetween(x1, y1, x2, y2);
        }

        // Inner counter-clockwise event horizon
        for (let i = 0; i < arms; i++) {
          const a = (i * Math.PI * 2) / arms + this.vfx.portalInnerAngle;
          const x1 = coords.x + Math.cos(a) * (r * 0.15);
          const y1 = coords.y + Math.sin(a) * (r * 0.15);
          const x2 = coords.x + Math.cos(a - 0.5) * (r * 0.45);
          const y2 = coords.y + Math.sin(a - 0.5) * (r * 0.45);
          g.lineStyle(2, 0x00e5ff, 0.75);
          g.lineBetween(x1, y1, x2, y2);
        }

        // Deep event horizon core
        g.fillStyle(isReal ? 0x050505 : 0xf8f8f8, 0.95);
        g.fillCircle(coords.x, coords.y, r * 0.28);

        if (profile.enableAmbientSparks) {
          this.vfx.spawnPortalIngestionMote(coords.x, coords.y, isReal, false);
        }
      }
    }
  }

  // --- 8. Collapsing Floors ---
  private renderCollapsingFloors(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const cf of session.puzzleManager.getAllCollapsingFloors()) {
      const isReal = cf.world === 'real';
      const coords = getScreenCoords(cf.position, isReal);
      const s = this.cellSize * 0.46;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;

      if (cf.floorState === 'COLLAPSED') {
        // Gaping abyss pit
        g.fillStyle(isReal ? 0x101010 : 0xe0e0e0, 0.95);
        g.fillRect(coords.x - s, coords.y - s, s * 2, s * 2);
        g.lineStyle(2, col, 0.6);
        g.strokeRect(coords.x - s, coords.y - s, s * 2, s * 2);

        // Broken ragged drop edge
        g.lineStyle(1.5, isReal ? 0x333333 : 0xcccccc, 0.8);
        g.beginPath();
        g.moveTo(coords.x - s, coords.y - s);
        g.lineTo(coords.x - s * 0.5, coords.y - s * 0.7);
        g.lineTo(coords.x + s * 0.2, coords.y - s);
        g.lineTo(coords.x + s, coords.y - s * 0.6);
        g.strokePath();
      } else if (cf.floorState === 'CRACKED') {
        // Warning: Severely fractured stone pavers
        g.lineStyle(2, col, 0.85);
        g.beginPath();
        g.moveTo(coords.x - s * 0.8, coords.y - s * 0.7);
        g.lineTo(coords.x - s * 0.1, coords.y - s * 0.1);
        g.lineTo(coords.x + s * 0.7, coords.y - s * 0.6);
        g.moveTo(coords.x - s * 0.1, coords.y - s * 0.1);
        g.lineTo(coords.x - s * 0.4, coords.y + s * 0.7);
        g.moveTo(coords.x - s * 0.1, coords.y - s * 0.1);
        g.lineTo(coords.x + s * 0.8, coords.y + s * 0.4);
        g.strokePath();
      } else {
        // Intact: Subtle hairline surface alignment notches
        g.lineStyle(1, col, 0.22);
        g.strokeRect(coords.x - s * 0.75, coords.y - s * 0.75, s * 1.5, s * 1.5);
      }
    }
  }

  private ensureSawTexture(scene: Phaser.Scene, isReal: boolean): string | null {
    if (!scene?.textures || typeof scene.make?.graphics !== 'function' || typeof scene.add?.image !== 'function') {
      return null;
    }
    const szKey = Math.round(this.cellSize);
    const key = `__saw_${isReal ? 'real' : 'shadow'}_${szKey}`;
    if (scene.textures.exists(key)) return key;

    const r = this.cellSize * 0.35;
    const texSize = Math.ceil(r * 2.7) + 4;
    const cx = texSize / 2;
    const cy = texSize / 2;
    const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
    const teeth = 8;

    const tg = scene.make.graphics({ x: 0, y: 0 }, false);

    // 1. Motion blur outer rim arc
    tg.lineStyle(1.5, col, 0.25);
    tg.strokeCircle(cx, cy, r * 1.15);

    // 2. Heavy circular steel blade disk
    tg.fillStyle(isReal ? 0x222222 : 0xdddddd, 0.95);
    tg.fillCircle(cx, cy, r);
    tg.lineStyle(2, col, 1);
    tg.strokeCircle(cx, cy, r);

    // 3. Eight curved shark-tooth cutting teeth
    for (let i = 0; i < teeth; i++) {
      const a = (i * Math.PI * 2) / teeth;
      const toothTipA = a + 0.22;
      const xRoot = cx + Math.cos(a) * (r * 0.85);
      const yRoot = cy + Math.sin(a) * (r * 0.85);
      const xTip = cx + Math.cos(toothTipA) * (r * 1.25);
      const yTip = cy + Math.sin(toothTipA) * (r * 1.25);
      const xBack = cx + Math.cos(a + 0.38) * (r * 0.95);
      const yBack = cy + Math.sin(a + 0.38) * (r * 0.95);

      tg.fillStyle(col, 1);
      tg.beginPath();
      tg.moveTo(xRoot, yRoot);
      tg.lineTo(xTip, yTip);
      tg.lineTo(xBack, yBack);
      tg.closePath();
      tg.fillPath();
    }

    // 4. Heavy central mechanical hub + center bolt
    tg.fillStyle(isReal ? 0x444444 : 0xaaaaaa, 1);
    tg.fillCircle(cx, cy, r * 0.38);
    tg.lineStyle(1.5, col, 1);
    tg.strokeCircle(cx, cy, r * 0.38);
    tg.fillStyle(col, 1);
    tg.fillCircle(cx, cy, r * 0.12);

    tg.generateTexture(key, texSize, texSize);
    tg.destroy();
    return key;
  }

  // --- 9. Moving Saw Blades ---
  private renderMovingHazards(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    const scene = g.scene as Phaser.Scene | undefined;
    for (const saw of session.puzzleManager.getAllMovingHazards()) {
      const isReal = saw.world === 'real';
      const coords = getScreenCoords(saw.position, isReal);

      // Fast path: rotate pre-baked GPU Sprite instead of re-tessellating 13 polygons per saw per frame
      const texKey = scene ? this.ensureSawTexture(scene, isReal) : null;
      if (scene && texKey) {
        let sprite = this.sawSprites.get(saw.id);
        if (!sprite || !sprite.scene) {
          sprite = scene.add.image(coords.x, coords.y, texKey).setDepth(16);
          this.sawSprites.set(saw.id, sprite);
        } else if (sprite.texture.key !== texKey) {
          sprite.setTexture(texKey);
        }
        sprite.setPosition(coords.x, coords.y);
        sprite.setRotation(this.vfx.sawRotationAngle);
        this.vfx.spawnSawSparks(coords.x, coords.y, isReal);
        continue;
      }

      const r = this.cellSize * 0.35;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const teeth = 8;
      const angleOffset = this.vfx.sawRotationAngle;

      // Fallback Graphics path when texture generation is unavailable
      g.lineStyle(1.5, col, 0.25);
      g.strokeCircle(coords.x, coords.y, r * 1.15);

      g.fillStyle(isReal ? 0x222222 : 0xdddddd, 0.95);
      g.fillCircle(coords.x, coords.y, r);
      g.lineStyle(2, col, 1);
      g.strokeCircle(coords.x, coords.y, r);

      for (let i = 0; i < teeth; i++) {
        const a = (i * Math.PI * 2) / teeth + angleOffset;
        const toothTipA = a + 0.22;
        const xRoot = coords.x + Math.cos(a) * (r * 0.85);
        const yRoot = coords.y + Math.sin(a) * (r * 0.85);
        const xTip = coords.x + Math.cos(toothTipA) * (r * 1.25);
        const yTip = coords.y + Math.sin(toothTipA) * (r * 1.25);
        const xBack = coords.x + Math.cos(a + 0.38) * (r * 0.95);
        const yBack = coords.y + Math.sin(a + 0.38) * (r * 0.95);

        g.fillStyle(col, 1);
        g.beginPath();
        g.moveTo(xRoot, yRoot);
        g.lineTo(xTip, yTip);
        g.lineTo(xBack, yBack);
        g.closePath();
        g.fillPath();
      }

      g.fillStyle(isReal ? 0x444444 : 0xaaaaaa, 1);
      g.fillCircle(coords.x, coords.y, r * 0.38);
      g.lineStyle(1.5, col, 1);
      g.strokeCircle(coords.x, coords.y, r * 0.38);

      g.fillStyle(col, 1);
      g.fillCircle(coords.x, coords.y, r * 0.12);

      this.vfx.spawnSawSparks(coords.x, coords.y, isReal);
    }
  }

  // --- 10. Laser Receivers ---
  private renderLaserReceivers(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const rx of session.puzzleManager.getAllLaserReceivers()) {
      const isReal = rx.world === 'real';
      const coords = getScreenCoords(rx.position, isReal);
      const s = this.cellSize * 0.38;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const accentCol = 0x00e5ff;

      // Receptor mount dish
      g.fillStyle(isReal ? 0x222222 : 0xdddddd, 0.9);
      g.fillRoundedRect(coords.x - s, coords.y - s, s * 2, s * 2, 5);
      g.lineStyle(2, col, 0.95);
      g.strokeRoundedRect(coords.x - s, coords.y - s, s * 2, s * 2, 5);

      // Target bullseye rings
      g.lineStyle(1.5, rx.isPowered ? accentCol : col, rx.isPowered ? 1 : 0.4);
      g.strokeCircle(coords.x, coords.y, s * 0.65);

      if (rx.isPowered) {
        // High-intensity energized core
        g.fillStyle(accentCol, 0.9);
        g.fillCircle(coords.x, coords.y, s * 0.4);
        g.fillStyle(0xffffff, 1);
        g.fillCircle(coords.x, coords.y, s * 0.2);

        // Radiant aura
        g.lineStyle(2.5, accentCol, 0.4);
        g.strokeCircle(coords.x, coords.y, s * 0.9);
      } else {
        g.fillStyle(col, 0.35);
        g.fillCircle(coords.x, coords.y, s * 0.25);
      }
    }
  }

  // --- 11. Laser Mirrors ---
  private renderLaserMirrors(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const lm of session.puzzleManager.getAllLaserMirrors()) {
      const isReal = lm.world === 'real';
      const coords = getScreenCoords(lm.position, isReal);
      const s = this.cellSize * 0.38;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const mirrorCol = 0x00e5ff;

      // Precision swivel mount ring
      g.lineStyle(1.5, col, 0.45);
      g.strokeCircle(coords.x, coords.y, s * 0.85);

      // Angled optical prism glass plate
      let x1 = coords.x - s;
      let y1 = coords.y + s;
      let x2 = coords.x + s;
      let y2 = coords.y - s;
      if (lm.orientation === '\\') {
        x1 = coords.x - s;
        y1 = coords.y - s;
        x2 = coords.x + s;
        y2 = coords.y + s;
      }

      // Glass plate backing
      g.lineStyle(5, isReal ? 0x111111 : 0xffffff, 0.95);
      g.lineBetween(x1, y1, x2, y2);

      // Reflective optical dielectric coat
      g.lineStyle(3, mirrorCol, 0.95);
      g.lineBetween(x1, y1, x2, y2);

      // Specular glint core
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.lineBetween(coords.x - s * 0.3, coords.y - (lm.orientation === '/' ? -s * 0.3 : s * 0.3), coords.x + s * 0.3, coords.y - (lm.orientation === '/' ? s * 0.3 : -s * 0.3));

      // Center pivot bolt
      g.fillStyle(col, 1);
      g.fillCircle(coords.x, coords.y, 4);
    }
  }

  // --- 12. Laser Emitters ---
  private renderLaserEmitters(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const emitter of session.puzzleManager.getAllLaserEmitters()) {
      const isReal = emitter.world === 'real';
      const coords = getScreenCoords(emitter.position, isReal);
      const r = this.cellSize * 0.34;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const accentCol = 0x00e5ff;

      // Heavy projector housing
      g.fillStyle(isReal ? 0x222222 : 0xdddddd, 1);
      g.fillCircle(coords.x, coords.y, r);
      g.lineStyle(2, col, 0.95);
      g.strokeCircle(coords.x, coords.y, r);

      // Directional barrel nozzle
      const nozzleLen = this.cellSize * 0.42;
      let nx = coords.x;
      let ny = coords.y;
      switch (emitter.direction) {
        case 'up': ny -= nozzleLen; break;
        case 'down': ny += nozzleLen; break;
        case 'left': nx -= nozzleLen; break;
        case 'right': nx += nozzleLen; break;
      }

      g.lineStyle(4, col, 1);
      g.lineBetween(coords.x, coords.y, nx, ny);

      // Energized nozzle core
      g.lineStyle(2, emitter.isActive ? accentCol : 0x666666, 1);
      g.lineBetween(coords.x, coords.y, nx, ny);

      // Glowing emitter core
      g.fillStyle(emitter.isActive ? accentCol : col, 1);
      g.fillCircle(coords.x, coords.y, r * 0.4);
    }
  }

  // --- 13. Active Laser Beams (Rendered from cached raycast segments) ---
  private renderLaserBeams(g: Phaser.GameObjects.Graphics, _session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    if (this.cachedLaserSegments.length === 0) return;

    const jx = this.vfx.laserJitterX;
    const jy = this.vfx.laserJitterY;
    const profile = PerformanceMonitor.getInstance().getProfile();

    for (const seg of this.cachedLaserSegments) {
      const isReal = seg.world === 'real';
      const fromCoords = getScreenCoords(seg.from, isReal);
      const toCoords = getScreenCoords(seg.to, isReal);

      const fX = fromCoords.x + jx;
      const fY = fromCoords.y + jy;
      const tX = toCoords.x + jx;
      const tY = toCoords.y + jy;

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

      if (profile.enableAmbientSparks && Math.random() < 0.2) {
        this.vfx.spawnSparkBurst(tX, tY, 3, 0x00e5ff);
      }
    }
  }

  // --- 14. Time Locks (Static Bezels vs Active Sweeping Hand) ---
  private renderTimeLocksStatic(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const tl of session.puzzleManager.getAllTimeLocks()) {
      const isReal = tl.world === 'real';
      const coords = getScreenCoords(tl.position, isReal);
      const r = this.cellSize * 0.38;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const temporalCol = 0x00e5ff;

      g.lineStyle(2, col, 0.9);
      g.strokeCircle(coords.x, coords.y, r);

      const teeth = 8;
      for (let i = 0; i < teeth; i++) {
        const a = (i * Math.PI * 2) / teeth;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        g.lineStyle(1.5, col, 0.5);
        g.lineBetween(coords.x + cosA * (r * 0.9), coords.y + sinA * (r * 0.9), coords.x + cosA * (r * 1.15), coords.y + sinA * (r * 1.15));
      }

      if (tl.isActive) {
        g.fillStyle(temporalCol, 0.2);
        g.fillCircle(coords.x, coords.y, r * 1.3);
        g.lineStyle(1.5, temporalCol, 0.6);
        g.strokeCircle(coords.x, coords.y, r * 1.3);
      } else {
        g.lineStyle(1.5, col, 0.4);
        g.lineBetween(coords.x, coords.y, coords.x, coords.y - r * 0.65);
        g.lineBetween(coords.x, coords.y, coords.x + r * 0.45, coords.y);
      }

      g.fillStyle(col, 1);
      g.fillCircle(coords.x, coords.y, 3);
    }
  }

  private renderTimeLocksAnimated(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const tl of session.puzzleManager.getAllTimeLocks()) {
      if (!tl.isActive) continue;
      const coords = getScreenCoords(tl.position, tl.world === 'real');
      const r = this.cellSize * 0.38;
      const temporalCol = 0x00e5ff;

      const handAngle = this.vfx.timeLockPhase;
      const hx = coords.x + Math.cos(handAngle) * (r * 0.75);
      const hy = coords.y + Math.sin(handAngle) * (r * 0.75);

      g.lineStyle(2, temporalCol, 1);
      g.lineBetween(coords.x, coords.y, hx, hy);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(hx, hy, 2.5);
    }
  }

  // --- 15. Movable Blocks ---
  private renderMovableBlocks(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const mb of session.puzzleManager.getAllMovableBlocks()) {
      const isReal = mb.world === 'real';
      const coords = getScreenCoords(mb.position, isReal);
      const s = this.cellSize * 0.42;
      const fillCol = isReal ? 0x2b2b2b : 0xd2d2d2;
      const strokeCol = isReal ? 0xffffff : 0x111111;

      // Heavy magnetized crate body
      g.fillStyle(fillCol, 0.98);
      g.fillRoundedRect(coords.x - s, coords.y - s, s * 2, s * 2, 5);
      g.lineStyle(2, strokeCol, 0.95);
      g.strokeRoundedRect(coords.x - s, coords.y - s, s * 2, s * 2, 5);

      // Reinforced steel corner brackets
      const bSz = s * 0.35;
      g.fillStyle(isReal ? 0x444444 : 0x999999, 1);
      g.fillRect(coords.x - s, coords.y - s, bSz, bSz);
      g.fillRect(coords.x + s - bSz, coords.y - s, bSz, bSz);
      g.fillRect(coords.x - s, coords.y + s - bSz, bSz, bSz);
      g.fillRect(coords.x + s - bSz, coords.y + s - bSz, bSz, bSz);

      // Central magnetic polarity core emblem
      g.lineStyle(2, isReal ? 0x00e5ff : 0xff3366, 1);
      g.strokeRect(coords.x - s * 0.35, coords.y - s * 0.35, s * 0.7, s * 0.7);
    }
  }

  // --- 16. Magnetic Fields (Static Emitter Dishes + Animated Wave Arcs) ---
  private renderMagneticFieldBases(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    for (const mf of session.puzzleManager.getAllMagneticFields()) {
      if (!mf.isActive) continue;
      const coords = getScreenCoords(mf.position, mf.world === 'real');
      const s = this.cellSize * 0.38;
      const col = mf.polarity === 'ATTRACT' ? 0x00e5ff : 0xff9900;

      g.lineStyle(2, col, 0.95);
      g.strokeCircle(coords.x, coords.y, s);

      g.fillStyle(col, 0.8);
      g.fillCircle(coords.x, coords.y, s * 0.25);
    }
  }

  private renderMagneticFields(g: Phaser.GameObjects.Graphics, session: BuiltLevelSession, getScreenCoords: ScreenCoordFn): void {
    const pulse = (Math.sin(this.vfx.magneticPulsePhase) + 1) * 0.5;
    for (const mf of session.puzzleManager.getAllMagneticFields()) {
      if (!mf.isActive) continue;
      const coords = getScreenCoords(mf.position, mf.world === 'real');
      const s = this.cellSize * 0.38;
      const col = mf.polarity === 'ATTRACT' ? 0x00e5ff : 0xff9900;

      const r1 = s * (0.5 + pulse * 0.5);
      const r2 = s * (0.8 + (1 - pulse) * 0.5);

      g.lineStyle(1.5, col, 0.3 + pulse * 0.5);
      g.strokeCircle(coords.x, coords.y, r1);

      g.lineStyle(1, col, 0.2 + (1 - pulse) * 0.4);
      g.strokeCircle(coords.x, coords.y, r2);
    }
  }
}
