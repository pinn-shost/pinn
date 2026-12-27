#!/usr/bin/env node
/* pinn. – collects the community add-ons from the discussions for pinn-app.com (.github/scripts/community-addons.js)

   Usage:  node .github/scripts/community-addons.js <folder> [--discussions file.json] [--no-files]

   Writes <folder>/index.json and the pictures of the posts to <folder>/img/. The workflow community-addons.yml keeps
   the result in the branch "community-addons", the website reads it from there.

   Listed is every open discussion of the category "Add-ons" that follows addons/README.md, "10. Community add-ons":
   - title "<name> by <developer> <x.y.z>"
   - a ZIP in the post called <id>-<x.y.z>.zip with the same version
   - addon.json in the ZIP names the same ID and version (the ZIP is only read, nothing in it is ever run)
   The first discussion that offers an ID keeps it. Everything else is named in the output with the reason.

   The text of a post comes from strangers. cleanHtml() therefore writes it anew: only the tags in TAGS, no attributes
   except checked addresses, every other character escaped, every tag closed.

   --discussions  reads the answer of GitHub from a file instead of asking for it (for tests)
   --no-files     does not download ZIPs and pictures (for tests without access to them)
   Environment: GITHUB_TOKEN, GITHUB_REPOSITORY. */

'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const REPO = process.env.GITHUB_REPOSITORY || 'pinn-shost/pinn';
const TITLE = /^(.{1,80}?) by (.{1,40}) (\d+\.\d+\.\d+)$/;
const ZIP_LINK = /href="(https:\/\/github\.com\/user-attachments\/files\/\d+\/([a-z][a-z0-9]{1,23})-(\d+\.\d+\.\d+)\.zip)"/g;
const PICTURE = /^https:\/\/(?:private-user-images\.githubusercontent\.com\/\d+\/\d+-|github\.com\/user-attachments\/assets\/)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:[.?]|$)/;
const MAX_ZIP = 20e6, MAX_PICTURE = 5e6, MAX_PICTURES = 16, MAX_HTML = 60000;

/* ---------- text of a post ---------- */
const TAGS = { p: 'p', h1: 'h4', h2: 'h4', h3: 'h5', h4: 'h5', h5: 'h5', h6: 'h5', ul: 'ul', ol: 'ol', li: 'li', strong: 'strong', b: 'strong', em: 'em', i: 'em', del: 'del', code: 'code', pre: 'pre', blockquote: 'blockquote', table: 'table', thead: 'thead', tbody: 'tbody', tr: 'tr', th: 'th', td: 'td', a: 'a' };
const SILENT = new Set(['script', 'style', 'svg', 'math', 'template', 'iframe', 'object', 'noscript', 'textarea', 'title', 'select', 'button', 'video', 'audio']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = s => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (m, d, x, n) => {
  if (n) return ENTITIES[n.toLowerCase()] || m;
  const c = d ? Number(d) : parseInt(x, 16);
  return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' ';
});
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TOKEN = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g;
const attribute = (all, name) => { const m = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(all); return m ? decode(m[1] === undefined ? m[2] : m[1]) : ''; };
const plain = html => decode(html.replace(TOKEN, ' ')).replace(/\s+/g, ' ').trim();

