// Versión reducida de un escaneo, lista para usar: baja la resolución promediando los píxeles y la guarda en JPG a 300 ppp.
// Está hecho a mano (sin el lienzo del navegador) porque en el iPhone un lienzo no pasa de 16,7 millones de píxeles.
import { eachTiffRows } from './tiff.js';
import { decodeImage } from './media.js';

const pause = () => new Promise((r) => setTimeout(r, 0));
export const PPP = 300;
const MAX_MP = 25e6;                 // más de 25 millones de píxeles no los admite la tienda (Shopify)

// Tamaño final: cubre «box» [lado corto, lado largo] sin ampliar nunca el original.
export function fitSize(w, h, box) {
  const [a, b] = [Math.min(...box), Math.max(...box)];
  let k = Math.min(1, Math.max(a / Math.min(w, h), b / Math.max(w, h)));
  k = Math.min(k, Math.sqrt(MAX_MP / (w * h)));
  return { w: Math.max(1, Math.floor(w * k + 1e-6)), h: Math.max(1, Math.floor(h * k + 1e-6)), k };
}
// El mismo dibujo, a su tamaño de verdad, con menos puntos por pulgada: un escaneo de 1.200 ppp queda a la mitad de píxeles.
// Si el archivo no dice su resolución se toma como 1.200, que es como escaneáis. Nunca amplía.
export const MID = 600, GUESS = 1200;
export function pppSize(w, h, src, ppp = MID) {
  const k = Math.min(1, ppp / (src || GUESS), Math.sqrt(100e6 / (w * h)));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), k };
}
// Lo que mide impreso a 300 ppp, en centímetros.
export const cmAt = (px) => Math.round((px / PPP) * 2.54);

// Reduce por promedio de área: cada píxel nuevo es la media de los que sustituye.
function reducer(W, H, w, h) {
  const out = new Uint8Array(w * h * 3), acc = new Float32Array(w * 3);
  const kx = w / W, ky = h / H, area = kx * ky;
  const col = new Int32Array(W), part = new Float32Array(W);     // a qué columna va cada píxel y qué parte se queda en ella
  for (let x = 0; x < W; x++) { const a = x * kx, c = Math.min(w - 1, Math.floor(a + 1e-9)); col[x] = c * 3; part[x] = Math.min(1, Math.max(0, (c + 1 - a) / kx)); }
  let cur = 0;
  const flush = () => { const o = cur * w * 3; for (let i = 0; i < acc.length; i++) out[o + i] = acc[i] * area + 0.5; acc.fill(0); cur++; };
  const add = (d, base, v) => {
    for (let x = 0, p = base; x < W; x++, p += 3) {
      const c = col[x], f = part[x] * v;
      acc[c] += d[p] * f; acc[c + 1] += d[p + 1] * f; acc[c + 2] += d[p + 2] * f;
      if (part[x] < 1 && c + 3 < acc.length) { const g = v - f; acc[c + 3] += d[p] * g; acc[c + 4] += d[p + 1] * g; acc[c + 5] += d[p + 2] * g; }
    }
  };
  return {
    out,
    row(d, base, y) {
      if (w === W && h === H) { out.set(d.subarray(base, base + W * 3), y * W * 3); return; }
      const a = y * ky, end = cur + 1;
      const v = Math.min(1, Math.max(0, (end - a) / ky));
      add(d, base, v);
      if (v < 1 || y === H - 1) { if (cur < h) flush(); if (v < 1 && cur < h) add(d, base, 1 - v); }
      if (y === H - 1 && cur < h) flush();
    },
  };
}

// ── JPG (base, sin submuestreo de color) ───────────────────
const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const QY = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const QC = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, ...Array(32).fill(99)];
const DC = [[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0]];
const hex = (s) => s.match(/../g).map((x) => parseInt(x, 16));
const AC = [
  [[0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125], hex('01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa')],
  [[0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119], hex('000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa')],
];
function codes(bits, vals) {
  const code = new Uint16Array(256), len = new Uint8Array(256);
  let c = 0, k = 0;
  bits.forEach((n, i) => { for (let j = 0; j < n; j++) { code[vals[k]] = c++; len[vals[k++]] = i + 1; } c <<= 1; });
  return { code, len };
}
const DCV = [...Array(12).keys()];
const HD = DC.map((b) => codes(b, DCV)), HA = AC.map(([b, v]) => codes(b, v));

