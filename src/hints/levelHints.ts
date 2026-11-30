export type HintTier = 1 | 2 | 3;

export interface LevelHintSet {
  readonly levelId: number;
  readonly smallClue: string;
  readonly directionalClue: string;
  readonly strongClue: string;
}

/**
 * Handcrafted progressive hints for all 20 levels of THE OTHER SIDE.
 * Each hint is derived directly from verified level layouts and solver traces,
 * giving players a small nudge -> directional clue -> strategic explanation
 * without executing moves or modifying puzzle definitions.
 */
export const LEVEL_HINTS: readonly LevelHintSet[] = [
  {
    levelId: 1,
    smallClue: 'Notice how both figures mirror each other horizontally across the central divide.',
    directionalClue: 'Moving right advances the Real character right while pulling the Shadow left toward its exit.',
    strongClue: 'The middle row is open across both grids—press right four times until both characters enter their exits.',
  },
  {
    levelId: 2,
    smallClue: 'Compare the middle lane in both worlds: the Real World has a pillar blocking the direct route.',
    directionalClue: 'Move up first so the Real traveler steps around the pillar—don’t worry if one character holds while the other moves.',
    strongClue: 'Go up once onto the upper lane, move right four times past the barrier, then step down once into both exits.',
  },
  {
    levelId: 3,
    smallClue: 'The locked door in the Shadow World center wall is wired to the glowing switch in front of the Real character.',
    directionalClue: 'Walk right to flip the Real switch first; the Shadow gate unlocks immediately on contact.',
    strongClue: 'Move straight right four steps: the Real traveler hits the switch, opens the Shadow doorway, and both reach their exits together.',
  },
  {
    levelId: 4,
    smallClue: 'Both exits lie along the lower corridor, and only the Real side has an upper-row blocking wall.',
    directionalClue: 'Drop down to the open middle row to travel across together, or use the upper Real wall to hold position while the Shadow flips its switch.',
    strongClue: 'Move down into the middle row, walk right four times past the dividing walls, then step down once so both characters land on their exits.',
  },
  {
    levelId: 5,
    smallClue: 'Unlike toggle switches, pressure plates only keep their linked doors open while someone stands directly on them.',
    directionalClue: 'Step up onto the Real pressure plate near the wall so the Shadow can slip left through its open door onto the Shadow plate.',
    strongClue: 'Go up, then right twice while braced against the Real wall so the Shadow lands on its plate; drop down, move right three times across the open Real gate, then head up, right twice, and down twice.',
  },
  {
    levelId: 6,
    smallClue: 'The cracked central blocks are destructible barriers—arm the nearby bomb to blast open both passages.',
    directionalClue: 'Walk up and right to prime the Real bomb (3-turn fuse), then immediately retreat south into the deep alcove to survive the blast.',
    strongClue: 'Go up, right, then down three times to shelter safely at the bottom edge while the blast clears both center blocks; climb up twice, go right three times, and step down onto the exits.',
  },
  {
    levelId: 7,
    smallClue: 'Solid walls seal the entire center column—only the dimensional rift portals can carry you to the opposite side.',
    directionalClue: 'Send the Real traveler up into its upper-left portal first, then move south so the Shadow can enter its lower portal.',
    strongClue: 'Move up to warp the Real character across, step right then down twice, then go left so the Shadow warps onto the switch unlocking the Real gate; finish with right then up.',
  },
  {
    levelId: 8,
    smallClue: 'You cannot reach the center bomb on foot—look at the upper-left portal aimed directly beside the cracked barriers.',
    directionalClue: 'Step up into the Real portal to land directly on the bomb and ignite its fuse, then hurry south before it detonates.',
    strongClue: 'Move up to warp onto the bomb, then immediately step down three times to shelter at the bottom while the chain blast clears both center blocks; step up twice and push right four times.',
  },
  {
    levelId: 9,
    smallClue: 'The upper-left Real portal is corrupted and cycles between two destinations, while hazards guard the Shadow turns.',
    directionalClue: 'Warp through the corrupted portal first to hit the top-edge Real switch, take the return portal back, and escort the Shadow onto its exit.',
    strongClue: 'Go up twice to flip the top Real switch and open the Shadow gate, step down twice onto the return portal, push right five times until Shadow locks in its exit, then step up, left (second warp!), and down.',
  },
  {
    levelId: 10,
    smallClue: 'Two saw blades patrol rectangular loops around the outer exit rooms while pressure plates hold the center gates.',
    directionalClue: 'Stand on the Real pressure plate first to let the Shadow cross the middle gate, then route the Shadow onto its upper plate to unlock the Real gate.',
    strongClue: 'Go right twice to pass the Shadow through, weave down, right, up so the Shadow unlocks the Real gate and settles safely at its exit, then push right three times and step down behind the patrolling Real saw.',
  },
  {
    levelId: 11,
    smallClue: 'Fragile floors shatter behind you after one step, and crossing the upper center bridge triggers a delayed floor tremor below.',
    directionalClue: 'Advance to the center checkpoint across the entry bridges, take the upper bridge to bypass the center saws, and use a quick stagger step below to sync with the outer saws.',
    strongClue: 'Move right twice onto the checkpoint, go up, right, down, down onto the bottom lane, perform a quick left-then-right stagger while the tremor resolves and saws swing north, then finish right, right, up.',
  },
  {
    levelId: 12,
    smallClue: 'Cracked bridges behind the start leave no way back, and vertical patrolling saws sweep the lanes just before both exits.',
    directionalClue: 'Calibrate the saw patrol timing at the start before crossing the fragile bridge, then drop one step below the locked center gates to flip both switches together.',
    strongClue: 'Wait one cycle by stepping up then down, walk right twice to the center doors, step down to unlock both gates simultaneously, return up, and cross right three times cleanly behind the passing saws.',
  },
  {
    levelId: 13,
    smallClue: 'Laser beams cut straight across the chambers—flipping opposite corner switches rotates the mirrors to feed both receivers.',
    directionalClue: 'Step down first to flip the Real switch while the Shadow braces against a wall; this unlocks the Real gate and opens the path for the Shadow to rotate the other mirror.',
    strongClue: 'Step down then up so both mirrors rotate in sequence, step right, weave up then down against the mirror obstacle so both travelers align on the middle lane, then walk right three times to the exits.',
  },
  {
    levelId: 14,
    smallClue: 'Closed center doors and fast lane-sweeping saws block the exits—corner Time Locks both open the gates and freeze the blades for 6 turns.',
    directionalClue: 'Guide the Shadow onto its upper Time Lock first, reposition, then trigger the Real lower-left Time Lock before crossing both paused lanes together.',
    strongClue: 'Move up for the Shadow Time Lock, align with right, down, left, step down onto the Real Time Lock, return up, step right, calibrate down, and cross right three times before the 6-turn freeze ends.',
  },
  {
    levelId: 15,
    smallClue: 'Iron blocks sit beside the pressure plates that hold the middle doors open—power the cross-world magnets via the corner switches.',
    directionalClue: 'Send the Real character up to switch on the Shadow magnet first, then drop the Shadow down to switch on the Real magnet.',
    strongClue: 'Move up then down to magnet-pull the Shadow block onto its plate, then move down then up to pull the Real block onto its plate; both center doors stay locked open for four straight steps right.',
  },
  {
    levelId: 16,
    smallClue: 'Rotating the Real laser mirror doesn’t open a door directly—instead, powering the Real receiver activates the Shadow World’s magnet.',
    directionalClue: 'Freeze the Shadow saw via the Real lower-left Time Lock first, step right onto the Real switch, then move the Shadow onto its lower switch to trigger the optical-magnetic chain.',
    strongClue: 'Go down, right, down to freeze the Shadow saw, unlock the Shadow door, and pull the Shadow block onto the Real-door plate; step up, cross right twice, stagger down once for the saws, then finish right, right, up.',
  },
  {
    levelId: 17,
    smallClue: 'Stepping on the upper Real pressure plate shifts the Shadow portal anchor closer to the lower corridor exits.',
    directionalClue: 'Press both plates simultaneously to shift the Shadow portal and open the right gate, trigger the Shadow Time Lock, and reach the far-left Real switch before taking both lower portals.',
    strongClue: 'Move right, down to shift the portal and open the right gate, go left, down to hold the timed door open via Time Lock, weave right, left past the saw to unlock the Shadow exit door, step down into both portals, calibrate up, then go right, right, down.',
  },
  {
    levelId: 18,
    smallClue: 'The lower-left Real portal initially leads nowhere useful—detonating the Shadow chamber bomb blasts the Real barrier AND shifts that portal to the exit vestibule.',
    directionalClue: 'Touch the upper Real Time Lock on turn 1 to slip the Shadow through its timed vault, open the middle routes in order, arm the Shadow bomb, and drop into southern shelter.',
    strongClue: 'Go right, left, down twice to send Shadow into its bottom cell; drop Real onto its switch (down, down), climb Shadow up twice to arm the bomb and retreat down twice (+ up when blast hits checkpoint); then warp Real down twice to the exit hall, sweep up-right for the final switch, hug the right edge down past the saw, and enter left-up.',
  },
  {
    levelId: 19,
    smallClue: 'Midway through the 12×12 labyrinth, two portals trap each character in separate confinement cells—each must flip an inside switch so the other can rescue them.',
    directionalClue: 'Clear the upper serpentine zone, freeze the central saws with the Zone 2 Time Locks, enter both cell portals to flip the inner switches, rescue each other in Zone 3, and swap Zone 4 keys across the crumbling lanes.',
    strongClue: 'Weave through Zone 1 to hit the cross-switches, trigger both Zone 2 Time Locks before crossing to the Zone 3 portal alcoves, flip Cell Sigma/Omega inner switches, hit both outer rescue switches, step onto the paired Zone 3 descent switches together, and carefully swap Zone 4 master switches over the 2-step collapsing bridges.',
  },
  {
    levelId: 20,
    smallClue: 'Ignore the deceptive upper Shadow alcove—true exits sit in the far bottom corners beyond four locked zones of lasers, saws, and dual prison cells.',
    directionalClue: 'Open Region 1 gates, flip the Real optical switch in Region 2 to redirect the laser and enter the far upper-right rift into Cell Alpha, freeze all four Region 3/4 saws with the Time Locks, and coordinate the Cell Alpha/Beta rescues.',
    strongClue: 'Cross Region 1 to unlock Region 2, hit the Real optical switch so the Real traveler reaches the upper-right portal into Cell Alpha (opening Shadow’s Region 3 descent), freeze all saws via Region 3 Time Locks, send Shadow into Cell Beta via its lower-left portal, rescue both cells, open the Zone 5 gates, cross the crumbling bottom bridges to swap final master switches, and unite at the bottom corners.',
  },
] as const;

export function getHintsForLevel(levelId: number): LevelHintSet | undefined {
  return LEVEL_HINTS.find((h) => h.levelId === levelId);
}
