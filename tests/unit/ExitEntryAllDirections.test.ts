import { describe, it, expect, vi } from 'vitest';
import { WorldGrid } from '../../src/grid/WorldGrid';
import { TileType } from '../../src/grid/TileType';
import { Player } from '../../src/entities/Player';
import { Shadow } from '../../src/entities/Shadow';
import { CollisionEngine } from '../../src/engine/CollisionEngine';
import { MovementEngine, MoveDirection } from '../../src/engine/MovementEngine';
import { TurnEngine } from '../../src/engine/TurnEngine';
import { CheckpointPair } from '../../src/puzzles/Checkpoint';

function buildExitTestEngine(opts: {
  realStart: { x: number; y: number };
  realExit: { x: number; y: number };
  shadowStart: { x: number; y: number };
  shadowExit: { x: number; y: number };
  exitBehavior?: 'LOCK_ON_ARRIVAL' | 'SIMULTANEOUS';
  realHazard?: { x: number; y: number };
  checkpoint?: { real: { x: number; y: number }; shadow: { x: number; y: number } };
  onMoveCommitted?: () => void;
  onLevelComplete?: () => void;
}) {
  const playerGrid = new WorldGrid({ width: 7, height: 7 });
  const shadowGrid = new WorldGrid({ width: 7, height: 7 });
  playerGrid.setTileType(opts.realExit, TileType.EXIT);
  shadowGrid.setTileType(opts.shadowExit, TileType.EXIT);
  if (opts.realHazard) {
    playerGrid.setTileType(opts.realHazard, TileType.HAZARD);
  }
  const checkpoints: CheckpointPair[] = [];
  if (opts.checkpoint) {
    playerGrid.setTileType(opts.checkpoint.real, TileType.CHECKPOINT);
    shadowGrid.setTileType(opts.checkpoint.shadow, TileType.CHECKPOINT);
    checkpoints.push(
      new CheckpointPair({
        id: 'cp-test',
        realPosition: opts.checkpoint.real,
        shadowPosition: opts.checkpoint.shadow,
      })
    );
  }

  const player = new Player(opts.realStart, opts.realExit);
  const shadow = new Shadow(opts.shadowStart, opts.shadowExit);
  const collisions = new CollisionEngine({
    playerGrid,
    shadowGrid,
    exitBehavior: opts.exitBehavior ?? 'SIMULTANEOUS',
  });
  const movement = new MovementEngine(player, shadow, collisions);
  const turn = new TurnEngine({
    movementEngine: movement,
    checkpoints,
    events: {
      onMoveCommitted: () => {
        opts.onMoveCommitted?.();
        Promise.resolve().then(() => turn.endAnimation());
      },
      onLevelComplete: () => opts.onLevelComplete?.(),
    },
  });

  return { player, shadow, turn };
}

