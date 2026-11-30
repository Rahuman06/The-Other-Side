import type Phaser from 'phaser';

/**
 * Lightweight Graphics-compatible adapter over an HTML5 CanvasRenderingContext2D.
 * Enables static/turn-cached Phaser CanvasTexture layers to reuse the exact same
 * PuzzleObjectRenderer static drawing primitives with zero per-frame WebGL tessellation (earcut).
 */
export class Canvas2DGraphicsAdapter {
  private ctx: CanvasRenderingContext2D;
  private currentFill = '#000000';
  private currentFillAlpha = 1;
  private currentStroke = '#000000';
  private currentStrokeAlpha = 1;
  private currentLineWidth = 1;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  private static toCssColor(color: number, alpha: number): string {
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    if (alpha >= 0.999) {
      return `rgb(${r},${g},${b})`;
    }
    return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
  }

  public fillStyle(color: number, alpha: number = 1): this {
    this.currentFillAlpha = alpha;
    this.currentFill = Canvas2DGraphicsAdapter.toCssColor(color, alpha);
    return this;
  }

  public lineStyle(width: number, color: number, alpha: number = 1): this {
    this.currentLineWidth = width;
    this.currentStrokeAlpha = alpha;
    this.currentStroke = Canvas2DGraphicsAdapter.toCssColor(color, alpha);
    return this;
  }

  public fillRect(x: number, y: number, w: number, h: number): this {
    if (this.currentFillAlpha <= 0) return this;
    this.ctx.fillStyle = this.currentFill;
    this.ctx.fillRect(x, y, w, h);
    return this;
  }

  public strokeRect(x: number, y: number, w: number, h: number): this {
    if (this.currentStrokeAlpha <= 0 || this.currentLineWidth <= 0) return this;
    this.ctx.strokeStyle = this.currentStroke;
    this.ctx.lineWidth = this.currentLineWidth;
    this.ctx.strokeRect(x, y, w, h);
    return this;
  }

  private traceRoundedRect(x: number, y: number, w: number, h: number, radius: number): void {
    const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  public fillRoundedRect(x: number, y: number, w: number, h: number, radius: number = 4): this {
    if (this.currentFillAlpha <= 0) return this;
    this.traceRoundedRect(x, y, w, h, radius);
    this.ctx.fillStyle = this.currentFill;
    this.ctx.fill();
    return this;
  }

  public strokeRoundedRect(x: number, y: number, w: number, h: number, radius: number = 4): this {
    if (this.currentStrokeAlpha <= 0 || this.currentLineWidth <= 0) return this;
    this.traceRoundedRect(x, y, w, h, radius);
    this.ctx.strokeStyle = this.currentStroke;
    this.ctx.lineWidth = this.currentLineWidth;
    this.ctx.stroke();
    return this;
  }

  public fillCircle(x: number, y: number, radius: number): this {
    if (this.currentFillAlpha <= 0 || radius <= 0) return this;
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.fillStyle = this.currentFill;
    this.ctx.fill();
    return this;
  }

  public strokeCircle(x: number, y: number, radius: number): this {
    if (this.currentStrokeAlpha <= 0 || this.currentLineWidth <= 0 || radius <= 0) return this;
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.strokeStyle = this.currentStroke;
    this.ctx.lineWidth = this.currentLineWidth;
    this.ctx.stroke();
    return this;
  }

  public lineBetween(x1: number, y1: number, x2: number, y2: number): this {
    if (this.currentStrokeAlpha <= 0 || this.currentLineWidth <= 0) return this;
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.strokeStyle = this.currentStroke;
    this.ctx.lineWidth = this.currentLineWidth;
    this.ctx.stroke();
    return this;
  }

  public beginPath(): this {
    this.ctx.beginPath();
    return this;
  }

  public moveTo(x: number, y: number): this {
    this.ctx.moveTo(x, y);
    return this;
  }

  public lineTo(x: number, y: number): this {
    this.ctx.lineTo(x, y);
    return this;
  }

  public closePath(): this {
    this.ctx.closePath();
    return this;
  }

  public fillPath(): this {
    if (this.currentFillAlpha <= 0) return this;
    this.ctx.fillStyle = this.currentFill;
    this.ctx.fill();
    return this;
  }

  public strokePath(): this {
    if (this.currentStrokeAlpha <= 0 || this.currentLineWidth <= 0) return this;
    this.ctx.strokeStyle = this.currentStroke;
    this.ctx.lineWidth = this.currentLineWidth;
    this.ctx.stroke();
    return this;
  }

  public asGraphics(): Phaser.GameObjects.Graphics {
    return this as unknown as Phaser.GameObjects.Graphics;
  }
}
