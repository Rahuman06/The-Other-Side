import type Phaser from 'phaser';
import { PALETTE } from '../core/constants';
import { KeyboardNavManager, FocusableItem } from './KeyboardNavManager';
import { AudioManager } from '../audio/AudioManager';
import { BackdropRenderer } from '../rendering/BackdropRenderer';
import { MobileControlsOverlay } from './MobileControlsOverlay';
import { CharacterAnimator } from '../rendering/CharacterAnimator';
import { PuzzleObjectRenderer } from '../rendering/PuzzleObjectRenderer';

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
    stateVariant?: number,
    cardContainer?: Phaser.GameObjects.Container
  ) => void;
  readonly hasMultipleStates?: boolean;
  readonly stateLabels?: string;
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
      CharacterAnimator.renderProceduralStickman(
        g,
        isReal,
        size,
        0,
        isReal ? 'right' : 'left',
        undefined,
        undefined,
        0,
        true,
        'none',
        0,
        x,
        y,
        false
      );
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
    renderExactAsset: (g, x, y, size, isReal, _stateVariant, cardContainer) => {
      PuzzleObjectRenderer.drawExitDoorway(g, x, y, size, isReal, true, 0.8);
      if (cardContainer && g.scene) {
        const fontSizeNum = Math.max(11, Math.round(size * 0.26));
        const exitTxt = g.scene.add
          .text(x, y, 'EXIT', {
            fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace, sans-serif',
            fontSize: `${fontSizeNum}px`,
            fontStyle: 'bold',
            color: isReal ? '#FFFFFF' : '#000000',
            align: 'center',
          })
          .setOrigin(0.5, 0.5);
        cardContainer.add(exitTxt);
      }
    },
  },
  {
    id: 'wall',
    name: 'SOLID WALL',
    category: 'ENVIRONMENT',
    description: 'Impassable architectural wall block. Halts movement and stops laser beams.',
    howItWorks: 'Blocks movement in its own world while allowing the mirrored partner to move.',
    effect: 'Use walls selectively in one world to change character alignment.',
    dangerOrLimitation: 'Cannot be crossed or destroyed even with countdown bombs.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Pushing one character against a wall shifts relative world symmetry.',
    renderExactAsset: (g, x, y, size, isReal) => {
      PuzzleObjectRenderer.drawWallTile(g, x, y, size * 0.88, isReal);
    },
  },
  {
    id: 'static_hazard',
    name: 'STATIC HAZARD',
    category: 'HAZARDS',
    description: 'Stationary floor trap marked with a bordered cross. Avoid stepping on it.',
    howItWorks: 'Remains active continuously on its tile throughout the level.',
    effect: 'Triggers immediate checkpoint respawn if either character touches it.',
    dangerOrLimitation: 'Some surprise rooms activate hidden floor hazards dynamically.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Resetting from a hazard in either world returns both characters.',
    renderExactAsset: (g, x, y, size, isReal) => {
      PuzzleObjectRenderer.drawStaticHazardTile(g, x, y, size * 0.9, isReal);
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
    stateLabels: 'OFF  •  ON STATES',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawSwitchAsset(g, x, y, size, isReal, stateVariant === 1);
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
    stateLabels: 'CLOSED  •  OPEN',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawDoorAsset(g, x, y, size, isReal, stateVariant === 1);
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
      PuzzleObjectRenderer.drawSawBladeAsset(g, x, y, size, isReal, 0.25);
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
    stateLabels: 'IDLE  •  ARMED',
    renderExactAsset: (g, x, y, size, isReal, stateVariant, cardContainer) => {
      const isArmed = stateVariant === 1;
      if (isArmed) {
        const dangerCol = isReal ? 0xcc2200 : 0xff4422;
        g.lineStyle(1.5, dangerCol, 0.55);
        g.strokeRect(x - size * 0.45, y - size * 0.45, size * 0.9, size * 0.9);
      }
      PuzzleObjectRenderer.drawBombAsset(g, x, y, size, isReal, isArmed);
      if (cardContainer && g.scene) {
        const numTxt = g.scene.add
          .text(x, y, isArmed ? '2' : '3', {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '14px',
            fontStyle: 'bold',
            color: isArmed ? '#FF3333' : (isReal ? '#FFFFFF' : '#000000'),
          })
          .setOrigin(0.5);
        cardContainer.add(numTxt);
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
    stateLabels: 'NORMAL  •  CORRUPTED',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawPortalAsset(g, x, y, size, isReal, stateVariant === 1, 0.4, -0.4);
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
      const nozzleX = x - 6;
      PuzzleObjectRenderer.drawLaserEmitterAsset(g, nozzleX, y, size, isReal, true, 'right');
      PuzzleObjectRenderer.drawLaserBeamSegment(g, nozzleX + size * 0.42, y, x + size * 0.48, y);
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
    hasMultipleStates: true,
    stateLabels: 'TILT /  •  TILT \\',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawLaserMirrorAsset(g, x, y, size, isReal, stateVariant === 1 ? '\\' : '/');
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
    stateLabels: 'IDLE  •  POWERED',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawLaserReceiverAsset(g, x, y, size, isReal, stateVariant === 1);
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
    stateLabels: 'CRACKED  •  COLLAPSED',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawCollapsingFloorAsset(
        g,
        x,
        y,
        size,
        isReal,
        stateVariant === 1 ? 'COLLAPSED' : 'CRACKED'
      );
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
    stateLabels: 'RAISED  •  PRESSED',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawPressurePlateAsset(g, x, y, size, isReal, stateVariant === 1);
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
      PuzzleObjectRenderer.drawDestructibleWallAsset(g, x, y, size, isReal);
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
    hasMultipleStates: true,
    stateLabels: 'IDLE  •  FROZEN',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawTimeLockAsset(g, x, y, size, isReal, stateVariant === 1, -0.5);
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
      PuzzleObjectRenderer.drawMovableBlockAsset(g, x, y, size, isReal);
    },
  },
  {
    id: 'magnetic_field',
    name: 'MAGNETIC FIELD',
    category: 'MECHANISMS',
    description: 'Pulls or pushes nearby movable blocks each turn along aligned rows or columns.',
    howItWorks: 'Cyan fields ATTRACT movable blocks closer; orange fields REPEL blocks away.',
    effect: 'Slides blocks automatically without standing beside them.',
    dangerOrLimitation: 'Watch shifted block lanes so they do not trap your exit path.',
    worldAvailability: 'BOTH WORLDS',
    crossWorldRelationship: 'Can be toggled or triggered to slide blocks onto remote pressure plates.',
    hasMultipleStates: true,
    stateLabels: 'ATTRACT  •  REPEL',
    renderExactAsset: (g, x, y, size, _isReal, stateVariant) => {
      PuzzleObjectRenderer.drawMagneticFieldAsset(
        g,
        x,
        y,
        size,
        stateVariant === 1 ? 'REPEL' : 'ATTRACT',
        0.9
      );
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
    hasMultipleStates: true,
    stateLabels: 'VISITED  •  ACTIVE',
    renderExactAsset: (g, x, y, size, isReal, stateVariant) => {
      PuzzleObjectRenderer.drawCheckpointAsset(
        g,
        x,
        y,
        size,
        isReal,
        true,
        stateVariant === 1,
        0.8
      );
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
      card.add(rG);
      item.renderExactAsset(rG, previewX1, previewY, 44, true, 0, card);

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
      card.add(sG);
      item.renderExactAsset(sG, previewX2, previewY, 44, false, item.hasMultipleStates ? 1 : 0, card);

      // State label if multi-state
      if (item.hasMultipleStates) {
        const stateNote = scene.add
          .text(-cardW / 2 + 98, previewY + previewBoxH / 2 + 10, item.stateLabels ?? 'OFF  •  ON STATES', {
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
