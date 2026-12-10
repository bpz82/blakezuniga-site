// tools/vv-capture/synth-views.mjs : photo-like views made from CATALOG artwork only (t976u round 5). Same recipe for every album (targets and distractors), so the index does not favour any record.
// Each returns a sharp pipeline. The numbers below are fixed a priori (a photo of a worn sleeve on a floor: glare, keystone, dim cool light); round 5 tunes only WHICH views are searched (real-tune.mjs, viewMask).
import sharp from 'sharp';
const S = 224;
export const SYNTH_VIEWS = {
  // diagonal glare band (specular streak) over the artwork
  glare: async (file) => {
    const svg = `<svg width="${S}" height="${S}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0.25" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.62"/><stop offset="0.75" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="${S}" height="${S}" fill="url(#g)"/></svg>`;
    return sharp(await sharp(file).resize(S, S, { fit: 'fill' }).composite([{ input: Buffer.from(svg) }]).blur(0.8).png().toBuffer());
  },
  // foreshortening + slight rotation: shear and squash, rotate 4 degrees, crop the inner part back to a square (the finder warps a quad to a square, so no border is seen)
  persp: async (file) => {
    const a = await sharp(file).resize(S, S, { fit: 'fill' }).affine([[0.9, 0.14], [0, 0.82]], { background: '#808080' }).rotate(4, { background: '#808080' }).png().toBuffer();
    const m = await sharp(a).metadata(), side = Math.floor(Math.min(m.width, m.height) * 0.78), l = Math.floor((m.width - side) / 2), t = Math.floor((m.height - side) / 2);
    return sharp(await sharp(a).extract({ left: l, top: t, width: side, height: side }).resize(S, S, { fit: 'fill' }).blur(0.6).png().toBuffer());
  },
  // dim cool light: low contrast, cool cast, JPEG round trip at quality 35
  cool: async (file) => {
    const j = await sharp(file).resize(160, 160, { fit: 'fill' }).blur(1.1).linear(0.62, 38).linear([0.86, 0.95, 1.1], [0, 0, 0]).jpeg({ quality: 35 }).toBuffer();
    return sharp(await sharp(j).resize(S, S, { fit: 'fill' }).png().toBuffer());
  },
};
