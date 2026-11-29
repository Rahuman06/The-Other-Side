import type Phaser from 'phaser';
import { PALETTE } from '../core/constants';
import { KeyboardNavManager, FocusableItem } from './KeyboardNavManager';
import { AudioManager } from '../audio/AudioManager';
import { BackdropRenderer } from '../rendering/BackdropRenderer';
import { MobileControlsOverlay } from './MobileControlsOverlay';

export interface GuideObjectEntry {
  readonly id: string;
  readonly name: string;
  readonly category: 'CHARACTERS' | 'HAZARDS' | 'MECHANISMS' | 'DIMENSIONAL' | 'ENVIRONMENT';
  readonly description: string;
  readonly howItWorks: string;
  readonly effect: string;
  readonly dangerOrLimitation: string;
  readonly worldAvailability: 'REAL WORLD' | 'SHADOW WORLD' | 'BOTH WORLDS';
  readonly crossWorldRelationship: string;
  readonly renderExactAsset: (
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    isReal: boolean,
    stateVariant?: number
  ) => void;
  readonly hasMultipleStates?: boolean;
}

export const ALL_GUIDE_OBJECTS: readonly GuideObjectEntry[] = [
  {
    id: 'characters',
    name: 'REAL & SHADOW WALKERS',
    category: 'CHARACTERS',
    description: 'Both characters move together one tile at a time. Shadow mirrors left and right.',
    howItWorks: 'Press move keys or touch buttons to step simultaneously in both worlds.',
    effect: 'Moves one open tile per turn; push against a wall to adjust spacing.',
    dangerOrLimitation: 'If either character hits a hazard, both reset to the last checkpoint.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Use walls in one world to align the other character.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Stickman character from CharacterAnimator
      const color = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const eyeColor = isReal ? 0xffffff : 0x000000;
      const s = size;

      const headRadius = s * 0.16;
      const headY = y - s * 0.22;
      const neckY = headY + headRadius * 0.8;
      const pelvisY = y + s * 0.08;
      const strokeW = Math.max(2, Math.round(s * 0.07));

      // Torso
      g.lineStyle(strokeW, color, 1);
      g.beginPath();
      g.moveTo(x, neckY);
      g.lineTo(x, pelvisY);
      g.strokePath();

      // Standing Legs
      const legLen = s * 0.26;
      g.beginPath();
      g.moveTo(x, pelvisY);
      g.lineTo(x - s * 0.08, pelvisY + legLen);
      g.moveTo(x, pelvisY);
      g.lineTo(x + s * 0.08, pelvisY + legLen);
      g.strokePath();

      // Standing Arms
      const shoulderY = neckY + (pelvisY - neckY) * 0.25;
      const armLen = s * 0.22;
      g.beginPath();
      g.moveTo(x, shoulderY);
      g.lineTo(x - s * 0.10, shoulderY + armLen);
      g.moveTo(x, shoulderY);
      g.lineTo(x + s * 0.10, shoulderY + armLen);
      g.strokePath();

      // Head
      g.fillStyle(color, 1);
      g.fillCircle(x, headY, headRadius);

      // Eye
      const eyeR = Math.max(1.2, headRadius * 0.18);
      g.fillStyle(eyeColor, 1);
      g.fillCircle(x + (isReal ? 2 : -2), headY - headRadius * 0.1, eyeR);
    },
  },
  {
    id: 'exit',
    name: 'EXIT',
    category: 'ENVIRONMENT',
    description: 'Reach both exits at the same time to complete the level.',
    howItWorks: 'Step inside the doorway tile from any direction in both worlds.',
    effect: 'Clears the level once both characters occupy their exits.',
    dangerOrLimitation: 'Entering only one exit will not finish the level.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Both the Real and Shadow exits must be occupied together.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Exit from PuzzleObjectRenderer.renderExit
      const s = size * 0.82;
      const isUnlocked = stateVariant !== 1;
      const frameCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const doorPanelCol = isReal ? 0x181818 : 0xeeeeee;
      const innerBorderCol = isReal ? 0x333333 : 0xcccccc;

      if (isUnlocked) {
        g.lineStyle(2.5, 0x00e5ff, 0.6);
        g.strokeRoundedRect(x - s / 2 - 2, y - s / 2 - 2, s + 4, s + 4, 6);
      }

      g.fillStyle(doorPanelCol, 1);
      g.fillRoundedRect(x - s / 2, y - s / 2, s, s, 4);

      g.lineStyle(2, frameCol, 0.95);
      g.strokeRoundedRect(x - s / 2, y - s / 2, s, s, 4);

      g.lineStyle(1.5, innerBorderCol, 0.8);
      g.strokeRoundedRect(x - s / 2 + 3, y - s / 2 + 3, s - 6, s - 6, 3);

      g.fillStyle(frameCol, 1);
      g.fillRect(x - s / 2, y + s / 2 - 3, s, 3);
    },
  },
  {
    id: 'switch',
    name: 'SWITCH',
    category: 'MECHANISMS',
    description: 'Step on it to toggle linked doors, lasers, portals, or bombs.',
    howItWorks: 'Activates automatically whenever a character steps onto the switch tile.',
    effect: 'Opens or closes linked targets across either world.',
    dangerOrLimitation: 'One-shot switches stay on; toggle switches flip on every step.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'A switch in one world often unlocks a path in the other.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Switch from PuzzleObjectRenderer.renderSwitches
      const s = size * 0.36;
      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const accentCol = 0x00e5ff;
      const isActive = stateVariant === 1;

      g.fillStyle(isReal ? 0xdddddd : 0x222222, 1);
      g.fillRoundedRect(x - s, y - s, s * 2, s * 2, 4);
      g.lineStyle(2, strokeCol, 0.95);
      g.strokeRoundedRect(x - s, y - s, s * 2, s * 2, 4);

      const ledColor = isActive ? accentCol : (isReal ? 0x777777 : 0x444444);
      g.fillStyle(ledColor, 1);
      g.fillCircle(x + s * 0.5, y - s * 0.5, 3.5);

      const armLen = s * 0.9;
      const angle = isActive ? -Math.PI / 4 : (Math.PI * 3) / 4;
      const lx = x + Math.cos(angle) * armLen;
      const ly = y + Math.sin(angle) * armLen;

      g.lineStyle(3, strokeCol, 1);
      g.lineBetween(x, y, lx, ly);

      g.fillStyle(isActive ? accentCol : strokeCol, 1);
      g.fillCircle(lx, ly, 4);

      g.fillStyle(strokeCol, 1);
      g.fillCircle(x, y, 3);
    },
  },
  {
    id: 'door',
    name: 'BLAST DOOR',
    category: 'MECHANISMS',
    description: 'Blocks movement and lasers while closed. Open it with a linked trigger.',
    howItWorks: 'Retracts open when powered by a matching switch, pressure plate, or laser receiver.',
    effect: 'Lets characters and laser beams pass freely once open.',
    dangerOrLimitation: 'Be careful not to close a door in front of your path.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Often controlled by switches or plates in the opposite world.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Blast Door from PuzzleObjectRenderer.renderDoors
      const s = size * 0.84;
      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const fillCol = isReal ? 0x222222 : 0xd8d8d8;
      const isOpen = stateVariant === 1;

      if (!isOpen) {
        g.fillStyle(fillCol, 0.98);
        g.fillRoundedRect(x - s / 2, y - s / 2, s, s, 4);
        g.lineStyle(2, strokeCol, 1);
        g.strokeRoundedRect(x - s / 2, y - s / 2, s, s, 4);

        const barH = 6;
        g.fillStyle(isReal ? 0x111111 : 0xffffff, 1);
        g.fillRect(x - s / 2 + 4, y - barH / 2, s - 8, barH);

        g.lineStyle(1.5, isReal ? 0x444444 : 0xbbbbbb, 0.8);
        g.lineBetween(x - s * 0.35, y - s * 0.25, x, y - s * 0.15);
        g.lineBetween(x, y - s * 0.15, x + s * 0.35, y - s * 0.25);
        g.lineBetween(x - s * 0.35, y + s * 0.25, x, y + s * 0.15);
        g.lineBetween(x, y + s * 0.15, x + s * 0.35, y + s * 0.25);

        g.fillStyle(strokeCol, 1);
        g.fillRect(x - 5, y - 7, 10, 14);
      } else {
        g.lineStyle(2, strokeCol, 0.4);
        g.strokeRoundedRect(x - s / 2, y - s / 2, s, s, 4);
        const leafW = 6;
        g.fillStyle(strokeCol, 0.7);
        g.fillRect(x - s / 2, y - s / 2, leafW, s);
        g.fillRect(x + s / 2 - leafW, y - s / 2, leafW, s);
        g.lineStyle(1.5, 0x00e5ff, 0.6);
        g.strokeCircle(x, y, 4);
      }
    },
  },
  {
    id: 'saw',
    name: 'MOVING SAW',
    category: 'HAZARDS',
    description: 'Moves one tile along its track every turn. Touching it resets both characters.',
    howItWorks: 'Patrols back and forth automatically on each valid move.',
    effect: 'Lethal hazard that triggers checkpoint respawn on contact.',
    dangerOrLimitation: 'Only a Cryo Time-Lock can freeze moving saws in place.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Watch both worlds at once since horizontal moves are mirrored.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Saw from PuzzleObjectRenderer.renderMovingHazards
      const r = size * 0.35;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const teeth = 8;

      g.lineStyle(1.5, col, 0.25);
      g.strokeCircle(x, y, r * 1.15);

      g.fillStyle(isReal ? 0x222222 : 0xdddddd, 0.95);
      g.fillCircle(x, y, r);
      g.lineStyle(2, col, 1);
      g.strokeCircle(x, y, r);

      for (let i = 0; i < teeth; i++) {
        const a = (i * Math.PI * 2) / teeth;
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
    },
  },
  {
    id: 'bomb',
    name: 'COUNTDOWN BOMB',
    category: 'HAZARDS',
    description: 'Counts down each turn when armed, then explodes to shatter cracked walls.',
    howItWorks: 'Loses 1 turn per move; detonates at zero across surrounding tiles.',
    effect: 'Destroys cracked walls in range and resets characters caught in the blast.',
    dangerOrLimitation: 'Clear the blast zone before the timer hits zero.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Cross-world bombs shatter cracked walls in both worlds at once.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Bomb from PuzzleObjectRenderer.renderBombs
      const r = size * 0.33;
      const isArmed = stateVariant === 1;

      if (isArmed) {
        g.lineStyle(1.5, 0xff3300, 0.5);
        g.strokeRect(x - size * 0.45, y - size * 0.45, size * 0.9, size * 0.9);
      }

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

      if (isArmed) {
        g.lineStyle(2, 0xff4400, 1);
        g.beginPath();
        g.moveTo(x, y - r - neckH + 1);
        g.lineTo(x + 5, y - r - neckH - 4);
        g.lineTo(x + 8, y - r - neckH - 8);
        g.strokePath();

        g.fillStyle(0xffaa00, 1);
        g.fillCircle(x + 8, y - r - neckH - 8, 3);
      }
    },
  },
  {
    id: 'portal',
    name: 'PORTAL',
    category: 'DIMENSIONAL',
    description: 'Teleports you or laser beams instantly to the linked destination tile.',
    howItWorks: 'Step onto an active portal to warp to its paired target tile.',
    effect: 'Relocates characters and redirects laser beams across the map.',
    dangerOrLimitation: 'Corrupted red portals have spike edges and only allow safe entry.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Can link distant rooms or transfer lasers between worlds.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Portal from PuzzleObjectRenderer.renderPortals
      const r = size * 0.36;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const isCorrupted = stateVariant === 1;

      if (isCorrupted) {
        const corruptionCol = 0xff0055;
        g.lineStyle(2.5, corruptionCol, 0.95);
        g.strokeCircle(x, y, r);

        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI * 2) / 6;
          g.lineStyle(2, corruptionCol, 0.8);
          g.lineBetween(x + Math.cos(a) * (r * 0.9), y + Math.sin(a) * (r * 0.9), x + Math.cos(a) * (r * 1.25), y + Math.sin(a) * (r * 1.25));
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
          const a = (i * Math.PI * 2) / arms;
          g.lineStyle(1.5, col, 0.6);
          g.lineBetween(x + Math.cos(a) * (r * 0.4), y + Math.sin(a) * (r * 0.4), x + Math.cos(a + 0.6) * (r * 0.9), y + Math.sin(a + 0.6) * (r * 0.9));
        }

        g.fillStyle(isReal ? 0x050505 : 0xf8f8f8, 0.95);
        g.fillCircle(x, y, r * 0.28);
      }
    },
  },
  {
    id: 'laser_emitter',
    name: 'LASER EMITTER',
    category: 'HAZARDS',
    description: 'Fires a deadly beam in a straight line until blocked or reflected.',
    howItWorks: 'Projects continuously; stopped by walls, closed doors, and movable blocks.',
    effect: 'Resets any character touched by the beam and powers receivers.',
    dangerOrLimitation: 'Block the beam with a movable block or turn it off first.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Beams can travel through portals or hit mirrors across rooms.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Laser Emitter & Beam from PuzzleObjectRenderer
      const r = size * 0.34;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const accentCol = 0x00e5ff;

      // Projector
      g.fillStyle(isReal ? 0x222222 : 0xdddddd, 1);
      g.fillCircle(x - 8, y, r);
      g.lineStyle(2, col, 0.95);
      g.strokeCircle(x - 8, y, r);

      // Nozzle
      g.lineStyle(4, col, 1);
      g.lineBetween(x - 8, y, x + 10, y);
      g.lineStyle(2, accentCol, 1);
      g.lineBetween(x - 8, y, x + 10, y);

      // Glowing core
      g.fillStyle(accentCol, 1);
      g.fillCircle(x - 8, y, r * 0.4);

      // Emitted Beam
      const beamEndX = x + size * 0.46;
      g.lineStyle(6, accentCol, 0.28);
      g.lineBetween(x + 10, y, beamEndX, y);
      g.lineStyle(3, accentCol, 0.75);
      g.lineBetween(x + 10, y, beamEndX, y);
      g.lineStyle(1.5, 0xffffff, 1);
      g.lineBetween(x + 10, y, beamEndX, y);
    },
  },
  {
    id: 'laser_mirror',
    name: 'LASER MIRROR',
    category: 'DIMENSIONAL',
    description: 'Bends an incoming laser beam by 90 degrees toward a new direction.',
    howItWorks: 'Reflects beams cleanly; rotatable mirrors turn when stepped on.',
    effect: 'Redirects laser paths around walls or toward receivers.',
    dangerOrLimitation: 'Check where the reflected beam points before moving.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Aim lasers into portals or receivers to open gates.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Laser Mirror from PuzzleObjectRenderer.renderLaserMirrors
      const s = size * 0.38;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const mirrorCol = 0x00e5ff;

      g.lineStyle(1.5, col, 0.45);
      g.strokeCircle(x, y, s * 0.85);

      const x1 = x - s;
      const y1 = y + s;
      const x2 = x + s;
      const y2 = y - s;

      g.lineStyle(5, isReal ? 0x111111 : 0xffffff, 0.95);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(3, mirrorCol, 0.95);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.lineBetween(x - s * 0.3, y + s * 0.3, x + s * 0.3, y - s * 0.3);

      g.fillStyle(col, 1);
      g.fillCircle(x, y, 4);
    },
  },
  {
    id: 'laser_receiver',
    name: 'LASER RECEIVER',
    category: 'MECHANISMS',
    description: 'Unlocks its linked door for as long as a laser beam hits it.',
    howItWorks: 'Powers connected gates whenever hit by a matching laser beam.',
    effect: 'Opens linked blast doors while powered.',
    dangerOrLimitation: 'Blocking or redirecting the laser shuts the linked door again.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Often powers gates guarding exits or key rooms.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Laser Receiver from PuzzleObjectRenderer.renderLaserReceivers
      const s = size * 0.38;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const accentCol = 0x00e5ff;
      const isPowered = stateVariant === 1;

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
    },
  },
  {
    id: 'collapsing_floor',
    name: 'COLLAPSING FLOOR',
    category: 'ENVIRONMENT',
    description: 'Cracks on the first step, then falls away into an impassable gap on the next step.',
    howItWorks: 'Withstands two visits before collapsing permanently until reset.',
    effect: 'Blocks that tile completely once collapsed.',
    dangerOrLimitation: 'Plan your route carefully so you do not get stranded.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Resets cleanly if you reload at a checkpoint or restart.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Collapsing Floor from PuzzleObjectRenderer.renderCollapsingFloors
      const s = size * 0.46;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;

      if (stateVariant === 2) {
        // Collapsed Abyss
        g.fillStyle(isReal ? 0x101010 : 0xe0e0e0, 0.95);
        g.fillRect(x - s, y - s, s * 2, s * 2);
        g.lineStyle(2, col, 0.6);
        g.strokeRect(x - s, y - s, s * 2, s * 2);
      } else if (stateVariant === 1) {
        // Cracked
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
        // Intact
        g.lineStyle(1, col, 0.35);
        g.strokeRect(x - s * 0.75, y - s * 0.75, s * 1.5, s * 1.5);
      }
    },
  },
  {
    id: 'pressure_plate',
    name: 'PRESSURE PLATE',
    category: 'MECHANISMS',
    description: 'Holds linked doors open only while a character or block stands on it.',
    howItWorks: 'Presses down under weight and releases when left empty.',
    effect: 'Keeps linked gates unlocked while pressed.',
    dangerOrLimitation: 'Stepping off without a movable block closes the linked door.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Stand one character or push a block onto a plate to hold a path open.',
    hasMultipleStates: true,
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      // Exact Pressure Plate from PuzzleObjectRenderer.renderPressurePlates
      const s = size * 0.56;
      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const isPressed = stateVariant === 1;

      if (!isPressed) {
        g.lineStyle(1, strokeCol, 0.4);
        g.strokeRoundedRect(x - s / 2 - 2, y - s / 2 - 2, s + 4, s + 4, 4);

        g.fillStyle(isReal ? 0xd0d0d0 : 0x303030, 0.95);
        g.fillRoundedRect(x - s / 2, y - s / 2 - 2, s, s, 3);
        g.lineStyle(1.5, strokeCol, 0.9);
        g.strokeRoundedRect(x - s / 2, y - s / 2 - 2, s, s, 3);

        g.lineStyle(1, strokeCol, 0.5);
        g.strokeRect(x - s * 0.2, y - s * 0.2 - 2, s * 0.4, s * 0.4);
      } else {
        g.fillStyle(isReal ? 0x999999 : 0x555555, 1);
        g.fillRoundedRect(x - s / 2, y - s / 2 + 1, s, s, 2);
        g.lineStyle(2, 0x00e5ff, 0.9);
        g.strokeRoundedRect(x - s / 2, y - s / 2 + 1, s, size * 0.56, 2);

        g.fillStyle(0x00e5ff, 0.85);
        g.fillRect(x - s * 0.15, y - s * 0.15 + 1, s * 0.3, s * 0.3);
      }
    },
  },
  {
    id: 'destructible_wall',
    name: 'CRACKED WALL',
    category: 'ENVIRONMENT',
    description: 'Blocks your path until shattered by a nearby countdown bomb.',
    howItWorks: 'Breaks open permanently when caught inside a bomb blast.',
    effect: 'Turns into normal walkable floor once destroyed.',
    dangerOrLimitation: 'Cannot be pushed; only bombs can clear cracked walls.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Cross-world bombs can clear cracked walls in the other world too.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Destructible Wall from PuzzleObjectRenderer.renderDestructibleWalls
      const s = size * 0.88;
      const fillCol = isReal ? 0x222222 : 0xdddddd;
      const strokeCol = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;

      g.fillStyle(fillCol, 1);
      g.fillRect(x - s / 2, y - s / 2, s, s);

      g.lineStyle(1.5, strokeCol, 0.7);
      g.strokeRect(x - s / 2, y - s / 2, s, s);
      g.lineBetween(x - s / 2, y, x + s / 2, y);
      g.lineBetween(x, y - s / 2, x, y + s / 2);
    },
  },
  {
    id: 'time_lock',
    name: 'TIME-LOCK',
    category: 'MECHANISMS',
    description: 'Step on it to temporarily freeze moving saws for a few turns.',
    howItWorks: 'Pauses hazard movement when triggered for its turn counter.',
    effect: 'Lets you safely cross saw tracks while active.',
    dangerOrLimitation: 'Saws start moving again once the freeze timer runs out.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Freezes moving saws in both worlds simultaneously.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Time Lock from PuzzleObjectRenderer.renderTimeLocks
      const r = size * 0.38;
      const col = isReal ? PALETTE.real.character : PALETTE.shadow.character;
      const temporalCol = 0x00e5ff;

      g.lineStyle(2, col, 0.9);
      g.strokeCircle(x, y, r);

      const teeth = 8;
      for (let i = 0; i < teeth; i++) {
        const a = (i * Math.PI * 2) / teeth;
        g.lineStyle(1.5, col, 0.5);
        g.lineBetween(x + Math.cos(a) * (r * 0.9), y + Math.sin(a) * (r * 0.9), x + Math.cos(a) * (r * 1.15), y + Math.sin(a) * (r * 1.15));
      }

      g.lineStyle(2, temporalCol, 1);
      g.lineBetween(x, y, x + r * 0.6, y - r * 0.3);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(x + r * 0.6, y - r * 0.3, 2.5);

      g.fillStyle(col, 1);
      g.fillCircle(x, y, 3);
    },
  },
  {
    id: 'movable_block',
    name: 'MOVABLE BLOCK',
    category: 'MECHANISMS',
    description: 'Push onto open tiles to block lasers or hold down pressure plates.',
    howItWorks: 'Walk into a block to slide it one tile if space behind it is free.',
    effect: 'Stops laser beams and keeps pressure plates pressed.',
    dangerOrLimitation: 'Avoid pushing a block into a corner where you cannot pull it out.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Active magnetic fields can attract or repel magnetic blocks.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Movable Block from PuzzleObjectRenderer.renderMovableBlocks
      const s = size * 0.42;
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
    },
  },
  {
    id: 'checkpoint',
    name: 'CHECKPOINT',
    category: 'ENVIRONMENT',
    description: 'Saves your paired checkpoint once both characters visit their beacons.',
    howItWorks: 'Light both world beacons to lock in positions and puzzle state.',
    effect: 'If either character dies later, both respawn at this saved checkpoint.',
    dangerOrLimitation: 'Both worlds must reach their beacon before the checkpoint activates.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Restores positions and puzzle states across both worlds together.',
    renderExactAsset: (g, x, y, size, isReal) => {
      // Exact Checkpoint from PuzzleObjectRenderer.drawCheckpointPillar
      const col = isReal ? PALETTE.real.walls : PALETTE.shadow.walls;
      const accentCol = 0x00e5ff;
      const r = size * 0.32;

      g.lineStyle(1.5, col, 0.9);
      g.strokeCircle(x, y, r);

      const tickLen = 4;
      g.lineStyle(2, col, 0.95);
      g.lineBetween(x, y - r - tickLen, x, y - r + tickLen);
      g.lineBetween(x, y + r - tickLen, x, y + r + tickLen);
      g.lineBetween(x - r - tickLen, y, x - r + tickLen, y);
      g.lineBetween(x + r - tickLen, y, x + r + tickLen, y);

      g.lineStyle(2, accentCol, 0.7);
      g.strokeCircle(x, y, r * 0.75);

      g.fillStyle(accentCol, 0.9);
      g.fillCircle(x, y, r * 0.35);

      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(x, y, r * 0.18);
    },
  },
];

