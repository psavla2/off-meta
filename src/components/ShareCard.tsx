/**
 * Off-Meta share card (1200 x 630). Server-renderable with next/og (Satori):
 * only inline styles and display:flex, no CSS modules, no client code.
 *
 * URL format used by the share link and the image route:
 *   ?d=707&r=ISDDSSS&lp=165&k=S&p=64&s=3
 *   d = daily number, r = one letter per answer (I S G D M C, x = timeout),
 *   lp = total LP, k = final rank letter as shown on the results screen (x = Unranked;
 *   optional, computed from LP if missing), p = percentile (optional), s = streak days (optional)
 */

export const CARD = { width: 1200, height: 630 };

export type CardRank = 'Iron' | 'Silver' | 'Gold' | 'Diamond' | 'Master' | 'Challenger';
const COLORS: Record<CardRank, [string, string]> = { // [light, dark] for gradients
  Iron: ['#a29d97', '#6b6661'], Silver: ['#e3e9ef', '#94a1ae'], Gold: ['#f2d184', '#b8892f'],
  Diamond: ['#a9bcff', '#5873e0'], Master: ['#d99af7', '#9a45cc'], Challenger: ['#fff0bf', '#e0b04a'],
};
const LETTER: Record<string, CardRank> = { I: 'Iron', S: 'Silver', G: 'Gold', D: 'Diamond', M: 'Master', C: 'Challenger' };
const TIMEOUT = ['#3a4256', '#272d3d'];

export type ShareCardProps = {
  daily: number;
  results: (CardRank | null)[]; // 7 entries, null = timeout
  lp: number;
  maxLp?: number;
  finalRank: CardRank | null;   // null = Unranked
  percentile?: number | null;
  streak?: number | null;
};

/** Final rank from total LP (average LP per answer vs the per-rank LP values). */
export function rankFromLp(lp: number, answered = 7): CardRank | null {
  if (lp <= 0) return null;
  const avg = lp / answered;
  const steps: [number, CardRank][] = [[87, 'Challenger'], [62, 'Master'], [37, 'Diamond'], [20, 'Gold'], [10, 'Silver'], [0, 'Iron']];
  return steps.find(([min]) => avg >= min)![1];
}

export const encodeResults = (rs: (CardRank | null)[]) => rs.map((r) => (r ? r[0] : 'x')).join('');

/** Parse URL search params into card props (safe defaults, clamped values). */
export function parseShareParams(q: URLSearchParams): ShareCardProps {
  const results = (q.get('r') ?? '').toUpperCase().slice(0, 7).padEnd(7, 'X').split('').map((c) => LETTER[c] ?? null);
  const lp = Math.max(0, Math.min(700, Number(q.get('lp')) || 0));
  const p = q.get('p'); const s = q.get('s'); const k = (q.get('k') ?? '').toUpperCase();
  return {
    daily: Math.max(0, Number(q.get('d')) || 0),
    results, lp, finalRank: k === 'X' ? null : (LETTER[k] ?? rankFromLp(lp)),
    percentile: p !== null && p !== '' ? Math.max(0, Math.min(99, Number(p))) : null,
    streak: s ? Math.max(0, Number(s)) : null,
  };
}

/* ---------- The card ---------- */
export default function ShareCard({ daily, results, lp, maxLp = 700, finalRank, percentile, streak }: ShareCardProps) {
  const rankColor = finalRank ? COLORS[finalRank] : ['#8d97b3', '#5f6884'];
  const rankName = finalRank ? finalRank.toUpperCase() : 'UNRANKED';
  return (
    <div style={{
      width: CARD.width, height: CARD.height, display: 'flex', position: 'relative', overflow: 'hidden',
      backgroundColor: '#151e32',
      backgroundImage: 'radial-gradient(circle at 78% 45%, #22304f 0%, #151e32 45%, #0f1626 100%)',
      fontFamily: 'Inter', color: '#e9dfc6',
    }}>
      <Board results={results} />
      {/* left fade so text stays readable */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: 760, height: 630, display: 'flex',
        backgroundImage: 'linear-gradient(90deg, rgba(21,30,50,1) 0%, rgba(21,30,50,.95) 70%, rgba(21,30,50,0) 100%)' }} />

      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', padding: '54px 64px 48px', width: 720, height: 630, boxSizing: 'border-box' }}>
        {/* header */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
          <div style={{ fontFamily: 'Cinzel', fontWeight: 700, fontSize: 40, letterSpacing: 2, color: '#e2b85c' }}>OFF-META</div>
          <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: 5, color: '#8d97b3' }}>{`DAILY #${daily}`}</div>
        </div>

        {/* rank + LP */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 34, marginTop: 40 }}>
          <div style={{ position: 'relative', display: 'flex', width: 190, height: 214, alignItems: 'center', justifyContent: 'center' }}>
            <svg width="190" height="214" viewBox="-95 -107 190 214" style={{ position: 'absolute', left: 0, top: 0 }}>
              <defs>
                <radialGradient id="g"><stop offset="0" stopColor={rankColor[0]} stopOpacity=".45" /><stop offset="1" stopColor={rankColor[0]} stopOpacity="0" /></radialGradient>
              </defs>
              <circle r="105" fill="url(#g)" />
              <polygon points="0,-100 86,-50 86,50 0,100 -86,50 -86,-50" fill="#1b2540" stroke={rankColor[0]} strokeWidth="4" />
              <polygon points="0,-82 71,-41 71,41 0,82 -71,41 -71,-41" fill="none" stroke={rankColor[1]} strokeWidth="2" />
            </svg>
            <div style={{ position: 'absolute', left: 0, top: 0, width: 190, height: 214, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: 'Cinzel', fontWeight: 700, fontSize: rankName.length > 7 ? 19 : 32, color: rankColor[0], letterSpacing: 1 }}>{rankName}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'baseline' }}>
              <div style={{ fontSize: 108, fontWeight: 800, color: '#fff4dc', lineHeight: 1 }}>{String(lp)}</div>
              <div style={{ fontSize: 28, fontWeight: 600, color: '#8d97b3', marginLeft: 12, whiteSpace: 'nowrap', flexShrink: 0 }}>{`/ ${maxLp} LP`}</div>
            </div>
            {percentile != null && percentile > 0 && (
              <div style={{ fontSize: 26, color: '#c3c9db', marginTop: 14 }}>{`Better than ${percentile}% of players`}</div>
            )}
            {streak != null && streak > 1 && (
              <div style={{ fontSize: 22, color: '#e2b85c', marginTop: 8 }}>{`${streak}-day streak`}</div>
            )}
          </div>
        </div>

        {/* 7 tiles */}
        <div style={{ display: 'flex', gap: 12, marginTop: 44 }}>
          {results.map((r, i) => {
            const c = r ? COLORS[r] : TIMEOUT;
            return (
              <div key={i} style={{
                width: 72, height: 72, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
                backgroundImage: `linear-gradient(180deg, ${c[0]}, ${c[1]})`,
                boxShadow: r ? 'inset 0 2px 0 rgba(255,255,255,.45)' : 'none',
                fontSize: 28, fontWeight: 800, color: r ? 'rgba(15,20,35,.75)' : '#5f6884',
              }}>{r ? r[0] : '\u2013'}</div>
            );
          })}
        </div>

        {/* footer */}
        <div style={{ display: 'flex', flexGrow: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ fontSize: 22, fontWeight: 600, color: '#e2b85c' }}>offmeta-lol.vercel.app</div>
          <div style={{ fontSize: 22, color: '#6f7893' }}>Can you go off-meta?</div>
        </div>
      </div>
    </div>
  );
}