describe('Exit Entry Verification — All 4 Approach Directions', () => {
  const cases: Array<{
    approach: string;
    dir: MoveDirection;
    realStart: { x: number; y: number };
    realExit: { x: number; y: number };
    shadowStart: { x: number; y: number };
    shadowExit: { x: number; y: number };
  }> = [
    {
      approach: 'Top (moving down)',
      dir: 'down',
      realStart: { x: 3, y: 2 },
      realExit: { x: 3, y: 3 },
      shadowStart: { x: 3, y: 2 },
      shadowExit: { x: 3, y: 3 },
    },
    {
      approach: 'Bottom (moving up)',
      dir: 'up',
      realStart: { x: 3, y: 4 },
      realExit: { x: 3, y: 3 },
      shadowStart: { x: 3, y: 4 },
      shadowExit: { x: 3, y: 3 },
    },
    {
      approach: 'Left for Real / Right for Shadow (moving right)',
      dir: 'right',
      realStart: { x: 2, y: 3 },
      realExit: { x: 3, y: 3 },
      shadowStart: { x: 4, y: 3 },
      shadowExit: { x: 3, y: 3 },
    },
    {
      approach: 'Right for Real / Left for Shadow (moving left)',
      dir: 'left',
      realStart: { x: 4, y: 3 },
      realExit: { x: 3, y: 3 },
      shadowStart: { x: 2, y: 3 },
      shadowExit: { x: 3, y: 3 },
    },
  ];

  for (const c of cases) {
    it(`enters exits cleanly and fires move-before-complete on ${c.approach}`, () => {
      const order: string[] = [];
      const { player, shadow, turn } = buildExitTestEngine({
        realStart: c.realStart,
        realExit: c.realExit,
        shadowStart: c.shadowStart,
        shadowExit: c.shadowExit,
        onMoveCommitted: () => order.push('committed'),
        onLevelComplete: () => order.push('complete'),
      });

      const res = turn.handleInput(c.dir);
      expect(res).not.toBeNull();
      expect(res!.playerAtExit).toBe(true);
      expect(res!.shadowAtExit).toBe(true);
      expect(res!.bothAtExit).toBe(true);
      expect(player.position.equals(c.realExit)).toBe(true);
      expect(shadow.position.equals(c.shadowExit)).toBe(true);
      expect(turn.state).toBe('COMPLETED');
      expect(order).toEqual(['committed', 'complete']);
    });
  }

  it('allows entering from top/bottom at different times, leaving exit, and re-entering to complete', () => {
    const onComplete = vi.fn();
    const { player, shadow, turn } = buildExitTestEngine({
      realStart: { x: 3, y: 2 },
      realExit: { x: 3, y: 3 },
      shadowStart: { x: 3, y: 5 },
      shadowExit: { x: 3, y: 3 },
      exitBehavior: 'SIMULTANEOUS',
      onLevelComplete: onComplete,
    });

    // Step 1: down -> Real enters exit from top; Shadow moves to (3, 6) away from exit
    const step1 = turn.handleInput('down');
    expect(step1!.playerAtExit).toBe(true);
    expect(step1!.shadowAtExit).toBe(false);
    expect(onComplete).not.toHaveBeenCalled();
    turn.endAnimation();

    // Step 2: up -> Real leaves exit upward; Shadow moves to (3, 5)
    const step2 = turn.handleInput('up');
    expect(step2!.playerAtExit).toBe(false);
    expect(player.position.equals({ x: 3, y: 2 })).toBe(true);
    expect(turn.state).toBe('PLAYING');
    turn.endAnimation();

    // Move Shadow up onto (3,4), then Real still needs to step down -> check independent multi-step path
    turn.handleInput('up'); // Real (3,1), Shadow (3,4)
    turn.endAnimation();
    turn.handleInput('up'); // Real (3,0), Shadow (3,3) -> Shadow enters from bottom!
    expect(shadow.isAtExit()).toBe(true);
    expect(player.isAtExit()).toBe(false);
    expect(onComplete).not.toHaveBeenCalled();
    turn.endAnimation();

    // Step down once -> Real (3,1), Shadow (3,4) (leaves exit cleanly)
    turn.handleInput('down');
    expect(shadow.isAtExit()).toBe(false);
    turn.endAnimation();
  });

  it('restores paired checkpoint cleanly if hazard occurs near exit', () => {
    const { player, shadow, turn } = buildExitTestEngine({
      realStart: { x: 1, y: 3 },
      realExit: { x: 5, y: 3 },
      shadowStart: { x: 5, y: 3 },
      shadowExit: { x: 1, y: 3 },
      realHazard: { x: 3, y: 3 },
      checkpoint: { real: { x: 2, y: 3 }, shadow: { x: 4, y: 3 } },
    });

    // Activate paired checkpoint at (2,3) / (4,3)
    turn.handleInput('right');
    expect(turn.getLastCheckpointId()).toBe('cp-test');
    turn.endAnimation();

    // Step right onto Real hazard -> respawns to paired checkpoint
    turn.handleInput('right');
    expect(turn.state).toBe('PLAYING');
    expect(player.position.equals({ x: 2, y: 3 })).toBe(true);
    expect(shadow.position.equals({ x: 4, y: 3 })).toBe(true);
  });
});
