/** Dimensions in units of one ship length. The ship, gantry and camera
 * refer to the same top container on the centreline of bay 16. */
export const BAY = 16;
export const bayX = (bay: number) => -.4265 + bay * .046;
export const LOAD_X = .96 * bayX(BAY);
export const PICK = .14, SET_DOWN = .8;
export const DURATION = 7900;

const ease = (a: number, b: number, x: number) => {
  const u = Math.max(0, Math.min(1, (x-a)/(b-a)));
  return u*u*(3-2*u);
};

/** Lower, latch, lift clear of the stacks, traverse the quay and set down.
 * Coordinates are offsets from the spreader geometry in harbours.ts. */
export function hoist(progress: number) {
  const t = Math.max(0, Math.min(1,progress));
  const across = ease(.34,.62,t), rise = ease(PICK,.34,t), drop = ease(.62,SET_DOWN,t);
  const height = -.007 + .066*(1 - ease(0,PICK,t) + rise) - .138*drop + .138*ease(.83,1,t);
  const z = -.065 + .214*across;
  const phase = t < PICK ? 'On deck' : t < .34 ? 'Lifting' : t < .62 ? 'Crossing the quay'
    : t < SET_DOWN ? 'Lowering' : 'On the quay';
  return { t, z, height, phase };
}
