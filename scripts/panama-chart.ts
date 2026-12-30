/** The two daily series use the same scale. Both start from a normal level of 1. */
export function panamaChart(days: { rate: number; work: number }[]) {
  const x = (day: number) => 66 + day * 462 / (days.length - 1);
  const y = (ratio: number) => (200 - (ratio - 1) * 880).toFixed(2);
  const percent = (ratio: number) => '+' + ((ratio - 1) * 100).toFixed(1).replace('.', ',') + ' %';
  const last = days[days.length - 1];
  function series(key: 'rate' | 'work', label: string, color: string) {
    const points = days.map((d, i) => `${x(i).toFixed(1)},${y(d[key])}`).join(' ');
    return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="${key === 'rate' ? 3 : 1.8}" stroke-linejoin="round"/>
    <g transform="translate(528 ${y(last[key])})" fill="${color}">
      <path d="M0 0h13" stroke="${color}"/>
      <circle r="4.5"/>
      <text x="19" y="-3">${label}</text>
      <text x="19" y="23" font-size="24" font-weight="bold">${percent(last[key])}</text>
    </g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 244" role="img" aria-labelledby="title description" xml:lang="de">
  <title id="title">Containerverkehr im Panama-Szenario von Atlas</title>
  <desc id="description">Veränderung zum Normalbetrieb. Der weltweite Kapazitätsbedarf steigt sofort auf ${percent(last.work)}. Die Frachtrate erreicht nach 30 Tagen ${percent(last.rate)}.</desc>
  <rect width="660" height="244" fill="#071820"/>
  <g font-family="Arial, Helvetica, sans-serif" font-size="20" fill="#b9cfd9">
    ${[20, 15, 10, 5, 0].map(tick => `<g transform="translate(0 ${y(1 + tick / 100)})">
      <path d="M66 0H528" stroke="${tick ? '#304753' : '#65818e'}"/>
      <text x="56" y="7" text-anchor="end">${tick} %</text>
    </g>`).join('\n    ')}
    ${[0, 10, 20, 30].map(day => `<text x="${x(day)}" y="230" text-anchor="middle">Tag ${day}</text>`).join('\n    ')}
    ${series('work', 'Bedarf', '#c2d6df')}
    ${series('rate', 'Frachtrate', '#f8bd63')}
  </g>
</svg>
`;
}
