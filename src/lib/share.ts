// lib/share.ts — build and copy/share Wordle-style emoji text results.
import type { CardRank } from '@/components/ShareCard';

export const RANK_EMOJI: Record<CardRank, string> = {
  Iron: '\uD83D\uDFEB',       // 🟫
  Silver: '\u2B1C',           // ⬜
  Gold: '\uD83D\uDFE8',       // 🟨
  Diamond: '\uD83D\uDFE6',    // 🟦
  Master: '\uD83D\uDFEA',     // 🟪
  Challenger: '\uD83D\uDFE7', // 🟧
};

export const TIMEOUT_EMOJI = '\u2B1B'; // ⬛

export type ShareInput = {
  mode?: 'daily' | 'unlimited';
  daily: number;
  results: (CardRank | null)[]; // 7 entries, null = timeout
  lp: number;
  finalRank: CardRank | null;   // null = Unranked
  percentile?: number | null;
  streak?: number | null;
};

/**
 * Build Wordle-style shareable text, e.g.:
 *   Off-Meta #1
 *   🟪⬜🟨🟦🟫🟧⬛
 *   385/700 LP · Diamond
 *   https://offmeta-lol.vercel.app
 */
export function buildShareText(input: ShareInput): string {
  const header =
    input.mode === 'unlimited'
      ? 'Off-Meta Unlimited'
      : `Off-Meta #${input.daily}`;
  const tiles = input.results
    .map((r) => (r ? RANK_EMOJI[r] : TIMEOUT_EMOJI))
    .join('');
  const rank = input.finalRank ?? 'Unranked';
  const summary = `${input.lp}/700 LP \u00B7 ${rank}`;
  return `${header}\n${tiles}\n${summary}\nhttps://offmeta-lol.vercel.app`;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

/** Build the OG/PNG Share Card image URL for preview or download */
export function buildShareImageUrl(
  input: ShareInput,
  origin = typeof window !== 'undefined' ? window.location.origin : ''
): string {
  const q = new URLSearchParams({
    d: String(input.daily),
    r: input.results.map((r) => (r ? r[0] : 'x')).join(''),
    lp: String(input.lp),
    k: input.finalRank ? input.finalRank[0] : 'x',
  });
  if (input.percentile) q.set('p', String(Math.round(input.percentile)));
  if (input.streak && input.streak > 1) q.set('s', String(input.streak));
  return `${origin}/api/share-card?${q}`;
}

/** "Save image" button: downloads the PNG card. */
export async function downloadCard(input: ShareInput): Promise<void> {
  const imageUrl = buildShareImageUrl(input);
  const blob = await (await fetch(imageUrl)).blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `off-meta-${input.daily}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Share Wordle-style emoji text: native text share on mobile, clipboard copy on desktop. */
export async function shareResult(input: ShareInput): Promise<'shared' | 'copied' | 'failed'> {
  const text = buildShareText(input);
  const isMobile =
    typeof navigator !== 'undefined' &&
    /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

  try {
    if (isMobile && typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ text });
      return 'shared';
    }
    const copied = await copyToClipboard(text);
    return copied ? 'copied' : 'failed';
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
    const copied = await copyToClipboard(text);
    return copied ? 'copied' : 'failed';
  }
}