export async function encodeJpeg(rgb, w, h, quality, { icc = null, ppp = PPP } = {}) {
  const sf = quality < 50 ? 5000 / quality : 200 - quality * 2;
  const Q = [QY, QC].map((t) => t.map((x) => Math.min(255, Math.max(1, Math.floor((x * sf + 50) / 100)))));
  const S = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.541196100, 0.275899379];
  const F = Q.map((q) => Float32Array.from(q, (x, i) => 1 / (x * S[i >> 3] * S[i & 7] * 8)));
  const chunks = [];
  const head = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, ppp >> 8, ppp & 255, ppp >> 8, ppp & 255, 0, 0];
  chunks.push(Uint8Array.from(head));
  // El perfil de color del escaneo viaja con la imagen, para que los colores no cambien.
  if (icc) {
    const n = Math.ceil(icc.length / 65519);
    for (let i = 0; i < n; i++) {
      const part = icc.subarray(i * 65519, (i + 1) * 65519), L = part.length + 16;
      chunks.push(Uint8Array.from([0xff, 0xe2, L >> 8, L & 255, ...[...'ICC_PROFILE'].map((c) => c.charCodeAt(0)), 0, i + 1, n]), part);
    }
  }
  const m = [];
  Q.forEach((q, i) => m.push(0xff, 0xdb, 0, 67, i, ...ZZ.map((z) => q[z])));
  m.push(0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1);
  [0, 1].forEach((i) => { m.push(0xff, 0xc4, 0, 31, i, ...DC[i], ...DCV); m.push(0xff, 0xc4, (19 + AC[i][1].length) >> 8, (19 + AC[i][1].length) & 255, 16 + i, ...AC[i][0], ...AC[i][1]); });
  m.push(0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0);
  chunks.push(Uint8Array.from(m));

  let buf = new Uint8Array(1 << 20), n = 0, acc = 0, nb = 0;
  const put = (v, len) => {
    acc = (acc << len) | v; nb += len;
    while (nb >= 8) { const b = (acc >> (nb - 8)) & 255; buf[n++] = b; if (b === 255) buf[n++] = 0; nb -= 8; }
    acc &= (1 << nb) - 1;
  };
  const B = new Float32Array(64), Z = new Int32Array(64), last = [0, 0, 0];
  const dct = (d, o, s) => {
    const a0 = d[o] + d[o + 7 * s], a7 = d[o] - d[o + 7 * s], a1 = d[o + s] + d[o + 6 * s], a6 = d[o + s] - d[o + 6 * s], a2 = d[o + 2 * s] + d[o + 5 * s], a5 = d[o + 2 * s] - d[o + 5 * s], a3 = d[o + 3 * s] + d[o + 4 * s], a4 = d[o + 3 * s] - d[o + 4 * s];
    let t0 = a0 + a3, t3 = a0 - a3, t1 = a1 + a2, t2 = a1 - a2;
    d[o] = t0 + t1; d[o + 4 * s] = t0 - t1;
    const z1 = (t2 + t3) * 0.707106781; d[o + 2 * s] = t3 + z1; d[o + 6 * s] = t3 - z1;
    t0 = a4 + a5; t1 = a5 + a6; t2 = a6 + a7;
    const z5 = (t0 - t2) * 0.382683433, z2 = 0.541196100 * t0 + z5, z4 = 1.306562965 * t2 + z5, z3 = t1 * 0.707106781, z11 = a7 + z3, z13 = a7 - z3;
    d[o + 5 * s] = z13 + z2; d[o + 3 * s] = z13 - z2; d[o + s] = z11 + z4; d[o + 7 * s] = z11 - z4;
  };
  const block = (c) => {
    const k = c ? 1 : 0, f = F[k], hd = HD[k], ha = HA[k];
    for (let i = 0; i < 64; i += 8) dct(B, i, 1);
    for (let i = 0; i < 8; i++) dct(B, i, 8);
    for (let i = 0; i < 64; i++) { const z = ZZ[i]; Z[i] = Math.round(B[z] * f[z]); }
    const val = (v, code, len, run) => { const a = v < 0 ? -v : v, s = 32 - Math.clz32(a), sym = (run << 4) | s; put(code[sym], len[sym]); if (s) put(v < 0 ? v + (1 << s) - 1 : v, s); };
    val(Z[0] - last[c], hd.code, hd.len, 0); last[c] = Z[0];
    let end = 63, run = 0;
    while (end > 0 && !Z[end]) end--;
    for (let i = 1; i <= end; i++) { if (!Z[i]) { run++; continue; } while (run > 15) { put(ha.code[0xf0], ha.len[0xf0]); run -= 16; } val(Z[i], ha.code, ha.len, run); run = 0; }
    if (end < 63) put(ha.code[0], ha.len[0]);
  };
  let t = Date.now();
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) for (let c = 0; c < 3; c++) {
      for (let j = 0, i = 0; j < 8; j++) {
        const row = Math.min(h - 1, y + j) * w;
        for (let q = 0; q < 8; q++, i++) {
          const p = (row + Math.min(w - 1, x + q)) * 3, r = rgb[p], g = rgb[p + 1], b = rgb[p + 2];
          B[i] = c === 0 ? 0.299 * r + 0.587 * g + 0.114 * b - 128 : c === 1 ? -0.168736 * r - 0.331264 * g + 0.5 * b : 0.5 * r - 0.418688 * g - 0.081312 * b;
        }
      }
      block(c);
      if (n > buf.length - 1024) { chunks.push(buf.slice(0, n)); n = 0; }
    }
    if (Date.now() - t > 60) { await pause(); t = Date.now(); }
  }
  if (nb) put((1 << (8 - nb)) - 1, 8 - nb);
  chunks.push(buf.slice(0, n), Uint8Array.from([0xff, 0xd9]));
  return new Blob(chunks, { type: 'image/jpeg' });
}

