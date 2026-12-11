'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import s from './RiftMap.module.css';
import { shouldReduceMotion, subscribeSettings } from '@/lib/settings';
import { RANK_COLORS, rankPower, type LaneResult } from './LanePush';

/* ---------- Public API ---------- */
type Lane = 'top' | 'mid' | 'bot';
const LANES: Lane[] = ['top', 'mid', 'bot'];

type Props = {
  className?: string;
  /**
   * Game mode. Pass one entry per answered question (same shape as LanePush).
   * The token pushes one structure per entry, hitting harder for rarer ranks.
   * Leave undefined for the looping home-page preview.
   */
  results?: LaneResult[];
  /** Game mode: fires when the structure for results[index] has fallen. */
  onAnimationEnd?: (index: number) => void;
  /** Game mode: fires when the nexus falls. */
  onVictory?: () => void;
  /** Set false to hide the HTML overlays (banner, victory text). Defaults to true. */
  overlays?: boolean;
};

/* ---------- Geometry (viewBox 600 x 600) ---------- */
type P = { x: number; y: number };
const ALLY: P = { x: 92, y: 508 };
const ENEMY: P = { x: 508, y: 92 };
const LANE_PTS: Record<Lane, P[]> = {
  top: [ALLY, { x: 92, y: 120 }, { x: 120, y: 92 }, ENEMY],
  mid: [ALLY, ENEMY],
  bot: [ALLY, { x: 480, y: 508 }, { x: 508, y: 480 }, ENEMY],
};
const LANE_T = [0.56, 0.66, 0.755, 0.82]; // outer, inner, inhib turret, inhibitor (enemy side)
const NEXUS_T = [0.885, 0.925];          // nexus turrets (placed on mid)

