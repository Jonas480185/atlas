import type { Tool } from '../globe/Globe';

const lines = {
  search: 'M16.5 16.5 21 21M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Z',
  layers: 'm2 8 10-5 10 5-10 5L2 8Zm0 4 10 5 10-5M2 16l10 5 10-5',
  view: 'M3 6h4l2-2h6l2 2h4v13H3V6Zm13 6.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  about: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM11 11h1v5m-1 0h2m-1-9v.5',
  close: 'M5 5l14 14m0-14L5 19',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  external: 'M6 18 18 6M7 6h11v11',
  back: 'M20 12H4m6-6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  skip: 'm3 6 7 6-7 6m8-12 7 6-7 6m10-12v12',
  reset: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
  history: 'M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l3 2',
  log: 'M4 3h16v18H4zM8 3v18m3-13h6m-6 4h6m-6 4h3',
  world: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
  chart: 'M3 4v16h18M6 15l4-5 4 2 7-8m-5 0h5v5',
  cross: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 1v6m0 10v6M1 12h6m10 0h6M12 12h.01',
  ship: 'm2 12 10-3 10 3-4 7H6l-4-7Zm4-1V6h12v5M10 6V3h4v3m-2 3v10M3 22h18',
  pin: 'm5 21 5-6m-4-4 8-7m0 0-1-1 8 7-1-1m0 0-6 9M4 10l11 10',
  book: 'm2 5 5-2 10 4 5-2v14l-5 2-10-4-5 2V5Zm5-2v14m10-10v14',
  sound: 'M3 9h4l5-4v14l-5-4H3V9Zm13 0q3 3 0 6m3-9q6 6 0 12',
};

export function Icon({ name }: { name: keyof typeof lines }) {
  return <svg className="symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" aria-hidden="true"><path d={lines[name]} /></svg>;
}

/** A compass rose drawn on two meridians. */
export function Compass() {
  return <svg className="compass" viewBox="0 0 52 52" fill="none" aria-hidden="true">
    <g stroke="currentColor">
      <circle cx="26" cy="26" r="20" strokeWidth="1.4" />
      <circle cx="26" cy="26" r="17" strokeDasharray=".85 2.118" strokeWidth="2" />
      <path d="M3 26h46M26 3v46m-9-23c0-9 4-17 9-17s9 8 9 17-4 17-9 17-9-8-9-17Z" opacity=".55" />
    </g>
    <g transform="rotate(32 26 26)" stroke="currentColor" strokeLinejoin="round">
      <path d="m26 0 6 20 15 6-15 6-6 20-6-20-15-6 15-6Z" fill="#08161e" />
      <path d="m26 0-6 20 6 6ZM5 26l15 6 6-6Zm21 26 6-20-6-6Zm21-26-15-6-6 6Z" fill="currentColor" />
    </g>
    <circle cx="26" cy="26" r="3.3" stroke="currentColor" strokeWidth="1.3" fill="#08161e" />
  </svg>;
}

/** Two-tone map symbols. Keep the moving parts separate for tool feedback. */
export function ActionIcon({ kind }: { kind: Tool | 'scenarios' }) {
  return <svg className={`action-art art-${kind}`} viewBox="0 0 56 48" aria-hidden="true"
    fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.65">
    {kind === 'passage' && <>
      <path className="steel" d="M5 5h8l6 10v18l-6 10H5l5-12V17ZM51 5h-8l-6 10v18l6 10h8l-5-12V17Z" />
      <path d="m8 6 6 10v16L8 42M48 6l-6 10v16l6 10M26 5v8m4-8v8m-4 22v8m4-8v8" />
      <g className="brass moving"><path d="M6 20h44v8H6z" /><path className="cut" d="m13 21-4 6m13-6-4 6m13-6-4 6m13-6-4 6m12-6-4 6" /></g>
    </>}
    {kind === 'port' && <>
      <path className="steel" d="M8 16h7V8h5v8h6v6h-5l7 16h-5l-6-12-5 12H7l6-16H8Z" />
      <path d="m5 15 11-11 30 11M20 9l8 6m13 4v8m6-8v8M4 38h28v5H4zm32 4q2-2 4 0t4 0 4 0 4 0" />
      <path className="brass" d="M4 15h47v4H4z" /><g className="moving"><path className="brass" d="M36 26h15v10H36z" /><path d="M40 28v6m4-6v6m4-6v6" className="cut" /></g>
    </>}
    {kind === 'blockade' && <>
      <g className="moving"><path className="steel" d="m5 24 14-4h33L42 34H14zM16 20V10h15l4 10zm5-10V5h4v5" />
      <path d="M20 14h3m4 0h2m5 3 13-6M6 25l15 2h25m-26 0 3 7" /></g>
      <path className="brass" d="M2 35h9v4H2zm14 1h9v4h-9zm15 0h9v4h-9zm14-1h9v4h-9Z" />
      <path d="M11 37q2 6 5 1m9 0q3 6 6 0m9 0q3 5 5-1" />
    </>}
    {kind === 'lockdown' && <>
      <path className="steel" d="M5 40V21l13-8v9l12-8v9l9-5 1-13h6l2 35H5Z" />
      <path d="M10 27h4v5h-4zm9 0h4v5h-4zM40 10h6" />
      <g className="moving"><path d="M34 30v-5a6 6 0 0 1 12 0v5" strokeWidth="3" /><path className="brass" d="M30 29h20v15H30Z" /><path className="cut" d="M40 35v4" strokeWidth="3" /></g>
    </>}
    {kind === 'tariff' && <>
      <path className="steel" d="m5 12 17-7 17 7v21l-17 8-17-8Z" />
      <path d="m6 13 16 7 16-7m-16 7v20m-10-30 17 7v6M12 29l4 2" />
      <g className="moving"><circle className="brass" cx="39" cy="31" r="13" />
        <path className="cut" d="m34 37 10-12M36 27a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm10 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z" /></g>
    </>}
    {kind === 'scenarios' && <>
      <path className="steel" d="m5 10 15-5 16 6 15-5v31l-15 5-16-6-15 5Z" />
      <path d="M20 6v29m16-24v30M10 32C21 9 26 37 41 16" strokeDasharray="3 4" />
      <g className="moving"><path className="brass" d="M34 15a8 8 0 1 1 16 0q0 5-8 14-8-9-8-14Z" />
        <circle className="cut" cx="42" cy="15" r="2" /></g>
    </>}
  </svg>;
}