export class ObjectGuideModal {
  private container: Phaser.GameObjects.Container;
  private contentContainer: Phaser.GameObjects.Container;
  private categoryTabsContainer?: Phaser.GameObjects.Container;
  private pageIndicatorText: Phaser.GameObjects.Text;
  private currentPage: number = 0;
  private readonly itemsPerPage: number = 2;
  private activeCategory: string = 'ALL';
  private onCloseCallback: () => void;
  private readonly focusItems: FocusableItem[] = [];
  private readonly centerX: number;
  private readonly centerY: number;

  constructor(scene: Phaser.Scene, width: number, height: number, onClose: () => void) {
    this.onCloseCallback = onClose;
    this.centerX = width / 2;
    this.centerY = height / 2;

    this.container = scene.add.container(this.centerX, this.centerY);
    this.container.setDepth(150);
    this.container.setVisible(false);

    const modalW = 680;
    const modalH = 510;

    // Dark backdrop overlay
    const backdrop = scene.add.graphics();
    backdrop.fillStyle(0x000000, 0.85);
    backdrop.fillRect(-width / 2, -height / 2, width, height);
    this.container.add(backdrop);

    const backdropHit = scene.add
      .zone(0, 0, width, height)
      .setOrigin(0.5)
      .setInteractive();
    backdropHit.on('pointerdown', (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
      if (event && event.stopPropagation) event.stopPropagation();
    });
    backdropHit.on('pointerup', (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
      if (event && event.stopPropagation) event.stopPropagation();
    });
    this.container.add(backdropHit);

    // Modal background box
    const box = scene.add.graphics();
    box.fillStyle(0x090909, 0.98);
    box.fillRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 8);
    box.lineStyle(1.5, 0xffffff, 0.9);
    box.strokeRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 8);
    this.container.add(box);

    // Title
    const title = scene.add
      .text(0, -modalH / 2 + 28, 'OBJECT & MECHANISM GUIDE', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        letterSpacing: 2,
      })
      .setOrigin(0.5);
    this.container.add(title);

    const subtitle = scene.add
      .text(0, -modalH / 2 + 50, 'VERIFIED GAMEPLAY ARTIFACTS  •  EXACT IN-ENGINE ASSET VISUALIZATIONS', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '10px',
        color: '#888888',
        letterSpacing: 1.5,
      })
      .setOrigin(0.5);
    this.container.add(subtitle);

    // Category Tabs
    this.createCategoryTabs(scene, modalW, -modalH / 2 + 75);

    // Divider
    const div = scene.add.graphics();
    div.lineStyle(1, 0x333333, 0.8);
    div.lineBetween(-modalW / 2 + 25, -modalH / 2 + 96, modalW / 2 - 25, -modalH / 2 + 96);
    this.container.add(div);

    // Dynamic content container for cards
    this.contentContainer = scene.add.container(0, 0);
    this.container.add(this.contentContainer);

    // Bottom Navigation Bar
    const navY = modalH / 2 - 32;

    const prevAction = () => {
      if (this.currentPage > 0) {
        this.currentPage--;
        this.renderPage(scene, modalW);
      }
    };
    this.createNavButton(scene, -140, navY, 80, 28, '← PREV', prevAction);
    this.focusItems.push({
      id: 'guide-prev',
      getBounds: () => ({ x: this.centerX - 140, y: this.centerY + navY, width: 80, height: 28 }),
      onActivate: prevAction,
    });

    this.pageIndicatorText = scene.add
      .text(0, navY, 'PAGE 1 / 8', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#CCCCCC',
        letterSpacing: 1,
      })
      .setOrigin(0.5);
    this.container.add(this.pageIndicatorText);

    const nextAction = () => {
      const filtered = this.getFilteredObjects();
      const maxPages = Math.ceil(filtered.length / this.itemsPerPage);
      if (this.currentPage < maxPages - 1) {
        this.currentPage++;
        this.renderPage(scene, modalW);
      }
    };
    this.createNavButton(scene, 140, navY, 80, 28, 'NEXT →', nextAction);
    this.focusItems.push({
      id: 'guide-next',
      getBounds: () => ({ x: this.centerX + 140, y: this.centerY + navY, width: 80, height: 28 }),
      onActivate: nextAction,
    });

    // Mandatory upper-right '✕' close button
    const closeX = modalW / 2 - 32;
    const closeY = -modalH / 2 + 25;
    const closeAction = () => {
      AudioManager.getInstance().sfx.playMenuClose();
      this.hide();
      this.onCloseCallback();
    };

    const closeBtn = scene.add
      .text(closeX, closeY, '✕', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '20px',
        color: '#AAAAAA',
      })
      .setOrigin(0.5);

    const closeHit = scene.add
      .zone(closeX, closeY, 48, 48)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    closeHit.on('pointerover', () => closeBtn.setColor('#FFFFFF'));
    closeHit.on('pointerout', () => closeBtn.setColor('#AAAAAA'));
    closeHit.on('pointerdown', (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
      if (event && event.stopPropagation) event.stopPropagation();
      closeAction();
    });
    this.container.add(closeBtn);
    this.container.add(closeHit);

    this.focusItems.push({
      id: 'guide-close',
      getBounds: () => ({ x: this.centerX + closeX, y: this.centerY + closeY, width: 48, height: 48 }),
      onActivate: closeAction,
    });

    // Render initial page
    this.renderPage(scene, modalW);
  }

  private createCategoryTabs(scene: Phaser.Scene, modalW: number, y: number): void {
    if (!this.categoryTabsContainer) {
      this.categoryTabsContainer = scene.add.container(0, 0);
      this.container.add(this.categoryTabsContainer);
    } else {
      this.categoryTabsContainer.removeAll(true);
    }

    const categories = ['ALL', 'CHARACTERS', 'HAZARDS', 'MECHANISMS', 'DIMENSIONAL', 'ENVIRONMENT'];
    const tabW = 95;
    const startX = -((categories.length * tabW) / 2) + tabW / 2;

    categories.forEach((cat, idx) => {
      const x = startX + idx * tabW;
      const isSelected = this.activeCategory === cat;
      const g = scene.add.graphics();
      const drawTab = (hover: boolean) => {
        g.clear();
        g.fillStyle(isSelected ? 0x102830 : hover ? 0x1e1e1e : 0x111111, 0.95);
        g.fillRoundedRect(x - (tabW - 6) / 2, y - 14, tabW - 6, 28, 4);
        g.lineStyle(isSelected ? 1.5 : 1, isSelected ? 0x00e5ff : hover ? 0x888888 : 0x333333, 0.9);
        g.strokeRoundedRect(x - (tabW - 6) / 2, y - 14, tabW - 6, 28, 4);
      };
      drawTab(false);

      const txt = scene.add
        .text(x, y, cat, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '9.5px',
          fontStyle: 'bold',
          color: isSelected ? '#00E5FF' : '#888888',
          letterSpacing: 0.8,
        })
        .setOrigin(0.5);

      const hit = scene.add
        .zone(x, y, tabW - 6, 48)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      hit.on('pointerover', () => {
        if (!isSelected) {
          drawTab(true);
          txt.setColor('#FFFFFF');
        }
      });

      hit.on('pointerout', () => {
        drawTab(false);
        txt.setColor(isSelected ? '#00E5FF' : '#888888');
      });

      hit.on('pointerdown', (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        if (event && event.stopPropagation) event.stopPropagation();
        AudioManager.getInstance().sfx.playUiClick();
        this.activeCategory = cat;
        this.currentPage = 0;
        this.createCategoryTabs(scene, modalW, y);
        this.renderPage(scene, modalW);
      });

      this.categoryTabsContainer!.add(g);
      this.categoryTabsContainer!.add(txt);
      this.categoryTabsContainer!.add(hit);
    });
  }

  private getFilteredObjects(): readonly GuideObjectEntry[] {
    if (this.activeCategory === 'ALL') {
      return ALL_GUIDE_OBJECTS;
    }
    return ALL_GUIDE_OBJECTS.filter((obj) => obj.category === this.activeCategory);
  }

  private renderPage(scene: Phaser.Scene, modalW: number): void {
    this.contentContainer.removeAll(true);

    const filtered = this.getFilteredObjects();
    const maxPages = Math.max(1, Math.ceil(filtered.length / this.itemsPerPage));
    this.pageIndicatorText.setText(`PAGE ${this.currentPage + 1} / ${maxPages}`);

    const startIndex = this.currentPage * this.itemsPerPage;
    const pageItems = filtered.slice(startIndex, startIndex + this.itemsPerPage);

    const cardW = modalW - 50;
    const cardH = 168;
    const topY = -80;
    const gapY = 180;

    pageItems.forEach((item, index) => {
      const cardY = topY + index * gapY;
      const card = scene.add.container(0, cardY);

      // Card background
      const cardBg = scene.add.graphics();
      cardBg.fillStyle(0x131313, 0.98);
      cardBg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 6);
      cardBg.lineStyle(1, 0x2b2b2b, 0.9);
      cardBg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 6);
      card.add(cardBg);

      // --- EXACT GAME ASSET PREVIEW BOXES ---
      // We render BOTH Real World variant (light) and Shadow World variant (dark)
      const previewBoxW = 86;
      const previewBoxH = 68;
      const previewX1 = -cardW / 2 + 52;
      const previewX2 = -cardW / 2 + 144;
      const previewY = -cardH / 2 + 54;

      // 1. Real World Box (Light)
      const rBox = scene.add.graphics();
      rBox.fillStyle(PALETTE.real.background, 1);
      rBox.fillRoundedRect(previewX1 - previewBoxW / 2, previewY - previewBoxH / 2, previewBoxW, previewBoxH, 4);
      rBox.lineStyle(1, 0xaaaaaa, 0.8);
      rBox.strokeRoundedRect(previewX1 - previewBoxW / 2, previewY - previewBoxH / 2, previewBoxW, previewBoxH, 4);
      card.add(rBox);

      const rLabel = scene.add
        .text(previewX1, previewY - previewBoxH / 2 - 10, 'REAL WORLD', {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '8.5px',
          fontStyle: 'bold',
          color: '#888888',
        })
        .setOrigin(0.5);
      card.add(rLabel);

      const rG = scene.add.graphics();
      item.renderExactAsset(rG, previewX1, previewY, 44, true, 0);
      card.add(rG);

      // 2. Shadow World Box (Dark)
      const sBox = scene.add.graphics();
      sBox.fillStyle(PALETTE.shadow.background, 1);
      sBox.fillRoundedRect(previewX2 - previewBoxW / 2, previewY - previewBoxH / 2, previewBoxW, previewBoxH, 4);
      sBox.lineStyle(1, 0x444444, 0.8);
      sBox.strokeRoundedRect(previewX2 - previewBoxW / 2, previewY - previewBoxH / 2, previewBoxW, previewBoxH, 4);
      card.add(sBox);

      const sLabel = scene.add
        .text(previewX2, previewY - previewBoxH / 2 - 10, 'SHADOW WORLD', {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '8.5px',
          fontStyle: 'bold',
          color: '#888888',
        })
        .setOrigin(0.5);
      card.add(sLabel);

      const sG = scene.add.graphics();
      item.renderExactAsset(sG, previewX2, previewY, 44, false, item.hasMultipleStates ? 1 : 0);
      card.add(sG);

      // State label if multi-state
      if (item.hasMultipleStates) {
        const stateNote = scene.add
          .text(-cardW / 2 + 98, previewY + previewBoxH / 2 + 10, 'OFF  •  ON STATES', {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '8px',
            color: '#00E5FF',
          })
          .setOrigin(0.5);
        card.add(stateNote);
      }

      // --- CLEAN SHORT TEXT CONTENT ---
      const textX = -cardW / 2 + 204;
      const textMaxW = cardW - 224;

      // Title & Category badge
      const headerText = scene.add
        .text(textX, -cardH / 2 + 18, item.name, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#FFFFFF',
          letterSpacing: 1.2,
        })
        .setOrigin(0, 0);
      card.add(headerText);

      const badge = scene.add
        .text(cardW / 2 - 18, -cardH / 2 + 20, `[ ${item.category} ]`, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#00E5FF',
          letterSpacing: 1,
        })
        .setOrigin(1, 0);
      card.add(badge);

      // Primary short rule
      const desc = scene.add
        .text(textX, -cardH / 2 + 52, item.description, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '13px',
          color: '#EDEDED',
          wordWrap: { width: textMaxW },
          lineSpacing: 4,
        })
        .setOrigin(0, 0);
      card.add(desc);

      // Concise tip / warning
      const tipColor = item.category === 'HAZARDS' ? '#FFAA00' : '#00E5FF';
      const tipText = scene.add
        .text(textX, -cardH / 2 + 106, `Note: ${item.dangerOrLimitation}`, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '11.5px',
          color: tipColor,
          wordWrap: { width: textMaxW },
          lineSpacing: 3,
        })
        .setOrigin(0, 0);
      card.add(tipText);

      this.contentContainer.add(card);
    });
  }

  private createNavButton(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    onClick: () => void
  ): void {
    const bg = scene.add.graphics();
    const render = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(hover ? 0x222222 : 0x111111, 0.95);
      bg.fillRoundedRect(x - w / 2, y - h / 2, w, h, 4);
      bg.lineStyle(hover ? 1.5 : 1, hover ? 0xffffff : 0x666666, 0.9);
      bg.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 4);
    };

    render(false);
    this.container.add(bg);

    const txt = scene.add
      .text(x, y, text, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#CCCCCC',
        letterSpacing: 1,
      })
      .setOrigin(0.5);
    this.container.add(txt);

    const hit = scene.add
      .zone(x, y, Math.max(48, w), Math.max(48, h))
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      render(true);
      txt.setColor('#FFFFFF');
    });

    hit.on('pointerout', () => {
      render(false);
      txt.setColor('#CCCCCC');
    });

    hit.on('pointerdown', (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
      if (event && event.stopPropagation) event.stopPropagation();
      AudioManager.getInstance().sfx.playUiClick();
      onClick();
    });
    this.container.add(hit);
  }

  public show(): void {
    MobileControlsOverlay.getInstance().setVisible(false);
    BackdropRenderer.setDimmed(true);
    this.container.setVisible(true);
    KeyboardNavManager.getInstance().pushContext({
      id: 'object-guide-modal',
      items: this.focusItems,
      selectedIndex: 0,
      onEscape: () => {
        this.hide();
        this.onCloseCallback();
      },
      trapFocus: true,
    });
  }

  public hide(): void {
    BackdropRenderer.setDimmed(false);
    this.container.setVisible(false);
    KeyboardNavManager.getInstance().popContext('object-guide-modal');
  }

  public isVisible(): boolean {
    return this.container.visible;
  }

  public setPosition(x: number, y: number): void {
    this.container.setPosition(x, y);
  }
}
