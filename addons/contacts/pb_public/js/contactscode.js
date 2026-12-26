/* pinn. add-on "Contacts" (js/contactscode.js, add-on "contacts" 1.0.0 – pinn. 2.4.0)
   Classic script, loaded by pinn. after the start (js/extensions.js) before js/contacts.js.
   A small QR code maker for phone numbers: the dashboard shows the code, the phone scans it and calls. Everything happens on the
   device, no number leaves it. Byte mode, error correction L, versions 1–5 (up to 106 bytes – one block each, so no interleaving).
   ctcQrSvg(text) -> SVG text ('' when the text is too long). */

const CTC_QR = [[19, 7], [34, 10], [55, 15], [80, 20], [108, 26]];   // version - 1 -> data and error correction code words
function ctcQrSvg(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text || '')));
  const ver = CTC_QR.findIndex(c => bytes.length <= c[0] - 2) + 1;
  if (!ver || !bytes.length) return '';
  const [nData, nEc] = CTC_QR[ver - 1], size = 17 + 4 * ver;
  // data: mode 0100, length, bytes, end, padding
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
  bits = bits.slice(0, nData * 8);
  while (bits.length % 8) bits += '0';
  const data = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  for (let i = 0; data.length < nData; i++) data.push(i % 2 ? 0x11 : 0xEC);
  // error correction (Reed–Solomon over GF(256), polynomial 0x11D)
  const mul = (a, b) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = (a << 1) ^ (a & 128 ? 0x11D : 0); } return r; };
  let gen = [1];
  for (let i = 0, root = 1; i < nEc; i++, root = mul(root, 2)) {
    const next = gen.concat(0);
    gen.forEach((c, k) => { next[k + 1] ^= mul(c, root); });
    gen = next;
  }
  const ec = new Array(nEc).fill(0);
  data.forEach(d => { const f = d ^ ec.shift(); ec.push(0); for (let k = 0; k < nEc; k++) ec[k] ^= mul(gen[k + 1], f); });
  const stream = data.concat(ec).map(b => b.toString(2).padStart(8, '0')).join('') + '0000000';
  // fixed patterns
  const m = Array.from({ length: size }, () => new Array(size).fill(null));
  const finder = (r, c) => { for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) { if (m[r + y] === undefined || m[r + y][c + x] === undefined) continue; const d = Math.max(Math.abs(y - 3), Math.abs(x - 3)); m[r + y][c + x] = d !== 2 && d !== 4; } };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  if (ver > 1) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) m[size - 7 + y][size - 7 + x] = Math.max(Math.abs(y), Math.abs(x)) !== 1;
  for (let i = 8; i < size - 8; i++) { m[6][i] = i % 2 === 0; m[i][6] = i % 2 === 0; }
  // format: level L (01), mask 0 (000) with its BCH code
  let f = 0b01000 << 10;
  for (let i = 14; i >= 10; i--) if (f & (1 << i)) f ^= 0x537 << (i - 10);
  f = ((0b01000 << 10) | f) ^ 0x5412;
  const fb = (i) => ((f >> i) & 1) === 1;
  for (let i = 0; i < 6; i++) m[i][8] = fb(i);
  m[7][8] = fb(6); m[8][8] = fb(7); m[8][7] = fb(8);
  for (let i = 9; i < 15; i++) m[8][14 - i] = fb(i);
  for (let i = 0; i < 8; i++) m[8][size - 1 - i] = fb(i);
  for (let i = 8; i < 15; i++) m[size - 15 + i][8] = fb(i);
  m[size - 8][8] = true;
  // data in zigzag, mask 0
  let k = 0;
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let n = 0; n < size; n++) {
      const y = up ? size - 1 - n : n;
      [right, right - 1].forEach(x => { if (m[y][x] === null) m[y][x] = (stream[k++] === '1') !== ((y + x) % 2 === 0); });
    }
  }
  let path = '';
  m.forEach((row, y) => row.forEach((on, x) => { if (on) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }));
  return '<svg class="ct-qr-svg" viewBox="0 0 ' + (size + 8) + ' ' + (size + 8) + '" shape-rendering="crispEdges" role="img"><rect width="100%" height="100%" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('contactscode');
