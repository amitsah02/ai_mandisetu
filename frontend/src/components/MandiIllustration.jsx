// Original illustration for the homepage hero: graded sacks and crates in a mandi
// shed, a platform scale, and a truck being loaded for dispatch. Decorative only.
const sackRows = [
  { y: 318, xs: [72, 122, 172, 222] },
  { y: 264, xs: [97, 147, 197] },
  { y: 210, xs: [122, 172] }
];

function Sack({ x, y }) {
  return <g>
    <rect x={x} y={y} width="48" height="58" rx="15" fill="#c8a468" stroke="#9f7d45" strokeWidth="2" />
    <path d={`M${x + 8} ${y + 14} h32`} stroke="#9f7d45" strokeWidth="2" strokeDasharray="3 3" />
    <path d={`M${x + 18} ${y + 2} q6 -8 12 0`} fill="none" stroke="#9f7d45" strokeWidth="2" />
  </g>;
}

function Crate({ x, y, fill }) {
  return <g>
    {[0, 13, 26].map(dx => <circle key={dx} cx={x + 11 + dx} cy={y - 4} r="8" fill={fill} />)}
    {[6, 19].map(dx => <circle key={dx} cx={x + 11 + dx} cy={y - 12} r="7" fill={fill} opacity=".85" />)}
    <rect x={x} y={y} width="48" height="34" rx="3" fill="#a9733f" />
    <path d={`M${x} ${y + 11} h48 M${x} ${y + 22} h48`} stroke="#8a5a2e" strokeWidth="2" />
  </g>;
}

export default function MandiIllustration() {
  return <svg className="home-mandi-art" viewBox="0 0 560 480" role="presentation" aria-hidden="true" focusable="false">
    {/* yard floor */}
    <rect x="0" y="376" width="560" height="104" fill="#d9cba3" />
    <path d="M0 376 H560" stroke="#b9a674" strokeWidth="3" />
    <path d="M330 430 C 380 418, 410 420, 455 410" fill="none" stroke="#a8946a" strokeWidth="2" strokeDasharray="6 7" />

    {/* auction shed */}
    <rect x="58" y="172" width="10" height="206" fill="#2c4a3a" />
    <rect x="322" y="172" width="10" height="206" fill="#2c4a3a" />
    <polygon points="30,176 360,176 330,116 60,116" fill="#1f4c39" />
    {[80, 110, 140, 170, 200, 230, 260, 290, 320].map(x =>
      <path key={x} d={`M${x} 118 L${x - 8} 174`} stroke="#2d6249" strokeWidth="3" />)}
    <rect x="30" y="174" width="330" height="8" fill="#173a2b" />
    <rect x="136" y="186" width="118" height="22" rx="3" fill="#f6ead0" stroke="#c99a3b" />
    <text x="195" y="201" textAnchor="middle" fontSize="10.5" fontWeight="700" letterSpacing="2" fill="#5b4310" fontFamily="system-ui, sans-serif">MANDI YARD</text>

    {/* graded sacks */}
    {sackRows.map(row => row.xs.map(x => <Sack key={`${x}-${row.y}`} x={x} y={row.y} />))}
    <rect x="232" y="336" width="26" height="18" rx="2" fill="#fbf8ef" stroke="#7d6232" />
    <text x="245" y="349" textAnchor="middle" fontSize="10" fontWeight="700" fill="#2c4a3a" fontFamily="system-ui, sans-serif">A</text>

    {/* produce crates */}
    <Crate x={272} y={342} fill="#c55a3f" />
    <Crate x={272} y={296} fill="#b98b52" />

    {/* platform scale */}
    <rect x="344" y="366" width="64" height="10" rx="2" fill="#4a5a52" />
    <rect x="372" y="318" width="8" height="48" fill="#5d6d65" />
    <rect x="356" y="300" width="40" height="22" rx="3" fill="#24352d" />
    <text x="376" y="315" textAnchor="middle" fontSize="10" fontWeight="700" fill="#cfe6b8" fontFamily="ui-monospace, monospace">kg</text>
    <rect x="352" y="340" width="40" height="26" rx="10" fill="#c8a468" stroke="#9f7d45" strokeWidth="2" />

    {/* truck being loaded */}
    <rect x="418" y="286" width="104" height="80" rx="3" fill="#2d6a4e" />
    <path d="M418 306 h104 M418 326 h104 M418 346 h104" stroke="#25583f" strokeWidth="2" />
    <rect x="428" y="266" width="38" height="24" rx="9" fill="#c8a468" stroke="#9f7d45" strokeWidth="2" />
    <rect x="470" y="268" width="38" height="22" rx="9" fill="#d3b47c" stroke="#9f7d45" strokeWidth="2" />
    <path d="M522 310 h22 l14 22 v34 h-36 z" fill="#1f4c39" />
    <path d="M528 316 h14 l9 15 h-23 z" fill="#cfe1d4" />
    <rect x="414" y="364" width="146" height="8" fill="#173a2b" />
    {[446, 534].map(cx => <g key={cx}>
      <circle cx={cx} cy="376" r="15" fill="#22302a" />
      <circle cx={cx} cy="376" r="6" fill="#a9b3ad" />
    </g>)}
  </svg>;
}
