import { memo } from 'react';
import type { Tool } from '../globe/Globe';

const lines = {
  passage: 'M3 3h6v5l-3 4 3 4v5H3M21 3h-6v5l3 4-3 4v5h6M10 12h4',
  sectors: 'M3 4h18v16H3zM12 4v16m0-7h9',
  currency: 'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
  economy: 'M4 20v-6h3v6H4Zm7 0V9h3v11h-3Zm7 0V4h3v16h-3Z',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  expand: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  satellite: 'm8 6 3-3 10 10-3 3zM6 4l-3 3 4 4 3-3M16 14l-3 3 4 4 3-3M10 14l3-3M3 14c0 4 3 7 7 7m-4-7c0 2 2 4 4 4',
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

export function Compass() {
  return <svg className="compass" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.85" aria-hidden="true">
    <g transform="rotate(-32 18 18)">
      <circle cx="18" cy="18" r="14.6" />
      <ellipse cx="18" cy="18" rx="7.5" ry="14.6" />
      <path d="M5 11Q18 15 31 11M5 25Q18 21 31 25" />
      <path d="M.6 18h34.8" strokeWidth="2.8" />
      <circle cx="32.6" cy="18" r="3" fill="white" stroke="#0c141f" strokeWidth="1.35" />
    </g>
  </svg>;
}

const symbols = {
  passage: 'M3 3h6v5l-3 4 3 4v5H3M21 3h-6v5l3 4-3 4v5h6M10 12h4',
  port: 'M2 21h16M6 21V6l5-3v18M6 6h16l-11-3M19 6v7m-3 0h6v5h-6zM6 13l5-4m-5 9 5-4',
  blockade: 'M12 2l9 5v10l-9 5-9-5V7zM7 12h10',
  lockdown: 'M3 21V4h4l1 9 6-4v4l7-4v12zM7 17h1m4 0h1m4 0h1',
  tariff: 'M5 19 19 5M10 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM20 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  scenarios: 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h6v6h-6z',
};

export const ActionIcon = memo(function ActionIcon({ kind }: { kind: Tool | 'scenarios' }) {
  return <svg className="action-art" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" aria-hidden="true"><path d={symbols[kind]} /></svg>;
});
