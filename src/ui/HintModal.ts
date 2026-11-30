import Phaser from 'phaser';
import { KeyboardNavManager, FocusableItem } from './KeyboardNavManager';
import { AudioManager } from '../audio/AudioManager';
import { StorageManager } from '../storage/StorageManager';
import { BackdropRenderer } from '../rendering/BackdropRenderer';
import { MobileControlsOverlay } from './MobileControlsOverlay';
import { pokiBridge } from '../poki/PokiIntegration';
import { getHintsForLevel, HintTier, LevelHintSet } from '../hints/levelHints';

export interface HintModalCallbacks {
  onClose: () => void;
  onAdStart?: () => void;
  onAdEnd?: () => void;
  onHintUnlocked?: (levelId: number, tier: HintTier) => void;
}

interface TierRowUI {
  tier: HintTier;
  title: string;
  cardBg: Phaser.GameObjects.Graphics;
  tierLabel: Phaser.GameObjects.Text;
  statusTag: Phaser.GameObjects.Text;
  btnBg: Phaser.GameObjects.Graphics;
  btnText: Phaser.GameObjects.Text;
  btnHit: Phaser.GameObjects.Zone;
  focusItem: FocusableItem;
}

/**
 * Progressive Rewarded Hint Modal for all 20 levels.
 * Integrates strictly with PokiIntegration.requestRewardedBreak(), AudioManager,
 * StorageManager, and KeyboardNavManager modal interaction isolation.
 */
export class HintModal {
  private readonly scene: Phaser.Scene;
  private readonly storage: StorageManager;
  private readonly callbacks: HintModalCallbacks;
  private readonly container: Phaser.GameObjects.Container;
  private readonly focusItems: FocusableItem[] = [];
  private readonly hitZones: Phaser.GameObjects.Zone[] = [];

  private centerX: number;
  private centerY: number;

  private currentLevelId: number = 1;
  private currentLevelName: string = '';
  private currentHints: LevelHintSet | undefined;
  private revealedTier: HintTier | null = null;
  private isAdPending: boolean = false;
  private isActionProcessing: boolean = false;
  private lastUnlockAt: number = 0;
  private statusMessage: string = '';
  private statusTone: 'info' | 'warning' | 'success' = 'info';

  private levelSubtitleText!: Phaser.GameObjects.Text;
  private balanceText!: Phaser.GameObjects.Text;
  private readerHeaderText!: Phaser.GameObjects.Text;
  private readerBodyText!: Phaser.GameObjects.Text;
  private tierRows: TierRowUI[] = [];

  private readonly modalW = 592;
  private readonly modalH = 572;

  constructor(
    scene: Phaser.Scene,
    width: number,
    height: number,
    storage: StorageManager,
    callbacks: HintModalCallbacks
  ) {
    this.scene = scene;
    this.storage = storage;
    this.callbacks = callbacks;
    this.centerX = width / 2;
    this.centerY = height / 2;

    this.container = scene.add.container(this.centerX, this.centerY);
    this.container.setDepth(160);
    this.container.setVisible(false);

    // 1. Full-screen blocking backdrop (prevents background clicks/touches)
    const backdrop = scene.add.graphics();
    backdrop.fillStyle(0x000000, 0.78);
    backdrop.fillRect(-width / 2, -height / 2, width, height);
    this.container.add(backdrop);

    const backdropHit = scene.add
      .zone(0, 0, width, height)
      .setOrigin(0.5)
      .setInteractive();
    backdropHit.on(
      'pointerdown',
      (_p: Phaser.Input.Pointer, _lx: number, _ly: number, e: Phaser.Types.Input.EventData) => {
        if (e && e.stopPropagation) e.stopPropagation();
      }
    );
    backdropHit.on(
      'pointerup',
      (_p: Phaser.Input.Pointer, _lx: number, _ly: number, e: Phaser.Types.Input.EventData) => {
        if (e && e.stopPropagation) e.stopPropagation();
      }
    );
    this.container.add(backdropHit);

    // 2. Modal frame matching THE OTHER SIDE visual identity
    const box = scene.add.graphics();
    box.fillStyle(0x080808, 0.98);
    box.fillRoundedRect(-this.modalW / 2, -this.modalH / 2, this.modalW, this.modalH, 10);
    box.lineStyle(1.5, 0xffffff, 0.9);
    box.strokeRoundedRect(-this.modalW / 2, -this.modalH / 2, this.modalW, this.modalH, 10);
    // Subtle top cyan accent bar
    box.lineStyle(2, 0x00e5ff, 0.65);
    box.lineBetween(-this.modalW / 2 + 24, -this.modalH / 2 + 1, this.modalW / 2 - 24, -this.modalH / 2 + 1);
    this.container.add(box);

    // 3. Header Section
    const topY = -this.modalH / 2;
    this.levelSubtitleText = scene.add
      .text(0, topY + 24, 'LEVEL 01', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#00E5FF',
        letterSpacing: 2,
      })
      .setOrigin(0.5);
    this.container.add(this.levelSubtitleText);

