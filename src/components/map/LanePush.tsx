'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import s from './LanePush.module.css';
import { shouldReduceMotion, subscribeSettings } from '@/lib/settings';

/* ---------- Public types ---------- */
export const RANKS = ['Iron', 'Silver', 'Gold', 'Diamond', 'Master', 'Challenger'] as const;
export type Rank = (typeof RANKS)[number];

export const RANK_COLORS: Record<Rank, string> = {
  Iron: '#8a8580', Silver: '#b9c4cf', Gold: '#e2b85c',
  Diamond: '#7d9bff', Master: '#c06ef0', Challenger: '#ffe39a',
};

/** rank = null means timeout / no valid answer ("minions took it"). */
export type LaneResult = { rank: Rank | null; lp: number };

type Props = {
  /** One entry per answered question, in order. Append to trigger the next push. */
  results: LaneResult[];
  /** Fires when the structure for results[index] has fallen. */
  onAnimationEnd?: (index: number) => void;
  /** Fires once the nexus explodes. */
  onVictory?: () => void;
  className?: string;
};

/* ---------- Layout (SVG user units, viewBox 1000 x 190) ---------- */
type Kind = 'turret' | 'inhibitor' | 'nexus';
export const STRUCTURES: { label: string; kind: Kind; x: number }[] = [
  { label: 'Outer Turret', kind: 'turret', x: 250 },
  { label: 'Inner Turret', kind: 'turret', x: 360 },
  { label: 'Inhibitor Turret', kind: 'turret', x: 470 },
  { label: 'Inhibitor', kind: 'inhibitor', x: 580 },
  { label: 'Nexus Turret', kind: 'turret', x: 700 },
  { label: 'Nexus Turret', kind: 'turret', x: 790 },
  { label: 'Nexus', kind: 'nexus', x: 900 },
];
const G = 140;          // ground line
const START_X = 90;
const STAND_OFF = 62;   // where the champion stops in front of a target
const TOP: Record<Kind, number> = { turret: G - 64, inhibitor: G - 48, nexus: G - 92 };

type Phase = 'move' | 'attack' | 'impact' | 'crumble';
const ORDER: Phase[] = ['move', 'attack', 'impact', 'crumble'];
const TIMING: Record<Phase, number> = { move: 420, attack: 300, impact: 380, crumble: 420 };

/**
 * Hit strength on a 0-9 scale (-1 = timeout), spread evenly across however many ranks exist.
 * With 6 ranks: Iron 0, Silver 2, Gold 4, Diamond 5, Master 7, Challenger 9.
 * Effects key off this: Master+ shakes the screen, Challenger gets the beam.
 */
export const rankPower = (r: Rank | null) => (r ? Math.round((RANKS.indexOf(r) * 9) / (RANKS.length - 1)) : -1);
const tierOf = rankPower;
const colorOf = (r: Rank | null) => (r ? RANK_COLORS[r] : '#7f8aa3');
const v = (o: Record<string, string | number>) => o as CSSProperties;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(shouldReduceMotion());
    sync();
    m.addEventListener('change', sync);
    const unsub = subscribeSettings(sync);
    return () => {
      m.removeEventListener('change', sync);
      unsub();
    };
  }, []);
  return reduced;
}

