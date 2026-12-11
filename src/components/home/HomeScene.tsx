'use client';
import { useEffect, useState, type ReactNode, type CSSProperties } from 'react';
import s from './HomeScene.module.css';
import { loadSettings, shouldReduceMotion, subscribeSettings } from '@/lib/settings';

const v = (o: Record<string, string | number>) => o as CSSProperties;

/**
 * Full-screen navy background. Put page content inside.
 * - `backdrop`: e.g. <IslandStage wards={false}><RiftMap className={mapFill} /></IslandStage>
 *   makes the map itself the background, zoomed to fill the screen.
 * - `particles`: your animated constellation-dots layer; drawn above the map, below the content.
 *
 * In Low Power Mode (auto-enabled on mobile) or on narrow mobile viewports,
 * the heavy 3D RiftMap backdrop and particle canvas are never mounted so phones
 * avoid rasterizing ~450 SVG nodes + a 3D perspective layer.
 */
export default function HomeScene({ children, backdrop, particles, dim }: { children: ReactNode; backdrop?: ReactNode; particles?: ReactNode; dim?: boolean }) {
  // Start conservatively as true so mobile never briefly downloads/mounts the 3D map before hydration
  const [skipBackdrop, setSkipBackdrop] = useState(true);
  const [skipParticles, setSkipParticles] = useState(true);

  useEffect(() => {
    const sync = () => {
      const settings = loadSettings();
      const narrow = window.matchMedia('(max-width: 767px)').matches;
      setSkipBackdrop(settings.lowPower || narrow);
      setSkipParticles(shouldReduceMotion() || narrow);
    };
    sync();
    const mq = window.matchMedia('(max-width: 767px)');
    mq.addEventListener('change', sync);
    const unsub = subscribeSettings(sync);
    return () => {
      mq.removeEventListener('change', sync);
      unsub();
    };
  }, []);

  const showBackdrop = Boolean(backdrop) && !skipBackdrop;
  const showParticles = Boolean(particles) && !skipParticles;

  return (
    <div className={`${s.scene} ${showBackdrop ? s.hasBackdrop : ''} ${dim ? s.dim : ''}`}>
      <div className={s.bg} aria-hidden>
        <div className={s.base} />
        {showBackdrop && <div className={s.backdrop}>{backdrop}</div>}
        <div className={s.legible} />
        <div className={s.vignette} />
        <div className={s.bottomFade} />
        {showParticles && <div className={s.particles}>{particles}</div>}
      </div>
      <div className={s.content}>{children}</div>
    </div>
  );
}

/* ---------- Island stage: vision, wards and pings around the map ---------- */
const WARDS = [
  { x: 6, y: 34, d: 0 }, { x: 92, y: 18, d: 2.5 }, { x: 95, y: 74, d: 5 }, { x: 22, y: 92, d: 7.5 },
];
type PingType = 'missing' | 'danger' | 'omw';
const PING_GLYPH: Record<PingType, string> = { missing: '?', danger: '!', omw: '\u279C' };
type Ping = { id: number; x: number; y: number; type: PingType };

function usePings(enabled: boolean) {
  const [pings, setPings] = useState<Ping[]>([]);
  useEffect(() => {
    if (!enabled) return;
    if (shouldReduceMotion()) return;
    let id = 0;
    const types: PingType[] = ['missing', 'missing', 'danger', 'omw'];
    const add = () => {
      const p: Ping = { id: ++id, x: 22 + Math.random() * 58, y: 22 + Math.random() * 46, type: types[Math.floor(Math.random() * types.length)] };
      setPings((ps) => [...ps.slice(-3), p]);
      setTimeout(() => setPings((ps) => ps.filter((q) => q.id !== p.id)), 2200);
    };
    const first = setTimeout(add, 1400);
    const t = setInterval(add, 2600);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [enabled]);
  return pings;
}

/** Wrap the map: adds a vision glow, wards with breathing vision circles, live pings and a gentle float. */
export function IslandStage({ children, pings: showPings = true, wards = true }: { children: ReactNode; pings?: boolean; wards?: boolean }) {
  const pings = usePings(showPings);
  return (
    <div className={s.stage}>
      <div className={s.vision} aria-hidden />
      {wards && WARDS.map((w, i) => (
        <div key={i} className={s.ward} style={v({ left: `${w.x}%`, top: `${w.y}%`, '--d': `${w.d}s` })} aria-hidden>
          <span className={s.wardRadius} />
          <span className={s.wardDrop} />
          <svg viewBox="-10 -16 20 28" className={s.wardIcon}>
            <path d="M0,-14 L7,-4 L0,6 L-7,-4 Z" />
            <rect x="-1" y="5" width="2" height="7" rx="1" />
          </svg>
        </div>
      ))}
      <div className={s.float}>{children}</div>
      <div className={s.pings} aria-hidden>
        {pings.map((p) => (
          <div key={p.id} className={`${s.ping} ${s[p.type]}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}>
            <span className={s.pingRing} />
            <span className={s.pingRing2} />
            <span className={s.pingBadge}>{PING_GLYPH[p.type]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Pass to RiftMap's className when it is used as a full-screen backdrop. */
export const mapFill = s.mapFill;
