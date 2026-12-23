// Hayat Server: AI + تسليم الورديات + غرفة العمليات
// يحتاج: D1 binding باسم DB، وSecrets: TOKEN_SECRET و ADMIN_PIN و GEMINI_KEY
const MODEL = 'gemini-4-hydrogen';
const ORIGIN = 'https://mahmoudhamdi1-collab.github.io';
const TZ = 'Africa/Cairo', SHIFTS = ['A', 'B', 'C'], H36 = 36 * 3600e3, DAY = 24 * 3600e3, TOKEN_TTL = 12 * 3600e3;
const CORS = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
const enc = new TextEncoder(), dec = new TextDecoder();
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const fail = (s, error) => json({ error }, s);

// ---------- الوردية بتوقيت القاهرة ----------
const cairoHour = ts => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(ts)) % 24;
const shiftOf = ts => SHIFTS[Math.floor(cairoHour(ts) / 8)];
const nextShift = s => SHIFTS[(SHIFTS.indexOf(s) + 1) % 3], prevShift = s => SHIFTS[(SHIFTS.indexOf(s) + 2) % 3];

// ---------- تشفير ----------
const toHex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const fromHex = h => Uint8Array.from(h.match(/../g) || [], x => parseInt(x, 16));
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hmacKey = s => crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
async function signToken(env, p) { const body = b64u(enc.encode(JSON.stringify(p))); return body + '.' + b64u(await crypto.subtle.sign('HMAC', await hmacKey(env.TOKEN_SECRET), enc.encode(body))); }
async function verifyToken(env, t) {
  try {
    const [body, sig] = t.split('.'); if (!body || !sig) return null;
    if (!await crypto.subtle.verify('HMAC', await hmacKey(env.TOKEN_SECRET), unb64u(sig), enc.encode(body))) return null;
    const p = JSON.parse(dec.decode(unb64u(body))); return p.e > Date.now() ? p : null;
  } catch { return null; }
}
async function safeEq(a, b) {
  const [x, y] = (await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(String(s)))))).map(d => new Uint8Array(d));
  let d = 0; for (let i = 0; i < 32; i++) d |= x[i] ^ y[i]; return d === 0;
}
async function hashPin(pin, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return toHex(salt) + ':' + toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256));
}
const DUMMY = '00'.repeat(16) + ':' + '00'.repeat(32);
const verifyPin = async (pin, stored) => safeEq(await hashPin(pin, stored.split(':')[0]), stored);
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);

