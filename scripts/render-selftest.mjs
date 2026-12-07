import sharp from 'sharp';
import { ffmpeg } from '../src/media/ffmpeg.js';
import { renderReel } from '../src/render/reel.js';
import { renderCarousel } from '../src/render/carousel.js';
const d = process.argv[2];
const mk = async (n, w, h, c1, c2) => { const f = `${d}/img${n}.jpg`; await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)/4}" fill="#fff" opacity="0.5"/></svg>`)).jpeg().toFile(f); return f; };
const a = await mk(1, 2016, 1512, '#8a4b2f', '#f1e8dd'), b = await mk(2, 1512, 2016, '#2b2024', '#ec8a52'), c = await mk(3, 2016, 1512, '#ad1f55', '#e9b796');
await ffmpeg(['-f','lavfi','-i','testsrc2=size=1920x1080:rate=30','-t','6','-c:v','libx264','-pix_fmt','yuv420p',`${d}/v.mp4`]);
console.time('reel');
const r = await renderReel({ kicker: 'DIY · 3D-Druck', segments: [
 { kind:'photo', file:a, duration:1.8, motion:'push-in', text:{ content:'So entsteht ein Lampenschirm aus dem 3D-Drucker', style:'hook' }, transition:'cut' },
 { kind:'video', file:`${d}/v.mp4`, start:1, duration:2.2, text:{ content:'14 Stunden Druckzeit', style:'label' }, transition:'cut' },
 { kind:'photo', file:b, duration:2.0, motion:'pan-up', transition:'fade' },
 { kind:'photo', file:c, duration:2.4, motion:'pull-out', text:{ content:'Und dann: Licht an.', style:'statement' }, transition:'dissolve' },
], cover: { kind:'photo', file:a, title:'Lampenschirm aus dem 3D-Drucker', subtitle:'Vom Entwurf bis zum ersten Licht', } }, d);
console.timeEnd('reel'); console.log(r);
const s = await renderCarousel({ slides: [
 { layout:'cover', files:[a], kicker:'Ortstipp', headline:'Ein Wochenende im Schoko-Hotel' },
 { layout:'photo-caption', files:[b], kicker:'Ankommen', headline:'Schokolade schon an der Rezeption', body:'Kleine Details, die man erst auf den zweiten Blick sieht.' },
 { layout:'split', files:[a,c], headline:'Zimmer mit Kakao-Bar' },
 { layout:'grid', files:[a,b,c], headline:'Details' },
 { layout:'photo', files:[c], kicker:'Frühstück' },
 { layout:'text', kicker:'Gut zu wissen', headline:'Lohnt sich vor allem im Winter', body:'Die Schokoladenwerkstatt ist nur von November bis März geöffnet.' },
]}, d);
console.log(s);