// blob → JPG reducido, para llenar «box» o, con ppp, a esa resolución (src: la que tiene el original, si se sabe).
// onStep(0…1) para enseñar cómo va. Si pesa más de maxMB, baja un poco la calidad.
export async function reduceScan(blob, name, { box, ppp = 0, src = null, maxMB = 20, onStep = () => {} }) {
  const fit = (w, h, own) => (ppp ? pppSize(w, h, own || src, ppp) : fitSize(w, h, box));
  let from = src, red, size, W, H, icc = null, t = Date.now();
  const feed = async (d, first, rows) => { for (let y = 0; y < rows; y++) red.row(d, y * W * 3, first + y); onStep(0.75 * (first + rows) / H); if (Date.now() - t > 60) { await pause(); t = Date.now(); } };
  if (/\.tiff?$/i.test(name || '') || blob.type === 'image/tiff') {
    await eachTiffRows(blob, async (d, first, rows, info) => {
      if (!d) { W = info.w; H = info.h; icc = info.iccBytes; from = info.ppp || src; size = fit(W, H, info.ppp); red = reducer(W, H, size.w, size.h); return; }
      await feed(d, first, rows);
    });
  } else {
    // JPG o PNG: el navegador lo abre y se lee por franjas.
    const bmp = await decodeImage(blob);
    W = bmp.width || bmp.naturalWidth; H = bmp.height || bmp.naturalHeight;
    size = fit(W, H); red = reducer(W, H, size.w, size.h);
    const c = document.createElement('canvas'); c.width = W; c.height = Math.min(256, H);
    const x = c.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < H; y += c.height) {
      const rows = Math.min(c.height, H - y);
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.drawImage(bmp, 0, -y);
      const s = x.getImageData(0, 0, W, rows).data, d = new Uint8Array(W * rows * 3);
      for (let i = 0, o = 0; i < s.length; i += 4) { d[o++] = s[i]; d[o++] = s[i + 1]; d[o++] = s[i + 2]; }
      await feed(d, y, rows);
    }
    bmp.close?.();
  }
  let out;
  const at = ppp ? Math.round((from || GUESS) * size.k) : PPP;      // lo que se escribe en el JPG
  for (const q of [...(ppp ? [95] : []), 92, 86, 80, 72, 62, 50]) { out = await encodeJpeg(red.out, size.w, size.h, q, { icc, ppp: at }); onStep(0.95); if (out.size <= maxMB * 1048576) break; }
  onStep(1);
  return { blob: out, w: size.w, h: size.h, ppp: at, guessed: !!ppp && !from };
}
