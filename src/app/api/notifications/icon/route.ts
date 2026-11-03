import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const size = new URL(request.url).searchParams.get('size');
  // Literal paths keep these assets in Next.js server output tracing.
  const data = size === '512'
    ? await readFile(join(process.cwd(), 'public', 'erp-icon-512.png'))
    : size === '180'
      ? await readFile(join(process.cwd(), 'public', 'erp-icon-180.png'))
      : await readFile(join(process.cwd(), 'public', 'erp-icon-192.png'));
  return new Response(new Uint8Array(data), { headers: {
    'Content-Type': 'image/png',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  } });
}
