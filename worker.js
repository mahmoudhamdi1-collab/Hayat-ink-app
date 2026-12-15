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
  `CREATE INDEX IF NOT EXISTS idx_att ON attempts(k, ts)`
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
  if (b.img) { if (typeof b.img !== 'string' || b.img.length > 600000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.img)) return fail(400, 'bad_image'); image = b.img; }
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