/* picture(id, address) answers with the file name the picture gets, or '' to leave it out */
function cleanHtml(html, picture) {
  const open = [];
  let out = '', at = 0, silent = '';
  const text = s => { if (!silent && out.length < MAX_HTML) out += esc(decode(s)); };
  const close = tag => { if (open.includes(tag)) { let t; do { t = open.pop(); out += '</' + t + '>'; } while (t !== tag); } };
  for (const m of html.matchAll(TOKEN)) {
    text(html.slice(at, m.index));
    at = m.index + m[0].length;
    if (!m[2]) continue;
    const end = m[1] === '/', name = m[2].toLowerCase();
    if (silent) { if (end && name === silent) silent = ''; continue; }
    if (SILENT.has(name)) { if (!end) silent = name; continue; }
    if (end) { if (TAGS[name]) close(TAGS[name]); continue; }
    if (out.length >= MAX_HTML) continue;
    if (name === 'br' || name === 'hr') { out += '<' + name + '>'; continue; }
    if (name === 'img') {
      const src = attribute(m[3], 'src'), id = PICTURE.exec(src), file = id && picture(id[1], src);
      if (!file) continue;
      const size = ['width', 'height'].map(k => [k, Number(attribute(m[3], k))]);
      const sizes = size.every(([, n]) => Number.isInteger(n) && n > 0 && n < 10000) ? size.map(([k, n]) => ' ' + k + '="' + n + '"').join('') : '';
      out += '<img src="/community/' + file + '" alt="' + esc(attribute(m[3], 'alt').slice(0, 200)) + '"' + sizes + ' loading="lazy" decoding="async">';
      continue;
    }
    const tag = TAGS[name];
    if (!tag) continue;
    if (tag === 'a') {
      const href = attribute(m[3], 'href');
      if (!/^https:\/\/[^\s"<>]+$/.test(href) || PICTURE.test(href) || open.includes('a')) continue; // e.g. the link around a picture
      out += '<a href="' + esc(href) + '" rel="nofollow ugc noopener">';
    } else out += '<' + tag + '>';
    open.push(tag);
  }
  text(html.slice(at));
  while (open.length) out += '</' + open.pop() + '>';
  return tidy(out.trim());
}
/* works on finished text of cleanHtml(): joins lines that were only wrapped while writing, removes tables and headings
   without content (their pictures are missing) */
function tidy(html) {
  return html.replace(/([^\n]{90,})<br>\n/g, '$1\n')
    .replace(/<table>(?:(?!<\/table>)[\s\S])*<\/table>/g, t => (/<td>\s*[^<\s]|<td>\s*<(?!\/td>)/.test(t) ? t : ''))
    .replace(/<h5>[^<]*<\/h5>\s*(?=<h[45]>|$)/g, '').replace(/<h4>[^<]*<\/h4>\s*(?=<h4>|$)/g, '').trim();
}

/* leaves out what the website shows itself: the first heading (the name) and the section "Download" */
function mainPart(html) {
  let rest = html.replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>/, '');
  const heads = [...rest.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)];
  const from = heads.findIndex(h => /^downloads?:?$/i.test(plain(h[2])));
  if (from >= 0) {
    const next = heads.slice(from + 1).find(h => h[1] <= heads[from][1]);
    rest = rest.slice(0, heads[from].index) + (next ? rest.slice(next.index) : '');
  }
  return rest;
}

/* first real sentence of a post, for add-ons whose addon.json could not be read */
function summary(html) {
  const list = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m => plain(m[1])).filter(t => t.length > 30 && !/^version\b/i.test(t));
  const first = list[0] || '';
  return first.length > 240 ? first.slice(0, 240).replace(/\s+\S*$/, '') + ' …' : first;
}

/* ---------- ZIP: only addon.json is unpacked, at most 1 MB ---------- */
function readManifest(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a ZIP file');
  const found = [];
  let p = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('damaged ZIP file');
    const nameLength = buf.readUInt16LE(p + 28), name = buf.toString('utf8', p + 46, p + 46 + nameLength);
    if (/^([^/]+\/)?addon\.json$/.test(name)) found.push({ name, method: buf.readUInt16LE(p + 10), size: buf.readUInt32LE(p + 20), at: buf.readUInt32LE(p + 42) });
    p += 46 + nameLength + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  const f = found.sort((a, b) => a.name.length - b.name.length)[0];
  if (!f) throw new Error('no addon.json in the ZIP');
  const start = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28), data = buf.subarray(start, start + f.size);
  if (f.method !== 0 && f.method !== 8) throw new Error('unknown compression');
  return JSON.parse((f.method ? zlib.inflateRawSync(data, { maxOutputLength: 1e6 }) : data).toString('utf8').replace(/^\uFEFF/, ''));
}

const short = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const codes = (v, re) => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && re.test(x)))].slice(0, 260) : []);
/* what the website shows of addon.json, every value checked */
function fromManifest(man, id, version) {
  if (!man || typeof man !== 'object' || man.id !== id || man.version !== version) throw new Error('addon.json names another ID or version');
  if (!man.author || !short(man.author.name, 40)) throw new Error('addon.json has no author');
  const languages = codes(man.languages, /^[a-z]{2}$/);
  if (!languages.includes('en')) throw new Error('English is missing in "languages" of addon.json');
  const texts = (o, max) => Object.fromEntries(languages.map(l => [l, short((o || {})[l], max)]).filter(([, t]) => t));
  return {
    names: texts(man.name, 80), texts: texts(man.text, 400), languages, regions: codes(man.regions, /^[A-Z]{2}$/),
    permissions: codes(man.permissions, /^[a-z]{2,20}$/), requires: codes(Object.keys(man.requires || {}), /^[a-z][a-z0-9]{1,23}$/),
    minCore: /^\d+\.\d+\.\d+$/.test(man.minCore) ? man.minCore : '',
  };
}