    const title = scene.add
      .text(0, topY + 46, 'NEED A HINT?', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        letterSpacing: 3,
      })
      .setOrigin(0.5);
    this.container.add(title);

    this.balanceText = scene.add
      .text(0, topY + 69, 'FREE HINTS REMAINING: 3 / 3', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#00E5FF',
        letterSpacing: 1.5,
      })
      .setOrigin(0.5);
    this.container.add(this.balanceText);

    const subtitle = scene.add
      .text(0, topY + 89, 'Stuck on this puzzle? Get a little help.', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        color: '#AAAAAA',
        letterSpacing: 0.4,
      })
      .setOrigin(0.5);
    this.container.add(subtitle);

    const divider = scene.add.graphics();
    divider.lineStyle(1, 0x2c2c2c, 0.95);
    divider.lineBetween(-this.modalW / 2 + 24, topY + 105, this.modalW / 2 - 24, topY + 105);
    this.container.add(divider);

    // 4. Progressive Hint Tiers (HINT 01, HINT 02, HINT 03)
    const tiers: Array<{ tier: HintTier; title: string }> = [
      { tier: 1, title: 'HINT 01 — SMALL CLUE' },
      { tier: 2, title: 'HINT 02 — DIRECTIONAL CLUE' },
      { tier: 3, title: 'HINT 03 — STRONG CLUE' },
    ];

    const rowStartY = topY + 141;
    const rowStepY = 64;
    tiers.forEach((cfg, idx) => {
      const row = this.createHintTierRow(scene, cfg.tier, cfg.title, rowStartY + idx * rowStepY);
      this.tierRows.push(row);
      this.focusItems.push(row.focusItem);
    });

    // 5. Hint Reader / Status Display Panel
    const readerY = topY + 398;
    const readerW = this.modalW - 48;
    const readerH = 158;

    const readerBg = scene.add.graphics();
    readerBg.fillStyle(0x101417, 0.96);
    readerBg.fillRoundedRect(-readerW / 2, readerY - readerH / 2, readerW, readerH, 8);
    readerBg.lineStyle(1, 0x2b3c42, 0.9);
    readerBg.strokeRoundedRect(-readerW / 2, readerY - readerH / 2, readerW, readerH, 8);
    this.container.add(readerBg);

    this.readerHeaderText = scene.add
      .text(-readerW / 2 + 16, readerY - readerH / 2 + 12, 'PROGRESSIVE CLUES', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#00E5FF',
        letterSpacing: 1.5,
      })
      .setOrigin(0, 0);
    this.container.add(this.readerHeaderText);

    this.readerBodyText = scene.add
      .text(
        -readerW / 2 + 16,
        readerY - readerH / 2 + 32,
        'Choose an available clue tier above to unlock a subtle nudge.',
        {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '12.5px',
          color: '#E6E6E6',
          lineSpacing: 3.5,
          wordWrap: { width: readerW - 32 },
        }
      )
      .setOrigin(0, 0);
    this.container.add(this.readerBodyText);

    // 6. Bottom CLOSE & Top-Right ✕ buttons
    const closeBtn = this.createActionButton(
      scene,
      'hint-close-btn',
      0,
      this.modalH / 2 - 42,
      200,
      44,
      'CLOSE',
      () => this.requestClose(),
      true
    );
    this.focusItems.push(closeBtn);

    const closeXBtn = this.createActionButton(
      scene,
      'hint-close-x',
      this.modalW / 2 - 30,
      topY + 28,
      44,
      36,
      '✕',
      () => this.requestClose(),
      false
    );
    this.focusItems.push(closeXBtn);
  }

  private createHintTierRow(
    scene: Phaser.Scene,
    tier: HintTier,
    title: string,
    y: number
  ): TierRowUI {
    const rowW = this.modalW - 48;
    const rowH = 54;

    const cardBg = scene.add.graphics();
    cardBg.fillStyle(0x111111, 0.96);
    cardBg.fillRoundedRect(-rowW / 2, y - rowH / 2, rowW, rowH, 6);
    cardBg.lineStyle(1, 0x2f2f2f, 0.9);
    cardBg.strokeRoundedRect(-rowW / 2, y - rowH / 2, rowW, rowH, 6);
    this.container.add(cardBg);

    const tierLabel = scene.add
      .text(-rowW / 2 + 16, y - 7, title, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        letterSpacing: 1.1,
      })
      .setOrigin(0, 0.5);
    this.container.add(tierLabel);

    const statusTag = scene.add
      .text(-rowW / 2 + 16, y + 12, 'LOCKED', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '10px',
        color: '#888888',
        letterSpacing: 1,
      })
      .setOrigin(0, 0.5);
    this.container.add(statusTag);

    const btnW = 204;
    const btnH = 38;
    const btnX = rowW / 2 - btnW / 2 - 10;

    const btnBg = scene.add.graphics();
    this.container.add(btnBg);

    const btnText = scene.add
      .text(btnX, y, 'WATCH AD TO UNLOCK', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        letterSpacing: 1,
      })
      .setOrigin(0.5);
    this.container.add(btnText);

    const btnHit = scene.add
      .zone(btnX, y, Math.max(48, btnW), Math.max(48, btnH))
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    const id = `hint-tier-${tier}`;
    btnHit.on('pointerover', () => {
      if (this.isAdPending) return;
      KeyboardNavManager.getInstance().setFocusById(id);
      this.drawTierButton(row, true);
    });
    btnHit.on('pointerout', () => {
      this.drawTierButton(row, false);
    });
    btnHit.on(
      'pointerdown',
      (_p: Phaser.Input.Pointer, _lx: number, _ly: number, e: Phaser.Types.Input.EventData) => {
        if (e && e.stopPropagation) e.stopPropagation();
        void this.handleTierAction(tier);
      }
    );
    this.container.add(btnHit);
    this.hitZones.push(btnHit);

    const row: TierRowUI = {
      tier,
      title,
      cardBg,
      tierLabel,
      statusTag,
      btnBg,
      btnText,
      btnHit,
      focusItem: {
        id,
        getBounds: () => ({
          x: this.centerX + btnX,
          y: this.centerY + y,
          width: btnW,
          height: btnH,
        }),
        onActivate: () => {
          void this.handleTierAction(tier);
        },
      },
    };

    return row;
  }

  private createActionButton(
    scene: Phaser.Scene,
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    onClick: () => void,
    isPrimary: boolean
  ): FocusableItem {
    const bg = scene.add.graphics();
    const borderCol = isPrimary ? 0xffffff : 0x777777;
    const textCol = isPrimary ? '#FFFFFF' : '#CCCCCC';

    const render = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(hover ? 0x222222 : 0x121212, 0.96);
      bg.fillRoundedRect(x - w / 2, y - h / 2, w, h, 5);
      bg.lineStyle(hover ? 1.5 : 1, hover ? 0x00e5ff : borderCol, 0.9);
      bg.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 5);
    };
    render(false);
    this.container.add(bg);

    const label = scene.add
      .text(x, y, text, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: textCol,
        letterSpacing: 1.5,
      })
      .setOrigin(0.5);
    this.container.add(label);

    const hit = scene.add
      .zone(x, y, Math.max(48, w), Math.max(48, h))
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    let processing = false;
    const trigger = () => {
      if (this.isAdPending || processing) return;
      processing = true;
      AudioManager.getInstance().sfx.playUiClick();
      onClick();
      setTimeout(() => {
        processing = false;
      }, 220);
    };

    hit.on('pointerover', () => {
      if (this.isAdPending) return;
      render(true);
      label.setColor('#FFFFFF');
      KeyboardNavManager.getInstance().setFocusById(id);
    });
    hit.on('pointerout', () => {
      render(false);
      label.setColor(textCol);
    });
    hit.on(
      'pointerdown',
      (_p: Phaser.Input.Pointer, _lx: number, _ly: number, e: Phaser.Types.Input.EventData) => {
        if (e && e.stopPropagation) e.stopPropagation();
        trigger();
      }
    );

    this.container.add(hit);
    this.hitZones.push(hit);

    return {
      id,
      getBounds: () => ({
        x: this.centerX + x,
        y: this.centerY + y,
        width: w,
        height: h,
      }),
      onActivate: trigger,
    };
  }

  private getTierClueText(tier: HintTier): string {
    if (!this.currentHints) return '';
    if (tier === 1) return this.currentHints.smallClue;
    if (tier === 2) return this.currentHints.directionalClue;
    return this.currentHints.strongClue;
  }

  private isTierAvailableToUnlock(tier: HintTier, unlocked: number[]): boolean {
    if (unlocked.includes(tier)) return true;
    if (tier === 1) return true;
    return unlocked.includes(tier - 1);
  }

  private drawTierButton(row: TierRowUI, hover: boolean): void {
    const unlocked = this.storage.getUnlockedHintsForLevel(this.currentLevelId);
    const isUnlocked = unlocked.includes(row.tier);
    const isAvailable = this.isTierAvailableToUnlock(row.tier, unlocked);
    const isRevealed = isUnlocked && this.revealedTier === row.tier;

    const rowW = this.modalW - 48;
    const btnW = 204;
    const btnH = 38;
    const btnX = rowW / 2 - btnW / 2 - 10;
    const y = row.btnText.y;

    row.btnBg.clear();

    if (this.isAdPending) {
      row.btnBg.fillStyle(0x101315, 0.95);
      row.btnBg.fillRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnBg.lineStyle(1, 0x3b4950, 0.75);
      row.btnBg.strokeRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnText.setColor('#7A868C');
      return;
    }

    if (isUnlocked) {
      row.btnBg.fillStyle(isRevealed ? 0x0b262d : hover ? 0x1d2528 : 0x12181a, 0.98);
      row.btnBg.fillRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnBg.lineStyle(hover || isRevealed ? 1.5 : 1.2, 0x00e5ff, 0.95);
      row.btnBg.strokeRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnText.setColor('#FFFFFF');
    } else if (isAvailable) {
      row.btnBg.fillStyle(hover ? 0x1a262b : 0x11181b, 0.96);
      row.btnBg.fillRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnBg.lineStyle(hover ? 1.5 : 1.2, 0x00e5ff, hover ? 1 : 0.78);
      row.btnBg.strokeRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnText.setColor(hover ? '#FFFFFF' : '#00E5FF');
    } else {
      row.btnBg.fillStyle(0x0d0d0d, 0.9);
      row.btnBg.fillRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnBg.lineStyle(1, 0x2a2a2a, 0.8);
      row.btnBg.strokeRoundedRect(btnX - btnW / 2, y - btnH / 2, btnW, btnH, 5);
      row.btnText.setColor('#666666');
    }
  }

  private refreshUI(): void {
    const unlocked = this.storage.getUnlockedHintsForLevel(this.currentLevelId);
    const balance = this.storage.getHintBalance();
    const hasFreeCredits = balance.remaining > 0;

    this.levelSubtitleText.setText(
      `LEVEL ${String(this.currentLevelId).padStart(2, '0')}  •  ${this.currentLevelName.toUpperCase()}`
    );

    if (hasFreeCredits) {
      this.balanceText.setText(
        `FREE HINTS REMAINING: ${balance.remaining} / ${balance.totalGranted}`
      );
      this.balanceText.setColor('#00E5FF');
    } else {
      this.balanceText.setText('NO FREE HINTS LEFT');
      this.balanceText.setColor('#FFB74D');
    }

    const platformSupported = pokiBridge.isRewardedAdPlatformSupported();

    for (const row of this.tierRows) {
      const isUnlocked = unlocked.includes(row.tier);
      const isAvailable = this.isTierAvailableToUnlock(row.tier, unlocked);
      const isRevealed = isUnlocked && this.revealedTier === row.tier;

      if (isUnlocked) {
        row.tierLabel.setColor('#FFFFFF');
        row.statusTag.setText(isRevealed ? 'REVEALED' : 'UNLOCKED — FREE TO READ');
        row.statusTag.setColor('#00E5FF');
        row.btnText.setText(isRevealed ? 'HIDE HINT' : 'REVEAL HINT');
      } else if (isAvailable) {
        row.tierLabel.setColor('#FFFFFF');
        if (hasFreeCredits) {
          row.statusTag.setText('USES 1 FREE HINT CREDIT');
          row.statusTag.setColor('#00E5FF');
          row.btnText.setText('USE FREE HINT');
        } else {
          row.statusTag.setText('OPTIONAL REWARDED VIDEO');
          row.statusTag.setColor('#999999');
          row.btnText.setText(this.isAdPending ? 'LOADING AD...' : 'WATCH AD TO UNLOCK');
        }
      } else {
        row.tierLabel.setColor('#777777');
        row.statusTag.setText(`UNLOCK HINT 0${row.tier - 1} FIRST`);
        row.statusTag.setColor('#666666');
        row.btnText.setText('LOCKED');
      }

      this.drawTierButton(row, false);
    }

    if (this.revealedTier !== null && unlocked.includes(this.revealedTier)) {
      const headerMap: Record<HintTier, string> = {
        1: 'HINT 01 — SMALL CLUE',
        2: 'HINT 02 — DIRECTIONAL CLUE',
        3: 'HINT 03 — STRONG CLUE',
      };
      this.readerHeaderText.setText(headerMap[this.revealedTier]);
      this.readerHeaderText.setColor('#00E5FF');
      this.readerBodyText.setText(this.getTierClueText(this.revealedTier));
      this.readerBodyText.setColor('#F4F4F4');
    } else if (this.statusMessage) {
      this.readerHeaderText.setText(
        this.statusTone === 'warning' ? 'NOTICE' : this.statusTone === 'success' ? 'HINT UNLOCKED' : 'STATUS'
      );
      this.readerHeaderText.setColor(this.statusTone === 'warning' ? '#FFB74D' : '#00E5FF');
      this.readerBodyText.setText(this.statusMessage);
      this.readerBodyText.setColor('#E6E6E6');
    } else if (unlocked.length > 0) {
      this.readerHeaderText.setText('UNLOCKED CLUES READY');
      this.readerHeaderText.setColor('#00E5FF');
      this.readerBodyText.setText('Click REVEAL HINT on any unlocked tier above to read your clue.');
      this.readerBodyText.setColor('#CCCCCC');
    } else {
      this.readerHeaderText.setText('GLOBAL HINT CREDITS');
      this.readerHeaderText.setColor('#00E5FF');
      this.readerBodyText.setText(
        hasFreeCredits
          ? `Use one of your ${balance.totalGranted} shared free hints on any level. Remaining: ${balance.remaining}.`
          : platformSupported
            ? 'No free hints left. Watch an optional rewarded video to unlock a hint.'
            : 'No free hints left. Hint videos are only available on supported platforms (Poki).'
      );
      this.readerBodyText.setColor('#CCCCCC');
    }
  }

  public async handleTierAction(tier: HintTier): Promise<void> {
    if (this.isAdPending || this.isActionProcessing || !this.container.visible) return;
    this.isActionProcessing = true;
    const releaseDebounce = () => {
      setTimeout(() => {
        this.isActionProcessing = false;
      }, 180);
    };

    const unlocked = this.storage.getUnlockedHintsForLevel(this.currentLevelId);

    // 1. Already unlocked -> Reveal or Hide at zero cost (no credit or ad)
    if (unlocked.includes(tier)) {
      // Prevent accidental double-tap / slow-frame queued tap from immediately collapsing a freshly unlocked hint
      if (this.revealedTier === tier && Date.now() - this.lastUnlockAt < 450) {
        releaseDebounce();
        return;
      }
      AudioManager.getInstance().sfx.playUiClick();
      if (this.revealedTier === tier) {
        this.revealedTier = null;
      } else {
        this.storage.markHintRevealed(this.currentLevelId, tier);
        this.revealedTier = tier;
      }
      this.statusMessage = '';
      this.refreshUI();
      releaseDebounce();
      return;
    }

    // 2. Enforce sequential progression within each level: Hint 1 -> Hint 2 -> Hint 3
    if (!this.isTierAvailableToUnlock(tier, unlocked)) {
      AudioManager.getInstance().sfx.playUiClick();
      this.statusTone = 'info';
      this.statusMessage = `Unlock HINT 0${tier - 1} before unlocking HINT 0${tier}.`;
      this.refreshUI();
      releaseDebounce();
      return;
    }

    // 3. If global free credits remain, spend exactly 1 free credit (no ad required)
    if (this.storage.getFreeHintsRemaining() > 0) {
      AudioManager.getInstance().sfx.playUiClick();
      const res = this.storage.useFreeHintCredit(this.currentLevelId, tier);
      if (res.success) {
        this.lastUnlockAt = Date.now();
        this.revealedTier = tier;
        this.statusTone = 'success';
        this.statusMessage = '';
        if (res.newlyUnlocked) {
          this.callbacks.onHintUnlocked?.(this.currentLevelId, tier);
        }
        this.refreshUI();
        releaseDebounce();
        return;
      }
    }

    // 4. Zero free credits left -> Voluntary Poki Rewarded Ad flow
    AudioManager.getInstance().sfx.playUiClick();
    this.isAdPending = true;
    this.revealedTier = null;
    this.statusTone = 'info';
    this.statusMessage = 'Requesting video ad... Gameplay and audio paused.';
    this.setModalButtonsInteractive(false);
    KeyboardNavManager.getInstance().setEnabled(false);
    this.refreshUI();

    const audio = AudioManager.getInstance();
    let resultRewarded = false;
    let resultMessage = 'No video is available right now. Please try again later.';

    try {
      this.callbacks.onAdStart?.();
      const result = await pokiBridge.requestRewardedBreak(
        () => audio.suspendForAd(),
        () => audio.resumeFromAd()
      );
      resultRewarded = result.rewarded === true;
      if (result.message) {
        resultMessage = result.message;
      }
    } catch {
      resultRewarded = false;
      resultMessage = 'No video is available right now. Please try again later.';
    } finally {
      audio.resumeFromAd();
      this.callbacks.onAdEnd?.();
      this.isAdPending = false;
      this.isActionProcessing = false;
      this.setModalButtonsInteractive(true);
      KeyboardNavManager.getInstance().setEnabled(true);
    }

    // Only unlock when official Poki SDK strictly returned true
    if (resultRewarded) {
      const { newlyUnlocked } = this.storage.unlockHintViaRewardedAd(this.currentLevelId, tier);
      this.lastUnlockAt = Date.now();
      this.revealedTier = tier;
      this.statusTone = 'success';
      this.statusMessage = '';
      if (newlyUnlocked) {
        this.callbacks.onHintUnlocked?.(this.currentLevelId, tier);
      }
    } else {
      this.statusTone = 'warning';
      this.statusMessage = resultMessage;
    }

    if (this.container.visible) {
      this.refreshUI();
    }
  }

  private setModalButtonsInteractive(enabled: boolean): void {
    for (const z of this.hitZones) {
      if (enabled) {
        z.setInteractive({ useHandCursor: true });
      } else {
        z.disableInteractive();
      }
    }
  }

  public show(levelId: number, levelName: string): void {
    if (this.isAdPending) return;

    this.currentLevelId = levelId;
    this.currentLevelName = levelName;
    this.currentHints = getHintsForLevel(levelId);
    this.isActionProcessing = false;
    this.statusMessage = '';
    this.statusTone = 'info';

    // Unlocked hints start ready with REVEAL HINT so clicking reveals their text intentionally
    this.revealedTier = null;

    MobileControlsOverlay.getInstance().setVisible(false);
    BackdropRenderer.setDimmed(true);
    this.setModalButtonsInteractive(true);
    this.refreshUI();
    this.container.setVisible(true);

    const reducedMotion = this.storage.getProgress().reducedMotion;
    if (!reducedMotion) {
      this.container.setAlpha(0);
      this.container.setScale(0.96);
      this.scene.tweens.add({
        targets: this.container,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 150,
        ease: 'Quad.easeOut',
      });
    } else {
      this.container.setAlpha(1);
      this.container.setScale(1);
    }

    KeyboardNavManager.getInstance().pushContext({
      id: 'hint-modal',
      items: this.focusItems,
      selectedIndex: 0,
      onEscape: () => this.requestClose(),
      trapFocus: true,
    });
  }

  public requestClose(): void {
    if (this.isAdPending || !this.container.visible) return;
    this.hide();
    this.callbacks.onClose();
  }

  public hide(): void {
    if (this.isAdPending) return;
    this.isActionProcessing = false;
    this.container.setVisible(false);
    this.container.setAlpha(1);
    this.container.setScale(1);
    BackdropRenderer.setDimmed(false);
    KeyboardNavManager.getInstance().popContext('hint-modal');
  }

  public isVisible(): boolean {
    return this.container.visible;
  }

  public isAdInProgress(): boolean {
    return this.isAdPending;
  }

  public setPosition(x: number, y: number): void {
    this.centerX = x;
    this.centerY = y;
    this.container.setPosition(x, y);
  }
}