/* Right side: a mini board. Mid-lane structures are tinted by each answer's rank. */
function Board({ results }: { results: (CardRank | null)[] }) {
  const T = [0.36, 0.47, 0.57, 0.67, 0.77, 0.87, 1];
  const at = (t: number) => ({ x: -170 + 340 * t, y: 170 - 340 * t });
  const trailEnd = at(1);
  return (
    <svg width="640" height="630" viewBox="0 0 640 630" style={{ position: 'absolute', right: -40, top: 0 }}>
      <defs>
        <linearGradient id="grass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2c4526" /><stop offset="1" stopColor="#1a2b18" /></linearGradient>
        <radialGradient id="burst"><stop offset="0" stopColor="#ffe39a" stopOpacity=".9" /><stop offset=".4" stopColor="#ffb85a" stopOpacity=".35" /><stop offset="1" stopColor="#ffb85a" stopOpacity="0" /></radialGradient>
        <filter id="blur"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <g transform="translate(330 330) scale(1 0.62) rotate(-35)">
        <rect x="-210" y="-196" width="420" height="420" rx="40" fill="#0b1020" opacity=".7" />
        <rect x="-205" y="-205" width="410" height="410" rx="36" fill="url(#grass)" stroke="#3c5236" strokeWidth="3" />
        {/* river */}
        <path d="M-205,-150 C-80,-60 -40,40 40,60 C120,80 150,140 205,165" fill="none" stroke="#2a5f74" strokeWidth="34" strokeLinecap="round" opacity=".9" />
        {/* jungle */}
        {[[-95, -60], [-60, 95], [80, -110], [105, 50], [10, -15]].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="26" fill="#1f3a1e" />
            <circle cx={x - 14} cy={y - 6} r="12" fill="#2f5a2b" />
            <circle cx={x + 12} cy={y + 4} r="13" fill="#2f5a2b" />
            <circle cx={x} cy={y - 14} r="10" fill="#3b6b33" />
          </g>
        ))}
        {/* lanes */}
        <path d="M-170,170 L-170,-150 Q-170,-170 -150,-170 L170,-170" fill="none" stroke="#6b5d40" strokeWidth="16" opacity=".75" />
        <path d="M-170,170 L150,170 Q170,170 170,150 L170,-170" fill="none" stroke="#6b5d40" strokeWidth="16" opacity=".75" />
        <path d="M-170,170 L170,-170" fill="none" stroke="#6b5d40" strokeWidth="18" opacity=".8" />
        {/* gold trail */}
        <path d={`M-170,170 L${trailEnd.x},${trailEnd.y}`} fill="none" stroke="#f0cf7f" strokeWidth="12" opacity=".5" filter="url(#blur)" />
        <path d={`M-170,170 L${trailEnd.x},${trailEnd.y}`} fill="none" stroke="#f6dc98" strokeWidth="5" />
        {/* ally nexus */}
        <circle cx="-170" cy="170" r="22" fill="#1b2540" stroke="#f0cf7f" strokeWidth="4" />
        <rect x="-180" y="160" width="20" height="20" fill="#f0cf7f" transform="rotate(45 -170 170)" />
        {/* enemy structures, tinted by result */}
        {T.map((t, i) => {
          const p = at(t); const r = results[i]; const c = r ? COLORS[r] : TIMEOUT;
          const big = i === 6;
          return (
            <g key={i}>
              {big && <circle cx={p.x} cy={p.y} r="70" fill="url(#burst)" />}
              <circle cx={p.x} cy={p.y} r={big ? 24 : 13} fill={c[1]} stroke={c[0]} strokeWidth={big ? 5 : 4} />
              <circle cx={p.x} cy={p.y} r={big ? 9 : 5} fill={c[0]} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
