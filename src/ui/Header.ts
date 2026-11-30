import Phaser from 'phaser';
import { PALETTE } from '../core/constants';
import { AudioManager } from '../audio/AudioManager';

export interface HeaderCallbacks {
  onPause: () => void;
  onRestart: () => void;
  onHint?: () => void;
  onMenu?: () => void;
}

export interface HeaderConfig {
  chapter: string;
  levelNumber: number;
  totalLevels: number;
  levelName: string;
  moves?: number;
  objective?: string;
}

export class Header {
  private container: Phaser.GameObjects.Container;
  private pauseBtnText!: Phaser.GameObjects.Text;
  private movesText!: Phaser.GameObjects.Text;
  private levelLabelText!: Phaser.GameObjects.Text;
  private chapterLabelText!: Phaser.GameObjects.Text;
  private objectiveText!: Phaser.GameObjects.Text;
  private buttonHits: Phaser.GameObjects.Zone[] = [];
  private isInteractiveEnabled = true;

  constructor(
    scene: Phaser.Scene,
    width: number,
    config: HeaderConfig,
    callbacks: HeaderCallbacks
  ) {
    this.container = scene.add.container(0, 0);
    this.container.setDepth(30);

    const halfW = width / 2;
    const headerH = 68;

    // Backgrounds for Real and Shadow headers
    const g = scene.add.graphics();
    g.fillStyle(PALETTE.real.background, 1);
    g.fillRect(0, 0, halfW, headerH);

    g.fillStyle(PALETTE.shadow.background, 1);
    g.fillRect(halfW, 0, halfW, headerH);

    // Subtle bottom border
    g.lineStyle(1, PALETTE.real.floor, 1);
    g.lineBetween(0, headerH, halfW, headerH);
    g.lineStyle(1, PALETTE.shadow.floor, 1);
    g.lineBetween(halfW, headerH, width, headerH);

    this.container.add(g);

    // Left panel: "THE OTHER" & "REAL WORLD"
    const realTitle = scene.add
      .text(40, 16, 'THE OTHER', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: PALETTE.real.text,
        letterSpacing: 2,
      })
      .setOrigin(0, 0);
    this.container.add(realTitle);

