import { readFileSync } from 'node:fs';
import { assemble } from './data';
/** Test and script helper: reads the baked baseline from disk. */
export function loadWorld(dir = 'public/data') {
  const j = (n: string) => JSON.parse(readFileSync(`${dir}/${n}`, 'utf8'));
  const b = (n: string) => { const x = readFileSync(`${dir}/${n}`); return x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) as ArrayBuffer; };
  return assemble({ world: j('world.json'), network: j('network.json'), trade: b('trade.bin'), economy: b('economy.bin'), flows: b('flows.bin'), sea: b('seashare.bin') });
}
