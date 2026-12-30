import { memo, useId } from 'react';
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

/** Raised edges face the chart light. Separate parts move when a tool is armed. */
export const ActionIcon = memo(function ActionIcon({ kind }: { kind: Tool | 'scenarios' }) {
  const id = useId(), steel = `url(#${id}-steel)`, brass = `url(#${id}-brass)`;
  return <svg className={`action-art art-${kind}`} viewBox="0 0 56 48" aria-hidden="true"
    fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.5">
    <defs>
      <linearGradient id={`${id}-steel`} x2=".28" y2="1">
        <stop stopColor="#d2e7f2" /><stop offset=".46" stopColor="#7e9cad" /><stop offset="1" stopColor="#274760" />
      </linearGradient>
      <linearGradient id={`${id}-brass`} x2=".35" y2="1">
        <stop stopColor="#fff0b7" /><stop offset=".55" stopColor="#f1b85c" /><stop offset="1" stopColor="#bb742a" />
      </linearGradient>
    </defs>
    {kind === 'passage' && <>
      <path fill={steel} d="M4 5h10l6 10v17l-6 11H4l6-12V16ZM52 5H42l-6 10v17l6 11h10l-6-12V16Z" />
      <path stroke="#203845" strokeWidth="2.2" d="m9 6 6 10v16L9 42M47 6l-6 10v16l6 10" />
      <path d="M27 4v10m-3-3 3 3 3-3m-1 33V34m-3 3 3-3 3 3" />
      <g className="moving">
        <path fill={brass} stroke="#ffe0a2" d="M4 19h48v10H4Z" />
        <path d="m13 20-5 8m16-8-5 8m16-8-5 8m16-8-5 8" stroke="#452913" strokeWidth="3.7" />
      </g>
    </>}
    {kind === 'port' && <>
      <path strokeWidth="1.7" d="m5 17 12-14 32 14M18 5l12 12M42 17v10" />
      <path fill={steel} d="M6 39 15 3h4l10 36h-6l-6-21-5 21Z" />
      <path fill="#496886" d="M4 18h6v6H4zM3 39h30v5H3z" />
      <path d="M4 15h48v4H4z" fill={brass} stroke="#ffdda5" />
      <path stroke="#80c4d2" d="M36 43q2-2 4 0t4 0 4 0 4 0" />
      <g className="moving"><path d="m35 28 7-5 7 5" /><path fill={brass} stroke="#ffe6aa" d="M33 28h19v10H33z" />
        <path d="M38 30v6m5-6v6m4-6v6" stroke="#6b3d19" strokeWidth="2" /></g>
    </>}
    {kind === 'blockade' && <>
      <g className="moving">
        <path d="M21 14V3m-5 5h11m7 10 14-6" strokeWidth="2" />
        <path fill={steel} d="M9 24v-6h5v-6h14l4 9h6v4Z" />
        <path stroke="#1b3746" strokeWidth="2.5" d="M18 16h2m4 0h2" />
        <path fill={steel} d="m4 22 17 2 31-4-10 13H13Z" />
        <path stroke="#243844" strokeWidth="2.3" d="m10 27 12 1 24-3" />
      </g>
      <path d="M7 39q6 8 14 0 7 8 14 0 7 8 14 0" />
      <path stroke="#ffe0a2" fill={brass} d="M3 37h8v4H3zm14 0h8v4h-8zm14 0h8v4h-8zm14 0h8v4h-8Z" />
    </>}
    {kind === 'lockdown' && <>
      <path fill={steel} d="M5 41V21l13-8v9l12-9v10l6-3 2-16h7l3 37Z" />
      <path fill="#314e62" stroke="none" d="M6 23l11-7v8L29 16v24H6Z" />
      <path strokeWidth="3.8" d="M11 29h1m7 0h1m-9 6h1m7 0h1" />
      <path stroke="#284151" strokeWidth="2" d="M39 10h5" />
      <path d="M33 31v-6a7 7 0 0 1 14 0v6" strokeWidth="3.5" stroke="#fff1d2" />
      <g className="moving"><rect x="28" y="28" width="24" height="16" rx="2" fill={brass} stroke="#ffdf93" />
        <path d="M40 34v5" strokeWidth="3" stroke="#502f17" /><circle cx="40" cy="34" r="2.5" fill="#502f17" stroke="none" /></g>
    </>}
    {kind === 'tariff' && <>
      <path fill={steel} d="M4 12 21 4l18 8v20l-18 9-17-9Z" />
      <path fill="#33576d" d="m21 20 18-8v20l-18 9Z" />
      <path d="m4 12 17 8M14 8l17 8v6" />
      <path stroke="#213b50" strokeWidth="2.6" d="m9 28 6 3" />
      <g className="moving"><circle cx="39" cy="31" r="14" fill={brass} stroke="#ffe6a9" />
        <g stroke="#4d2e18" strokeWidth="2.4">
          <path d="m34 37 10-12" /><circle cx="34" cy="27" r="2.2" /><circle cx="44" cy="35" r="2.2" />
        </g></g>
    </>}
    {kind === 'scenarios' && <>
      <path fill={steel} d="M4 11 19 5l17 6 16-6v32l-16 6-17-6-15 6Z" />
      <path fill="#385a6e" d="m19 5 17 6v32l-17-6Z" />
      <path strokeDasharray="3 4" strokeWidth="2.2" d="M10 31c9-22 16 6 31-10" />
      <g className="moving"><path fill={brass} stroke="#ffe1a0" d="M32 13a10 10 0 1 1 20 0q0 6-10 17-10-11-10-17Z" />
        <circle cx="42" cy="13" r="3.6" fill="#4a321d" stroke="#ffe1a0" /></g>
    </>}
  </svg>;
});