// ---------- قاعدة البيانات ----------
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pin TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, from_id INTEGER NOT NULL, from_name TEXT NOT NULL, from_shift TEXT NOT NULL, to_shift TEXT, urgent INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, has_img INTEGER NOT NULL DEFAULT 0, img TEXT)`,
  `CREATE INDEX IF NOT EXISTS idx_msg_kind_id ON messages(kind, id)`,
  `CREATE TABLE IF NOT EXISTS acks(msg_id INTEGER NOT NULL, user_id INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(msg_id, user_id))`,
  `CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS attempts(k TEXT NOT NULL, ts INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_att ON attempts(k, ts)`,
  `CREATE TABLE IF NOT EXISTS ink_returns(id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL UNIQUE, ts INTEGER NOT NULL, user_id INTEGER NOT NULL, user_name TEXT NOT NULL, shift TEXT NOT NULL, shift_date TEXT NOT NULL, design TEXT NOT NULL, batch TEXT NOT NULL, pantone TEXT NOT NULL, pkey TEXT NOT NULL, machine TEXT NOT NULL, weight_g INTEGER NOT NULL CHECK(weight_g>0), notes TEXT NOT NULL DEFAULT '', has_photo INTEGER NOT NULL DEFAULT 0, photo TEXT, status TEXT NOT NULL DEFAULT 'active', void_reason TEXT, void_by TEXT, void_ts INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_ir_key ON ink_returns(pkey, status)`,
  `CREATE TABLE IF NOT EXISTS ink_dispenses(id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL UNIQUE, ts INTEGER NOT NULL, user_id INTEGER NOT NULL, user_name TEXT NOT NULL, shift TEXT NOT NULL, shift_date TEXT NOT NULL, return_id INTEGER NOT NULL REFERENCES ink_returns(id), weight_g INTEGER NOT NULL CHECK(weight_g>0), new_design TEXT NOT NULL, new_batch TEXT NOT NULL, new_pantone TEXT NOT NULL, new_pkey TEXT NOT NULL, machine TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', converted INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', void_reason TEXT, void_by TEXT, void_ts INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_id_ret ON ink_dispenses(return_id, status)`,
  `CREATE TABLE IF NOT EXISTS ink_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, user_id INTEGER NOT NULL, user_name TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, action TEXT NOT NULL, reason TEXT, before TEXT, after TEXT)`,
  `CREATE TABLE IF NOT EXISTS ink_counts(id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL UNIQUE, ts INTEGER NOT NULL, count_date TEXT NOT NULL, user_id INTEGER NOT NULL, user_name TEXT NOT NULL, note TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS ink_count_lines(id INTEGER PRIMARY KEY AUTOINCREMENT, count_id INTEGER NOT NULL REFERENCES ink_counts(id), return_id INTEGER REFERENCES ink_returns(id), pantone TEXT NOT NULL, design TEXT NOT NULL DEFAULT '', batch TEXT NOT NULL DEFAULT '', system_g INTEGER NOT NULL, actual_g INTEGER NOT NULL CHECK(actual_g>=0), diff_g INTEGER NOT NULL, result TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_cl_count ON ink_count_lines(count_id)`,
  `CREATE TABLE IF NOT EXISTS ink_adjustments(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, return_id INTEGER NOT NULL REFERENCES ink_returns(id), count_line_id INTEGER NOT NULL UNIQUE REFERENCES ink_count_lines(id), delta_g INTEGER NOT NULL, reason TEXT NOT NULL, admin_id INTEGER NOT NULL, admin_name TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_adj_ret ON ink_adjustments(return_id)`,
  `CREATE TABLE IF NOT EXISTS profiles(user_id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, shift TEXT NOT NULL, type TEXT NOT NULL, duty TEXT NOT NULL DEFAULT 'work')`,
  `CREATE TABLE IF NOT EXISTS presence(env TEXT NOT NULL, id INTEGER NOT NULL, state TEXT, verified INTEGER, contact INTEGER, accuracy INTEGER, source TEXT, entered INTEGER, exited INTEGER, duty TEXT, PRIMARY KEY(env,id))`,
  `CREATE TABLE IF NOT EXISTS presence_events(id INTEGER PRIMARY KEY AUTOINCREMENT, env TEXT NOT NULL, emp INTEGER NOT NULL, type TEXT NOT NULL, ts INTEGER NOT NULL)`
];
let ready = null;
const init = env => ready ||= env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))).catch(e => { ready = null; throw e; });
const isLocked = async env => (await env.DB.prepare(`SELECT v FROM settings WHERE k='locked'`).first())?.v === '1';
async function limited(env, key, max, windowMs, now) {   // true لو تجاوز الحد، ويسجّل المحاولة
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE k=? AND ts>?').bind(key, now - windowMs).first();
  if ((c?.n || 0) >= max) return true;
  await env.DB.prepare('INSERT INTO attempts(k,ts) VALUES(?,?)').bind(key, now).run(); return false;
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (req.headers.get('Origin') !== ORIGIN) return fail(403, 'forbidden');
    if (!env.DB || !env.TOKEN_SECRET || !env.ADMIN_PIN) return fail(500, 'server_not_configured');
    try { await init(env); return await route(req, env); } catch (e) { console.error(e); return fail(500, 'server_error'); }
  }
};

async function authed(req, env) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''), p = t && await verifyToken(env, t);
  if (!p) return null;
  if (p.r === 'tech') { const u = await env.DB.prepare('SELECT active FROM users WHERE id=?').bind(p.u).first(); if (!u || !u.active) return null; }
  return p;
}

async function route(req, env) {
  const url = new URL(req.url), p = url.pathname, now = Date.now();
  if ((+req.headers.get('content-length') || 0) > 6e6) return fail(413, 'too_large');
  if (p === '/auth/login' && req.method === 'POST') return login(req, env, now);
  const me = await authed(req, env); if (!me) return fail(401, 'unauthorized');
  let b = null; if (req.method === 'POST') { b = await req.json().catch(() => null); if (!b || typeof b !== 'object') return fail(400, 'bad_json'); }
  const admin = me.r === 'admin';
  if (p === '/ai' && b) return ai(me, b, env, now);
  if (p === '/api/transcribe' && b) return transcribe(me, b, env, now);
  if (p === '/api/poll' && req.method === 'GET') return poll(me, url, env, now);
  if (p === '/api/inbox' && req.method === 'GET') return inbox(me, env, now);
  if (p === '/api/send' && b) return send(me, b, env, now);
  if (p === '/api/ack' && b) return ack(me, b, env, now);
  if (p === '/api/img' && req.method === 'GET') return img(me, url, env, now);
  if (p.startsWith('/api/admin/')) {
    if (!admin) return fail(403, 'forbidden');
    if (p === '/api/admin/log' && req.method === 'GET') return adminLog(url, env);
    if (p === '/api/admin/lock' && b) { await env.DB.prepare(`INSERT INTO settings(k,v) VALUES('locked',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v`).bind(b.locked ? '1' : '0').run(); return json({ locked: !!b.locked }); }
    if (p === '/api/admin/users' && req.method === 'GET') return json({ users: (await env.DB.prepare('SELECT id,name,active,created FROM users ORDER BY name').all()).results });
    if (p === '/api/admin/users' && b) return adminUsers(b, env, now);
  }
  if (p.startsWith('/api/presence/')) return presence(me, p, b, env, now);
  if (p.startsWith('/api/ink/')) return inkRoute(me, p, req, url, b, env, now);
  return fail(404, 'not_found');
}

async function login(req, env, now) {
  const b = await req.json().catch(() => null) || {}, name = clean(b.name, 40), pin = String(b.pin ?? '').slice(0, 64);
  if (!name || !pin) return fail(400, 'missing');
  const kN = 'n:' + name.toLowerCase(), kI = 'i:' + (req.headers.get('CF-Connecting-IP') || 'x'), since = now - 15 * 60e3;
  const c = await env.DB.prepare('SELECT SUM(k=?) AS n, SUM(k=?) AS i FROM attempts WHERE ts>? AND k IN (?,?)').bind(kN, kI, since, kN, kI).first();
  if ((c?.n || 0) >= 5 || (c?.i || 0) >= 30) return fail(429, 'too_many_attempts');
  let user = null;
  if (name.toLowerCase() === 'admin') { if (await safeEq(pin, env.ADMIN_PIN)) user = { id: 0, name: 'admin', role: 'admin' }; }
  else {
    const r = await env.DB.prepare('SELECT id,name,pin,active FROM users WHERE name=?').bind(name).first(), ok = await verifyPin(pin, r?.pin || DUMMY);
    if (r && r.active && ok) user = { id: r.id, name: r.name, role: 'tech' };
  }
  if (!user) { await env.DB.prepare('INSERT INTO attempts(k,ts) VALUES(?,?),(?,?)').bind(kN, now, kI, now).run(); return fail(401, 'bad_credentials'); }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE k=? OR ts<?').bind(kN, now - DAY),
    env.DB.prepare('DELETE FROM messages WHERE ts<?').bind(now - 90 * DAY),
    env.DB.prepare('DELETE FROM acks WHERE msg_id NOT IN (SELECT id FROM messages)')
  ]);
  const exp = now + TOKEN_TTL;
  return json({ token: await signToken(env, { u: user.id, n: user.name, r: user.role, e: exp }), me: user, exp });
}

const MCOLS = 'id,ts,kind,from_name,from_shift,to_shift,urgent,text,has_img';
async function poll(me, url, env, now) {
  const since = Math.max(0, parseInt(url.searchParams.get('since')) || 0), cur = shiftOf(now);
  const chat = since
    ? await env.DB.prepare(`SELECT ${MCOLS} FROM messages WHERE kind IN ('chat','announce') AND id>? ORDER BY id LIMIT 100`).bind(since).all()
    : await env.DB.prepare(`SELECT * FROM (SELECT ${MCOLS} FROM messages WHERE kind IN ('chat','announce') ORDER BY id DESC LIMIT 50) ORDER BY id`).all();
  let box = [];
  if (me.r !== 'admin') box = (await env.DB.prepare(`SELECT ${MCOLS} FROM messages m WHERE ((kind='handover' AND to_shift=? AND ts>?) OR (kind='announce' AND urgent=1 AND ts>?)) AND from_id<>? AND NOT EXISTS (SELECT 1 FROM acks a WHERE a.msg_id=m.id AND a.user_id=?) ORDER BY id LIMIT 20`).bind(cur, now - H36, now - DAY, me.u, me.u).all()).results;
  return json({ now, shift: cur, locked: await isLocked(env), inbox: box, chat: chat.results });
}
async function inbox(me, env, now) {
  const cur = shiftOf(now);
  return json({ shift: cur, items: (await env.DB.prepare(`SELECT ${MCOLS}, EXISTS(SELECT 1 FROM acks a WHERE a.msg_id=m.id AND a.user_id=?) AS acked FROM messages m WHERE kind='handover' AND to_shift=? AND ts>? ORDER BY id DESC LIMIT 30`).bind(me.u, cur, now - H36).all()).results });
}
async function send(me, b, env, now) {
  const text = clean(b.text, 2000), kind = b.kind; if (!text) return fail(400, 'empty');
  let image = null;
  if (b.img) { if (typeof b.img !== 'string' || b.img.length > 600000 || !JPEG_RE.test(b.img)) return fail(400, 'bad_image'); image = b.img; }
  if ((await env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE from_id=? AND ts>?').bind(me.u, now - 60e3).first()).n >= 15) return fail(429, 'slow_down');
  const cur = shiftOf(now); let to = null, urgent = 0;
  if (me.r === 'admin') { if (!['announce', 'chat'].includes(kind)) return fail(403, 'forbidden'); urgent = kind === 'announce' && b.urgent ? 1 : 0; }
  else if (kind === 'handover') { to = b.to; if (!(to === nextShift(cur) || to === prevShift(cur))) return fail(400, 'bad_target'); }
  else if (kind === 'chat') { if (await isLocked(env)) return fail(403, 'locked'); }
  else return fail(403, 'forbidden');
  const r = await env.DB.prepare('INSERT INTO messages(ts,kind,from_id,from_name,from_shift,to_shift,urgent,text,has_img,img) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(now, kind, me.u, me.n, me.r === 'admin' ? '-' : cur, to, urgent, text, image ? 1 : 0, image).run();
  return json({ id: r.meta.last_row_id });
}
async function ack(me, b, env, now) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Number.isInteger).slice(0, 20);
  if (ids.length) await env.DB.batch(ids.map(id => env.DB.prepare('INSERT OR IGNORE INTO acks(msg_id,user_id,ts) SELECT id,?,? FROM messages WHERE id=?').bind(me.u, now, id)));
  return json({ ok: true });
}
async function img(me, url, env, now) {
  const m = await env.DB.prepare('SELECT kind,from_id,to_shift,img FROM messages WHERE id=? AND has_img=1').bind(parseInt(url.searchParams.get('id')) || 0).first();
  if (!m) return fail(404, 'not_found');
  if (me.r !== 'admin' && m.kind === 'handover' && m.from_id !== me.u && m.to_shift !== shiftOf(now)) return fail(403, 'forbidden');
  return json({ img: m.img });
}
async function adminLog(url, env) {
  const before = parseInt(url.searchParams.get('before')) || 9e15, kind = ['handover', 'chat', 'announce'].includes(url.searchParams.get('kind')) ? url.searchParams.get('kind') : null;
  return json({ items: (await env.DB.prepare(`SELECT m.id,m.ts,m.kind,m.from_name,m.from_shift,m.to_shift,m.urgent,m.text,m.has_img,
    (SELECT COUNT(*) FROM acks a WHERE a.msg_id=m.id) AS acks,
    (SELECT group_concat(u.name, '، ') FROM acks a JOIN users u ON u.id=a.user_id WHERE a.msg_id=m.id) AS ackers
    FROM messages m WHERE m.id<? AND (? IS NULL OR m.kind=?) ORDER BY m.id DESC LIMIT 50`).bind(before, kind, kind).all()).results });
}
async function adminUsers(b, env, now) {
  const act = b.action, name = clean(b.name, 40), pinOk = /^[0-9A-Za-z]{6,12}$/.test(String(b.pin ?? ''));
  if (act === 'create') {
    if (name.length < 2 || name.toLowerCase() === 'admin') return fail(400, 'bad_name');
    if (!pinOk) return fail(400, 'bad_pin');
    try { await env.DB.prepare('INSERT INTO users(name,pin,active,created) VALUES(?,?,1,?)').bind(name, await hashPin(String(b.pin)), now).run(); }
    catch { return fail(409, 'exists'); }
    return json({ ok: true });
  }
  const id = Number(b.id); if (!Number.isInteger(id) || id <= 0) return fail(400, 'bad_id');
  if (act === 'disable' || act === 'enable') { await env.DB.prepare('UPDATE users SET active=? WHERE id=?').bind(act === 'enable' ? 1 : 0, id).run(); return json({ ok: true }); }
  if (act === 'reset') { if (!pinOk) return fail(400, 'bad_pin'); await env.DB.prepare('UPDATE users SET pin=? WHERE id=?').bind(await hashPin(String(b.pin)), id).run(); return json({ ok: true }); }
  return fail(400, 'bad_action');
}


// ================= المرتجعات وصرف الأحبار =================
const MACHINES = ['N1', 'M1', 'M2', 'V1', 'V2', 'Strip'];
const JPEG_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const cairoDate = ts => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(ts);
const pKey = s => String(s).toUpperCase().replace(/PANTONE/g, '').replace(/[\s._-]+/g, '').replace(/^P(?=\d)/, '').replace(/C$/, '');
function gramsOf(v) {
  const s = String(v ?? '').trim().replace(',', '.'); if (!/^\d{1,6}(\.\d{1,3})?$/.test(s)) return null;
  const g = Math.round(parseFloat(s) * 1000); return g > 0 && g <= 1000000 ? g : null;
}
const REM = `r.weight_g - COALESCE((SELECT SUM(d.weight_g) FROM ink_dispenses d WHERE d.return_id=r.id AND d.status='active'),0) + COALESCE((SELECT SUM(a.delta_g) FROM ink_adjustments a WHERE a.return_id=r.id),0)`;
const RCOLS = `r.id,r.ts,r.shift,r.shift_date,r.user_name,r.design,r.batch,r.pantone,r.machine,r.weight_g,r.notes,r.has_photo,r.status,r.void_reason`;
const DCOLS = `d.id,d.ts,d.shift,d.shift_date,d.user_name,d.return_id,d.weight_g,d.new_design,d.new_batch,d.new_pantone,d.machine,d.notes,d.converted,d.status,d.void_reason,r.design AS o_design,r.batch AS o_batch,r.pantone AS o_pantone`;
const okUuid = u => /^[A-Za-z0-9-]{8,64}$/.test(u);
function validReturn(it) {
  if (!it || typeof it !== 'object') return { error: 'bad_field' };
  const uuid = clean(it.uuid, 64); if (!okUuid(uuid)) return { error: 'bad_uuid' };
  const design = clean(it.design, 40), batch = clean(it.batch, 40), pantone = clean(it.pantone, 40);
  if (!design || !batch || !pantone) return { error: 'bad_field' };
  if (!MACHINES.includes(it.machine)) return { error: 'bad_machine' };
  const w = gramsOf(it.weight); if (!w) return { error: 'bad_weight' };
  let photo = null; if (it.img) { if (typeof it.img !== 'string' || it.img.length > 600000 || !JPEG_RE.test(it.img)) return { error: 'bad_image' }; photo = it.img; }
  return { uuid, design, batch, pantone, pkey: pKey(pantone), machine: it.machine, weight_g: w, notes: clean(it.notes, 1000), photo };
}
async function inkRoute(me, p, req, url, b, env, now) {
  const post = req.method === 'POST';
  if (p === '/api/ink/returns' && post) return inkReturns(me, b, env, now);
  if (p === '/api/ink/dispenses' && post) return inkDispense(me, b, env, now);
  if (p === '/api/ink/lots' && !post) return inkLots(url, env, false);
  if (p === '/api/ink/mine' && !post) return inkMine(me, env, now);
  if (p === '/api/ink/reuse' && !post) return inkReuse(url, env);
  if (p === '/api/ink/photo' && !post) { const r = await env.DB.prepare('SELECT photo FROM ink_returns WHERE id=? AND has_photo=1').bind(parseInt(url.searchParams.get('id')) || 0).first(); return r ? json({ img: r.photo }) : fail(404, 'not_found'); }
  if (p.startsWith('/api/ink/admin/')) {
    if (me.r !== 'admin') return fail(403, 'forbidden');
    if (p === '/api/ink/admin/returns' && !post) return adminReturns(url, env);
    if (p === '/api/ink/admin/dispenses' && !post) return adminDispenses(url, env);
    if (p === '/api/ink/admin/inventory' && !post) return adminInventory(url, env);
    if (p === '/api/ink/admin/summary' && !post) return adminSummary(env);
    if (p === '/api/ink/admin/lots' && !post) return inkLots(url, env, url.searchParams.get('all') === '1');
    if (p === '/api/ink/admin/count-sheet' && !post) return adminCountSheet(env);
    if (p === '/api/ink/admin/counts' && post) return adminCount(me, b, env, now);
    if (p === '/api/ink/admin/counts' && !post) return adminCounts(url, env);
    if (p === '/api/ink/admin/count' && !post) return adminCountDetail(parseInt(url.searchParams.get('id')) || 0, env);
    if (p === '/api/ink/admin/adjust' && post) return adminAdjust(me, b, env, now);
    if (p === '/api/ink/admin/activity' && !post) return adminActivity(url, env, now);
    if (p === '/api/ink/admin/report' && !post) return adminReport(url, env, now);
    if (p === '/api/ink/admin/analytics' && !post) return adminAnalytics(url, env, now);
    if (p === '/api/ink/admin/ai-report' && post) return adminAiReport(me, b, env, now);
    if (p === '/api/ink/admin/audit' && !post) return json({ items: (await env.DB.prepare('SELECT * FROM ink_audit WHERE id<? ORDER BY id DESC LIMIT 50').bind(parseInt(url.searchParams.get('before')) || 9e15).all()).results });
    if (p === '/api/ink/admin/void' && post) return adminVoid(me, b, env, now);
    if (p === '/api/ink/admin/edit' && post) return adminEdit(me, b, env, now);
  }
  return fail(404, 'not_found');
}
async function inkReturns(me, b, env, now) {
  const items = b.items; if (!Array.isArray(items) || !items.length || items.length > 20) return fail(400, 'bad_items');
  if (await limited(env, 'ink:' + me.u, 60, 60e3, now)) return fail(429, 'slow_down');
  const rows = [], seen = new Set();
  for (let i = 0; i < items.length; i++) { const v = validReturn(items[i]); if (v.error || seen.has(v.uuid)) return json({ error: v.error || 'bad_uuid', index: i }, 400); seen.add(v.uuid); rows.push(v); }
  const shift = shiftOf(now), date = cairoDate(now), warn = {};
  const recent = (await env.DB.prepare('SELECT uuid,pkey,batch,weight_g FROM ink_returns WHERE user_id=? AND ts>?').bind(me.u, now - 10 * 60e3).all()).results;
  for (const v of rows) if (recent.some(r => r.uuid !== v.uuid && r.pkey === v.pkey && r.batch === v.batch && r.weight_g === v.weight_g)) warn[v.uuid] = ['possible_duplicate'];
  const st = [];
  for (const v of rows) {
    st.push(env.DB.prepare('INSERT OR IGNORE INTO ink_returns(uuid,ts,user_id,user_name,shift,shift_date,design,batch,pantone,pkey,machine,weight_g,notes,has_photo,photo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(v.uuid, now, me.u, me.n, shift, date, v.design, v.batch, v.pantone, v.pkey, v.machine, v.weight_g, v.notes, v.photo ? 1 : 0, v.photo));
    st.push(env.DB.prepare(`INSERT INTO ink_audit(ts,user_id,user_name,entity,entity_id,action,after) SELECT ?,?,?,'return',id,'create',? FROM ink_returns r WHERE uuid=? AND NOT EXISTS (SELECT 1 FROM ink_audit a WHERE a.entity='return' AND a.entity_id=r.id AND a.action='create')`).bind(now, me.u, me.n, JSON.stringify({ design: v.design, batch: v.batch, pantone: v.pantone, machine: v.machine, weight_g: v.weight_g, notes: v.notes }), v.uuid));
  }
  const res = await env.DB.batch(st), out = [];
  const got = new Map((await env.DB.prepare(`SELECT id,uuid,user_id FROM ink_returns WHERE uuid IN (${rows.map(() => '?').join(',')})`).bind(...rows.map(r => r.uuid)).all()).results.map(r => [r.uuid, r]));
  for (let i = 0; i < rows.length; i++) { const r = got.get(rows[i].uuid); out.push({ uuid: rows[i].uuid, id: r.user_id === me.u ? r.id : null, duplicate: res[i * 2].meta.changes !== 1, warnings: warn[rows[i].uuid] || [] }); }
  return json({ results: out, shift, date });
}
async function inkDispense(me, b, env, now) {
  const uuid = clean(b.uuid, 64), rid = Number(b.return_id), g = gramsOf(b.weight), nd = clean(b.new_design, 40), nb = clean(b.new_batch, 40), np = clean(b.new_pantone, 40);
  if (!okUuid(uuid)) return fail(400, 'bad_uuid'); if (!Number.isInteger(rid) || rid <= 0) return fail(400, 'no_lot');
  if (!g) return fail(400, 'bad_weight'); if (!nd || !nb || !np) return fail(400, 'bad_field'); if (!MACHINES.includes(b.machine)) return fail(400, 'bad_machine');
  if (await limited(env, 'ink:' + me.u, 60, 60e3, now)) return fail(429, 'slow_down');
  const remaining = async () => (await env.DB.prepare(`SELECT ${REM} AS rem FROM ink_returns r WHERE r.id=?`).bind(rid).first())?.rem;
  const ex = await env.DB.prepare('SELECT id,user_id FROM ink_dispenses WHERE uuid=?').bind(uuid).first();
  if (ex) return json({ id: ex.user_id === me.u ? ex.id : null, duplicate: true, remaining_g: await remaining() });
  const src = await env.DB.prepare(`SELECT pkey FROM ink_returns WHERE id=? AND status='active'`).bind(rid).first(); if (!src) return fail(404, 'no_lot');
  const npk = pKey(np), conv = npk !== src.pkey ? 1 : 0, notes = clean(b.notes, 1000);
  let res; try {
    res = await env.DB.batch([
      env.DB.prepare(`INSERT INTO ink_dispenses(uuid,ts,user_id,user_name,shift,shift_date,return_id,weight_g,new_design,new_batch,new_pantone,new_pkey,machine,notes,converted) SELECT ?,?,?,?,?,?,r.id,?,?,?,?,?,?,?,? FROM ink_returns r WHERE r.id=? AND r.status='active' AND (${REM}) >= ?`).bind(uuid, now, me.u, me.n, shiftOf(now), cairoDate(now), g, nd, nb, np, npk, b.machine, notes, conv, rid, g),
      env.DB.prepare(`INSERT INTO ink_audit(ts,user_id,user_name,entity,entity_id,action,after) SELECT ?,?,?,'dispense',id,'create',? FROM ink_dispenses WHERE uuid=?`).bind(now, me.u, me.n, JSON.stringify({ return_id: rid, weight_g: g, new_design: nd, new_batch: nb, new_pantone: np, machine: b.machine, converted: conv }), uuid)]);
  } catch (e) { if (/UNIQUE/i.test(String(e))) return json({ duplicate: true, remaining_g: await remaining() }); throw e; }
  if (res[0].meta.changes !== 1) {
    const avail = await remaining();
    await env.DB.prepare(`INSERT INTO ink_audit(ts,user_id,user_name,entity,entity_id,action,after) VALUES(?,?,?,'dispense',?,'rejected_overdispense',?)`).bind(now, me.u, me.n, rid, JSON.stringify({ requested_g: g, available_g: avail })).run();
    return json({ error: 'insufficient', available_g: avail }, 409);
  }
  const id = (await env.DB.prepare('SELECT id FROM ink_dispenses WHERE uuid=?').bind(uuid).first()).id;
  return json({ id, duplicate: false, converted: !!conv, remaining_g: await remaining() });
}
function searchCond(url, cols, params, c) {
  const q = clean(url.searchParams.get('q'), 40);
  if (q) { c.push('(' + cols.map(x => `instr(lower(${x}),lower(?))>0`).join(' OR ') + ')'); cols.forEach(() => params.push(q)); }
}
function commonFilters(url, t, params, c) {
  const sh = url.searchParams.get('shift'), mc = url.searchParams.get('machine'), us = clean(url.searchParams.get('user'), 40), f = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (SHIFTS.includes(sh)) { c.push(`${t}.shift=?`); params.push(sh); }
  if (MACHINES.includes(mc)) { c.push(`${t}.machine=?`); params.push(mc); }
  if (us) { c.push(`instr(lower(${t}.user_name),lower(?))>0`); params.push(us); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(f || '')) { c.push(`${t}.shift_date>=?`); params.push(f); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to || '')) { c.push(`${t}.shift_date<=?`); params.push(to); }
  const before = parseInt(url.searchParams.get('before')); if (before) { c.push(`${t}.id<?`); params.push(before); }
}
async function inkLots(url, env, all) {
  const c = [`r.status='active'`], p = []; searchCond(url, ['r.design', 'r.batch', 'r.pantone'], p, c);
  return json({ items: (await env.DB.prepare(`SELECT * FROM (SELECT r.id,r.ts,r.shift,r.shift_date,r.user_name,r.design,r.batch,r.pantone,r.machine,r.weight_g,r.has_photo,${REM} AS remaining_g FROM ink_returns r WHERE ${c.join(' AND ')}) ${all ? '' : 'WHERE remaining_g>0'} ORDER BY id DESC LIMIT ${Math.min(500, parseInt(url.searchParams.get('limit')) || 100)}`).bind(...p).all()).results });
}
async function inkMine(me, env, now) {
  const since = now - 14 * DAY;
  const r = await env.DB.prepare(`SELECT ${RCOLS},${REM} AS remaining_g FROM ink_returns r WHERE r.user_id=? AND r.ts>? ORDER BY r.id DESC LIMIT 100`).bind(me.u, since).all();
  const d = await env.DB.prepare(`SELECT ${DCOLS} FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.user_id=? AND d.ts>? ORDER BY d.id DESC LIMIT 100`).bind(me.u, since).all();
  return json({ returns: r.results, dispenses: d.results });
}
async function adminReturns(url, env) {
  const c = ['1=1'], p = []; searchCond(url, ['r.design', 'r.batch', 'r.pantone'], p, c); commonFilters(url, 'r', p, c);
  return json({ items: (await env.DB.prepare(`SELECT ${RCOLS},${REM} AS remaining_g FROM ink_returns r WHERE ${c.join(' AND ')} ORDER BY r.id DESC LIMIT 50`).bind(...p).all()).results });
}
async function adminDispenses(url, env) {
  const c = ['1=1'], p = []; searchCond(url, ['d.new_design', 'd.new_batch', 'd.new_pantone', 'r.design', 'r.batch', 'r.pantone'], p, c); commonFilters(url, 'd', p, c);
  return json({ items: (await env.DB.prepare(`SELECT ${DCOLS} FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE ${c.join(' AND ')} ORDER BY d.id DESC LIMIT 50`).bind(...p).all()).results });
}
async function adminInventory(url, env) {
  const col = { pantone: 'r.pkey', batch: 'r.batch', design: 'r.design' }[url.searchParams.get('group')] || 'r.pkey', lab = col === 'r.pkey' ? 'MIN(r.pantone)' : col;
  return json({ items: (await env.DB.prepare(`SELECT ${col} AS k, ${lab} AS label, COUNT(*) AS lots, SUM(r.weight_g) AS returned_g, COALESCE(SUM(x.dg),0) AS dispensed_g, COALESCE(SUM(y.ag),0) AS adjusted_g, SUM(r.weight_g)-COALESCE(SUM(x.dg),0)+COALESCE(SUM(y.ag),0) AS remaining_g FROM ink_returns r LEFT JOIN (SELECT return_id, SUM(weight_g) AS dg FROM ink_dispenses WHERE status='active' GROUP BY return_id) x ON x.return_id=r.id LEFT JOIN (SELECT return_id, SUM(delta_g) AS ag FROM ink_adjustments GROUP BY return_id) y ON y.return_id=r.id WHERE r.status='active' GROUP BY ${col} ORDER BY remaining_g DESC, label LIMIT 200`).all()).results });
}
async function adminSummary(env) {
  const t = await env.DB.prepare(`SELECT (SELECT COALESCE(SUM(weight_g),0) FROM ink_returns WHERE status='active') AS returned_g,
    (SELECT COALESCE(SUM(d.weight_g),0) FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.status='active' AND r.status='active') AS dispensed_g,
    (SELECT COALESCE(SUM(weight_g),0) FROM ink_dispenses WHERE status='active' AND converted=1) AS converted_g,
    (SELECT COALESCE(SUM(weight_g),0) FROM ink_dispenses WHERE status='active' AND converted=0) AS same_color_g,
    (SELECT COALESCE(SUM(a.delta_g),0) FROM ink_adjustments a JOIN ink_returns r ON r.id=a.return_id WHERE r.status='active') AS adjustments_g`).first();
  const conv = await env.DB.prepare(`SELECT MIN(r.pantone) AS from_p, MIN(d.new_pantone) AS to_p, SUM(d.weight_g) AS g FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.status='active' AND d.converted=1 GROUP BY r.pkey, d.new_pkey ORDER BY g DESC LIMIT 50`).all();
  const topRet = await env.DB.prepare(`SELECT MIN(pantone) AS label, SUM(weight_g) AS g FROM ink_returns WHERE status='active' GROUP BY pkey ORDER BY g DESC LIMIT 5`).all();
  const topUse = await env.DB.prepare(`SELECT MIN(new_pantone) AS label, SUM(weight_g) AS g FROM ink_dispenses WHERE status='active' GROUP BY new_pkey ORDER BY g DESC LIMIT 5`).all();
  return json({ ...t, remaining_g: t.returned_g - t.dispensed_g + t.adjustments_g, utilization_pct: t.returned_g ? Math.round(t.dispensed_g / t.returned_g * 1000) / 10 : 0, conversions: conv.results, top_returned: topRet.results, top_reused: topUse.results });
}
async function adminVoid(me, b, env, now) {
  const kind = b.kind, id = Number(b.id), reason = clean(b.reason, 300); if (!['return', 'dispense'].includes(kind) || !Number.isInteger(id) || id <= 0) return fail(400, 'bad_field'); if (reason.length < 3) return fail(400, 'bad_reason');
  const tb = kind === 'return' ? 'ink_returns' : 'ink_dispenses', row = await env.DB.prepare(`SELECT * FROM ${tb} WHERE id=?`).bind(id).first();
  if (!row) return fail(404, 'not_found'); if (row.status !== 'active') return fail(409, 'already_void');
  if (kind === 'return' && (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ink_dispenses WHERE return_id=? AND status='active'`).bind(id).first()).n) return fail(409, 'has_dispenses');
  await env.DB.batch([env.DB.prepare(`UPDATE ${tb} SET status='void', void_reason=?, void_by=?, void_ts=? WHERE id=?`).bind(reason, me.n, now, id),
    env.DB.prepare(`INSERT INTO ink_audit(ts,user_id,user_name,entity,entity_id,action,reason,before) VALUES(?,?,?,?,?,'void',?,?)`).bind(now, me.u, me.n, kind, id, reason, JSON.stringify({ status: 'active' }))]);
  return json({ ok: true });
}
async function adminEdit(me, b, env, now) {
  const id = Number(b.id), f = b.fields || {}, reason = clean(b.reason, 300); if (!Number.isInteger(id) || id <= 0) return fail(400, 'bad_field'); if (reason.length < 3) return fail(400, 'bad_reason');
  const row = await env.DB.prepare(`SELECT * FROM ink_returns WHERE id=? AND status='active'`).bind(id).first(); if (!row) return fail(404, 'not_found');
  const n = { design: row.design, batch: row.batch, pantone: row.pantone, machine: row.machine, notes: row.notes, weight_g: row.weight_g };
  for (const k of ['design', 'batch', 'pantone']) if (f[k] != null) { n[k] = clean(f[k], 40); if (!n[k]) return fail(400, 'bad_field'); }
  if (f.notes != null) n.notes = clean(f.notes, 1000);
  if (f.machine != null) { if (!MACHINES.includes(f.machine)) return fail(400, 'bad_machine'); n.machine = f.machine; }
  if (f.weight != null) { const g = gramsOf(f.weight); if (!g) return fail(400, 'bad_weight'); const dg = (await env.DB.prepare(`SELECT COALESCE(SUM(weight_g),0) AS s FROM ink_dispenses WHERE return_id=? AND status='active'`).bind(id).first()).s; const adj = (await env.DB.prepare('SELECT COALESCE(SUM(delta_g),0) AS s FROM ink_adjustments WHERE return_id=?').bind(id).first()).s; if (g - dg + adj < 0) return fail(409, 'below_dispensed'); n.weight_g = g; }
  const before = { design: row.design, batch: row.batch, pantone: row.pantone, machine: row.machine, notes: row.notes, weight_g: row.weight_g };
  await env.DB.batch([env.DB.prepare('UPDATE ink_returns SET design=?,batch=?,pantone=?,pkey=?,machine=?,notes=?,weight_g=? WHERE id=?').bind(n.design, n.batch, n.pantone, pKey(n.pantone), n.machine, n.notes, n.weight_g, id),
    env.DB.prepare(`INSERT INTO ink_audit(ts,user_id,user_name,entity,entity_id,action,reason,before,after) VALUES(?,?,?,'return',?,'edit',?,?,?)`).bind(now, me.u, me.n, id, reason, JSON.stringify(before), JSON.stringify(n))]);
  return json({ ok: true });
}

const gramsOrZero = v => { const s = String(v ?? '').trim().replace(',', '.'); if (!/^\d{1,6}(\.\d{1,3})?$/.test(s)) return null; const g = Math.round(parseFloat(s) * 1000); return g >= 0 && g <= 1000000 ? g : null; };
async function adminCountSheet(env) {
  return json({ items: (await env.DB.prepare(`SELECT * FROM (SELECT r.id,r.ts,r.design,r.batch,r.pantone,r.machine,${REM} AS remaining_g FROM ink_returns r WHERE r.status='active') WHERE remaining_g>0 ORDER BY pantone, id LIMIT 500`).all()).results });
}
async function adminCount(me, b, env, now) {
  const uuid = clean(b.uuid, 64); if (!okUuid(uuid)) return fail(400, 'bad_uuid');
  const lines = Array.isArray(b.lines) ? b.lines : [], extras = Array.isArray(b.extras) ? b.extras : [];
  if ((!lines.length && !extras.length) || lines.length > 300 || extras.length > 50) return fail(400, 'bad_items');
  const ex = await env.DB.prepare('SELECT id FROM ink_counts WHERE uuid=?').bind(uuid).first(); if (ex) return json({ id: ex.id, duplicate: true });
  const L = [], seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    const rid = Number(lines[i]?.return_id), g = gramsOrZero(lines[i]?.weight);
    if (!Number.isInteger(rid) || rid <= 0 || seen.has(rid)) return json({ error: 'bad_field', index: i }, 400);
    if (g === null) return json({ error: 'bad_weight', index: i }, 400);
    seen.add(rid); L.push([rid, g]);
  }
  const ids = L.map(x => x[0]), found = new Set();
  for (let i = 0; i < ids.length; i += 50) { const ch = ids.slice(i, i + 50); (await env.DB.prepare(`SELECT id FROM ink_returns WHERE status='active' AND id IN (${ch.map(() => '?').join(',')})`).bind(...ch).all()).results.forEach(r => found.add(r.id)); }
  const miss = ids.findIndex(id => !found.has(id)); if (miss >= 0) return json({ error: 'no_lot', index: miss }, 400);
  const E = [];
  for (let i = 0; i < extras.length; i++) {
    const x = extras[i] || {}, p = clean(x.pantone, 40), d = clean(x.design, 40), ba = clean(x.batch, 40), g = gramsOf(x.weight);
    if (!p || !d || !ba || !g) return json({ error: 'bad_field', index: lines.length + i }, 400); E.push([p, d, ba, g]);
  }
  const note = clean(b.note, 500), st = [env.DB.prepare('INSERT INTO ink_counts(uuid,ts,count_date,user_id,user_name,note) VALUES(?,?,?,?,?,?)').bind(uuid, now, cairoDate(now), me.u, me.n, note)];
  for (const [rid, g] of L) st.push(env.DB.prepare(`INSERT INTO ink_count_lines(count_id,return_id,pantone,design,batch,system_g,actual_g,diff_g,result) SELECT c.id,r.id,r.pantone,r.design,r.batch,(${REM}),?,?-(${REM}),CASE WHEN ?-(${REM})=0 THEN 'matched' WHEN ?-(${REM})<0 THEN 'shortage' ELSE 'surplus' END FROM ink_counts c, ink_returns r WHERE c.uuid=? AND r.id=? AND r.status='active'`).bind(g, g, g, g, uuid, rid));
  for (const [p, d, ba, g] of E) st.push(env.DB.prepare(`INSERT INTO ink_count_lines(count_id,return_id,pantone,design,batch,system_g,actual_g,diff_g,result) SELECT c.id,NULL,?,?,?,0,?,?,'surplus' FROM ink_counts c WHERE c.uuid=?`).bind(p, d, ba, g, g, uuid));
  st.push(env.DB.prepare(`INSERT INTO ink_audit(ts,user_id,user_name,entity,entity_id,action,after) SELECT ?,?,?,'count',id,'count',? FROM ink_counts WHERE uuid=?`).bind(now, me.u, me.n, JSON.stringify({ lines: L.length, extras: E.length, note }), uuid));
  try { await env.DB.batch(st); } catch (e) { if (/UNIQUE/i.test(String(e))) { const d = await env.DB.prepare('SELECT id FROM ink_counts WHERE uuid=?').bind(uuid).first(); return json({ id: d?.id, duplicate: true }); } throw e; }
  return json({ id: (await env.DB.prepare('SELECT id FROM ink_counts WHERE uuid=?').bind(uuid).first()).id, duplicate: false });
}
async function adminCountDetail(id, env) {
  const c = await env.DB.prepare('SELECT id,ts,count_date,user_name,note FROM ink_counts WHERE id=?').bind(id).first(); if (!c) return fail(404, 'not_found');
  const lines = (await env.DB.prepare(`SELECT l.id,l.return_id,l.pantone,l.design,l.batch,l.system_g,l.actual_g,l.diff_g,l.result, EXISTS(SELECT 1 FROM ink_adjustments a WHERE a.count_line_id=l.id) AS adjusted FROM ink_count_lines l WHERE l.count_id=? ORDER BY l.pantone, l.id`).bind(id).all()).results;
  const t = { system_g: 0, actual_g: 0, diff_g: 0, shortage_g: 0, surplus_g: 0, matched: 0, shortage_n: 0, surplus_n: 0 };
  for (const l of lines) { t.system_g += l.system_g; t.actual_g += l.actual_g; t.diff_g += l.diff_g; if (l.result === 'matched') t.matched++; else if (l.result === 'shortage') { t.shortage_n++; t.shortage_g -= l.diff_g; } else { t.surplus_n++; t.surplus_g += l.diff_g; } }
  return json({ count: c, lines, totals: t });
}
async function adminCounts(url, env) {
  const id = parseInt(url.searchParams.get('id')); if (id) return adminCountDetail(id, env);
  return json({ items: (await env.DB.prepare(`SELECT c.id,c.ts,c.count_date,c.user_name,c.note,
    (SELECT COUNT(*) FROM ink_count_lines l WHERE l.count_id=c.id) AS lines,
    (SELECT COUNT(*) FROM ink_count_lines l WHERE l.count_id=c.id AND l.result='matched') AS matched,
    (SELECT COALESCE(SUM(-l.diff_g),0) FROM ink_count_lines l WHERE l.count_id=c.id AND l.result='shortage') AS shortage_g,
    (SELECT COALESCE(SUM(l.diff_g),0) FROM ink_count_lines l WHERE l.count_id=c.id AND l.result='surplus') AS surplus_g
    FROM ink_counts c WHERE c.id<? ORDER BY c.id DESC LIMIT 30`).bind(parseInt(url.searchParams.get('before')) || 9e15).all()).results });
}
// تسوية سطر جرد: تعدّل الرصيد ليطابق الفعلي، فقط لو الرصيد لسه زي ما كان وقت الجرد
async function adminAdjust(me, b, env, now) {
  const lid = Number(b.line_id), reason = clean(b.reason, 300); if (!Number.isInteger(lid) || lid <= 0) return fail(400, 'bad_field'); if (reason.length < 3) return fail(400, 'bad_reason');
  let res; try {
    res = await env.DB.batch([
      env.DB.prepare(`INSERT INTO ink_adjustments(ts,return_id,count_line_id,delta_g,reason,admin_id,admin_name) SELECT ?,l.return_id,l.id,l.diff_g,?,?,? FROM ink_count_lines l JOIN ink_returns r ON r.id=l.return_id WHERE l.id=? AND r.status='active' AND l.diff_g<>0 AND (${REM})=l.system_g`).bind(now, reason, me.u, me.n, lid),
      env.DB.prepare(`INSERT INTO ink_audit(ts,user_id,user_name,entity,entity_id,action,reason,after) SELECT ?,?,?,'return',a.return_id,'adjust',?,json_object('count_line_id',a.count_line_id,'delta_g',a.delta_g) FROM ink_adjustments a WHERE a.count_line_id=?`).bind(now, me.u, me.n, reason, lid)]);
  } catch (e) { if (/UNIQUE/i.test(String(e))) return fail(409, 'already_adjusted'); throw e; }
  if (res[0].meta.changes !== 1) {
    const l = await env.DB.prepare('SELECT return_id, diff_g FROM ink_count_lines WHERE id=?').bind(lid).first();
    if (!l) return fail(404, 'not_found'); if (!l.return_id) return fail(400, 'unlisted'); if (!l.diff_g) return fail(400, 'nothing_to_adjust');
    if (await env.DB.prepare('SELECT 1 AS x FROM ink_adjustments WHERE count_line_id=?').bind(lid).first()) return fail(409, 'already_adjusted'); return fail(409, 'stale_count');
  }
  const a = await env.DB.prepare(`SELECT a.delta_g, (SELECT ${REM} FROM ink_returns r WHERE r.id=a.return_id) AS remaining_g FROM ink_adjustments a WHERE a.count_line_id=?`).bind(lid).first();
  return json({ ok: true, delta_g: a.delta_g, remaining_g: a.remaining_g });
}
async function adminActivity(url, env, now) {
  const re = /^\d{4}-\d{2}-\d{2}$/, to = re.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : cairoDate(now), from = re.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : cairoDate(now - 30 * DAY);
  const w = `status='active' AND shift_date>=? AND shift_date<=?`;
  const q = col => env.DB.prepare(`SELECT k, SUM(ro) AS return_ops, SUM(rg) AS return_g, SUM(dn) AS disp_ops, SUM(dg) AS disp_g, SUM(cg) AS conv_g FROM (
    SELECT ${col} AS k, COUNT(*) AS ro, SUM(weight_g) AS rg, 0 AS dn, 0 AS dg, 0 AS cg FROM ink_returns WHERE ${w} GROUP BY ${col}
    UNION ALL SELECT ${col}, 0, 0, COUNT(*), SUM(weight_g), SUM(CASE WHEN converted=1 THEN weight_g ELSE 0 END) FROM ink_dispenses WHERE ${w} GROUP BY ${col})
    GROUP BY k ORDER BY (SUM(rg)+SUM(dg)) DESC, k`).bind(from, to, from, to).all();
  const [u, s, m] = await Promise.all([q('user_name'), q('shift'), q('machine')]), add = rows => rows.map(r => ({ ...r, ops: r.return_ops + r.disp_ops }));
  const totals = u.results.reduce((t, e) => ({ return_ops: t.return_ops + e.return_ops, return_g: t.return_g + e.return_g, disp_ops: t.disp_ops + e.disp_ops, disp_g: t.disp_g + e.disp_g, conv_g: t.conv_g + e.conv_g }), { return_ops: 0, return_g: 0, disp_ops: 0, disp_g: 0, conv_g: 0 });
  return json({ from, to, by_user: add(u.results), by_shift: add(s.results), by_machine: add(m.results), totals });
}

// ================= المرحلة 3: التقارير والتحليلات وتقرير الذكاء الاصطناعي =================
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
function periodOf(src, now) {
  const to = okDate(src.to) ? src.to : cairoDate(now), from = okDate(src.from) ? src.from : cairoDate(now - 30 * DAY);
  const days = (Date.parse(to) - Date.parse(from)) / DAY; return days >= 0 && days <= 366 ? { from, to } : null;
}
const DIMS = { shift: ['r.shift', 'd.shift'], user: ['r.user_name', 'd.user_name'], machine: ['r.machine', 'd.machine'], pantone: ['r.pkey', 'r.pkey'], batch: ['r.batch', 'r.batch'] };
async function groupBy(env, dim, from, to) {
  const [rc, dc] = DIMS[dim], rl = dim === 'pantone' ? 'r.pantone' : rc, dl = dim === 'pantone' ? 'r.pantone' : dc;
  return (await env.DB.prepare(`SELECT k, MIN(lbl) AS label, SUM(ro) AS return_ops, SUM(rg) AS return_g, SUM(dn) AS disp_ops, SUM(dg) AS disp_g, SUM(cg) AS conv_g FROM (
    SELECT ${rc} AS k, ${rl} AS lbl, COUNT(*) AS ro, SUM(r.weight_g) AS rg, 0 AS dn, 0 AS dg, 0 AS cg FROM ink_returns r WHERE r.status='active' AND r.shift_date>=? AND r.shift_date<=? GROUP BY ${rc}
    UNION ALL SELECT ${dc}, ${dl}, 0, 0, COUNT(*), SUM(d.weight_g), SUM(CASE WHEN d.converted=1 THEN d.weight_g ELSE 0 END) FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.status='active' AND d.shift_date>=? AND d.shift_date<=? GROUP BY ${dc})
    GROUP BY k ORDER BY (SUM(rg)+SUM(dg)) DESC, k LIMIT 300`).bind(from, to, from, to).all()).results.map(r => ({ ...r, ops: r.return_ops + r.disp_ops }));
}
const lotsSql = where => `SELECT * FROM (SELECT r.id,r.ts,r.design,r.batch,r.pantone,r.machine,${REM} AS remaining_g FROM ink_returns r WHERE r.status='active' ${where}) WHERE remaining_g>0`;
async function adminReport(url, env, now) {
  const p = periodOf({ from: url.searchParams.get('from'), to: url.searchParams.get('to') }, now); if (!p) return fail(400, 'bad_range');
  const [bs, bu, bm, bp, bb] = await Promise.all(['shift', 'user', 'machine', 'pantone', 'batch'].map(d => groupBy(env, d, p.from, p.to)));
  const sum = k => bs.reduce((s, r) => s + (r[k] || 0), 0);
  const rem = (await env.DB.prepare(`SELECT COALESCE(SUM(${REM}),0) AS g FROM ink_returns r WHERE r.status='active'`).first()).g;
  const vr = (await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM ink_returns WHERE status='void' AND shift_date>=? AND shift_date<=?) AS r, (SELECT COUNT(*) FROM ink_dispenses WHERE status='void' AND shift_date>=? AND shift_date<=?) AS d`).bind(p.from, p.to, p.from, p.to).first());
  const rl = (await env.DB.prepare(`SELECT ${RCOLS},${REM} AS remaining_g FROM ink_returns r WHERE r.status='active' AND r.shift_date>=? AND r.shift_date<=? ORDER BY r.id DESC LIMIT 3001`).bind(p.from, p.to).all()).results;
  const dl = (await env.DB.prepare(`SELECT ${DCOLS} FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.status='active' AND d.shift_date>=? AND d.shift_date<=? ORDER BY d.id DESC LIMIT 3001`).bind(p.from, p.to).all()).results;
  return json({ ...p, generated_at: now, truncated: rl.length > 3000 || dl.length > 3000,
    totals: { return_ops: sum('return_ops'), return_g: sum('return_g'), disp_ops: sum('disp_ops'), disp_g: sum('disp_g'), conv_g: sum('conv_g'), same_g: sum('disp_g') - sum('conv_g'), remaining_now_g: rem, voided_returns: vr.r, voided_dispenses: vr.d },
    by_shift: bs, by_user: bu, by_machine: bm, by_pantone: bp, by_batch: bb, returns: rl.slice(0, 3000), dispenses: dl.slice(0, 3000) });
}
const kgOf = g => Math.round(g) / 1000;
async function buildFacts(env, from, to, now) {
  const [bs, bp] = await Promise.all([groupBy(env, 'shift', from, to), groupBy(env, 'pantone', from, to)]), sum = (rows, k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const retG = sum(bs, 'return_g'), dispG = sum(bs, 'disp_g'), convG = sum(bs, 'conv_g');
  const all = (await env.DB.prepare(`SELECT COALESCE(SUM(r.weight_g),0) AS rg, COALESCE(SUM(${REM}),0) AS rem FROM ink_returns r WHERE r.status='active'`).first());
  const util = all.rg ? Math.round((all.rg - all.rem + (await env.DB.prepare(`SELECT COALESCE(SUM(a.delta_g),0) AS s FROM ink_adjustments a JOIN ink_returns r ON r.id=a.return_id WHERE r.status='active'`).first()).s * 0) / all.rg * 1000) / 10 : null;
  const dispAll = (await env.DB.prepare(`SELECT COALESCE(SUM(d.weight_g),0) AS g FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.status='active' AND r.status='active'`).first()).g;
  const conv = (await env.DB.prepare(`SELECT MIN(r.pantone) AS f, MIN(d.new_pantone) AS t, SUM(d.weight_g) AS g, COUNT(*) AS n FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.status='active' AND d.converted=1 AND d.shift_date>=? AND d.shift_date<=? GROUP BY r.pkey, d.new_pkey ORDER BY g DESC LIMIT 10`).bind(from, to).all()).results;
  const dest = (await env.DB.prepare(`SELECT MIN(new_pantone) AS p, SUM(weight_g) AS g FROM ink_dispenses WHERE status='active' AND converted=1 AND shift_date>=? AND shift_date<=? GROUP BY new_pkey ORDER BY g DESC LIMIT 5`).bind(from, to).all()).results;
  const stock = (await env.DB.prepare(lotsSql('') + ' ORDER BY ts ASC LIMIT 500').all()).results.map(l => ({ ...l, age_days: Math.floor((now - l.ts) / DAY) }));
  const bal = (await env.DB.prepare(`SELECT MIN(r.pantone) AS p, SUM(${REM}) AS g FROM ink_returns r WHERE r.status='active' GROUP BY r.pkey HAVING g>0 ORDER BY g DESC LIMIT 5`).all()).results;
  const aged = stock.filter(l => l.age_days > 30);
  const rows = (await env.DB.prepare(`SELECT id,ts,user_name,pantone,pkey,batch,weight_g,has_photo FROM ink_returns WHERE status='active' AND shift_date>=? AND shift_date<=? ORDER BY ts LIMIT 3000`).bind(from, to).all()).results;
  const anomalies = [];
  const rej = (await env.DB.prepare(`SELECT ts,user_name,entity_id,after FROM ink_audit WHERE action='rejected_overdispense' AND ts>=? AND ts<? ORDER BY id DESC LIMIT 200`).bind(Date.parse(from) - 3 * 3600e3, Date.parse(to) + DAY + 3 * 3600e3).all()).results.filter(a => { const d = cairoDate(a.ts); return d >= from && d <= to; });
  if (rej.length) anomalies.push({ type: 'rejected_overdispense', severity: 'high', count: rej.length, items: rej.slice(0, 5).map(a => { const x = JSON.parse(a.after); return { user: a.user_name, requested_kg: kgOf(x.requested_g), available_kg: kgOf(x.available_g) }; }) });
  const dup = []; for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length && rows[j].ts - rows[i].ts <= 10 * 60e3; j++) if (rows[i].user_name === rows[j].user_name && rows[i].pkey === rows[j].pkey && rows[i].batch === rows[j].batch && rows[i].weight_g === rows[j].weight_g) dup.push({ user: rows[i].user_name, pantone: rows[i].pantone, batch: rows[i].batch, kg: kgOf(rows[i].weight_g), minutes_apart: Math.round((rows[j].ts - rows[i].ts) / 6e3) / 10 });
  if (dup.length) anomalies.push({ type: 'possible_duplicate', severity: 'medium', count: dup.length, items: dup.slice(0, 5) });
  if (rows.length >= 8) {
    const w = rows.map(r => r.weight_g).sort((a, b) => a - b), q = f => w[Math.min(w.length - 1, Math.floor(f * (w.length - 1)))], q1 = q(.25), q3 = q(.75), thr = q3 + 3 * Math.max(q3 - q1, 1000), out = rows.filter(r => r.weight_g > thr);
    if (out.length) anomalies.push({ type: 'outlier_weight', severity: 'medium', count: out.length, threshold_kg: kgOf(thr), items: out.slice(0, 5).map(r => ({ user: r.user_name, pantone: r.pantone, kg: kgOf(r.weight_g) })) });
  }
  const rb = {}; rows.forEach(r => { (rb[r.batch] ||= { batch: r.batch, pantone: r.pantone, ops: 0, g: 0 }); rb[r.batch].ops++; rb[r.batch].g += r.weight_g; });
  const rep = Object.values(rb).filter(x => x.ops >= 2).sort((a, b) => b.ops - a.ops).slice(0, 5); if (rep.length) anomalies.push({ type: 'repeat_batch', severity: 'low', count: rep.length, items: rep.map(x => ({ batch: x.batch, pantone: x.pantone, ops: x.ops, kg: kgOf(x.g) })) });
  const np = {}; rows.forEach(r => { (np[r.user_name] ||= { user: r.user_name, ops: 0, missing: 0 }); np[r.user_name].ops++; if (!r.has_photo) np[r.user_name].missing++; });
  const nop = Object.values(np).filter(x => x.ops >= 5 && x.missing / x.ops >= .5); if (nop.length) anomalies.push({ type: 'no_photo', severity: 'low', count: nop.length, items: nop });
  if (aged.length) anomalies.push({ type: 'old_stock', severity: 'medium', count: aged.length, kg: kgOf(aged.reduce((s, l) => s + l.remaining_g, 0)) });
  const cs = (await env.DB.prepare(`SELECT c.id,c.count_date,c.user_name,(SELECT COALESCE(SUM(-l.diff_g),0) FROM ink_count_lines l WHERE l.count_id=c.id AND l.result='shortage') AS sg FROM ink_counts c WHERE c.count_date>=? AND c.count_date<=? ORDER BY c.id DESC LIMIT 20`).bind(from, to).all()).results.filter(c => c.sg > 0);
  if (cs.length) anomalies.push({ type: 'count_shortage', severity: 'high', count: cs.length, items: cs.slice(0, 5).map(c => ({ date: c.count_date, user: c.user_name, shortage_kg: kgOf(c.sg) })) });
  const vo = (await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM ink_returns WHERE status='void' AND shift_date>=? AND shift_date<=?)+(SELECT COUNT(*) FROM ink_dispenses WHERE status='void' AND shift_date>=? AND shift_date<=?) AS n`).bind(from, to, from, to).first()).n;
  if (vo >= 3) anomalies.push({ type: 'voids', severity: 'low', count: vo });
  const top = (rows2, key) => rows2.filter(r => r[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 5);
  return {
    period: { from, to },
    totals: { returned_kg: kgOf(retG), dispensed_kg: kgOf(dispG), converted_kg: kgOf(convG), same_color_kg: kgOf(dispG - convG), remaining_now_kg: kgOf(all.rem), return_ops: sum(bs, 'return_ops'), dispense_ops: sum(bs, 'disp_ops'), utilization_alltime_pct: all.rg ? Math.round(dispAll / all.rg * 1000) / 10 : null },
    top_returned: top(bp, 'return_g').map(r => ({ pantone: r.label, kg: kgOf(r.return_g), ops: r.return_ops })),
    frequent_returns: bp.filter(r => r.return_ops >= 3).sort((a, b) => b.return_ops - a.return_ops).slice(0, 5).map(r => ({ pantone: r.label, ops: r.return_ops, kg: kgOf(r.return_g) })),
    top_reused_source: top(bp, 'disp_g').map(r => ({ pantone: r.label, kg: kgOf(r.disp_g) })),
    top_reused_destination: dest.map(r => ({ pantone: r.p, kg: kgOf(r.g) })),
    conversions: conv.map(c => ({ from: c.f, to: c.t, kg: kgOf(c.g), ops: c.n })),
    reuse_opportunities: stock.filter(l => l.remaining_g >= 1000).sort((a, b) => b.remaining_g - a.remaining_g).slice(0, 10).map(l => ({ lot_id: l.id, pantone: l.pantone, design: l.design, batch: l.batch, machine: l.machine, remaining_kg: kgOf(l.remaining_g), age_days: l.age_days })),
    stock_alerts: { aged_threshold_days: 30, aged_lots_n: aged.length, aged_kg: kgOf(aged.reduce((s, l) => s + l.remaining_g, 0)), top_balances: bal.map(b => ({ pantone: b.p, kg: kgOf(b.g) })) },
    anomalies
  };
}
async function adminAnalytics(url, env, now) { const p = periodOf({ from: url.searchParams.get('from'), to: url.searchParams.get('to') }, now); return p ? json(await buildFacts(env, p.from, p.to, now)) : fail(400, 'bad_range'); }

