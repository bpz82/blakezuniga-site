// shared/vault-capture/embedder.js : on-device image embedder adapter for the Vinyl Vault recognizer (t947u).
// Wraps an open-source vision encoder (CLIP / MobileCLIP / DINOv2 as ONNX via @huggingface/transformers) behind a tiny contract:
//   { name, dim, embed(images) -> Promise<Float32Array[]> }   images = [{data RGBA, width, height}], output rows are L2-normalised.
// `transformers` (the imported module) is INJECTED, so this file has no import of its own: the browser passes a CDN/vendored build, Node passes the npm package.
// Nothing here touches the network except what transformers.js itself does to download model weights (the free Hugging Face CDN, or a self-hosted path).
// Photo pixels never leave the process: they go into the ONNX session only.

export const MODELS = Object.freeze({
  // id: HF repo, dtype for the quantised weights, kind picks the class. Sizes are the downloaded vision weights.
  'clip-b32': { repo: 'Xenova/clip-vit-base-patch32', dtype: 'q8', kind: 'clip', approxMB: 89 },
  'mobileclip-s0': { repo: 'Xenova/mobileclip_s0', dtype: 'q8', kind: 'clip', approxMB: 11.8 },
  'mobileclip-s1': { repo: 'Xenova/mobileclip_s1', dtype: 'q8', kind: 'clip', approxMB: 21 },
  'mobileclip-s2': { repo: 'Xenova/mobileclip_s2', dtype: 'q8', kind: 'clip', approxMB: 36.7 },
  'dinov2-small': { repo: 'onnx-community/dinov2-small', dtype: 'q8', kind: 'dino', approxMB: 24.4 },
  'dinov2-base': { repo: 'onnx-community/dinov2-base', dtype: 'q8', kind: 'dino', approxMB: 88 },
});

function l2(v) { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * v[i]; s = Math.sqrt(s) || 1; for (let i = 0; i < v.length; i++) v[i] /= s; return v; }

export async function createEmbedder({ transformers, model = 'dinov2-small', device, cacheDir, localModelPath, onProgress, sessionOptions } = {}) {
  const spec = MODELS[model]; if (!spec) throw new Error('unknown model ' + model);
  const { env, AutoProcessor, CLIPVisionModelWithProjection, AutoModel, RawImage } = transformers;
  if (cacheDir) env.cacheDir = cacheDir;
  if (localModelPath) { env.localModelPath = localModelPath; env.allowRemoteModels = false; }
  const opts = { dtype: spec.dtype, progress_callback: onProgress }; if (device) opts.device = device; if (sessionOptions) opts.session_options = sessionOptions;
  const processor = await AutoProcessor.from_pretrained(spec.repo);
  const net = spec.kind === 'clip' ? await CLIPVisionModelWithProjection.from_pretrained(spec.repo, opts) : await AutoModel.from_pretrained(spec.repo, opts);
  const toRaw = (im) => { const n = im.width * im.height, rgb = new Uint8ClampedArray(n * 3); for (let i = 0; i < n; i++) { rgb[i * 3] = im.data[i * 4]; rgb[i * 3 + 1] = im.data[i * 4 + 1]; rgb[i * 3 + 2] = im.data[i * 4 + 2]; } return new RawImage(rgb, im.width, im.height, 3); };
  let dim = 0;
  async function embed(images, { batch = 8 } = {}) {
    const out = [];
    for (let i = 0; i < images.length; i += batch) {
      const chunk = images.slice(i, i + batch), inputs = await processor(chunk.map(toRaw)), res = await net(inputs);
      let t, rows;
      if (spec.kind === 'clip') { t = res.image_embeds; rows = t.dims[0]; dim = t.dims[1]; }
      else { t = res.last_hidden_state; rows = t.dims[0]; const tok = t.dims[1], d = t.dims[2]; dim = d * 2; const f = t.data;   // DINO: CLS token + mean of patch tokens
        for (let r = 0; r < rows; r++) { const v = new Float32Array(dim); for (let k = 0; k < d; k++) v[k] = f[r * tok * d + k]; for (let p = 1; p < tok; p++) for (let k = 0; k < d; k++) v[d + k] += f[(r * tok + p) * d + k] / (tok - 1); out.push(l2(v)); } continue; }
      for (let r = 0; r < rows; r++) out.push(l2(Float32Array.from(t.data.subarray(r * dim, (r + 1) * dim))));
    }
    return out;
  }
  return { name: model, repo: spec.repo, dtype: spec.dtype, get dim() { return dim; }, embed };
}
