// app/api/share-card/route.tsx
import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import ShareCard, { CARD, parseShareParams } from '@/components/ShareCard';

const loadFont = (name: string) => readFile(join(process.cwd(), 'assets/fonts', name));

// Cache font buffers once at module load to avoid per-request disk I/O
const fontsPromise = Promise.all([
  loadFont('inter-latin-400-normal.woff'),
  loadFont('inter-latin-600-normal.woff'),
  loadFont('inter-latin-800-normal.woff'),
  loadFont('cinzel-latin-700-normal.woff'),
]);

export async function GET(req: Request) {
  const props = parseShareParams(new URL(req.url).searchParams);
  const [i4, i6, i8, c7] = await fontsPromise;
  return new ImageResponse(<ShareCard {...props} />, {
    ...CARD,
    fonts: [
      { name: 'Inter', data: i4, weight: 400 }, { name: 'Inter', data: i6, weight: 600 },
      { name: 'Inter', data: i8, weight: 800 }, { name: 'Cinzel', data: c7, weight: 700 },
    ],
    headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