// تقرير نصي ثابت (بدون ذكاء اصطناعي) من نفس الأرقام
function templateReport(f, lang) {
  const en = lang === 'en', t = f.totals, L = [], P = a => a.map(x => `${x.pantone} (${x.kg} KG)`).join(en ? ', ' : '، ');
  L.push(en ? `Period: ${f.period.from} to ${f.period.to}` : `الفترة: من ${f.period.from} إلى ${f.period.to}`);
  L.push(en ? `Total returns: ${t.returned_kg} KG (${t.return_ops} operations)` : `إجمالي المرتجعات: ${t.returned_kg} KG (${t.return_ops} عملية)`);
  L.push(en ? `Total dispensed: ${t.dispensed_kg} KG (${t.dispense_ops} operations)` : `إجمالي الصرف: ${t.dispensed_kg} KG (${t.dispense_ops} عملية)`);
  L.push(en ? `Current balance: ${t.remaining_now_kg} KG` : `الرصيد الحالي: ${t.remaining_now_kg} KG`);
  L.push(en ? `Converted to other colors (reuse): ${t.converted_kg} KG` : `المحوّل إلى ألوان أخرى (إعادة استخدام): ${t.converted_kg} KG`);
  if (f.top_returned.length) L.push(en ? `Most returned: ${P(f.top_returned.slice(0, 3))}` : `أكثر Pantone تم إرجاعه: ${P(f.top_returned.slice(0, 3))}`);
  if (f.top_reused_source.length) L.push(en ? `Most reused (source): ${P(f.top_reused_source.slice(0, 3))}` : `أكثر Pantone تمت إعادة الاستفادة منه: ${P(f.top_reused_source.slice(0, 3))}`);
  L.push(en ? `Reuse opportunities: ${f.reuse_opportunities.length} lots available` : `فرص إعادة الاستخدام: ${f.reuse_opportunities.length} مرتجع متاح`);
  const al = f.anomalies.map(a => a.type); L.push(al.length ? (en ? `Alerts: ${al.join(', ')}` : `تنبيهات: ${al.join('، ')}`) : (en ? 'No alerts.' : 'لا توجد تنبيهات.'));
  return L.join('\n');
}
function allowedNumbers(f) {
  const s = new Set([0, 100]), walk = v => { if (typeof v === 'number') s.add(Math.round(v * 1000) / 1000); else if (typeof v === 'string') (v.match(/\d+(?:\.\d+)?/g) || []).forEach(x => s.add(Math.round(parseFloat(x) * 1000) / 1000)); else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk(f); return s;
}
function numbersOk(text, f) {
  const ok = allowedNumbers(f), norm = String(text).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/(\d),(\d)/g, '$1.$2');
  for (const m of norm.match(/\d+(?:\.\d+)?/g) || []) { const v = Math.round(parseFloat(m) * 1000) / 1000; if (!(ok.has(v) || (Number.isInteger(v) && v <= 10))) return false; } return true;
}
async function adminAiReport(me, b, env, now) {
  const p = periodOf({ from: b.from, to: b.to }, now); if (!p) return fail(400, 'bad_range'); const lang = b.lang === 'en' ? 'en' : 'ar';
  if (await limited(env, 'air:' + me.u, 10, 3600e3, now)) return fail(429, 'slow_down');
  const facts = await buildFacts(env, p.from, p.to, now), base = templateReport(facts, lang);
  const system = lang === 'en'
    ? 'You are an inventory analyst for an ink department in a flexo plant. Write a concise management analysis in English (150-250 words) from the JSON facts ONLY. Use numbers exactly as given; never compute new totals or percentages; never invent balances, quantities or color formulas. Sections: summary, key observations, reuse opportunities, alerts, practical recommendations. If a list is empty say there is nothing to report.'
    : 'أنت محلل مخزون في قسم الأحبار بمصنع فليكسو. اكتب تحليلاً إدارياً موجزاً بالعربية (150-250 كلمة) من بيانات JSON المرفقة فقط. استخدم الأرقام كما هي بالضبط، ولا تحسب مجاميع أو نسباً جديدة، ولا تخترع أرصدة أو كميات أو تركيبات ألوان. الأقسام: ملخص، أبرز الملاحظات، فرص إعادة الاستخدام، التنبيهات، توصيات عملية. إذا كانت قائمة فارغة قل إنه لا يوجد ما يُذكر.';
  let text = '', used = false, rejected = false;
  try { const { d } = await gemini(env, { systemInstruction: { parts: [{ text: system }] }, contents: [{ parts: [{ text: JSON.stringify(facts) }] }] }); const t = gtext(d).trim(); if (t) { if (numbersOk(t, facts)) { text = t; used = true; } else rejected = true; } } catch { }
  return json({ facts, text: used ? text : '', summary: base, ai_used: used, ai_rejected: rejected });
}
async function inkReuse(url, env) {
  const target = clean(url.searchParams.get('pantone'), 40); if (!target) return fail(400, 'bad_field'); const tk = pKey(target);
  const exact = (await env.DB.prepare(lotsSql(' AND r.pkey=?') + ' ORDER BY ts ASC LIMIT 20').bind(tk).all()).results;
  const hist = (await env.DB.prepare(`SELECT r.pkey AS sk, MIN(r.pantone) AS from_p, SUM(d.weight_g) AS g, COUNT(*) AS n, MAX(d.ts) AS last_ts FROM ink_dispenses d JOIN ink_returns r ON r.id=d.return_id WHERE d.status='active' AND d.converted=1 AND d.new_pkey=? GROUP BY r.pkey ORDER BY g DESC LIMIT 8`).bind(tk).all()).results, history = [];
  for (const h of hist) history.push({ from_pantone: h.from_p, converted_g: h.g, ops: h.n, last_ts: h.last_ts, lots: (await env.DB.prepare(lotsSql(' AND r.pkey=?') + ' ORDER BY ts ASC LIMIT 5').bind(h.sk).all()).results });
  return json({ target, key: tk, exact, history });
}

