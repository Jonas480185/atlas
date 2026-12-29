import { describe, expect, it } from 'vitest';
import { BAY, bayX, hoist, LOAD_X, PICK, SET_DOWN } from '../src/globe/cargo';

describe('the tracked container', () => {
  it('starts on the selected bay and sets its lower face down at quay height', () => {
    const start = hoist(PICK), finish = hoist(SET_DOWN);
    expect(LOAD_X).toBeCloseTo(.96*bayX(BAY));
    expect(.055 - .109 + start.z).toBeCloseTo(-.119,5);
    // Compare the crane and hull in berth coordinates. The hull also rolls.
    const bottom = .022 + (.088-.012*.73+start.height)*1.24;
    expect(bottom).toBeCloseTo((.05+.0095*5-.012*.4)*1.25*.96,3);
    expect(.055 - .109 + finish.z).toBeGreaterThan(0);
    expect((.088-.012*.73+finish.height)*1.24).toBeCloseTo(0,3);
    expect(finish.phase).toBe('On the quay');
  });

  it('keeps the load above the stacks while crossing and allows reverse scrubbing', () => {
    const path = Array.from({ length: 101 },(_,i) => hoist(i/100));
    expect(hoist(-.2)).toEqual(path[0]);
    expect(hoist(1.02)).toEqual(path[100]);
    for (let i=1;i<path.length;i++) {
      const frame = path[i];
      expect(frame.z).toBeGreaterThanOrEqual(path[i-1].z);
      if (frame.z > -.065 && frame.z < .149) expect(frame.height).toBeGreaterThan(.05);
      expect(Math.abs(frame.height-path[i-1].height)).toBeLessThan(.015);
    }
    expect(hoist(.46)).toEqual(path[46]);
  });
});