    const realLabel = scene.add
      .text(40, 42, 'REAL WORLD', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        color: PALETTE.real.secondaryHex,
        letterSpacing: 1.5,
      })
      .setOrigin(0, 0);
    this.container.add(realLabel);

    // Chapter & Level info on Real side
    this.chapterLabelText = scene.add
      .text(halfW - 24, 14, config.chapter.toUpperCase(), {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        color: PALETTE.real.secondaryHex,
        letterSpacing: 1,
      })
      .setOrigin(1, 0);
    this.container.add(this.chapterLabelText);

    const lvlStr = `LEVEL ${String(config.levelNumber).padStart(2, '0')} / ${config.totalLevels}  •  ${config.levelName}`;
    this.levelLabelText = scene.add
      .text(halfW - 24, 30, lvlStr, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.real.text,
        letterSpacing: 1,
      })
      .setOrigin(1, 0);
    this.container.add(this.levelLabelText);

    // Current Level Objective (cleanly on Real side, below level label)
    const objectiveStr = config.objective ?? 'REACH BOTH EXITS SIMULTANEOUSLY';
    this.objectiveText = scene.add
      .text(halfW - 24, 48, `OBJECTIVE: ${objectiveStr}`, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: PALETTE.real.secondaryHex,
        letterSpacing: 1.2,
      })
      .setOrigin(1, 0);
    this.container.add(this.objectiveText);

    // Right panel: "SIDE" & "SHADOW WORLD"
    const shadowTitle = scene.add
      .text(halfW + 24, 16, 'SIDE', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: PALETTE.shadow.text,
        letterSpacing: 2,
      })
      .setOrigin(0, 0);
    this.container.add(shadowTitle);

    const shadowLabel = scene.add
      .text(halfW + 24, 42, 'SHADOW WORLD', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        color: PALETTE.shadow.secondaryHex,
        letterSpacing: 1.5,
      })
      .setOrigin(0, 0);
    this.container.add(shadowLabel);

    // Right action buttons: optional HINT, RESTART & PAUSE (Prominent, accessible touch targets)
    const hasHint = typeof callbacks.onHint === 'function';
    const btnW = hasHint ? 84 : 96;
    const btnH = 38;
    const btnY = 15;
    const gap = hasHint ? 10 : 12;
    const rightMargin = hasHint ? 36 : 40;

    const pauseBtnX = width - rightMargin - btnW;
    const restartBtnX = pauseBtnX - btnW - gap;
    const hintBtnX = restartBtnX - btnW - gap;
    const movesRightX = (hasHint ? hintBtnX : restartBtnX) - (hasHint ? 18 : 24);

    // Live move counter — anchored safely to the left of action buttons with guaranteed spacing
    this.movesText = scene.add
      .text(movesRightX, 34, `MOVES: ${config.moves ?? 0}`, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.shadow.text,
        letterSpacing: 1,
      })
      .setOrigin(1, 0.5);
    this.container.add(this.movesText);

    if (callbacks.onHint) {
      this.createHeaderButton(
        scene,
        hintBtnX,
        btnY,
        btnW,
        btnH,
        'HINT',
        () => callbacks.onHint?.(),
        0x00e5ff,
        '#00E5FF'
      );
    }

    this.createHeaderButton(
      scene,
      restartBtnX,
      btnY,
      btnW,
      btnH,
      'RESTART',
      () => callbacks.onRestart()
    );

    // Pause button
    const { label: pText } = this.createHeaderButton(
      scene,
      pauseBtnX,
      btnY,
      btnW,
      btnH,
      'PAUSE',
      () => callbacks.onPause()
    );
    this.pauseBtnText = pText;
  }

  private createHeaderButton(
    scene: Phaser.Scene,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    onClick: () => void,
    borderColor: number = PALETTE.shadow.walls,
    accentTextHex: string = '#CCCCCC'
  ): { border: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text } {
    const g = scene.add.graphics();
    g.lineStyle(1.5, borderColor, borderColor === PALETTE.shadow.walls ? 0.7 : 0.85);
    g.strokeRoundedRect(x, y, w, h, 6);
    this.container.add(g);

    const baseTextColor = borderColor === PALETTE.shadow.walls ? PALETTE.shadow.text : accentTextHex;
    const label = scene.add
      .text(x + w / 2, y + h / 2, text, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: baseTextColor,
        letterSpacing: 1.2,
      })
      .setOrigin(0.5);
    this.container.add(label);

    const hit = scene.add
      .zone(x + w / 2, y + h / 2, Math.max(48, w), Math.max(48, h))
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    let isProcessing = false;
    hit.on(
      'pointerdown',
      (_p: Phaser.Input.Pointer, _lx: number, _ly: number, event?: Phaser.Types.Input.EventData) => {
        if (event && event.stopPropagation) event.stopPropagation();
        if (!this.isInteractiveEnabled || isProcessing) return;
        isProcessing = true;
        AudioManager.getInstance().sfx.playUiClick();
        onClick();
        setTimeout(() => {
          isProcessing = false;
        }, 300);
      }
    );
    hit.on('pointerover', () => {
      if (!this.isInteractiveEnabled) return;
      label.setColor(borderColor === PALETTE.shadow.walls ? '#CCCCCC' : '#FFFFFF');
    });
    hit.on('pointerout', () => {
      label.setColor(baseTextColor);
    });

    this.container.add(hit);
    this.buttonHits.push(hit);
    return { border: g, label };
  }

  public setHeaderInteractive(enabled: boolean): void {
    this.isInteractiveEnabled = enabled;
    for (const hit of this.buttonHits) {
      if (enabled) {
        hit.setInteractive({ useHandCursor: true });
      } else {
        hit.disableInteractive();
      }
    }
  }

  public setPauseText(label: string): void {
    this.pauseBtnText.setText(label);
  }

  public updateMoves(moves: number): void {
    this.movesText.setText(`MOVES: ${moves}`);
  }

  public updateLevel(config: HeaderConfig): void {
    this.chapterLabelText.setText(config.chapter.toUpperCase());
    const lvlStr = `LEVEL ${String(config.levelNumber).padStart(2, '0')} / ${config.totalLevels}  •  ${config.levelName}`;
    this.levelLabelText.setText(lvlStr);
    this.updateMoves(config.moves ?? 0);
    if (config.objective) {
      this.objectiveText.setText(`OBJECTIVE: ${config.objective}`);
    }
  }

  public destroy(): void {
    this.container.destroy(true);
  }
}
