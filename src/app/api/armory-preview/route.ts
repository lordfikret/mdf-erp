import sharp from 'sharp';
import { pushActor, pushDatabase, PushError } from '@/lib/push-server';
import { CatalogError, sanitizeCheckoutState, sanitizeHistoryList, updateCatalog, type CatalogRow } from '@/lib/armory-catalog';

const COLLECTION = 'armoryCatalog';
const jpeg = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/;
const maxBody = 360_000;

async function normalizeInput(input: unknown) {
  if (!input || typeof input !== 'object' || !('image' in input) || input.image === null || input.image === undefined) return input;
  const value = typeof input.image === 'string' ? jpeg.exec(input.image) : null;
  if (!value) throw new CatalogError('Geçerli bir fotoğraf seçin.');
  try {
    const photo = await sharp(Buffer.from(value[1], 'base64'), { limitInputPixels: 1_000_000 })
      .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 75 })
      .toBuffer();
    return { ...input, image: 'data:image/jpeg;base64,' + photo.toString('base64') };
  } catch {
    throw new CatalogError('Fotoğraf okunamadı. Başka bir görsel seçin.');
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function serializeRow(row: CatalogRow, sensitive: boolean) {
  const { number, brand, model, type, caliber, barrelLength, serial, status, notes, activeCheckout, history, case: box, sling, maintenanceKit, archived, revision, image } = row;
  if (!Number.isSafeInteger(number)) return null;
  return {
    number,
    brand: typeof brand === 'string' ? brand : '',
    model: typeof model === 'string' ? model : '',
    type: typeof type === 'string' ? type : '',
    caliber: typeof caliber === 'string' ? caliber : '',
    barrelLength: typeof barrelLength === 'string' ? barrelLength : '',
    status: typeof status === 'string' && status.trim() ? status.trim() : undefined,
    notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
    activeCheckout: sanitizeCheckoutState(activeCheckout),
    history: sanitizeHistoryList(history),
    case: typeof box === 'string' ? box : '',
    sling: typeof sling === 'string' ? sling : '',
    maintenanceKit: typeof maintenanceKit === 'string' ? maintenanceKit : '',
    archived: Boolean(archived),
    revision: typeof revision === 'number' ? revision : 0,
    image: typeof image === 'string' && jpeg.test(image) ? image : undefined,
    ...(sensitive && typeof serial === 'string' ? { serial } : {}),
  };
}

async function loadAllRows(db: ReturnType<typeof pushDatabase>): Promise<CatalogRow[]> {
  const snap = await db.collection(COLLECTION).orderBy('number', 'asc').get();
  return snap.docs.map(doc => doc.data() as CatalogRow);
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' } });

async function handle(request: Request, mutate: boolean) {
  if (!request.headers.get('authorization')?.startsWith('Bearer ')) return reply({ error: 'Oturum doğrulanamadı.' }, 401);
  try {
    const actor = await pushActor(request);
    const db = pushDatabase();
    const profile = actor.data;
    const admin = profile.role === 'Admin';
    const role = !admin && typeof profile.role === 'string' && profile.role
      ? (await db.collection('roles').doc(profile.role).get()).data()
      : undefined;
    const permissions = { ...role?.permissions, ...profile.customPermissions };
    if (!admin && permissions.view_armory !== true) return reply({ error: 'Bu listeyi görüntüleme yetkiniz yok.' }, 403);
    const sensitive = admin || permissions.view_armory_sensitive === true;
    const canManageInventory = admin || permissions.manage_armory_inventory === true;
    const canRecordCustody = admin || permissions.record_armory_custody === true || canManageInventory;

    if (mutate) {
      if (!request.headers.get('content-type')?.includes('application/json')) return reply({ error: 'Geçersiz içerik tipi.' }, 415);
      if (Number(request.headers.get('content-length')) > maxBody) return reply({ error: 'İstek boyutu çok büyük.' }, 413);
      const reader = request.body?.getReader();
      const chunks: Uint8Array[] = [];
      if (!reader) return reply({ error: 'Boş istek.' }, 400);
      let length = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          length += value.byteLength;
          if (length > maxBody) {
            await reader.cancel();
            return reply({ error: 'İstek boyutu çok büyük.' }, 413);
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }

      let input: unknown;
      try {
        input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        throw new CatalogError('Geçersiz kayıt bilgisi.');
      }
      input = await normalizeInput(input);
      const data = input as Record<string, unknown>;
      const action = String(data.action || '');
      if (action === 'checkout' || action === 'checkin') {
        if (!canRecordCustody) return reply({ error: 'Silah teslim/iade (çıkış/giriş) yetkiniz yok.' }, 403);
      } else {
        if (!canManageInventory) return reply({ error: 'Silahlık envanterini düzenleme yetkiniz yok.' }, 403);
      }

      if (data.action === 'add') {
        await db.runTransaction(async tx => {
          const snap = await tx.get(db.collection(COLLECTION).orderBy('number', 'desc').limit(1));
          const maxNum = snap.empty ? 0 : Number(snap.docs[0].data()?.number || 0);
          const seedRows: CatalogRow[] = maxNum > 0 ? [{ number: maxNum }] : [];
          const nextRows = updateCatalog(seedRows, input);
          const created = nextRows[nextRows.length - 1];
          const ref = db.collection(COLLECTION).doc(String(created.number));
          tx.create(ref, stripUndefined(created as unknown as Record<string, unknown>));
        });
      } else {
        const num = Number(data.number);
        if (!Number.isSafeInteger(num) || num <= 0) throw new CatalogError('Kayıt bulunamadı.', 404);
        const ref = db.collection(COLLECTION).doc(String(num));
        await db.runTransaction(async tx => {
          const docSnap = await tx.get(ref);
          if (!docSnap.exists) throw new CatalogError('Kayıt bulunamadı.', 404);
          const current = docSnap.data() as CatalogRow;
          const [updated] = updateCatalog([current], input);
          tx.set(ref, stripUndefined(updated as unknown as Record<string, unknown>));
        });
      }
    }

    const rows = await loadAllRows(db);
    return reply({
      rows: rows.map(r => serializeRow(r, sensitive)).filter(Boolean),
    });
  } catch (e) {
    if (e instanceof CatalogError) return reply({ error: e.message }, e.status);
    return reply({ error: e instanceof PushError ? e.message : 'Sunucu hatası.' }, e instanceof PushError ? e.status : 503);
  }
}

export const GET = (request: Request) => handle(request, false);
export const POST = (request: Request) => handle(request, true);
