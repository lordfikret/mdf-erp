import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { isArmoryDemoHost } from '@/lib/armory-demo';
import { pushActor, pushDatabase, PushError } from '@/lib/push-server';
import { CatalogError, sanitizeCheckoutState, sanitizeHistoryList, updateCatalog, type CatalogRow } from '@/lib/armory-catalog';

const jpeg = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;
const maxBody = 360_000;

async function normalizeInput(input: unknown) {
  if (!input || typeof input !== 'object' || !('image' in input) || input.image === null) return input;
  const value = typeof input.image === 'string' ? jpeg.exec(input.image) : null;
  if (!value) throw new CatalogError('Geçerli bir fotoğraf seçin.');
  try {
    const photo = await sharp(Buffer.from(value[1], 'base64'), {limitInputPixels: 1_000_000})
      .resize(640, 640, {fit:'inside',withoutEnlargement:true}).jpeg({quality:72}).toBuffer();
    return {...input, image:'data:image/jpeg;base64,'+photo.toString('base64')};
  } catch {throw new CatalogError('Fotoğraf okunamadı. Başka bir görsel seçin.');}
}

export const dynamic = 'force-dynamic';
const reply = (body: unknown, status = 200) => Response.json(body, {status, headers: {'Cache-Control': 'private, no-store', Vary: 'Authorization'}});
let writes = Promise.resolve();
async function handle(request: Request, mutate: boolean) {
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
    const path = join(dir, 'catalog-editable.json');
    const load = async (): Promise<CatalogRow[]> => {
      const raw: unknown = JSON.parse(await readFile(path, 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return readFile(join(dir, 'catalog-v2.json'), 'utf8');
      }));
      if (!Array.isArray(raw)) throw new Error();
      return raw;
    };
    let rows: CatalogRow[];
    if (mutate) {
      if (request.headers.get('content-type') !== 'application/json') return reply(null, 415);
      if (Number(request.headers.get('content-length')) > maxBody) return reply(null, 413);
      const reader=request.body?.getReader(), chunks:Uint8Array[]=[];
      if (!reader) return reply(null, 400);
      let length=0;
      try {while(true) {
        const {done,value}=await reader.read();
        if(done) break;
        length+=value.byteLength;
        if(length>maxBody) {await reader.cancel(); return reply(null,413);}
        chunks.push(value);
      }} finally {reader.releaseLock();}
      let input: unknown;
      try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new CatalogError('Geçersiz kayıt bilgisi.'); }
      input = await normalizeInput(input);
      const commit = writes.then(async () => {
        const next = updateCatalog(await load(), input);
        const temp = path + '.' + randomUUID();
        try {
          await writeFile(temp, JSON.stringify(next), { mode: 0o600, flag: 'wx' });
          await rename(temp, path);
        } finally { await unlink(temp).catch(() => {}); }
        return next;
      });
      writes = commit.then(() => {}, () => {});
      rows = await commit;
    } else rows = await load();
    return reply({rows: rows.map(({number, brand, model, type, caliber, barrelLength, serial, status, notes, activeCheckout, history, case: box, sling, maintenanceKit, archived, revision, image}) => {
      if (!Number.isSafeInteger(number) || ![brand,model,type].every(x => typeof x === 'string')) throw Error();
      return {
        number, brand, model, type, caliber, barrelLength,
        status: typeof status === 'string' && status.trim() ? status.trim() : undefined,
        notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
        activeCheckout: sanitizeCheckoutState(activeCheckout),
        history: sanitizeHistoryList(history),
        case:box, sling, maintenanceKit, archived, revision,
        image:typeof image==='string'&&jpeg.test(image)?image:undefined,
        ...(sensitive ? {serial} : {}),
      };
    })});
  } catch (e) {
    if (e instanceof CatalogError) return reply({error:e.message}, e.status);
    return reply(null, e instanceof PushError ? e.status : 503);
  }
}
export const GET = (request: Request) => handle(request, false);
export const POST = (request: Request) => handle(request, true);
