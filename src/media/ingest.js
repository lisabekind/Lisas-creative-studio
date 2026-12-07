// Media import: deduplicated upload, derivatives (thumb/display/analysis image,
// video poster + frame contact sheet) and metadata (date, GPS, dimensions).
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import exifr from 'exifr';
import { db, newId, now, logActivity } from '../db.js';
import { storage } from '../storage.js';
import { ffmpeg, probe, run, parseIso6709 } from './ffmpeg.js';

const VIDEO_EXT = new Set(['.mov', '.mp4', '.m4v', '.hevc', '.3gp']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.tif', '.tiff', '.gif']);

export async function tmpDir(prefix = 'lcs-') {
  return fsp.mkdtemp(path.join(os.tmpdir(), prefix));
}

export function kindOf(filename, mime = '') {
  const ext = path.extname(filename || '').toLowerCase();
  if (mime.startsWith('video/') || VIDEO_EXT.has(ext)) return 'video';
  if (mime.startsWith('image/') || IMAGE_EXT.has(ext)) return 'photo';
  return null;
}

async function sha256File(file) {
  const h = crypto.createHash('sha256');
  await new Promise((res, rej) => fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', res).on('error', rej));
  return h.digest('hex');
}

/**
 * Register an uploaded file (already on local disk). Returns { media, duplicate }.
 */
export async function registerUpload(localFile, { filename, mime, source = 'upload' }) {
  const kind = kindOf(filename, mime);
  if (!kind) throw Object.assign(new Error(`Dateityp nicht unterstützt: ${filename}`), { status: 415 });
  const hash = await sha256File(localFile);
  const existing = db.find('media', (m) => m.hash === hash)[0];
  if (existing) return { media: existing, duplicate: true };

  const id = newId('m_');
  const ext = (path.extname(filename || '') || (kind === 'video' ? '.mov' : '.jpg')).toLowerCase();
  const originalKey = `media/${id}/original${ext}`;
  await storage.put(originalKey, localFile, mime || 'application/octet-stream');
  const media = db.put('media', {
    id, hash, kind, filename: filename || null, mime: mime || null, source,
    originalKey, status: 'new', uploadedAt: now(), usedInPosts: [], excluded: false,
  });
  return { media, duplicate: false };
}

async function toJpegIfNeeded(file, dir) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.heic' || ext === '.heif') {
    try {
      await sharp(file).metadata(); // works when libvips has HEIF support
      return file;
    } catch {
      const out = path.join(dir, 'converted.jpg');
      await run('heif-convert', ['-q', '92', file, out]);
      return out;
    }
  }
  return file;
}

