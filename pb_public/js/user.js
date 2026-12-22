/* pinn. – Logged-in user and family profiles (js/user.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the logged-in profile and its role (PINN_USERS, LS_SESSION_ONLY, SS_SESSION_ALIVE, lastLoginPassword, currentUser, isCurrentUserAdmin, isCurrentUserMainAdmin), postJson for own server routes, and the link between profiles and family members (familyProfiles, loadFamilyProfiles, profileForMember, unlinkedProfiles, currentMember). */

/* ==========================================================
   Login (profiles from the "profiles" collection, until 2.0.0 "benutzer", see pb_hooks/users.pb.js)
   ========================================================== */
const PINN_USERS = 'profiles';

/* Since 2.0.0 the collections and fields of the database have English names, and the core uses them (stage E1).
   Records that the app reads straight from the database (profiles, documents, contract documents, recipe images)
   still offer their former field names for add-ons not adapted to 2.0: as aliases on the record (not enumerable, so
   they are never saved or sent; currentUser(), familyProfiles), or as a copy with the former names (dbFormer) and back
   (dbNew) for add-ons that kept their own objects. The core itself never reads a former name. */
const DB_FORMER_FIELDS = {
  profiles: { familie: 'family', rolle: 'role', mitglied: 'member', push_einstellungen: 'push_settings', systemrechte: 'system_rights', design_einstellungen: 'design_settings' },
  documents: { dateien: 'files', titel: 'title', kategorie: 'category', mitglied: 'member', datum: 'date', aussteller: 'issuer', betrag: 'amount', kaufdatum: 'purchase_date', gewaehrleistung_bis: 'statutory_warranty_until', garantie_bis: 'warranty_until', gueltig_bis: 'valid_until', erinnern: 'remind', notiz: 'note', groesse: 'size', erstellt_von: 'created_by', sichtbar: 'visible', kasse: 'fund', familie: 'family' },
  finance_documents: { datei: 'file', bezug: 'reference', typ: 'type', datum: 'date', groesse: 'size', erstellt_von: 'created_by', familie: 'family', kasse: 'fund' },
  recipe_images: { bild: 'image', familie: 'family' },
};
// Values with English names since 2.0.0 (stage D2): the former field name gives the former value (add-ons compare
// currentUser().rolle with 'gast', 'mitglied', 'hauptadmin'), the English field the stored one ('guest' …).
// { kind: { former field: { former value: English value } } }
const DB_FORMER_VALUES = {
  profiles: { rolle: { hauptadmin: 'main_admin', mitglied: 'member', gast: 'guest' } },
};
function dbValueMap(kind, old, back) {
  const m = (DB_FORMER_VALUES[kind] || {})[old];
  if (!m) return null;
  if (!back) return m;
  const out = {};
  Object.keys(m).forEach(k => { out[m[k]] = k; });
  return out;
}
function dbMapValue(map, v) { return (map && typeof v === 'string' && Object.prototype.hasOwnProperty.call(map, v)) ? map[v] : v; }
function dbAliases(rec, kind) {
  const map = DB_FORMER_FIELDS[kind];
  if (!rec || typeof rec !== 'object' || !map) return rec;
  Object.keys(map).forEach(old => {
    if (Object.prototype.hasOwnProperty.call(rec, old)) return;
    const newName = map[old];
    const toFormer = dbValueMap(kind, old, true);
    const toNew = dbValueMap(kind, old, false);
    try {
      Object.defineProperty(rec, old, { configurable: true, enumerable: false, get() { return dbMapValue(toFormer, rec[newName]); }, set(v) { rec[newName] = dbMapValue(toNew, v); } });
    } catch (e) { /* frozen record */ }
  });
  return rec;
}
function dbFormer(rec, kind) {
  const map = DB_FORMER_FIELDS[kind] || {};
  const out = Object.assign({}, rec || {});
  Object.keys(map).forEach(old => { if (map[old] in out && !(old in out)) { out[old] = dbMapValue(dbValueMap(kind, old, true), out[map[old]]); delete out[map[old]]; } });
  return out;
}
function dbNew(obj, kind) {
  const map = DB_FORMER_FIELDS[kind] || {};
  const out = {};
  Object.keys(obj || {}).forEach(k => {
    const own = Object.prototype.hasOwnProperty.call(map, k);
    out[own ? map[k] : k] = own ? dbMapValue(dbValueMap(kind, k, false), obj[k]) : obj[k];
  });
  return out;
}
function dbField(kind, old) {
  const map = DB_FORMER_FIELDS[kind] || {};
  return Object.prototype.hasOwnProperty.call(map, old) ? map[old] : old;
}
const LS_SESSION_ONLY = 'pinn.sessionOnly';
const SS_SESSION_ALIVE = 'pinn.sessionAlive';
let lastLoginPassword = null; // only in memory, for the forced password change right after logging in

function currentUser() {
  return dbAliases(pb.authStore.record || pb.authStore.model || null, 'profiles');
}
// admin of the own family (several per family possible)
function isCurrentUserAdmin() {
  const u = currentUser();
  return !!(u && u.role === 'admin' && u.family);
}
// main admin (manages the families, belongs to none itself)
function isCurrentUserMainAdmin() {
  const u = currentUser();
  return !!(u && u.role === 'main_admin');
}

// Send JSON to an own server route; throws an understandable message on errors.
async function postJson(url, payload) {
  const res = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(body.error || body.message || tk('common.actionFailed'));
  return body;
}

/* ==========================================================
   Profiles <-> family members
   Every family member has exactly one profile (field "mitglied" in the profile = ID of the member).
   ========================================================== */
let familyProfiles = []; // all profiles, most recently loaded from the server
async function loadFamilyProfiles() {
  try {
    familyProfiles = (await pb.collection(PINN_USERS).getFullList({ sort: 'username' })).map(p => dbAliases(p, 'profiles'));
    try { localStorage.setItem('pinn.profileCache', JSON.stringify({ family: (currentUser() && currentUser().family) || '', list: familyProfiles })); } catch (e2) { /* ignore */ }
    try { if (familyRecordId) { applyRoleRestrictions(); } } catch (e4) { /* app not fully built yet */ }
    return true;
  } catch (e) {
    // offline: keep the last state or take the cached one
    if (!familyProfiles.length) {
      try {
        const c = JSON.parse(localStorage.getItem('pinn.profileCache') || 'null');
        if (c && c.family === ((currentUser() && currentUser().family) || '') && Array.isArray(c.list)) familyProfiles = c.list.map(p => dbAliases(p, 'profiles'));
      } catch (e3) { /* ignore */ }
    }
    return false;
  }
}
function profileForMember(memberId) {
  return memberId ? (familyProfiles.find(p => p.member === memberId) || null) : null;
}
// profiles that are not (yet) linked to an existing family member
function unlinkedProfiles() {
  return familyProfiles.filter(p => p.role !== 'guest' && (!p.member || !memberById(p.member)));
}
// family member of the logged-in profile (or null)
function currentMember() {
  const u = currentUser();
  if (!u) return null;
  const p = familyProfiles.find(x => x.id === u.id);
  const mid = (p && p.member) || u.member;
  return mid ? (memberById(mid) || null) : null;
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('user');
