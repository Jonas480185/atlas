import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Controller } from '../src/globe/controller';

function camera(calm = false) {
  const cam = new PerspectiveCamera(32, 1.6);
  cam.position.set(0, 0, 3.8);
  return new Controller(cam, new EventTarget() as HTMLElement, calm);
}

describe('voyage camera', () => {
  it('only acts once on arrival and drops the action when a flight is interrupted', () => {
    const ctl = camera(), arrive = vi.fn();
    ctl.fly({ lon: 32, lat: 30, dist: 1.12 }, 2, arrive);
    ctl.update(1);
    ctl.cancelFlight();
    ctl.update(3);
    expect(arrive).not.toHaveBeenCalled();
    ctl.fly({ lon: 32, lat: 30, dist: 1.12 }, 2, arrive);
    ctl.update(2);
    ctl.update(2);
    expect(arrive).toHaveBeenCalledTimes(1);
  });

  it('skips the wait for reduced motion', () => {
    const ctl = camera(true), arrive = vi.fn();
    ctl.fly({ lon: 32, lat: 30, dist: 1.12 }, 2, arrive);
    expect(arrive).toHaveBeenCalledTimes(1);
    expect(ctl.cur.lat).toBe(30);
  });

  it.each([-1.02, .25, 1.55])('keeps the deck view continuous when starting the return at yaw %f', yaw => {
    const ctl = camera();
    const p = new Vector3(1, .2, .4).setLength(1.00027);
    const d = new Vector3().crossVectors(p, new Vector3(0, 1, 0)).normalize();
    ctl.board(() => ({ p, d }));
    ctl.ride!.yaw = yaw;
    ctl.update(3);
    const eye = ctl.cam.position.clone(), view = ctl.cam.getWorldDirection(new Vector3());
    ctl.board(null);
    ctl.fly({ lon: 34, lat: 6, dist: 3.95, tilt: .06 });
    ctl.update(0);
    expect(ctl.cam.position.distanceTo(eye)).toBeLessThan(1e-8);
    expect(ctl.cam.getWorldDirection(new Vector3()).distanceTo(view)).toBeLessThan(1e-6);
  });
});