const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y);
const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const laneLen = (l: Lane) => LANE_PTS[l].slice(1).reduce((acc, p, i) => acc + dist(LANE_PTS[l][i], p), 0);
function pointAt(l: Lane, t: number): P {
  const pts = LANE_PTS[l];
  let d = Math.max(0, Math.min(1, t)) * laneLen(l);
  for (let i = 1; i < pts.length; i++) {
    const seg = dist(pts[i - 1], pts[i]);
    if (d <= seg) return lerp(pts[i - 1], pts[i], d / seg);
    d -= seg;
  }
  return pts[pts.length - 1];
}
const rnd = (i: number) => { const n = Math.sin(i * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
/** Irregular rounded-square island outline. */
const ISLAND = (() => {
  const pts: P[] = [];
  const N = 64;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a), sn = Math.sin(a);
    const k = 1 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(sn), 5), 1 / 5); // superellipse
    const r = 272 * k + (rnd(i) - .5) * 14;
    pts.push({ x: 300 + c * r, y: 300 + sn * r });
  }
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') + ' Z';
})();
const RIVER = 'M34,96 C120,150 150,190 205,215 C260,240 270,300 300,300 C330,300 340,360 395,385 C450,410 480,450 566,504';
const PITS: [number, number][] = [[205, 213], [395, 387]];
const JUNGLE = [
  'M140,170 C150,140 205,132 232,160 C220,176 190,178 176,196 C168,214 146,206 140,170 Z',
  'M150,262 C176,250 214,258 224,282 C206,292 180,286 164,300 C148,296 140,276 150,262 Z',
  'M150,362 C164,334 214,334 236,360 C222,376 196,372 184,392 C166,404 144,388 150,362 Z',
  'M256,452 C278,436 318,440 334,462 C318,478 284,474 262,476 C250,470 248,460 256,452 Z',
  'M266,124 C284,112 322,116 344,138 C330,150 298,146 278,152 C264,148 260,134 266,124 Z',
  'M364,206 C386,192 436,198 450,228 C434,240 410,232 392,248 C372,250 358,226 364,206 Z',
  'M376,316 C392,304 432,310 446,336 C428,346 402,340 386,350 C372,344 368,326 376,316 Z',
  'M364,420 C384,404 432,410 452,438 C440,458 402,458 380,452 C366,444 360,432 364,420 Z',
];
const TREES: [number, number, number][] = [];
JUNGLE.forEach((_, j) => {
  const c = [[186, 172], [188, 278], [190, 368], [294, 458], [304, 132], [406, 222], [410, 330], [406, 432]][j];
  for (let i = 0; i < 9; i++) TREES.push([c[0] + (rnd(j * 20 + i) - .5) * 70, c[1] + (rnd(j * 20 + i + 7) - .5) * 30, 5 + rnd(j * 20 + i + 3) * 4]);
});
for (let i = 0; i < 70; i++) { // forest ring around the edge
  const a = (i / 70) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
  const k = 1 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(sn), 5), 1 / 5);
  const r = 252 * k;
  const x = 300 + c * r, y = 300 + sn * r;
  if (Math.hypot(x - ALLY.x, y - ALLY.y) < 130 || Math.hypot(x - ENEMY.x, y - ENEMY.y) < 130) continue;
  TREES.push([x, y, 7 + rnd(i + 500) * 5]);
}
const CAMPS: [number, number][] = [[160, 230], [236, 330], [300, 400], [440, 370], [364, 270], [300, 200]];
const pathD = (pts: P[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');

type Kind = 'turret' | 'inhibitor' | 'nexus';
type Struct = { p: P; kind: Kind; enemy: boolean; lane?: Lane };

function buildStructures(): Struct[] {
  const out: Struct[] = [];
  for (const l of LANES) {
    LANE_T.forEach((t, i) => {
      const kind: Kind = i === 3 ? 'inhibitor' : 'turret';
      out.push({ p: pointAt(l, t), kind, enemy: true, lane: l });
      out.push({ p: pointAt(l, 1 - t), kind, enemy: false, lane: l });
    });
  }
  NEXUS_T.forEach((t) => {
    out.push({ p: pointAt('mid', t), kind: 'turret', enemy: true });
    out.push({ p: pointAt('mid', 1 - t), kind: 'turret', enemy: false });
  });
  out.push({ p: ENEMY, kind: 'nexus', enemy: true });
  out.push({ p: ALLY, kind: 'nexus', enemy: false });
  return out;
}

/* ---------- Timeline ---------- */
type Seg =
  | { type: 'lane'; t0: number; t1: number; dur: number }
  | { type: 'line'; a: P; b: P; dur: number }
  | { type: 'hold'; at: P; dur: number; hit: number }
  | { type: 'fade'; at: P; dur: number };
const SPEED = 150; // px/s
const HOLD = 520;

function buildTimeline(l: Lane) {
  const segs: Seg[] = [];
  const L = laneLen(l);
  let t = 0.05;
  const targets: P[] = [];
  LANE_T.forEach((tt, i) => {
    const stop = tt - 0.032;
    segs.push({ type: 'lane', t0: t, t1: stop, dur: ((stop - t) * L / SPEED) * 1000 });
    segs.push({ type: 'hold', at: pointAt(l, stop), dur: HOLD, hit: i });
    targets.push(pointAt(l, tt));
    t = stop;
  });
  let cur = pointAt(l, t);
  const baseTargets = [...NEXUS_T.map((tt) => pointAt('mid', tt)), ENEMY];
  baseTargets.forEach((tp, j) => {
    const d = dist(cur, tp);
    const stop = lerp(cur, tp, Math.max(0, (d - (j === 2 ? 30 : 22)) / d));
    segs.push({ type: 'line', a: cur, b: stop, dur: (dist(cur, stop) / SPEED) * 1000 });
    segs.push({ type: 'hold', at: stop, dur: j === 2 ? 1300 : HOLD, hit: 4 + j });
    targets.push(tp);
    cur = stop;
  });
  segs.push({ type: 'fade', at: cur, dur: 900 });
  const total = segs.reduce((a, g) => a + g.dur, 0);
  return { segs, total, targets };
}

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setR(shouldReduceMotion());
    sync();
    m.addEventListener('change', sync);
    const unsub = subscribeSettings(sync);
    return () => {
      m.removeEventListener('change', sync);
      unsub();
    };
  }, []);
  return r;
}

