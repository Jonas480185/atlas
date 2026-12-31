import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Controller } from '../src/globe/controller';

function camera(calm = false) {
  const cam = new PerspectiveCamera(32, 1.6);
  cam.position.set(0, 0, 3.8);
  return new Controller(cam, new EventTarget() as HTMLElement, calm);
}

describe('voyage camera', () => {
  it('starts boarding at the exact current view and makes a continuous dive to the ship', () => {
    const ctl = camera();
    ctl.fly({ lon: 34, lat: 6, dist: 3.95, tilt: .06 }, 0);
    const p = new Vector3(.55, -.5, .76).setLength(1.00027);
    const d = new Vector3().crossVectors(p, new Vector3(0, 1, 0)).normalize();
    const rotation = ctl.cam.quaternion.clone(), eye = ctl.cam.position.clone();
    ctl.board(() => ({ p, d }));
    ctl.update(0);
    expect(ctl.cam.position.distanceTo(eye)).toBeLessThan(1e-8);
    expect(ctl.cam.quaternion.angleTo(rotation)).toBeLessThan(1e-6);
    for (let i = 0; i < 160; i++) {
      ctl.update(1 / 60);
      expect(ctl.cam.quaternion.angleTo(rotation)).toBeLessThan(.06);
      expect(ctl.cam.position.length()).toBeGreaterThan(1.00045);
      rotation.copy(ctl.cam.quaternion);
    }
    expect(ctl.cam.position.distanceTo(p)).toBeCloseTo(ctl.ride!.r, 6);
  });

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

  it('keeps a moving ship in view on lift-off and releases it on interruption', () => {
    const ctl = camera();
    const p = new Vector3(0, 0, 1.00027), d = new Vector3(0, 1, 0);
    ctl.board(() => ({ p, d }));
    ctl.update(3);
    ctl.board(null);
    ctl.fly({ lon: 34, lat: 6, dist: 3.95, tilt: .06 }, 2.8);
    expect(ctl.pullingAway).toBe(true);
    for (let i = 0; i < 30; i++) {
      p.y += .0017;
      p.setLength(1.00027);
      ctl.update(1 / 60);
      ctl.cam.updateMatrixWorld();
      const projected = p.clone().project(ctl.cam);
      expect(Math.abs(projected.x)).toBeLessThan(.1);
      expect(Math.abs(projected.y)).toBeLessThan(.4);
    }
    ctl.cancelFlight();
    expect(ctl.pullingAway).toBe(false);
    const latitude = ctl.cur.lat;
    p.y += .05;
    ctl.update(.25);
    expect(ctl.cur.lat).toBeCloseTo(latitude);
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

describe('intervention camera', () => {
  it('crosses the date line and north using the shorter rotation', () => {
    const ctl = camera();
    ctl.fly({ lon: 178, heading: 175, lat: 10, dist: 1.6 }, 0);
    ctl.fly({ lon: -178, heading: -175, lat: 10, dist: 1.6 }, 2);
    ctl.update(1);
    expect(ctl.cur.lon).toBeCloseTo(180);
    expect(ctl.cur.heading).toBeCloseTo(180);
  });

  it.each([false, true])('keeps the same vessel across three perspectives, reduced motion %s', calm => {
    const ctl = camera(calm);
    const at = () => ({ p: new Vector3(0, 0, 1.00027), d: new Vector3(1, 0, 0) });
    ctl.board(at);
    ctl.update(3);
    for (const [view, pitch] of [['Stern', .32], ['Aerial', 1.12], ['Quarter', .219]] as const) {
      const prior = ctl.ride!.pitch;
      ctl.vantage(view);
      ctl.update(0);
      expect(ctl.ride!.pitch).toBe(calm ? pitch : prior);
      for (let k = 0; k < 150; k++) ctl.update(1 / 60);
      expect(ctl.ride!.at).toBe(at);
      expect(ctl.ride!.pitch).toBeCloseTo(pitch, 3);
      expect(ctl.cam.position.length()).toBeGreaterThan(1.00045);
    }
    ctl.vantage('Aerial');
    ctl.zoomBy(.8);
    const manual = ctl.ride!.r;
    ctl.update(1);
    expect(ctl.ride!.r).toBe(manual);
  });
});
