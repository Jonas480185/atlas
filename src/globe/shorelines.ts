import { DataTexture, LinearFilter, RedFormat } from 'three';

// pipeline/shorelines.py stores one signed-distance field per port. Keep a
// single R8 tile on the GPU. The planet already has a lower resolution coast
// while the optional local detail loads, or if it can't be decoded.
const SIZE = 192, CELLS = SIZE * SIZE;

export class Shorelines {
  private readonly tile = new Uint8Array(CELLS);
  readonly texture = new DataTexture(this.tile, SIZE, SIZE, RedFormat);
  private maps?: Uint8Array;
  private current = -1;
  private requested = false;
  constructor(private count: number) {
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.needsUpdate = true;
  }
  private async load(base: string) {
    this.requested = true;
    if (typeof DecompressionStream === 'undefined') return;
    try {
      const file = await fetch(`${base}data/shorelines.bin`);
      if (!file.ok || !file.body) return;
      const stream = file.body.pipeThrough(new DecompressionStream('gzip'));
      const data = await new Response(stream).arrayBuffer();
      if (data.byteLength === CELLS * this.count) this.maps = new Uint8Array(data);
    } catch { /* The global coast is always available. */ }
  }
  show(port: number, base: string) {
    if (!this.requested) void this.load(base);
    if (!this.maps) return false;
    if (port !== this.current) {
      this.tile.set(this.maps.subarray(CELLS * port, CELLS * (port + 1)));
      this.texture.needsUpdate = true;
      this.current = port;
    }
    return true;
  }
}
