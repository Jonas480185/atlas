/** The chart zooms into the first 40 days after the intervention. All 120 are in the CSV. */
export function arrivalChart(rows: { day: number; sent: number; cleared: number }[]) {
  const view = rows.filter(r => r.day >= 5 && r.day <= 45);
  const x = (day: number) => 70 + (day - 5) * 18;
  const y = (index: number) => 111 + (100 - index) * 19;
  const points = (key: 'sent' | 'cleared') =>
    view.map(r => `${x(r.day)},${y(r[key] * 100).toFixed(2)}`).join(' ');
  const point = view.find(r => r.day === 27)!;
  const sent = (100 * point.sent).toFixed(2).replace('.', ',');
  const cleared = (100 * point.cleared).toFixed(2).replace('.', ',');
  const tick = (value: number) => `<path d="M70 ${y(value)}H790" stroke="#304753"/>
    <text x="54" y="${y(value) + 7}" text-anchor="end">${value}</text>`;
  const label = (day: number) => `<text x="${x(day)}" y="378" text-anchor="middle">${day}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 414" role="img" aria-labelledby="title description" xml:lang="de">
  <title id="title">Weltweiter Warenhandel bei einer 90-tägigen Sperre des Suezkanals</title>
  <desc id="description">Modelltag 27. Versand bei ${sent}, abgefertigte Importe bei ${cleared}. Normalwert 100.</desc>
  <rect width="840" height="414" fill="#071820"/>
  <g font-family="Arial, Helvetica, sans-serif" font-size="21" fill="#b9cfd9">
    <text x="34" y="44" font-size="26" font-weight="bold" fill="#f3f8fa">Weltweiter Warenhandel</text>
    <text x="804" y="44" text-anchor="end">Index 100 = normal</text>
    ${[100, 95, 90].map(tick).join('\n    ')}
    <path d="M${x(27)} 80V345" stroke="#6b8491" stroke-dasharray="4 5" stroke-width="2"/>
    <g fill="none" stroke-width="4" stroke-linejoin="round">
      <polyline stroke="#f8bd63" points="${points('cleared')}"/>
      <polyline stroke="#80e3ea" stroke-dasharray="10 5" points="${points('sent')}"/>
    </g>
    <circle cx="${x(27)}" cy="${y(point.sent * 100).toFixed(2)}" r="7" fill="#80e3ea"/>
    <circle cx="${x(27)}" cy="${y(point.cleared * 100).toFixed(2)}" r="7" fill="#f8bd63"/>
    <text x="${x(27)}" y="345" text-anchor="middle" fill="#fff">Tag 27</text>
    <text x="${x(27) + 16}" y="91" fill="#80e3ea" font-weight="bold">Versand ${sent}</text>
    <text x="${x(27) + 43}" y="306" fill="#f8bd63" font-weight="bold">Wareneingang ${cleared}</text>
    ${[5, 15, 25, 35, 45].map(label).join('\n    ')}
    <text x="70" y="405" font-size="17">Modelltage · Suez ab Tag 5 für 90 Tage gesperrt</text>
  </g>
</svg>
`;
}
