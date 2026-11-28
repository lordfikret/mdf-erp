import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isArmoryDemoHost } from '@/lib/armory-demo';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== 'development' || !isArmoryDemoHost(new URL(request.url).hostname)) {
    return new Response(null, { status: 404 });
  }
  let rowCount = 0;
  try {
    const raw: unknown = JSON.parse(await readFile(join(process.cwd(), '.armory-preview.local.json'), 'utf8'));
    if (raw && typeof raw === 'object' && 'rowCount' in raw && typeof raw.rowCount === 'number' && Number.isSafeInteger(raw.rowCount) && raw.rowCount > 0 && raw.rowCount <= 2000) {
      rowCount = raw.rowCount;
    }
  } catch {
    // An optional local preview is not required to use the rest of the page.
  }
  return Response.json({ rowCount }, { headers: { 'Cache-Control': 'no-store' } });
}