/* ---------- GitHub ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function download(url, max, headers) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const parts = [];
      let size = 0;
      for await (const part of r.body) { size += part.length; if (size > max) throw new Error('larger than ' + max / 1e6 + ' MB'); parts.push(part); }
      return Buffer.concat(parts);
    } catch (e) {
      if (i === 2 || /larger|HTTP 4/.test(e.message)) throw e;
      await wait(2000 * (i + 1));
    }
  }
}
async function discussions() {
  const list = [];
  for (let page = 1; page <= 50; page++) {
    const headers = { Accept: 'application/vnd.github.html+json', 'User-Agent': 'pinn-community-addons' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
    const part = JSON.parse(await download('https://api.github.com/repos/' + REPO + '/discussions?per_page=100&page=' + page, 50e6, headers));
    list.push(...part);
    if (part.length < 100) break;
  }
  return list;
}
const kind = b => (b.length < 12 ? '' : b.readUInt32BE(0) === 0x89504e47 ? 'png' : b.readUInt16BE(0) === 0xffd8 ? 'jpg' : b.toString('latin1', 0, 4) === 'GIF8' ? 'gif' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : '');

/* ---------- list ---------- */
async function collect({ list, folder, files = true, log = console.log }) {
  const img = path.join(folder, 'img'), index = path.join(folder, 'index.json');
  fs.mkdirSync(img, { recursive: true });
  const before = new Map((fs.existsSync(index) ? JSON.parse(fs.readFileSync(index, 'utf8')).addons : []).map(a => [a.number, a]));
  const used = new Set(), addons = [], ids = new Map();
  for (const d of list.filter(x => x.category && x.category.slug === 'add-ons' && x.state !== 'closed').sort((a, b) => a.number - b.number)) {
    const no = why => log('#' + d.number + ' left out: ' + why);
    const title = TITLE.exec(d.title.trim()), html = d.body_html || '';
    if (!title) { no('the title is not "<name> by <developer> <x.y.z>"'); continue; }
    const [, name, author, version] = title, zips = [...html.matchAll(ZIP_LINK)].filter(z => z[3] === version), zip = zips[zips.length - 1];
    if (!zip) { no('no ZIP called <id>-' + version + '.zip'); continue; }
    const id = zip[2], old = before.get(d.number), same = old && old.zip === zip[1] ? old : null;
    if (ids.has(id)) { no('the ID ' + id + ' belongs to #' + ids.get(id)); continue; }
    let facts = same && same.sha256 ? Object.fromEntries(['sha256', 'names', 'texts', 'languages', 'regions', 'permissions', 'requires', 'minCore'].map(k => [k, same[k]])) : null;
    if (!facts && files) {
      let data = null;
      try { data = await download(zip[1], MAX_ZIP); } catch (e) { log('#' + d.number + ': the ZIP cannot be loaded (' + e.message + '), listed without the facts of addon.json'); }
      if (data) try { facts = { sha256: crypto.createHash('sha256').update(data).digest('hex'), ...fromManifest(readManifest(data), id, version) }; } catch (e) { no(e.message); continue; }
    }
    ids.set(id, d.number);
    // pictures: the name is the ID GitHub gave the upload, so a known picture is never loaded twice
    const pictures = new Map();
    const body = mainPart(html);
    if (files) for (const m of body.matchAll(/<img\s[^>]*>/g)) {
      const src = attribute(m[0].slice(4), 'src'), key = (PICTURE.exec(src) || [])[1];
      if (!key || pictures.has(key) || pictures.size >= MAX_PICTURES) continue;
      let file = ['png', 'jpg', 'gif', 'webp'].map(x => key + '.' + x).find(f => fs.existsSync(path.join(img, f)));
      if (!file) try {
        const data = await download(src, MAX_PICTURE), type = kind(data);
        if (!type) throw new Error('not a picture');
        file = key + '.' + type;
        fs.writeFileSync(path.join(img, file), data);
      } catch (e) { log('#' + d.number + ': picture ' + key + ' left out (' + e.message + ')'); }
      if (file) { pictures.set(key, file); used.add(file); }
    }
    addons.push({
      id, version, name, author, number: d.number, url: 'https://github.com/' + REPO + '/discussions/' + d.number, zip: zip[1],
      created: d.created_at, updated: same ? same.updated : d.updated_at, summary: summary(body), picture: [...pictures.values()][0] || '',
      ...(facts || {}), html: cleanHtml(body, key => pictures.get(key) || ''),
    });
  }
  for (const f of fs.readdirSync(img)) if (!used.has(f)) fs.unlinkSync(path.join(img, f));
  fs.writeFileSync(index, JSON.stringify({ format: 1, addons }, null, 1) + '\n');
  log(addons.length + ' add-ons, ' + used.size + ' pictures');
  return addons;
}

module.exports = { cleanHtml, mainPart, summary, readManifest, fromManifest, collect };

if (require.main === module) {
  const args = process.argv.slice(2), at = args.indexOf('--discussions'), file = at >= 0 ? args.splice(at, 2)[1] : '';
  const folder = args.find(a => !a.startsWith('--'));
  if (!folder) { console.error('Usage: node .github/scripts/community-addons.js <folder>'); process.exit(1); }
  (async () => collect({ list: file ? JSON.parse(fs.readFileSync(file, 'utf8')) : await discussions(), folder, files: !args.includes('--no-files') }))()
    .catch(e => { console.error(e); process.exit(1); });
}