async function imageDerivatives(src, id) {
  const base = sharp(src, { failOn: 'none' }).rotate();
  const meta = await base.metadata();
  const [display, thumb, analysis] = await Promise.all([
    base.clone().resize({ width: 2160, height: 2160, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer(),
    base.clone().resize({ width: 480, height: 480, fit: 'inside' }).jpeg({ quality: 78 }).toBuffer(),
    base.clone().resize({ width: 768, height: 768, fit: 'inside' }).jpeg({ quality: 80 }).toBuffer(),
  ]);
  const dkey = `media/${id}/display.jpg`;
  const tkey = `media/${id}/thumb.jpg`;
  const akey = `media/${id}/analysis.jpg`;
  await Promise.all([
    storage.put(dkey, display, 'image/jpeg'),
    storage.put(tkey, thumb, 'image/jpeg'),
    storage.put(akey, analysis, 'image/jpeg'),
  ]);
  const swap = meta.orientation && meta.orientation >= 5;
  return {
    displayKey: dkey, thumbKey: tkey, analysisKey: akey,
    width: swap ? meta.height : meta.width,
    height: swap ? meta.width : meta.height,
  };
}

/** Build derivatives + metadata for one media doc with status "new". */
export async function ingestMedia(media) {
  const dir = await tmpDir();
  try {
    const ext = path.extname(media.originalKey);
    const local = await storage.toFile(media.originalKey, path.join(dir, `original${ext}`));
    const patch = { status: 'ingested', ingestedAt: now() };

    if (media.kind === 'photo') {
      const src = await toJpegIfNeeded(local, dir);
      Object.assign(patch, await imageDerivatives(src, media.id));
      try {
        const ex = await exifr.parse(local, { gps: true, tiff: true, exif: true, pick: ['DateTimeOriginal', 'CreateDate', 'latitude', 'longitude', 'Make', 'Model'] });
        if (ex) {
          const d = ex.DateTimeOriginal || ex.CreateDate;
          if (d instanceof Date && !isNaN(d)) patch.takenAt = d.toISOString();
          if (typeof ex.latitude === 'number') patch.gps = { lat: ex.latitude, lon: ex.longitude };
          if (ex.Model) patch.camera = `${ex.Make || ''} ${ex.Model}`.trim();
        }
      } catch { /* no exif */ }
    } else {
      const info = await probe(local);
      patch.duration = info.duration;
      patch.width = info.width;
      patch.height = info.height;
      patch.hasAudio = info.hasAudio;
      const created = info.tags['com.apple.quicktime.creationdate'] || info.tags.creation_time;
      if (created && !isNaN(new Date(created))) patch.takenAt = new Date(created).toISOString();
      const gps = parseIso6709(info.tags['com.apple.quicktime.location.ISO6709'] || info.tags.location);
      if (gps) patch.gps = gps;

      // Poster frame
      const posterAt = Math.min(1, Math.max(0, info.duration / 3));
      const poster = path.join(dir, 'poster.jpg');
      await ffmpeg(['-ss', String(posterAt), '-i', local, '-frames:v', '1', '-q:v', '2', poster]);
      const d = await imageDerivatives(poster, media.id);
      Object.assign(patch, { displayKey: d.displayKey, thumbKey: d.thumbKey });

      // Frame contact sheet for visual analysis (6 frames, labelled by timestamp)
      const n = 6;
      const times = Array.from({ length: n }, (_, i) => Number(((info.duration * (i + 0.5)) / n).toFixed(2)));
      const frames = [];
      for (const [i, t] of times.entries()) {
        const f = path.join(dir, `f${i}.jpg`);
        await ffmpeg(['-ss', String(t), '-i', local, '-frames:v', '1', '-vf', 'scale=384:-2', '-q:v', '4', f]);
        frames.push(f);
      }
      const tiles = await Promise.all(frames.map((f) => sharp(f).resize(384, 384, { fit: 'cover' }).toBuffer()));
      const labels = times.map((t, i) => ({
        input: Buffer.from(`<svg width="384" height="40"><rect width="120" height="40" fill="black" opacity="0.6"/><text x="10" y="28" font-family="Manrope" font-size="24" fill="white">${t.toFixed(1)}s</text></svg>`),
        left: (i % 3) * 384, top: Math.floor(i / 3) * 384,
      }));
      const sheet = await sharp({ create: { width: 384 * 3, height: 384 * 2, channels: 3, background: '#000' } })
        .composite([...tiles.map((input, i) => ({ input, left: (i % 3) * 384, top: Math.floor(i / 3) * 384 })), ...labels])
        .jpeg({ quality: 78 }).toBuffer();
      patch.analysisKey = `media/${media.id}/sheet.jpg`;
      patch.frameTimes = times;
      await storage.put(patch.analysisKey, sheet, 'image/jpeg');
    }
    if (!patch.takenAt) patch.takenAt = media.uploadedAt;
    // Keep the data repository small: for photos the 2160px display JPEG is the
    // working master (enough for 1080p reels and 1080x1350 carousels).
    if (media.kind === 'photo' && process.env.KEEP_PHOTO_ORIGINALS !== '1') {
      await storage.del(media.originalKey);
      Object.assign(patch, { originalKey: null, originalRemoved: true });
    }
    return db.patch('media', media.id, patch);
  } catch (e) {
    console.error('[ingest]', media.id, e);
    logActivity('error', `Import fehlgeschlagen: ${media.filename || media.id} – ${e.message.slice(0, 160)}`, { mediaId: media.id });
    return db.patch('media', media.id, { status: 'error', error: e.message.slice(0, 500) });
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}
