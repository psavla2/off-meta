// app/r/page.tsx — the link people share. Shows the card + a Play button, and gives
// Discord / X / iMessage a rich preview through the Open Graph image.
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { parseShareParams } from '@/components/ShareCard';

type SP = Promise<Record<string, string | string[] | undefined>>;

const toSearchParams = (sp: Record<string, string | string[] | undefined>) => {
  const q = new URLSearchParams();
  for (const k of ['d', 'r', 'lp', 'k', 'p', 's']) {
    const v = sp[k];
    if (typeof v === 'string' && v) q.set(k, v.slice(0, 16));
  }
  return q;
};

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const q = toSearchParams(sp);
  const parsed = parseShareParams(q);
  const img = `/api/share-card?${q.toString()}`;
  const title = `Off-Meta #${parsed.daily}: ${parsed.lp} LP`;
  const description = 'Seven League prompts a day. Popular answers score Iron. Can you go off-meta?';
  return {
    title, description,
    openGraph: { title, description, images: [{ url: img, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description, images: [img] },
  };
}

async function SharedCardContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const img = `/api/share-card?${toSearchParams(sp).toString()}`;
  return (
    <div style={{ width: '100%', maxWidth: 900, textAlign: 'center' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img} alt="Off-Meta result card" width={1200} height={630}
        style={{ width: '100%', height: 'auto', borderRadius: 16, boxShadow: '0 20px 60px rgba(0,0,0,.45)' }} />
      <Link href="/" style={{ display: 'inline-block', marginTop: 28, padding: '16px 34px', borderRadius: 10,
        background: 'linear-gradient(180deg,#e2c681,#b08f45)', color: '#1d1606', fontWeight: 700, letterSpacing: '.06em', textDecoration: 'none' }}>
        PLAY TODAY&apos;S OFF-META
      </Link>
    </div>
  );
}

export default function SharedResult({ searchParams }: { searchParams: SP }) {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <Suspense fallback={<div style={{ color: '#a09b8c' }}>Loading result card...</div>}>
        <SharedCardContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
