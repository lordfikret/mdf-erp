import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isArmoryDemoHost } from '@/lib/armory-demo';
import { pushActor, pushDatabase, PushError } from '@/lib/push-server';

export const dynamic = 'force-dynamic';
const reply = (body: unknown, status = 200) => Response.json(body, {status, headers: {'Cache-Control': 'private, no-store', Vary: 'Authorization'}});
export async function GET(request: Request) {
  if (process.env.NODE_ENV !== 'development' || process.env.FIREBASE_AUTH_EMULATOR_HOST || !isArmoryDemoHost(new URL(request.url).hostname)) return reply(null, 404);
  if (!request.headers.get('authorization')?.startsWith('Bearer ')) return reply(null, 401);
  const dir = join(homedir(), 'Library', 'Application Support', 'MedefERP', 'local-catalog');
  try {
    const actor = await pushActor(request);
    // Local ACL is independent of client-writable ERP profiles. Never authorize by submitted email or role.
    const acl: unknown = JSON.parse(await readFile(join(dir, 'readers.json'), 'utf8'));
    if (!Array.isArray(acl) || !acl.includes(actor.uid)) return reply(null, 403);
    const profile = actor.data;
    const admin = profile.role === 'Admin';
    const role = !admin && typeof profile.role === 'string' && profile.role ? (await pushDatabase().collection('roles').doc(profile.role).get()).data() : undefined;
    const permissions = {...role?.permissions, ...profile.customPermissions};
    if (!admin && permissions.view_armory !== true) return reply(null, 403);
    const sensitive = admin || permissions.view_armory_sensitive === true;
    const raw: unknown = JSON.parse(await readFile(join(dir, 'catalog-v2.json'), 'utf8'));
    if (!Array.isArray(raw)) return reply(null, 503);
    return reply({rows: raw.map(({number, brand, model, type, caliber, barrelLength, serial, case: box, sling, maintenanceKit}) => {
      if (!Number.isSafeInteger(number) || ![brand,model,type].every(x => typeof x === 'string')) throw Error();
      return {number, brand, model, type, caliber, barrelLength, case:box, sling, maintenanceKit, ...(sensitive ? {serial} : {})};
    })});
  } catch (e) { return reply(null, e instanceof PushError ? e.status : 503); }
}
