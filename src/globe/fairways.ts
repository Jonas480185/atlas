import { Vector3 } from 'three';
import { toXYZ } from '../sim/data';

// The narrow strips in the two canal tiles follow CANALS in pipeline/imagery.py.
// The economic graph also contains straight shortcuts between nonadjacent
// waypoints. Snap the rendered position, never the route or its travel time.
function fairway(points: number[][]) {
  const path = points.map(([lon, lat]) => new Vector3().fromArray(toXYZ(lon, lat, [0,0,0])));
  return path.slice(1).map((b, i) => ({
    north: path[i].y, south: b.y,
    axis: new Vector3().crossVectors(path[i], b).normalize(),
  }));
}
const suez = fairway([[32.32,31.32],[32.32,31.25],[32.31,30.7],[32.36,30.35],[32.56,29.93],[32.57,29.85]]);
const panama = fairway([[-79.92,9.42],[-79.92,9.35],[-79.875,9.325],[-79.68,9.1],[-79.53,8.88],[-79.51,8.82]]);

export class Fairway {
  readonly position = new Vector3();
  readonly forward = new Vector3();
  align(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    const path = y > .49 && y < .53 && x > .44 && x < .48 && z > .7 ? suez
      : y > .15 && y < .17 && x < -.95 && z > .16 && z < .2 ? panama : null;
    if (!path) return false;
    for (const { north, south, axis } of path) {
      if (y > north || y < south) continue;
      const p = this.position.set(x,y,z), d = this.forward.crossVectors(axis,p);
      const error = axis.dot(p), bearing = d.x*dx+d.y*dy+d.z*dz;
      if (Math.abs(error) > .0026 || Math.abs(bearing) < .44) return false;
      d.multiplyScalar(bearing > 0 ? 1 : -1).normalize();
      // Two lanes inside the 0.045° strip, leaving room for the visible beam.
      p.addScaledVector(axis, (bearing > 0 ? -.00011 : .00011)-error).normalize();
      return true;
    }
    return false;
  }
}
