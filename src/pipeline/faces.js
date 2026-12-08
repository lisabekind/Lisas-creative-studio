// Children's faces: cover with an emoji sticker, then let Claude check the result
// with fresh eyes. Only a photo that passes the check is unlocked for productions.
import sharp from 'sharp';
import { aiJson, imageBlock, S } from '../ai/claude.js';
import { db, now, logActivity } from '../db.js';
import { storage } from '../storage.js';
import { maskFaces } from '../media/mask.js';

const PADS = [1.6, 2.2];

const CHECK = S.obj({
  childFaceVisible: S.bool('true, wenn irgendwo noch ein Kindergesicht ganz oder teilweise erkennbar ist (auch Augen, Mund, Profil)'),
  reason: S.str('kurz, was noch zu sehen ist – sonst leer'),
});

const SYSTEM = `Du bist die Datenschutz-Kontrolle von „Lisas Creative Studio“.
Auf diesem Foto sollen alle Kindergesichter mit runden Emoji-Stickern abgedeckt sein.
Prüfe streng: Ist irgendwo noch ein Kindergesicht ganz oder teilweise erkennbar (Augen, Nase, Mund, Profil, auch klein im Hintergrund, in Spiegelungen oder auf Bildern im Bild)?
Erwachsene sind egal. Ein Hinterkopf, Haare, Hände oder der Körper eines Kindes sind in Ordnung. Im Zweifel: childFaceVisible = true.`;

async function render(m) {
  const pad = PADS[Math.min(m.mask.attempt, PADS.length) - 1];
  const buf = await maskFaces(await storage.get(m.displayKey), m.mask.faces, { pad });
  const key = await storage.put(`media/${m.id}/masked-${m.mask.attempt}.jpg`, buf, 'image/jpeg');
  const thumb = await sharp(buf).resize({ width: 480, height: 480, fit: 'inside' }).jpeg({ quality: 78 }).toBuffer();
  const thumbKey = await storage.put(`media/${m.id}/masked-thumb.jpg`, thumb, 'image/jpeg');
  db.patch('media', m.id, { maskedKey: key, maskedThumbKey: thumbKey, mask: { ...m.mask, state: 'check' } });
}

async function check(m) {
  const img = await sharp(await storage.get(m.maskedKey)).resize({ width: 1280, height: 1280, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
  const res = await aiJson({
    purpose: 'datenschutz-check', key: `maskcheck-${m.id}-${m.mask.attempt}`, system: SYSTEM,
    content: [imageBlock(img), { type: 'text', text: 'Ist auf diesem Foto noch ein Kindergesicht erkennbar?' }], schema: CHECK,
  });
  if (!res.childFaceVisible) {
    db.patch('media', m.id, { restricted: false, restrictedReason: null, masked: true, mask: { ...m.mask, state: 'ok', checkedAt: now() } });
    logActivity('privacy', 'Kindergesicht mit Emoji abgedeckt und geprüft – Foto freigegeben', { mediaId: m.id });
  } else if (m.mask.attempt < PADS.length) {
    db.patch('media', m.id, { mask: { ...m.mask, state: 'pending', attempt: m.mask.attempt + 1, lastIssue: res.reason } });
  } else {
    db.patch('media', m.id, { restricted: true, masked: false, restrictedReason: 'Kind erkennbar – Abdecken hat nicht sicher geklappt', mask: { ...m.mask, state: 'failed', lastIssue: res.reason } });
    logActivity('privacy', `Foto bleibt gesperrt: Kindergesicht nicht sicher abgedeckt (${res.reason})`, { mediaId: m.id });
  }
}

/** One pass per run: render pending stickers, check rendered ones. */
export async function coverChildFaces() {
  let done = 0, waiting = 0;
  for (const m of db.find('media', (x) => ['pending', 'check'].includes(x.mask?.state))) {
    try {
      if (m.mask.state === 'pending') await render(m);
      await check(db.get('media', m.id));
      done++;
    } catch (e) {
      if (e.code === 'PENDING') waiting++;
      else { db.patch('media', m.id, { mask: { ...m.mask, state: 'failed', lastIssue: e.message.slice(0, 200) }, restrictedReason: 'Kind erkennbar – Abdecken fehlgeschlagen' }); console.error('[faces]', e); }
    }
  }
  return waiting ? `${done} fertig, ${waiting} warten auf Claude` : done;
}

/** Photos locked before face covering existed get analysed again (once). */
export function reanalyzeOldChildPhotos() {
  const old = db.find('media', (m) => m.kind === 'photo' && m.status === 'analyzed' && m.restrictedReason === 'Kind erkennbar' && !Array.isArray(m.analysis?.people?.childFaces));
  for (const m of old) db.patch('media', m.id, { status: 'ingested' });
  return old.length;
}

/** Lisa picks another emoji in the app. */
export function changeEmoji(id, emoji) {
  const m = db.get('media', id);
  if (!m?.mask?.faces?.length) return;
  db.patch('media', id, { restricted: true, masked: false, restrictedReason: 'Kind erkennbar – Gesicht wird mit Emoji abgedeckt', mask: { ...m.mask, state: 'pending', attempt: 1, faces: m.mask.faces.map((f) => ({ ...f, emoji })) } });
}