/* ---------- Component ---------- */
export default function LanePush({ results, onAnimationEnd, onVictory, className }: Props) {
  const [settled, setSettled] = useState(0);
  const [anim, setAnim] = useState<{ index: number; phase: Phase } | null>(null);
  const [victory, setVictory] = useState(false);
  const reduced = useReducedMotion();
  const cb = useRef({ onAnimationEnd, onVictory });
  cb.current = { onAnimationEnd, onVictory };

  // Parent reset (results shrank)
  useEffect(() => {
    if (results.length < settled + (anim ? 1 : 0)) {
      setAnim(null); setSettled(Math.min(results.length, STRUCTURES.length)); setVictory(false);
    }
  }, [results.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Start the next push when a new result arrives
  useEffect(() => {
    if (!anim && settled < results.length && settled < STRUCTURES.length) {
      setAnim({ index: settled, phase: 'move' });
    }
  }, [results.length, settled, anim]);

  const finish = (index: number) => {
    setAnim(null);
    setSettled(index + 1);
    cb.current.onAnimationEnd?.(index);
    if (index === STRUCTURES.length - 1) { setVictory(true); cb.current.onVictory?.(); }
  };

  // Phase clock
  useEffect(() => {
    if (!anim) return;
    const i = ORDER.indexOf(anim.phase);
    const t = setTimeout(() => {
      if (i < ORDER.length - 1) setAnim({ index: anim.index, phase: ORDER[i + 1] });
      else finish(anim.index);
    }, reduced ? 0 : TIMING[anim.phase]);
    return () => clearTimeout(t);
  }, [anim, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = () => { if (anim) finish(anim.index); };

  const current = anim ? results[anim.index] : null;
  const tier = current ? tierOf(current.rank) : -1;
  const color = current ? colorOf(current.rank) : '#fff';
  const targetIdx = anim ? anim.index : settled - 1;
  const tokenX = targetIdx >= 0 ? STRUCTURES[targetIdx].x - STAND_OFF : START_X;
  const isHit = anim && (anim.phase === 'impact' || anim.phase === 'crumble');
  const shake = !reduced && isHit && anim!.phase === 'impact' && tier >= 7;
  const totalLp = results.slice(0, settled).reduce((a, r) => a + r.lp, 0);
  const next = settled < STRUCTURES.length && !anim ? STRUCTURES[settled] : null;

  // Debris for the structure currently falling
  const debris = useMemo(() => {
    if (!anim) return [];
    const n = tier < 0 ? 6 : 8 + tier * 2;
    return Array.from({ length: n }, () => {
      const dx = (Math.random() - 0.5) * (70 + tier * 12);
      const dy = -20 - Math.random() * (40 + tier * 6);
      return { dx, dy, dx2: dx * 1.5, dy2: 30 + Math.random() * 20, rot: (Math.random() - 0.5) * 540, size: 3 + Math.random() * 4 };
    });
  }, [anim?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`${s.root} ${className ?? ''}`} onClick={skip} role="img"
      aria-label={`Lane push: ${settled} of ${STRUCTURES.length} structures destroyed`}>
      <svg viewBox="0 0 1000 190" className={`${s.svg} ${victory ? s.dimmed : ''}`}>
        <defs>
          <linearGradient id="lp-fill" x1="0" x2="1">
            <stop offset="0" stopColor="#8a6a2c" /><stop offset="1" stopColor="#f0cf7f" />
          </linearGradient>
          <linearGradient id="lp-beam" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ffe39a" stopOpacity="0" />
            <stop offset=".7" stopColor="#fff6d8" stopOpacity=".9" />
            <stop offset="1" stopColor="#ffffff" />
          </linearGradient>
          <radialGradient id="lp-glow"><stop offset="0" stopColor="#f0cf7f" stopOpacity=".55" /><stop offset="1" stopColor="#f0cf7f" stopOpacity="0" /></radialGradient>
          <radialGradient id="lp-enemy"><stop offset="0" stopColor="#ff5f72" stopOpacity=".35" /><stop offset="1" stopColor="#ff5f72" stopOpacity="0" /></radialGradient>
        </defs>

        <g className={shake ? s.shake : undefined} style={v({ '--amp': `${tier >= 9 ? 6 : 3}px` })}>
          {/* Lane */}
          <rect x="40" y={G + 6} width="920" height="4" rx="2" className={s.laneBase} />
          <rect x="40" y={G + 6} height="4" rx="2" fill="url(#lp-fill)" className={s.laneFill}
            style={{ width: Math.max(0, tokenX - 40) }} />

          {/* Ally nexus */}
          <g transform="translate(44 0)">
            <circle cy={G - 22} r="26" fill="url(#lp-glow)" />
            <path d={`M0,${G - 46} L11,${G - 26} L0,${G - 6} L-11,${G - 26} Z`} className={s.ally} />
          </g>

          {/* Structures */}
          {STRUCTURES.map((st, i) => {
            const destroyed = i < settled;
            const animating = anim?.index === i;
            const crumbling = animating && anim!.phase === 'crumble';
            const hit = animating && (anim!.phase === 'impact' || crumbling);
            const isTarget = animating || (!anim && i === settled);
            return (
              <g key={i} transform={`translate(${st.x} 0)`}>
                {destroyed ? <Rubble kind={st.kind} /> : (
                  <>
                    {!crumbling && <circle cy={TOP[st.kind] + 30} r={st.kind === 'nexus' ? 48 : 32} fill="url(#lp-enemy)" opacity={isTarget ? 1 : .45} />}
                    <g className={`${s.structure} ${hit && !crumbling ? s.hitShake : ''} ${crumbling ? s.crumble : ''}`}>
                      <Structure kind={st.kind} dim={!isTarget} />
                    </g>
                    {!crumbling && (
                      <g opacity={isTarget ? 1 : .35}>
                        <rect x="-18" y={TOP[st.kind] - 14} width="36" height="4" rx="2" className={s.hpBg} />
                        <rect x="-18" y={TOP[st.kind] - 14} height="4" rx="2" className={s.hpFill}
                          style={{ width: hit ? 0 : 36 }} />
                      </g>
                    )}
                  </>
                )}

                {/* Impact FX */}
                {hit && (
                  <>
                    {tier === 9 && <rect x="-12" y="-20" width="24" height={G + 20} fill="url(#lp-beam)" className={s.beam} />}
                    <circle cy={TOP[st.kind] + 30} r={16 + Math.max(0, tier) * 2} className={s.flash} style={{ fill: color }} />
                    <g className={s.dmg} style={v({ '--c': color })}>
                      <text y={TOP[st.kind] - 56} className={s.rankLabel}>
                        {current?.rank ? current.rank.toUpperCase() : 'MINIONS TOOK IT'}
                      </text>
                      <text y={TOP[st.kind] - 24} className={s.dmgNum} style={{ fontSize: 18 + Math.max(0, tier) * 2.2 }}>
                        +{current?.lp ?? 0}
                      </text>
                    </g>
                  </>
                )}
                {crumbling && debris.map((d, k) => (
                  <rect key={k} x={-d.size / 2} y={TOP[st.kind] + 30} width={d.size} height={d.size}
                    className={s.debris}
                    style={v({ '--dx': `${d.dx}px`, '--dy': `${d.dy}px`, '--dx2': `${d.dx2}px`, '--dy2': `${d.dy2}px`, '--rot': `${d.rot}deg`, fill: k % 3 === 0 ? color : '#5b6788' })} />
                ))}
              </g>
            );
          })}

          {/* Attack: bolts, or minions on a timeout */}
          {anim?.phase === 'attack' && current && (
            current.rank
              ? Array.from({ length: tier < 3 ? 1 : tier < 7 ? 2 : 3 }, (_, k) => (
                <circle key={k} cx={tokenX + 10} cy={G - 30} r={3 + tier * 0.4} className={s.bolt}
                  style={v({ '--dist': `${STAND_OFF - 14}px`, animationDelay: `${k * 70}ms`, fill: color })} />
              ))
              : [0, 1, 2].map((k) => (
                <rect key={k} x={tokenX - 30 - k * 12} y={G - 8} width="7" height="7" rx="1.5" className={s.minion}
                  style={v({ '--dist': `${STAND_OFF + 16 + k * 12}px`, animationDelay: `${k * 60}ms` })} />
              ))
          )}

          {/* Champion token */}
          <g className={s.token} style={{ transform: `translate(${tokenX}px, ${G - 22}px)`, transitionDuration: reduced ? '0ms' : `${TIMING.move}ms` }}>
            <g className={`${s.tokenInner} ${anim?.phase === 'attack' && current?.rank ? s.lunge : ''}`}>
              <circle r="20" fill="url(#lp-glow)" />
              <circle r="11" className={s.tokenBody} />
              <path d="M0,-6 L5,0 L0,6 L-5,0 Z" className={s.tokenGem} />
            </g>
          </g>

          {/* Victory explosion */}
          {victory && !reduced && (
            <g transform={`translate(${STRUCTURES[6].x} ${G - 46})`}>
              {[0, 1, 2].map((k) => <circle key={k} r="10" className={s.ring} style={{ animationDelay: `${k * 140}ms` }} />)}
            </g>
          )}
        </g>
      </svg>

      <div className={s.caption}>
        {next ? <>Next: <b>{next.label}</b></> : anim ? <span className={s.skipHint}>Tap to skip</span> : null}
      </div>

      {victory && (
        <div className={s.victory}>
          <div className={s.flashScreen} />
          <div className={s.victoryText}>NEXUS DESTROYED</div>
          <div className={s.victoryLp}>{totalLp} <span>LP</span></div>
          <div className={s.dots}>
            {results.slice(0, 7).map((r, k) => (
              <span key={k} title={r.rank ?? 'Timeout'} style={{ background: colorOf(r.rank), opacity: r.rank ? 1 : .35 }} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Pieces ---------- */
function Structure({ kind, dim }: { kind: Kind; dim: boolean }) {
  const o = dim ? 0.55 : 1;
  if (kind === 'turret') return (
    <g opacity={o}>
      <path d={`M-17,${G} L-11,${G - 11} L11,${G - 11} L17,${G} Z`} className={s.stone} />
      <rect x="-7" y={G - 44} width="14" height="33" rx="1" className={s.stone} />
      <rect x="-11" y={G - 48} width="22" height="5" rx="1" className={s.stone} />
      <path d={`M0,${G - 64} L9,${G - 54} L0,${G - 46} L-9,${G - 54} Z`} className={s.crystal} />
    </g>
  );
  if (kind === 'inhibitor') return (
    <g opacity={o}>
      <ellipse cy={G - 2} rx="22" ry="5" className={s.stone} />
      <circle cy={G - 26} r="20" className={s.ringStone} />
      <circle cy={G - 26} r="9" className={s.crystal} />
    </g>
  );
  return (
    <g opacity={o}>
      <ellipse cy={G - 2} rx="36" ry="7" className={s.stone} />
      <path d={`M-26,${G - 6} L-18,${G - 22} L18,${G - 22} L26,${G - 6} Z`} className={s.stone} />
      <path d={`M0,${G - 92} L22,${G - 56} L0,${G - 24} L-22,${G - 56} Z`} className={s.crystal} />
      <ellipse cy={G - 56} rx="34" ry="8" className={s.nexusRing} />
    </g>
  );
}

function Rubble({ kind }: { kind: Kind }) {
  const w = kind === 'nexus' ? 30 : 16;
  return (
    <g className={s.rubble}>
      <path d={`M${-w},${G} L${-w * 0.5},${G - 7} L${-w * 0.1},${G - 3} L${w * 0.3},${G - 9} L${w},${G} Z`} />
      <rect x={w * 0.4} y={G - 5} width="5" height="5" transform={`rotate(20 ${w * 0.4} ${G - 5})`} />
    </g>
  );
}
