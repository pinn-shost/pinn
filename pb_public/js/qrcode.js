/* pinn. – QR codes (js/qrcode.js, since 2.9.0)
   Classic script, no build step, no library. qrMatrix(text) -> rows of true/false (byte mode, error correction M,
   versions 1 to 12 = up to 287 bytes), qrSvg(text) -> an SVG element with a white border. Follows ISO/IEC 18004. */

// error correction M per version: [code words per block for correction, blocks of group 1, data words, blocks of group 2, data words]
const QR_BLOCKS = [null, [10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27], [18, 4, 31], [22, 2, 38, 2, 39],
  [22, 3, 36, 2, 37], [26, 4, 43, 1, 44], [30, 1, 50, 4, 51], [22, 6, 36, 2, 37]];
const QR_ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58]];
const QR_EXP = [], QR_LOG = [];
for (let i = 0, x = 1; i < 255; i++) { QR_EXP[i] = x; QR_LOG[x] = i; x = (x << 1) ^ (x & 128 ? 285 : 0); }
function qrMul(a, b) { return a && b ? QR_EXP[(QR_LOG[a] + QR_LOG[b]) % 255] : 0; }
function qrCorrection(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, k) => { next[k] ^= g; next[k + 1] ^= qrMul(g, QR_EXP[i]); });
    gen = next;
  }
  const rest = data.concat(new Array(n).fill(0));
  for (let i = 0; i < data.length; i++) {
    const f = rest[i];
    if (f) gen.forEach((g, k) => { rest[i + k] ^= qrMul(g, f); });
  }
  return rest.slice(data.length);
}
function qrDataWords(v) { const b = QR_BLOCKS[v]; return b[1] * b[2] + (b[3] || 0) * (b[4] || 0); }
function qrWords(bytes, v) {
  const bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach(b => put(b, 8));
  const total = qrDataWords(v) * 8;
  put(0, Math.min(4, total - bits.length));
  while (bits.length % 8) bits.push(0);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  for (let pad = 236; words.length < total / 8; pad ^= 253) words.push(pad);
  const [ec, n1, d1, n2 = 0, d2 = 0] = QR_BLOCKS[v];
  const data = [], corr = [];
  let at = 0;
  for (let i = 0; i < n1 + n2; i++) { const len = i < n1 ? d1 : d2; data.push(words.slice(at, at + len)); at += len; corr.push(qrCorrection(data[i], ec)); }
  const out = [];
  for (let i = 0; i < Math.max(d1, d2); i++) data.forEach(b => { if (i < b.length) out.push(b[i]); });
  for (let i = 0; i < ec; i++) corr.forEach(b => out.push(b[i]));
  return out;
}
const QR_MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
  (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0];
function qrBch(val, poly, len) { let d = val << len; for (let i = 31; i >= len; i--) if ((d >>> i) & 1) d ^= poly << (i - len); return (val << len) | d; }
function qrPenalty(m) {
  const n = m.length;
  let p = 0, dark = 0;
  const line = get => {
    for (let a = 0; a < n; a++) {
      let run = 1, hist = '';
      for (let b = 0; b < n; b++) {
        const v = get(a, b);
        hist += v ? '1' : '0';
        if (b && v === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
      for (let i = hist.indexOf('1011101'); i >= 0; i = hist.indexOf('1011101', i + 1)) if (('0000' + hist).slice(i, i + 4) === '0000' || (hist + '0000').slice(i + 7, i + 11) === '0000') p += 40;
    }
  };
  line((r, c) => m[r][c]);
  line((c, r) => m[r][c]);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m[r][c]) dark++;
    if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3;
  }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}
function qrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  let v = 1;
  while (v < QR_BLOCKS.length && bytes.length + (v < 10 ? 2 : 3) > qrDataWords(v)) v++;
  if (v >= QR_BLOCKS.length) throw new Error('Text too long for a QR code');
  const n = 17 + 4 * v;
  const m = [...Array(n)].map(() => new Array(n).fill(false)), fixed = [...Array(n)].map(() => new Array(n).fill(false));
  const set = (r, c, on) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = !!on; fixed[r][c] = true; } };
  [[3, 3], [3, n - 4], [n - 4, 3]].forEach(([R, C]) => {
    for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(r), Math.abs(c)); set(R + r, C + c, d !== 2 && d !== 4); }
  });
  const al = QR_ALIGN[v];
  al.forEach(R => al.forEach(C => {
    if (fixed[R][C]) return;
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(R + r, C + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  }));
  for (let i = 8; i < n - 8; i++) { if (!fixed[6][i]) set(6, i, i % 2 === 0); if (!fixed[i][6]) set(i, 6, i % 2 === 0); }
  const format = (mask) => { // M = 00
    const f = qrBch(mask, 0x537, 10) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const on = (f >> i) & 1;
      if (i < 6) set(i, 8, on); else if (i < 8) set(i + 1, 8, on); else set(n - 15 + i, 8, on);
      if (i < 8) set(8, n - 1 - i, on); else if (i === 8) set(8, 7, on); else set(8, 14 - i, on);
    }
    set(n - 8, 8, true);
  };
  format(0);
  if (v >= 7) { const f = qrBch(v, 0x1F25, 12); for (let i = 0; i < 18; i++) { const on = (f >> i) & 1, a = Math.floor(i / 3), b = n - 11 + i % 3; set(a, b, on); set(b, a, on); } }
  const words = qrWords(bytes, v);
  let i = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
      const r = up ? n - 1 - k : k, c = right - j;
      if (fixed[r][c]) continue;
      m[r][c] = i < words.length * 8 && !!((words[i >> 3] >> (7 - (i & 7))) & 1);
      i++;
    }
  }
  let best = null, bestP = Infinity;
  QR_MASKS.forEach((fn, mask) => {
    format(mask);
    const t = m.map((row, r) => row.map((on, c) => (fixed[r][c] ? on : on !== fn(r, c))));
    const p = qrPenalty(t);
    if (p < bestP) { bestP = p; best = t; }
  });
  return best;
}
function qrSvg(text) {
  const m = qrMatrix(text), n = m.length;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n + 8} ${n + 8}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const bg = document.createElementNS(NS, 'rect');
  bg.setAttribute('width', n + 8);
  bg.setAttribute('height', n + 8);
  bg.setAttribute('fill', '#fff');
  const path = document.createElementNS(NS, 'path');
  let d = '';
  m.forEach((row, r) => row.forEach((on, c) => { if (on) d += `M${c + 4} ${r + 4}h1v1h-1z`; }));
  path.setAttribute('d', d);
  path.setAttribute('fill', '#000');
  svg.append(bg, path);
  return svg;
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('qrcode');