/* ---------- Component ---------- */
export default function RiftMap({ className, results, onAnimationEnd, onVictory, overlays = true }: Props) {
  const lane: Lane = 'mid';
  const controlled = results !== undefined;
  const structures = useMemo(buildStructures, []);
  const { segs, total, targets } = useMemo(() => buildTimeline(lane), [lane]);
  const reduced = useReducedMotion();
  const tokenRef = useRef<SVGGElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const [down, setDown] = useState(0);   // enemy structures destroyed this loop (0..7)
  const [loop, setLoop] = useState(0);
  const [fading, setFading] = useState(false);

  // Which structure index in `structures` each timeline target refers to
  const targetIdx = useMemo(() => targets.map((tp) =>
    structures.findIndex((st) => st.enemy && Math.abs(st.p.x - tp.x) < .5 && Math.abs(st.p.y - tp.y) < .5)), [targets, structures]);

  useEffect(() => {
    const place = (p: P, o = 1) => {
      if (tokenRef.current) {
        tokenRef.current.setAttribute('transform', `translate(${p.x} ${p.y})`);
        tokenRef.current.style.opacity = String(o);
      }
    };
    const trail = (t: number) => trailRef.current?.style.setProperty('stroke-dashoffset', String(1 - t));
    if (controlled) return;
    if (reduced) { place(pointAt(lane, 0.05)); trail(0); setDown(0); return; }

    const start = performance.now();
    let raf = 0, lastDraw = 0, lastDown = -1, lastLoop = -1, lastFade = false, laneT = 0.05;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      if (now - lastDraw < 32) return; // ~30fps cap halves GPU/CPU cost for ambient preview
      lastDraw = now;
      const elapsed = now - start;
      const n = Math.floor(elapsed / total);
      let e = elapsed % total, d = 0, fade = false;
      for (const g of segs) {
        if (e > g.dur) {
          if (g.type === 'hold') d = g.hit + 1;
          if (g.type === 'lane') laneT = g.t1;
          e -= g.dur; continue;
        }
        const k = g.dur ? e / g.dur : 1;
        if (g.type === 'lane') { laneT = g.t0 + (g.t1 - g.t0) * k; place(pointAt(lane, laneT)); }
        else if (g.type === 'line') place(lerp(g.a, g.b, k));
        else if (g.type === 'hold') { d = g.hit + 1; place(g.at); }
        else { fade = true; place(g.at, 1 - k); }
        break;
      }
      if (n !== lastLoop) { lastLoop = n; laneT = 0.05; setLoop(n); }
      trail(laneT);
      if (d !== lastDown) { lastDown = d; setDown(d); }
      if (fade !== lastFade) { lastFade = fade; setFading(fade); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lane, segs, total, reduced, controlled]);

  /* ----- Game mode: one push per result ----- */
  const [hit, setHit] = useState<{ i: number; rank: LaneResult['rank']; lp: number; n: number } | null>(null);
  const [victory, setVictory] = useState(false);
  const [tickN, setTickN] = useState(0);
  const g = useRef({ settled: 0, busy: false, raf: 0, timer: 0 as unknown as ReturnType<typeof setTimeout>, finish: null as null | (() => void) });
  const cbs = useRef({ onAnimationEnd, onVictory }); cbs.current = { onAnimationEnd, onVictory };
  const groups = useMemo(() => {
    const out: { moves: Seg[]; at: P; laneEnd: number | null }[] = [];
    let cur: Seg[] = [];
    for (const sg of segs) {
      if (sg.type === 'hold') {
        const lastLane = [...cur].reverse().find((m) => m.type === 'lane') as Extract<Seg, { type: 'lane' }> | undefined;
        out.push({ moves: cur, at: sg.at, laneEnd: lastLane ? lastLane.t1 : null }); cur = [];
      } else if (sg.type !== 'fade') cur.push(sg);
    }
    return out;
  }, [segs]);

  useEffect(() => {
    if (!controlled) return;
    const G = g.current;
    const tokenTo = (p: P) => tokenRef.current?.setAttribute('transform', `translate(${p.x} ${p.y})`);
    const trailTo = (t: number) => trailRef.current?.style.setProperty('stroke-dashoffset', String(1 - t));
    if (tokenRef.current) tokenRef.current.style.opacity = '1';
    // Reset when the parent clears results
    if (results!.length < G.settled || (results!.length === 0 && G.settled === 0 && !G.busy)) {
      cancelAnimationFrame(G.raf); clearTimeout(G.timer);
      G.settled = 0; G.busy = false; setDown(0); setHit(null); setVictory(false);
      tokenTo(pointAt(lane, 0.05)); trailTo(0.05);
      if (results!.length === 0) return;
    }
    if (G.busy || G.settled >= results!.length || G.settled >= 7) return;
    const i = G.settled, r = results![i];
    const grp = groups[i];
    const tier = rankPower(r.rank);
    const sum = grp.moves.reduce((a, m) => a + m.dur, 0);
    const scale = reduced ? 0 : Math.min(1, 700 / Math.max(sum, 1));
    G.busy = true;
    let laneT = i === 0 ? 0.05 : (groups.slice(0, i).reverse().find((x) => x.laneEnd !== null)?.laneEnd ?? 0.05);

    const land = () => {
      cancelAnimationFrame(G.raf);
      tokenTo(grp.at); if (grp.laneEnd !== null) trailTo(grp.laneEnd);
      setDown(i + 1); setHit({ i, rank: r.rank, lp: r.lp, n: Date.now() });
      const done = () => {
        G.busy = false; G.settled = i + 1; G.finish = null;
        cbs.current.onAnimationEnd?.(i);
        if (i === 6) { setVictory(true); cbs.current.onVictory?.(); }
        setTickN((n) => n + 1);
      };
      G.finish = () => { clearTimeout(G.timer); done(); };
      G.timer = setTimeout(done, reduced ? 0 : (i === 6 ? 1300 : 750 + Math.max(0, tier) * 15));
    };
    G.finish = land;
    const start = performance.now();
    const step = (now: number) => {
      let e = (now - start) / (scale || 1e-9);
      for (const m of grp.moves) {
        if (e > m.dur) { e -= m.dur; if (m.type === 'lane') laneT = m.t1; continue; }
        const k = m.dur ? e / m.dur : 1;
        if (m.type === 'lane') { laneT = m.t0 + (m.t1 - m.t0) * k; tokenTo(pointAt(lane, laneT)); trailTo(laneT); }
        else if (m.type === 'line') tokenTo(lerp(m.a, m.b, k));
        G.raf = requestAnimationFrame(step); return;
      }
      land();
    };
    if (scale === 0) land(); else G.raf = requestAnimationFrame(step);
  }, [controlled, results?.length, tickN, groups, lane, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { cancelAnimationFrame(g.current.raf); clearTimeout(g.current.timer); }, []);
  const skip = () => { if (controlled) g.current.finish?.(); };
  const hitTier = hit ? rankPower(hit.rank) : -1;
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hit || hitTier < 7 || reduced) return;
    const a = hitTier >= 9 ? 7 : 4;
    stageRef.current?.animate([
      { transform: 'translate(0,0)' }, { transform: `translate(${a}px,${-a}px)` }, { transform: `translate(${-a}px,${a}px)` },
      { transform: `translate(${a * .5}px,0)` }, { transform: 'translate(0,0)' },
    ], { duration: 320, easing: 'linear' });
  }, [hit?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const hitColor = hit?.rank ? RANK_COLORS[hit.rank] : '#9aa6c4';

  const downSet = new Set(targetIdx.slice(0, down));
  const lastHit = down > 0 ? targetIdx[down - 1] : -1;

  return (
    <div className={`${s.root} ${className ?? ''}`} aria-label="Map: pushing down mid lane" role="img" onClick={skip}>
      <div className={s.stage} ref={stageRef}>
        <div className={s.plane}>
          <svg viewBox="0 0 600 600" className={s.svg}>
            <defs>
              <radialGradient id="rm-ground" cx="50%" cy="50%" r="60%">
                <stop offset="0" stopColor="#1d2a45" /><stop offset="1" stopColor="#0f1729" />
              </radialGradient>
              <clipPath id="rm-island"><path d={ISLAND} /></clipPath>
              <radialGradient id="rm-vig" cx="50%" cy="50%" r="55%"><stop offset=".6" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".45" /></radialGradient>
              <radialGradient id="rm-grass-shade" cx="45%" cy="45%" r="65%"><stop offset="0" stopColor="#35582e" stopOpacity=".35" /><stop offset="1" stopColor="#172816" stopOpacity=".5" /></radialGradient>
              <radialGradient id="rm-mist"><stop offset="0" stopColor="#e6eef8" stopOpacity=".14" /><stop offset="1" stopColor="#e6eef8" stopOpacity="0" /></radialGradient>
              <radialGradient id="rm-cloud"><stop offset="0" stopColor="#dfe8f5" stopOpacity=".18" /><stop offset="1" stopColor="#dfe8f5" stopOpacity="0" /></radialGradient>
              <radialGradient id="rm-ally"><stop offset="0" stopColor="#f0cf7f" stopOpacity=".5" /><stop offset="1" stopColor="#f0cf7f" stopOpacity="0" /></radialGradient>
              <radialGradient id="rm-enemy"><stop offset="0" stopColor="#ff5f72" stopOpacity=".45" /><stop offset="1" stopColor="#ff5f72" stopOpacity="0" /></radialGradient>
            </defs>

            {/* Floating island: cliff underside, then grass top */}
            <path d={ISLAND} transform="translate(0 26)" className={s.cliff} />
            <path d={ISLAND} transform="translate(0 13)" className={s.cliffMid} />
            <path d={ISLAND} className={s.grass} />
            <g clipPath="url(#rm-island)">
            <path d={ISLAND} fill="url(#rm-grass-shade)" />

            {/* Base plazas */}
            <circle cx={ALLY.x - 10} cy={ALLY.y + 10} r="120" className={s.plazaAlly} />
            <circle cx={ENEMY.x + 10} cy={ENEMY.y - 10} r="120" className={s.plazaEnemy} />

            {/* Dirt lanes */}
            {LANES.map((l) => <path key={l} d={pathD(LANE_PTS[l])} className={s.dirt} />)}
            {LANES.map((l) => <path key={l + 'e'} d={pathD(LANE_PTS[l])} className={s.dirtEdge} />)}

            {/* River with pits */}
            <path d={RIVER} className={s.riverBank} />
            <path d={RIVER} className={s.water} />
            <path d={RIVER} className={s.shimmer} />
            {PITS.map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                <ellipse rx="30" ry="24" className={s.pitRim} />
                <ellipse rx="21" ry="16" className={s.pit} />
              </g>
            ))}

            {/* Jungle: tree walls with clearings */}
            <g className={s.jungle}>{JUNGLE.map((d, i) => <path key={i} d={d} />)}</g>
            <g className={s.trees}>
              {TREES.map(([x, y, r], i) => (
                <g key={i}><circle cx={x} cy={y + 1.5} r={r} className={s.treeShade} /><circle cx={x} cy={y} r={r} /><circle cx={x - r * .3} cy={y - r * .3} r={r * .45} className={s.treeLight} /></g>
              ))}
            </g>
            {CAMPS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" className={s.camp} />)}
            <path d={ISLAND} fill="url(#rm-vig)" />
            </g>

            {/* Lane highlight + trail */}
            <path d={pathD(LANE_PTS[lane])} className={s.laneActive} />
            <path ref={trailRef} d={pathD(LANE_PTS[lane])} pathLength={1} className={s.trail} />

            {/* Base glows */}
            <circle cx={ALLY.x} cy={ALLY.y} r="62" fill="url(#rm-ally)" />
            <circle cx={ENEMY.x} cy={ENEMY.y} r="62" fill="url(#rm-enemy)" className={down >= 7 && !fading ? s.nexusFlare : undefined} />

            {/* Structures */}
            {structures.map((st, i) => {
              const isDown = downSet.has(i);
              return (
                <g key={i} transform={`translate(${st.p.x} ${st.p.y})`}
                  className={`${s.struct} ${st.kind === 'nexus' ? s.big : ''} ${st.enemy ? s.enemy : s.ally} ${isDown && !fading ? s.down : ''} ${st.enemy && st.lane && st.lane !== lane ? s.idle : ''}`}>
                  <Icon kind={st.kind} />
                </g>
              );
            })}

            {/* Hit burst (bigger for rarer answers in game mode) */}
            {lastHit >= 0 && !fading && (() => {
              const st = structures[lastHit];
              const big = st.kind === 'nexus';
              const tt = controlled ? Math.max(0, hitTier) : 2;
              const n = big ? 16 : 5 + tt;
              const r = (big ? 46 : 16) + tt * 3;
              const col = controlled ? hitColor : '#ffe39a';
              return (
                <g key={`${loop}-${down}-${hit?.n ?? 0}`} transform={`translate(${st.p.x} ${st.p.y})`}>
                  <circle r={(big ? 16 : 7) + tt * 1.2} className={`${s.burst} ${big ? s.burstBig : ''}`} style={{ fill: col }} />
                  {controlled && tt >= 9 && <circle r="10" className={s.shock} />}
                  {Array.from({ length: n }, (_, k) => {
                    const a = (k / n) * Math.PI * 2 + k;
                    return <rect key={k} x="-1.5" y="-1.5" width="3" height="3" className={s.chip}
                      style={{ '--dx': `${Math.cos(a) * r}px`, '--dy': `${Math.sin(a) * r}px`, fill: k % 2 ? col : undefined } as CSSProperties} />;
                  })}
                </g>
              );
            })()}

            {/* Mist drifting over the jungle (radial gradients instead of SVG feGaussianBlur) */}
            <g className={s.fog}>
              <ellipse cx="190" cy="210" rx="85" ry="40" fill="url(#rm-mist)" className={s.fogA} />
              <ellipse cx="410" cy="400" rx="95" ry="42" fill="url(#rm-mist)" className={s.fogB} />
            </g>
            <g className={s.clouds}>
              <ellipse cx="40" cy="300" rx="75" ry="135" fill="url(#rm-cloud)" className={s.fogA} />
              <ellipse cx="300" cy="590" rx="175" ry="52" fill="url(#rm-cloud)" className={s.fogB} />
              <ellipse cx="575" cy="330" rx="70" ry="125" fill="url(#rm-cloud)" className={s.fogB} />
              <ellipse cx="260" cy="12" rx="165" ry="46" fill="url(#rm-cloud)" className={s.fogA} />
            </g>

            {/* Champion token */}
            <g ref={tokenRef} transform={`translate(${ALLY.x} ${ALLY.y})`} className={s.token}>
              <circle r="30" className={s.tokenGlow} />
              <circle r="14" className={s.tokenPulse} />
              <circle r="12" className={s.tokenBody} />
              <path d="M0,-6.5 L5.2,0 L0,6.5 L-5.2,0 Z" className={s.tokenGem} />
            </g>
          </svg>
        </div>
      </div>
      {overlays && controlled && hit && (
        <div key={hit.n} className={s.banner} style={{ '--c': hitColor } as CSSProperties}>
          <span>{hit.rank ? hit.rank.toUpperCase() : 'MINIONS TOOK IT'}</span>
          <b style={{ fontSize: 22 + Math.max(0, hitTier) * 2 }}>+{hit.lp} LP</b>
        </div>
      )}
      {overlays && controlled && victory && <div className={s.victory}>NEXUS DESTROYED</div>}
    </div>
  );
}

function Icon({ kind }: { kind: Kind }) {
  if (kind === 'nexus') return (
    <g>
      <circle r="17" className={s.pad} />
      <path d="M0,-15 L10,0 L0,15 L-10,0 Z" className={s.crystal} />
      <circle r="21" className={s.ring} />
    </g>
  );
  if (kind === 'inhibitor') return (
    <g>
      <circle r="8" className={s.pad} />
      <circle r="5.5" className={s.ringThick} />
      <circle r="2.6" className={s.crystal} />
    </g>
  );
  return (
    <g>
      <circle r="6.5" className={s.pad} />
      <path d="M0,-5.5 L4,0 L0,5.5 L-4,0 Z" className={s.crystal} />
    </g>
  );
}