// ---------- الذكاء الاصطناعي (بعد تسجيل الدخول فقط) ----------
async function gemini(env, payload) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY }, body: JSON.stringify(payload) });
  return { status: r.status, d: await r.json().catch(() => ({})) };
}
const gtext = d => d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
async function ai(me, b, env, now) {
  const prompt = clean(b.prompt, 1000), lang = ['ar', 'en', 'tr'].includes(b.lang) ? b.lang : 'ar'; if (!prompt) return fail(400, 'empty');
  if (await limited(env, 'ai:' + me.u, 60, 3600e3, now)) return fail(429, 'slow_down');
  const inks = Array.isArray(b.inks) ? b.inks.slice(0, 60).map(x => clean(x, 40)).join(', ') : '';
  const system = `أنت فني ألوان في مصنع أحبار فليكسو. أجب بلغة المستخدم (${lang}) وباختصار.
إذا سأل المستخدم عن لون بانتون: ابحث عن قيمته (HEX وCMYK)، واقترح تركيبة تقريبية بالنسب المئوية باستخدام الأحبار المتاحة فقط: ${inks || 'Cyan, Magenta, Yellow, Black, White'}، ومجموعها 100% بالضبط، واختم دائماً بـ: "تركيبة تقديرية، يجب تجربتها واعتمادها في المعمل قبل الإنتاج."
إذا لم تجد اللون أو لم تكن متأكداً، قل ذلك صراحةً ولا تخمّن.`;
  const base = { systemInstruction: { parts: [{ text: system }] }, contents: [{ parts: [{ text: prompt }] }] };
  let { d } = await gemini(env, { ...base, tools: [{ google_search: {} }] }), note = '';
  if (d.error) { ({ d } = await gemini(env, base)); note = '\n\n(ملحوظة: البحث على الإنترنت غير متاح حالياً، التقدير من معرفة الموديل فقط.)'; }
  const t = gtext(d); return json({ text: t ? t + note : 'تعذّر الحصول على إجابة الآن.' });
}
async function transcribe(me, b, env, now) {
  const a = b.audio; if (typeof a !== 'string' || a.length < 100 || a.length > 3.6e6 || !/^[A-Za-z0-9+/=]+$/.test(a)) return fail(400, 'bad_audio');
  if (await limited(env, 'tr:' + me.u, 40, 3600e3, now)) return fail(429, 'slow_down');
  const { status, d } = await gemini(env, { systemInstruction: { parts: [{ text: 'أنت مفرّغ صوتي لمصنع أحبار فليكسو. اكتب الكلام حرفياً كما قيل بالعربية (لهجة مصرية) مع بقاء أسماء الأحبار وأرقام الماكينات والبانتون كما هي. لا تضف شرحاً ولا ترجمة. إذا لم يوجد كلام واضح أرجع نصاً فارغاً.' }] }, contents: [{ parts: [{ text: 'فرّغ هذا التسجيل:' }, { inlineData: { mimeType: 'audio/wav', data: a } }] }] });
  if (d.error) return fail(status === 429 ? 429 : 502, status === 429 ? 'busy' : 'transcribe_failed');
  return json({ text: gtext(d).trim() });
}

// ================= التواجد الفعلي =================
const TEST_EMPS = [[1, 'HAMDI', '123456', 'A', 'rotating'], [2, 'AHMED', '123457', 'A', 'rotating'], [3, 'MOHAMED', '123458', 'B', 'rotating'], [4, 'MAHER', '123459', 'C', 'rotating'], [5, 'EMPLOYEE 5', '123460', 'B', 'fixed_day']];
const getSet = async (env, k, d) => { const r = await env.DB.prepare('SELECT v FROM settings WHERE k=?').bind(k).first(); return r ? JSON.parse(r.v) : d; };
const putSet = (env, k, v) => env.DB.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, JSON.stringify(v)).run();
const factoryOf = env => getSet(env, 'factory', { name: 'Hayat', lat: null, lng: null, radius: 200, fresh_min: 10, offline_min: 60, max_acc: 100, work_only: true });
const meters = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
const onDuty = (shift, now) => [now - 30 * 60e3, now, now + 30 * 60e3].some(t => shiftOf(t) === shift);   // سماحية 30 دقيقة
function statusOf(r, f, now) {
  if (!r || !r.contact) return 'unknown';
  if (now - r.contact > f.offline_min * 60e3) return 'offline';
  if (r.state === 'denied') return 'denied';
  if (!r.verified || r.state === 'unknown') return 'unknown';
  if (now - r.verified > f.fresh_min * 60e3) return 'stale';
  return r.state;
}
const view = (e, r, f, now) => ({ ...e, duty: r?.duty || e.duty || 'work', status: statusOf(r, f, now), verified: r?.verified || null, accuracy: r?.accuracy ?? null, source: r?.source || null, entered: r?.entered || null, exited: r?.exited || null });
async function record(env, mode, id, state, acc, source, now) {
  const old = await env.DB.prepare('SELECT * FROM presence WHERE env=? AND id=?').bind(mode, id).first() || {};
  const ok = state === 'inside' || state === 'outside', entered = state === 'inside' && old.state !== 'inside' ? now : old.entered || null, exited = state === 'outside' && old.state === 'inside' ? now : old.exited || null;
  await env.DB.prepare('INSERT OR REPLACE INTO presence(env,id,state,verified,contact,accuracy,source,entered,exited,duty) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(mode, id, state, ok ? now : old.verified || null, now, acc, source, entered, exited, old.duty || null).run();
  if (ok && old.state !== state && (state === 'inside' || old.state === 'inside')) await env.DB.prepare('INSERT INTO presence_events(env,emp,type,ts) VALUES(?,?,?,?)').bind(mode, id, state === 'inside' ? 'enter' : 'exit', now).run();
}
async function presence(me, p, b, env, now) {
  const f = await factoryOf(env), admin = me.r === 'admin', testOn = env.TEST_MODE !== 'off';
  const profiles = async () => (await env.DB.prepare('SELECT u.id,u.name,u.active,p.code,p.shift,p.type,p.duty FROM users u LEFT JOIN profiles p ON p.user_id=u.id ORDER BY u.name').all()).results;
  const prow = (mode, id) => env.DB.prepare('SELECT * FROM presence WHERE env=? AND id=?').bind(mode, id).first();
  if (p === '/api/presence/me') {
    if (admin) return json({ admin: true, factory: !!f.lat, current: shiftOf(now) });
    const e = (await profiles()).find(x => x.id === me.u);
    return json({ ...view(e, await prow('prod', me.u), f, now), current: shiftOf(now), factory: f.lat != null });
  }
  if (p === '/api/presence/report' && b) {
    if (admin) return fail(403, 'forbidden');
    const pr = await env.DB.prepare('SELECT * FROM profiles WHERE user_id=?').bind(me.u).first(); if (!pr) return fail(409, 'no_profile');
    if (f.lat == null) return fail(409, 'no_factory');
    if (pr.duty !== 'work' || (f.work_only && !onDuty(pr.shift, now))) return json({ ignored: 'off_duty' });
    let state = 'unknown', acc = null;
    if (b.error) state = b.error === 'denied' ? 'denied' : 'unknown';
    else {
      const la = Number(b.lat), ln = Number(b.lng); acc = Math.round(Number(b.accuracy));
      if (![la, ln, acc].every(Number.isFinite) || Math.abs(la) > 90 || Math.abs(ln) > 180 || acc < 0) return fail(400, 'bad_field');
      const d = meters(f.lat, f.lng, la, ln);   // الإحداثيات لا تُخزَّن
      if (acc <= f.max_acc) state = d <= f.radius ? 'inside' : d - acc > f.radius ? 'outside' : 'unknown';
    }
    await record(env, 'prod', me.u, state, acc, 'gps_foreground', now); return json({ state });
  }
  if (!admin) return fail(403, 'forbidden');
  if (p === '/api/presence/board' || p === '/api/presence/test') {
    const test = p.endsWith('test'); if (test && !testOn) return fail(403, 'test_disabled');
    if (test && b) {
      const id = Number(b.id), a = b.action;
      if (a === 'reset') await env.DB.batch([env.DB.prepare("DELETE FROM presence WHERE env='test'"), env.DB.prepare("DELETE FROM presence_events WHERE env='test'")]);
      else {
        if (!TEST_EMPS.some(x => x[0] === id)) return fail(400, 'bad_field');
        if (a === 'enter' || a === 'exit') await record(env, 'test', id, a === 'enter' ? 'inside' : 'outside', 10, 'simulation', now);
        else if (a === 'denied') await record(env, 'test', id, 'denied', null, 'simulation', now);
        else {
          if (!await prow('test', id)) await record(env, 'test', id, 'unknown', null, 'simulation', now);
          const sql = { leave: "duty='leave'", rest: "duty='rest'", work: "duty='work'", stale: `verified=${now - (f.fresh_min + 1) * 60e3}, contact=${now}`, offline: `contact=${now - (f.offline_min + 1) * 60e3}`, online: `contact=${now}` }[a];
          if (!sql) return fail(400, 'bad_field');
          await env.DB.prepare(`UPDATE presence SET ${sql} WHERE env='test' AND id=?`).bind(id).run();
        }
      }
    }
    const rows = (await env.DB.prepare('SELECT * FROM presence WHERE env=?').bind(test ? 'test' : 'prod').all()).results;
    const list = test ? TEST_EMPS.map(([id, name, code, shift, type]) => ({ id, name, code, shift, type })) : (await profiles()).filter(x => x.active);
    return json({ test, testOn, current: shiftOf(now), now, employees: list.map(e => view(e, rows.find(r => r.id === e.id), f, now)) });
  }
  if (p === '/api/presence/factory') {
    if (!b) return json(f);
    const n = { name: clean(b.name, 60) || 'Hayat', lat: Number(b.lat), lng: Number(b.lng), radius: Number(b.radius), fresh_min: Number(b.fresh_min), offline_min: Number(b.offline_min), max_acc: Number(b.max_acc), work_only: !!b.work_only };
    if (!(Math.abs(n.lat) <= 90 && Math.abs(n.lng) <= 180 && n.radius >= 30 && n.radius <= 5000 && n.fresh_min >= 1 && n.offline_min > n.fresh_min && n.max_acc >= 10)) return fail(400, 'bad_field');
    await putSet(env, 'factory', n); return json(n);
  }
  if (p === '/api/presence/profile' && b) {
    const id = Number(b.id), code = clean(b.code, 20);
    if (!code || !SHIFTS.includes(b.shift) || !['rotating', 'fixed_day'].includes(b.type) || !['work', 'leave', 'rest'].includes(b.duty) || !await env.DB.prepare('SELECT 1 AS x FROM users WHERE id=?').bind(id).first()) return fail(400, 'bad_field');
    try { await env.DB.prepare('INSERT INTO profiles(user_id,code,shift,type,duty) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET code=excluded.code,shift=excluded.shift,type=excluded.type,duty=excluded.duty').bind(id, code, b.type === 'fixed_day' ? 'B' : b.shift, b.type, b.duty).run(); } catch { return fail(409, 'exists'); }
    return json({ ok: true });
  }
  return fail(404, 'not_found');
}
