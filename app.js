'use strict';
// ===== الحالة =====
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get: (k, d = null) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: k => { try { localStorage.removeItem(k); } catch {} }
};
let lang = store.get('hayat_lang', 'ar');
let allColors = [], filtered = [], category = 'all', shown = 50, current = null, qty = 1;
const t = k => (I18N[lang] && I18N[lang][k]) || I18N.ar[k] || k;

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => el.classList.remove('show'), 2500);
}

// ===== الدمج مع بيانات الأدمن المستوردة =====
const refKey = s => String(s).replace(/^pantone\s+/i, '').replace(/^p\./i, '').replace(/(\d)\s*c$/i, '$1').trim().toLowerCase();
const rgbStr = h => hexRgb(h).join(', ');
function catOf(hex) {
  const [r, g, b] = hexRgb(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < .08 || l < .12 || l > .95) return 'neutral';
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  return h < 40 || h >= 320 ? 'red_orange' : h < 70 ? 'yellow' : h < 170 ? 'green' : h < 260 ? 'blue' : 'purple';
}
function loadColors() {
  let custom = [];
  try { custom = JSON.parse(store.get('hayat_custom', '[]')); } catch {}
  const REF = typeof PANTONE_REF !== 'undefined' ? PANTONE_REF : [];
  if (!REF.length) setTimeout(() => toast('ملف pantone-data.js غير موجود، تظهر ألوان المصنع فقط'), 800);
  const refs = new Map(REF.map(r => [refKey(r[0]), r]));
  const map = new Map();
  // ألوان المصنع: الاسم والتركيبة من عندك، والـ HEX/RGB من المرجع الرسمي
  baseColors.forEach(c => { const r = refs.get(refKey(c.code)); map.set(c.code, r ? { ...c, hex: r[1], rgb: rgbStr(r[1]) } : { ...c }); });
  const used = new Set([...map.values()].map(c => refKey(c.code)));
  REF.forEach(([label, hex]) => {
    if (used.has(refKey(label))) return;
    map.set(label, { code: label, name: hex, category: catOf(hex), hex, rgb: rgbStr(hex), cmyk: '—', verified: true, ref: true, formula: [] });
  });
  custom.filter(validColor).forEach(c => map.set(c.code, { ...c, sum: formulaSum(c) }));
  allColors = [...map.values()];
}
function validColor(c) {
  return c && typeof c.code === 'string' && typeof c.name === 'string' && /^#[0-9a-f]{6}$/i.test(c.hex) &&
    Array.isArray(c.formula) && c.formula.length && c.formula.every(i => typeof i.c === 'string' && Number.isFinite(i.p) && i.p >= 0);
}

// ===== اللغة =====
function applyLang() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  $$('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  $$('[data-i18n-ph]').forEach(el => el.placeholder = t(el.dataset.i18nPh));
  $('#lang-select').value = lang;
  buildChips(); updateThemeBtn(); updateRole(); renderList();
  $('#ai-msgs').replaceChildren(); addMsg(lang === 'ar' ? 'أهلاً بك! اسألني، أو صوّر لوناً لأعرض أقرب أكواد بانتون له.' : lang === 'tr' ? 'Hoş geldiniz! Bir soru sorun veya rengi fotoğraflayın.' : 'Welcome! Ask me a question or photograph a color to find the closest Pantone codes.', 'bot');
}

// ===== الصلاحيات (واجهة فقط، ليست حماية حقيقية) =====
async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hayat:' + s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function checkAuth() {
  const role = store.get('hayat_role');
  document.body.classList.toggle('is-admin', role === 'admin');
  $('#login').hidden = !!role;
  if (role && typeof maybeSrvPrompt === 'function') setTimeout(maybeSrvPrompt, 300);
  if (!role) $('#login-hint').textContent = store.get('hayat_pin') ? '' : 'أول دخول كمدير: اختر كلمة مرور (6 أحرف على الأقل).';
  updateRole();
}
function updateRole() {
  const r = store.get('hayat_role'); $('#role-badge').textContent = r === 'admin' ? t('admin') : r ? t('staff') : '';
}
$('#login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const u = $('#login-user').value.trim(), p = $('#login-pass').value;
  const saved = store.get('hayat_pin');
  if (!saved) {
    if (p.length < 6) return toast('كلمة المرور قصيرة (6 أحرف على الأقل)');
    store.set('hayat_pin', await sha256(p)); store.set('hayat_role', 'admin');
  } else if (u === 'admin' && await sha256(p) === saved) store.set('hayat_role', 'admin');
  else return toast('بيانات الدخول غير صحيحة');
  $('#login-pass').value = ''; checkAuth();
});
$('#login-user-btn').addEventListener('click', () => { store.set('hayat_role', 'user'); checkAuth(); });
$('#logout-btn').addEventListener('click', () => { store.del('hayat_role'); location.reload(); });

// ===== الثيم والقائمة والتنقل =====
function updateThemeBtn() { $('#theme-btn').textContent = document.documentElement.classList.contains('light') ? t('to_dark') : t('to_light'); }
$('#theme-btn').addEventListener('click', () => {
  const l = document.documentElement.classList.toggle('light'); store.set('hayat_theme', l ? 'light' : 'dark');
  $('meta[name=theme-color]').content = l ? '#F1F5F9' : '#080E19'; updateThemeBtn();
});
$('#lang-select').addEventListener('change', e => { lang = e.target.value; store.set('hayat_lang', lang); applyLang(); });

function toggleSidebar(open) {
  const s = $('#sidebar'); const o = open ?? !s.classList.contains('open');
  s.classList.toggle('open', o); $('#overlay').classList.toggle('active', o); $('#menu-btn').setAttribute('aria-expanded', o);
}
function navigate(id) {
  if (id === 'pdf' && !document.body.classList.contains('is-admin')) return toast('هذه الصفحة للمدير فقط');
  $$('.page').forEach(p => p.classList.remove('active')); $(`#page-${id}`)?.classList.add('active');
  toggleSidebar(false); scrollTo(0, 0);
  if (id === 'shift') shiftEnter();
  if (id === 'ink' && typeof inkEnter === 'function') inkEnter();
}
function closeSheet() { $('#sheet').classList.remove('open'); $('#overlay').classList.remove('active'); }
function closeTarget(n) {
  if (n === 'sidebar') toggleSidebar(false); else if (n === 'sheet') closeSheet();
  else if (n === 'ai') toggleAI(false); else if (n === 'cfg') $('#cfg-modal').hidden = true;
}
$('#menu-btn').addEventListener('click', () => toggleSidebar());
$('#overlay').addEventListener('click', () => { toggleSidebar(false); closeSheet(); });
document.addEventListener('click', e => {
  const n = e.target.closest('[data-nav]'); if (n) navigate(n.dataset.nav);
  const c = e.target.closest('[data-close]'); if (c) closeTarget(c.dataset.close);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { toggleSidebar(false); closeSheet(); toggleAI(false); $('#cfg-modal').hidden = true; } });

// ===== القائمة والبحث =====
function buildChips() {
  const box = $('#chips'); box.replaceChildren();
  [['all', t('all')], ...Object.keys(CATEGORIES).map(k => [k, CATEGORIES[k][lang]])].forEach(([k, label]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (k === category ? ' active' : '');
    b.textContent = label; b.setAttribute('aria-pressed', k === category);
    b.onclick = () => { category = k; shown = 50; buildChips(); renderList(); };
    box.appendChild(b);
  });
}
function applyFilter() {
  const q = $('#search').value.trim().toLowerCase();
  filtered = allColors.filter(c => (category === 'all' || c.category === category) && (!q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)));
}
function renderList() {
  applyFilter();
  const list = $('#color-list'); list.replaceChildren(); $('#count').textContent = filtered.length;
  if (!filtered.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = t('none'); list.appendChild(p); $('#more').hidden = true; return; }
  const frag = document.createDocumentFragment();
  filtered.slice(0, shown).forEach(c => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'color-item';
    const info = document.createElement('div');
    const code = document.createElement('div'); code.className = 'item-code'; code.textContent = /^(Batch|Pantone)/i.test(c.code) ? c.code : 'PANTONE ' + c.code;
    const nm = document.createElement('div'); nm.className = 'item-name'; nm.textContent = c.name;
    info.append(code, nm);
    const sw = document.createElement('div'); sw.className = 'swatch'; sw.style.background = c.hex;
    b.append(info, sw); b.onclick = () => showDetail(c); frag.appendChild(b);
  });
  list.appendChild(frag); $('#more').hidden = filtered.length <= shown;
}
$('#more').addEventListener('click', () => { shown += 50; renderList(); });
let debounce; $('#search').addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(() => { shown = 50; renderList(); }, 150); });

// ===== التفاصيل =====
const isLight = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 150; };
function showDetail(c, q = 1) {
  current = c; $('#d-code').textContent = c.code; $('#d-name').textContent = c.name;
  const box = $('#d-box'); box.style.background = c.hex; box.style.color = isLight(c.hex) ? '#000' : '#fff';
  $('#d-hex').textContent = c.hex; $('#d-rgb').textContent = c.rgb; $('#d-cmyk').textContent = c.cmyk;
  const w = $('#d-warn'), sum = formulaSum(c), none = !c.formula.length;
  $('#suggest-btn').hidden = !none; $('#copy-btn').hidden = none;
  if (none) { w.textContent = 'لون مرجعي من داتا شيت بانتون (HEX/RGB رسميان). لا توجد تركيبة معتمدة له.'; w.hidden = false; }
  else if (Math.abs(sum - 100) > 0.1) { w.textContent = t('badsum').replace('%s', sum); w.hidden = false; }
  else if (c.verified === false) { w.textContent = t('unverified'); w.hidden = false; } else w.hidden = true;
  setQty(q); renderSubstrate(); $('#sheet').classList.add('open'); $('#overlay').classList.add('active');
}
function setQty(q) {
  qty = q; $$('.qty-btn').forEach(b => { const on = +b.dataset.qty === q; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  $('#f-body').innerHTML = ''; const frag = document.createDocumentFragment();
  current.formula.forEach(i => {
    const tr = document.createElement('tr');
    [`${i.p}%`, i.c, `${(i.p / 100 * q).toFixed(3)} KG`].forEach((v, n) => { const td = document.createElement('td'); td.textContent = v; if (n === 1) td.style.fontWeight = 700; tr.appendChild(td); });
    frag.appendChild(tr);
  });
  $('#f-body').appendChild(frag); renderWhatIf();
}
$$('.qty-btn').forEach(b => b.addEventListener('click', () => setQty(+b.dataset.qty)));
$('#copy-btn').addEventListener('click', async () => {
  const txt = `PANTONE: ${current.code}\nQty: ${qty} KG\n---\n` + current.formula.map(i => `${i.c}: ${(i.p / 100 * qty).toFixed(3)} KG (${i.p}%)`).join('\n');
  try { await navigator.clipboard.writeText(txt); toast('تم النسخ'); }
  catch { toast('تعذّر النسخ (يتطلب HTTPS)'); }
});

// ===== تصدير / استيراد =====
$('#export-btn').addEventListener('click', () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(allColors, null, 2)], { type: 'application/json' }));
  a.download = 'hayat_pantones.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#import-btn').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const arr = JSON.parse(await f.text()); if (!Array.isArray(arr)) throw 0;
    const ok = arr.filter(validColor).map(c => ({ code: c.code, name: c.name, category: CATEGORIES[c.category] ? c.category : 'neutral', hex: c.hex, rgb: String(c.rgb || ''), cmyk: String(c.cmyk || ''), verified: c.verified === true, formula: c.formula.map(i => ({ c: i.c, p: i.p })) }));
    if (!ok.length) throw 0;
    store.set('hayat_custom', JSON.stringify(ok)); loadColors(); renderList();
    toast(`تم استيراد ${ok.length} من ${arr.length}`);
  } catch { toast('ملف غير صالح'); }
});

// ===== PDF (IndexedDB) =====
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('HayatPDFs', 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('pdfs')) r.result.createObjectStore('pdfs', { keyPath: 'id', autoIncrement: true }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = (m) => db.transaction('pdfs', m).objectStore('pdfs');
function loadPDFs() {
  if (!db) return;
  tx('readonly').getAll().onsuccess = ev => {
    const list = $('#pdf-list'); list.replaceChildren();
    ev.target.result.forEach(f => {
      const d = document.createElement('div'); d.className = 'pdf-item';
      const i = document.createElement('div'); const h = document.createElement('h4'); h.textContent = '📄 ' + f.name;
      const s = document.createElement('span'); s.textContent = f.size; i.append(h, s);
      const g = document.createElement('div'); g.className = 'row';
      const o = document.createElement('button'); o.type = 'button'; o.className = 'btn btn-outline'; o.textContent = 'فتح';
      o.onclick = () => { const u = URL.createObjectURL(new Blob([f.data], { type: 'application/pdf' })); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); };
      const x = document.createElement('button'); x.type = 'button'; x.className = 'btn btn-danger'; x.textContent = 'حذف'; x.setAttribute('aria-label', 'حذف ' + f.name);
      x.onclick = () => { if (confirm('حذف الملف؟')) tx('readwrite').delete(f.id).onsuccess = loadPDFs; };
      g.append(o, x); d.append(i, g); list.appendChild(d);
    });
  };
}
async function addFiles(files) {
  if (!db) return toast('التخزين غير متاح');
  for (const f of files) {
    if (f.type !== 'application/pdf') continue;
    tx('readwrite').add({ name: f.name, size: (f.size / 1048576).toFixed(2) + ' MB', data: await f.arrayBuffer() });
  }
  setTimeout(loadPDFs, 300);
}
$('#pick-pdf').addEventListener('click', () => $('#pdf-input').click());
$('#pdf-input').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
const dz = $('#drop');
['dragenter', 'dragover'].forEach(n => dz.addEventListener(n, e => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach(n => dz.addEventListener(n, e => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', e => addFiles(e.dataTransfer.files));

// ===== المساعد الذكي =====
function addMsg(text, who) {
  const d = document.createElement('div'); d.className = 'ai-msg ' + who; d.textContent = text;
  const c = $('#ai-msgs'); c.appendChild(d); c.scrollTop = c.scrollHeight; return d;
}
function toggleAI(open) {
  const b = $('#ai-box'); const o = open ?? b.hidden; b.hidden = !o; $('#ai-btn').setAttribute('aria-expanded', o);
}
$('#ai-btn').addEventListener('click', () => toggleAI());
$('#ai-cfg-btn').addEventListener('click', () => { $('#cfg-url').value = store.get('hayat_ai_url', ''); $('#cfg-modal').hidden = false; });
$('#cfg-save').addEventListener('click', () => {
  const u = $('#cfg-url').value.trim();
  if (u && !/^https:\/\//.test(u)) return toast('الرابط لازم يبدأ بـ https://');
  store.set('hayat_ai_url', u); store.del('hayat_ai_key_sec'); $('#cfg-modal').hidden = true; toast('تم الحفظ');
});
async function sendAI(forced) {
  const inp = $('#ai-text'), text = forced || inp.value.trim(); if (!text) return;
  addMsg(text, 'user'); if (!forced) inp.value = '';
  if (!forced && parseVoice(text)) return;
  if (!srv.token) { openSrvLogin('سجّل دخولك لاستخدام المساعد الذكي.'); return addMsg('سجّل دخولك الأول لاستخدام المساعد الذكي.', 'bot'); }
  const wait = addMsg('...', 'bot');
  try {
    wait.textContent = (await api('/ai', { prompt: text, lang, inks: [...new Set(allColors.flatMap(c => c.formula.map(i => i.c)))].slice(0, 60) })).text || 'لا توجد إجابة.';
    if (forced || /(بانتون|pantone)/i.test(text)) addMsg('⚠️ تركيبة تقديرية غير معتمدة. جرّبها في المعمل قبل الإنتاج.', 'bot');
  } catch (e) { wait.textContent = e.status === 401 ? 'انتهت الجلسة، سجّل دخولك.' : 'تعذّر الاتصال بالمساعد: ' + errMsg(e); }
}
$('#send-btn').addEventListener('click', () => sendAI());
$('#ai-text').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) sendAI(); });

// أوامر صوتية: لازم كلمة "بانتون/pantone" أو "P." قبل الرقم، وتطابق تام للكود
function parseVoice(text) {
  const m = text.match(/(?:بانتون|pantone|p\.?)\s*(\d{3,4})/i); if (!m) return false;
  const c = allColors.find(x => (x.code.match(/\d+/) || [])[0] === m[1]); if (!c) return false;
  const q = text.match(/(\d+)\s*(كيلو|كجم|كج|kg|kilo)/i); const n = q ? +q[1] : 1;
  showDetail(c, n); addMsg(`تم فتح ${c.code} بكمية ${n} كجم.`, 'bot'); toggleAI(false); return true;
}
let rec = null;
$('#mic-btn').addEventListener('click', () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return toast('المتصفح لا يدعم المايك');
  if (rec) return rec.stop();
  rec = new SR(); rec.lang = { ar: 'ar-EG', en: 'en-US', tr: 'tr-TR' }[lang]; rec.interimResults = false;
  const b = $('#mic-btn'); b.classList.add('recording');
  rec.onresult = e => { $('#ai-text').value = e.results[0][0].transcript; sendAI(); };
  rec.onend = rec.onerror = () => { b.classList.remove('recording'); rec = null; };
  rec.start();
});

// ===== تحليل لون الصورة محلياً (بدون AI): متوسط المنتصف + أقرب لون بـ ΔE في Lab =====
function toLab(r, g, b) {
  const f = v => { v /= 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; };
  const [R, G, B] = [f(r), f(g), f(b)];
  const x = (R * .4124 + G * .3576 + B * .1805) / .95047, y = R * .2126 + G * .7152 + B * .0722, z = (R * .0193 + G * .1192 + B * .9505) / 1.08883;
  const h = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  return [116 * h(y) - 16, 500 * (h(x) - h(y)), 200 * (h(y) - h(z))];
}
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
$('#cam-btn').addEventListener('click', () => $('#cam-input').click());
$('#cam-input').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const img = new Image(), url = URL.createObjectURL(f);
  img.onerror = () => { URL.revokeObjectURL(url); addMsg('تعذّر قراءة الصورة.', 'bot'); };
  img.onload = () => {
    const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const side = Math.min(img.width, img.height) / 2; // المنتصف فقط
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
    URL.revokeObjectURL(url);
    const d = ctx.getImageData(0, 0, S, S).data; let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4; [r, g, b] = [r, g, b].map(v => Math.round(v / n));
    const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    const L = toLab(r, g, b);
    const top = allColors.map(c => { const l = toLab(...hexRgb(c.hex)); return { c, de: Math.hypot(L[0] - l[0], L[1] - l[1], L[2] - l[2]) }; }).sort((a, b) => a.de - b.de).slice(0, 3);
    addMsg('📷 ' + hex, 'user');
    const m = addMsg(`اللون المقاس ${hex} (تقدير من الكاميرا، الإضاءة تؤثر). أقرب الأكواد:`, 'bot');
    top.forEach(({ c, de }) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'match';
      const sw = document.createElement('i'); sw.style.background = c.hex;
      const tx = document.createElement('span'); tx.textContent = `${c.code} · ${c.name} (ΔE ${de.toFixed(1)})`;
      b.append(sw, tx); b.onclick = () => { showDetail(c); toggleAI(false); }; m.appendChild(b);
    });
    $('#ai-msgs').scrollTop = 1e6;
  };
  img.src = url;
});

// ===== دوال حسابية بحتة (تُختبر بشكل مستقل) =====
// ==PURE-START==
const toLin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const fromLin = v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
function mixOnSubstrate(hex, s) {
  const i = hexRgb(hex), b = hexRgb(s.base);
  return '#' + i.map((v, k) => Math.max(0, Math.min(255, fromLin(toLin(v) * s.a + toLin(b[k]) * (1 - s.a)))).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const NO_PIGMENT = /(alkol|alcohol|\bpm\b|solvent|vernik|varnish|wax|medium|thinner|retarder)/i;
function whatIf(formula, name, x) {
  const total = 100 + x, rows = formula.map(i => ({ c: i.c, b: i.p, a: i.p / total * 100 }));
  const ex = rows.find(r => r.c === name);
  if (ex) ex.a = (ex.b + x) / total * 100; else rows.push({ c: name, b: 0, a: x / total * 100 });
  return { rows, strength: NO_PIGMENT.test(name) ? 10000 / total : null };
}
const normDigits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const NUMW = { 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاتة': 3, 'ثلاثة': 3, 'اربعة': 4, 'أربعة': 4, 'خمسة': 5, 'ستة': 6, 'سبعة': 7, 'تمانية': 8, 'ثمانية': 8, 'تسعة': 9, 'عشرة': 10, 'نص': 0.5, 'نصف': 0.5 };
function parseQty(t) {
  const m = t.match(new RegExp(`(\\d+(?:\\.\\d+)?|${Object.keys(NUMW).join('|')})\\s*(?:كيلو|كجم|كج|kg|kilo)`, 'i'));
  if (!m) return { qty: null, rest: t };
  const q = isNaN(+m[1]) ? NUMW[m[1]] : +m[1];
  return { qty: q > 0 && q <= 1000 ? q : null, rest: t.replace(m[0], ' ') };
}
function parseCommand(raw) {
  const { qty, rest } = parseQty(normDigits(raw));
  const t = rest.replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
  const has = re => re.test(t);
  if (has(/(ايقاف|وقف|انهاء|اقفل|خلاص كده|بس كده)/)) return { type: 'stop' };
  if (has(/(كرر|اعد|مره تانيه|اعيد)/)) return { type: 'repeat' };
  if (has(/(السابق|ارجع|اللي قبله)/)) return { type: 'prev' };
  if (has(/(^|\s)(تم|خلصت|التالي|كمل|اللي بعده)(\s|$)/)) return { type: 'next' };
  const m = t.match(/(\d{2,5})/);
  if (m) return { type: 'open', n: m[1], qty };
  if (has(/(^|\s)(نعم|ايوه|اه|ابدا|يلا|ماشي)(\s|$)/)) return { type: 'yes' };
  if (has(/(^|\s)(لا|الغي|مش عايز)(\s|$)/)) return { type: 'no' };
  if (has(/(اقرا|التركيب|وصف)/)) return { type: 'read', qty };
  if (qty) return { type: 'qty', qty };
  return { type: 'ask', text: raw };
}
function findByDigits(list, n) {
  const cand = list.filter(c => (String(c.code).match(/\d+/) || [])[0] === n);
  return cand.find(c => new RegExp(`^(pantone\\s+|p\\.)?${n}(\\s*c)?$`, 'i').test(c.code)) || cand[0] || null;
}
const gr = (p, q) => Math.round(p * q * 100) / 10; // p% من q كجم بالجرام (دقة 0.1)
function formulaSpeech(c, q) {
  if (!c.formula.length) return { ok: false, text: `بانتون ${c.code}. لا توجد تركيبة معتمدة لهذا اللون.` };
  const sum = Math.round(c.formula.reduce((s, i) => s + i.p, 0) * 100) / 100;
  if (Math.abs(sum - 100) > 0.1) return { ok: false, text: `تحذير. مجموع نسب ${c.code} هو ${sum} بالمئة وليس مئة. لا تستخدم هذه التركيبة قبل مراجعة المعمل.` };
  return { ok: true, text: (c.verified === false ? 'تحذير: تركيبة غير معتمدة. ' : '') + `بانتون ${c.code}. لكل ${q} كيلو: ` + c.formula.map(i => `${i.c}، ${gr(i.p, q)} جرام`).join('. ثم ') + '. هل تريد بدء الخلط؟' };
}
const stepSpeech = (i, k, n, q) => `الخطوة ${k + 1} من ${n}. ${i.c}. ${gr(i.p, q)} جرام. قل تم للانتقال.`;
// ==PURE-END==

// ===== 3) محاكاة الخامة =====
let substrate = 'paper';
function buildSubstrates() {
  const box = $('#sub-chips'); box.replaceChildren();
  SUBSTRATES.forEach(s => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip sub-chip'; b.dataset.sub = s.id; b.textContent = s.ar;
    b.onclick = () => { substrate = s.id; renderSubstrate(); }; box.appendChild(b);
  });
}
function subInfo() {
  const s = SUBSTRATES.find(x => x.id === substrate) || SUBSTRATES[0], out = mixOnSubstrate(current.hex, s);
  const a = toLab(...hexRgb(current.hex)), b = toLab(...hexRgb(out));
  return { s, out, de: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) };
}
function renderSubstrate() {
  if (!current) return;
  const { s, out, de } = subInfo();
  $('#sub-ref').style.background = current.hex; $('#sub-out').style.background = out; $('#sub-out').classList.toggle('metal', !!s.metal);
  $('#sub-note').textContent = s.a === 1 ? 'الخامة المرجعية: لا يوجد فرق.' : `ΔE تقريبي ${de.toFixed(1)} (${de < 2 ? 'غير ملحوظ' : de < 5 ? 'ملحوظ' : 'كبير'}). محاكاة تقريبية على الشاشة، والحكم النهائي بجهاز القياس.`;
  $$('.sub-chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.sub === substrate));
}
$('#sub-ai').addEventListener('click', () => {
  if (!current) return; const { s, out, de } = subInfo();
  const f = current.formula.length ? current.formula.map(i => `${i.c} ${i.p}%`).join('، ') : 'لا توجد تركيبة';
  closeSheet(); toggleAI(true);
  sendAI(`اللون ${current.code} (HEX ${current.hex}) على خامة "${s.ar}" يظهر تقريباً ${out} (ΔE ${de.toFixed(1)}). التركيبة: ${f}. اقترح اتجاه تعديل بسيط على الأحبار فقط بدون أرقام جديدة، ووضّح أنه تقدير يحتاج تجربة.`);
});

// ===== 7) ماذا لو =====
function buildWhatIf() {
  const names = [...new Set(allColors.flatMap(c => c.formula.map(i => i.c)))].sort((a, b) => (NO_PIGMENT.test(b) - NO_PIGMENT.test(a)) || a.localeCompare(b));
  const sel = $('#wi-add'); sel.replaceChildren();
  names.forEach(n => { const o = document.createElement('option'); o.value = o.textContent = n; sel.appendChild(o); });
  sel.addEventListener('change', renderWhatIf); $('#wi-pct').addEventListener('input', renderWhatIf);
}
function wiState() { return { name: $('#wi-add').value, x: parseFloat($('#wi-pct').value) }; }
function renderWhatIf() {
  const box = $('#wi'); if (!current) return;
  box.hidden = !current.formula.length; if (box.hidden) return;
  const { name, x } = wiState(), tb = $('#wi-body'), note = $('#wi-note'); tb.replaceChildren();
  if (!name || !(x > 0 && x <= 100)) { note.textContent = 'ادخل نسبة بين 0.1 و 100'; return; }
  const { rows, strength } = whatIf(current.formula, name, x);
  rows.forEach(r => {
    const tr = document.createElement('tr');
    [r.c, r.b.toFixed(2) + '%', r.a.toFixed(2) + '%'].forEach(v => { const td = document.createElement('td'); td.textContent = v; if (r.c === name) td.style.fontWeight = 700; tr.appendChild(td); });
    tb.appendChild(tr);
  });
  note.textContent = `الكمية المضافة: ${gr(x, qty)} جم على كل ${qty} كجم. ` + (strength ? `قوة اللون ≈ ${strength.toFixed(0)}% من الأصل (حساب خطي تقريبي).` : 'إضافة حبر: تزيد حصته في اللون، وتحتاج تجربة.');
}
$('#wi-ai').addEventListener('click', () => {
  if (!current) return; const { name, x } = wiState(); if (!(x > 0 && x <= 100)) return toast('ادخل نسبة صحيحة');
  const { rows, strength } = whatIf(current.formula, name, x);
  const calc = rows.map(r => `${r.c}: ${r.b.toFixed(2)}% إلى ${r.a.toFixed(2)}%`).join('، ');
  closeSheet(); toggleAI(true);
  sendAI(`التركيبة ${current.code}. أُضيف ${x}% من ${name} على وزن الخلطة. الحساب الدقيق للنسب: ${calc}.` + (strength ? ` قوة اللون ≈ ${strength.toFixed(0)}%.` : '') + ` اشرح باختصار التأثير المتوقع نوعياً على اللزوجة وسرعة الجفاف وقوة اللون والالتصاق. لا تذكر أي أرقام جديدة غير الواردة هنا، ووضّح أنها تقديرات تحتاج تجربة.`);
});

// ===== 4) الوضع الصوتي بدون يدين =====
const hf = { on: false, speaking: false, busy: false, color: null, qty: 1, step: -1, await: false };
let hfRec = null, wl = null;
const hfState = s => { $('#hf-state').textContent = { listen: '🎧 يستمع... قل أمرك', talk: '🔊 يتكلم...', think: '⏳ جاري التنفيذ...' }[s] || ''; };
async function keepAwake(on) { try { if (on) wl = await navigator.wakeLock.request('screen'); else { await wl?.release(); wl = null; } } catch {} }
document.addEventListener('visibilitychange', () => { if (hf.on && document.visibilityState === 'visible') keepAwake(true); });
function speak(text) {
  return new Promise(res => {
    if (!('speechSynthesis' in window)) return res();
    speechSynthesis.cancel();
    const L = { ar: 'ar-EG', en: 'en-US', tr: 'tr-TR' }[lang], u = new SpeechSynthesisUtterance(text); u.lang = L; u.rate = .95;
    const v = speechSynthesis.getVoices().find(x => x.lang.replace('_', '-').toLowerCase().startsWith(L.slice(0, 2)));
    if (v) u.voice = v; u.onend = u.onerror = () => res(); speechSynthesis.speak(u);
  });
}
function stopRec() { const r = hfRec; hfRec = null; try { r?.abort(); } catch {} }
async function say(text) { addMsg(text, 'bot'); hf.speaking = true; hfState('talk'); stopRec(); await speak(text); hf.speaking = false; }
function listen() {
  if (!hf.on || hf.speaking || hf.busy || hfRec) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
  const r = new SR(); hfRec = r; r.lang = { ar: 'ar-EG', en: 'en-US', tr: 'tr-TR' }[lang]; r.interimResults = false;
  r.onresult = e => { hf.busy = true; hfState('think'); handleVoice(e.results[0][0].transcript).catch(console.warn).finally(() => { hf.busy = false; listen(); }); };
  r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { toast('اسمح باستخدام المايك'); stopHF(); } };
  r.onend = () => { if (hfRec === r) hfRec = null; if (hf.on && !hf.speaking && !hf.busy) setTimeout(listen, 400); };
  try { r.start(); hfState('listen'); } catch { hfRec = null; }
}
async function startHF() {
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) return toast('المتصفح لا يدعم التعرف على الصوت');
  hf.on = true; $('#hf-bar').hidden = false; keepAwake(true); toggleAI(false);
  await say('الوضع الصوتي شغال. قل: افتح بانتون، ثم رقم اللون، ثم الكمية بالكيلو.'); listen();
}
function stopHF() {
  hf.on = false; hf.step = -1; hf.await = false; stopRec(); try { speechSynthesis.cancel(); } catch {}
  $('#hf-bar').hidden = true; keepAwake(false); $$('#f-body tr').forEach(r => r.classList.remove('hf-cur'));
}
const hilite = k => $$('#f-body tr').forEach((r, n) => { r.classList.toggle('hf-cur', n === k); if (n === k) r.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
async function readFormula() { const r = formulaSpeech(hf.color, hf.qty); hf.await = r.ok; hf.step = -1; hilite(-1); return say(r.text); }
async function sayStep() {
  const f = hf.color.formula;
  if (hf.step >= f.length) { hf.step = -1; hilite(-1); return say(`تم الانتهاء من كل الأحبار. الوزن الكلي ${gr(100, hf.qty)} جرام.`); }
  hilite(hf.step); return say(stepSpeech(f[hf.step], hf.step, f.length, hf.qty));
}
async function handleVoice(raw) {
  const c = parseCommand(raw); addMsg('🎤 ' + raw, 'user');
  switch (c.type) {
    case 'stop': stopHF(); return say('تم إيقاف الوضع الصوتي.');
    case 'open': {
      const col = findByDigits(allColors, c.n); if (!col) return say(`لم أجد بانتون ${c.n}.`);
      hf.color = col; hf.qty = c.qty || 1; showDetail(col, hf.qty); return readFormula();
    }
    case 'qty': case 'read':
      if (!hf.color) return say('افتح لوناً أولاً. قل: افتح بانتون ورقم اللون.');
      if (c.qty) { hf.qty = c.qty; showDetail(hf.color, hf.qty); } return readFormula();
    case 'yes': if (hf.await) { hf.await = false; hf.step = 0; return sayStep(); } return say('لا يوجد شيء للتأكيد.');
    case 'no': hf.await = false; return say('تمام، تم الإلغاء.');
    case 'next': if (hf.step < 0) return say('ابدأ الخلط أولاً.'); hf.step++; return sayStep();
    case 'prev': if (hf.step < 0) return say('ابدأ الخلط أولاً.'); hf.step = Math.max(0, hf.step - 1); return sayStep();
    case 'repeat': return hf.step >= 0 ? sayStep() : hf.color ? readFormula() : say('لا يوجد شيء لتكراره.');
    default: {
      if (!srv.token) return say('سجّل دخولك الأول لاستخدام المساعد.');
      let out;
      try { out = ((await api('/ai', { prompt: c.text, lang, inks: [...new Set(allColors.flatMap(x => x.formula.map(i => i.c)))].slice(0, 60) })).text || 'لا توجد إجابة.').replace(/[*#`_]/g, '').slice(0, 450); }
      catch (e) { out = 'تعذّر الاتصال بالمساعد.'; }
      return say(out);
    }
  }
}
$('#hf-btn').addEventListener('click', () => hf.on ? stopHF() : startHF());
$('#hf-stop').addEventListener('click', stopHF);

// ==PURE2-START==
function de2000(l1, l2) {
  const [L1, a1, b1] = l1, [L2, a2, b2] = l2, rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = .5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2, C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hue = (b, a) => { if (!b && !a) return 0; const x = Math.atan2(b, a) * deg; return x < 0 ? x + 360 : x; };
  const h1 = hue(b1, a1p), h2 = hue(b2, a2p), dL = L2 - L1, dC = C2p - C1p;
  let dh = 0; if (C1p * C2p) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh * rad / 2), Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hb; if (!(C1p * C2p)) hb = h1 + h2; else if (Math.abs(h1 - h2) <= 180) hb = (h1 + h2) / 2; else hb = (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2;
  const T = 1 - .17 * Math.cos((hb - 30) * rad) + .24 * Math.cos(2 * hb * rad) + .32 * Math.cos((3 * hb + 6) * rad) - .2 * Math.cos((4 * hb - 63) * rad);
  const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2)), Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + .015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2), Sc = 1 + .045 * Cbp, Sh = 1 + .015 * Cbp * T, Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}
function sampleMedian(d, w, h, x, y, r) {
  const ch = [[], [], []], ls = [];
  for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) {
    const k = (j * w + i) * 4; ch[0].push(d[k]); ch[1].push(d[k + 1]); ch[2].push(d[k + 2]); ls.push(.299 * d[k] + .587 * d[k + 1] + .114 * d[k + 2]);
  }
  const med = a => { a = a.slice().sort((p, q) => p - q); return a[a.length >> 1]; };
  const m = ls.reduce((s, v) => s + v, 0) / ls.length;
  return { rgb: ch.map(med), sd: Math.sqrt(ls.reduce((s, v) => s + (v - m) ** 2, 0) / ls.length) };
}
const normToWhite = (rgb, w) => rgb.map((v, k) => fromLin(Math.min(1, toLin(v) / Math.max(toLin(w[k]), 1e-4))));
const qcVerdict = (de, t1, t2) => de <= t1 ? 'pass' : de <= t2 ? 'warn' : 'fail';
function strengthIdx(s, p) {
  const ds = Math.hypot(100 - s[0], s[1], s[2]), dp = Math.hypot(100 - p[0], p[1], p[2]);
  return ds < 8 ? null : dp / ds * 100;
}
function dirHints(dL, da, db, th = 1) {
  const d = [], h = [];
  if (dL <= -th) { d.push('أغمق من المرجع'); h.push('قلّل قوة اللون (خفّف بالورنيش/المذيب) أو راجع سمك الطبقة'); }
  else if (dL >= th) { d.push('أفتح من المرجع'); h.push('زوّد قوة الصبغة أو قلّل التخفيف'); }
  if (da >= th) { d.push('أميل للأحمر/الماجنتا'); h.push('قلّل الأحمر/الماجنتا'); } else if (da <= -th) { d.push('أميل للأخضر'); h.push('قلّل الأخضر/السيان أو زوّد الماجنتا'); }
  if (db >= th) { d.push('أميل للأصفر'); h.push('قلّل الأصفر'); } else if (db <= -th) { d.push('أميل للأزرق'); h.push('قلّل الأزرق/السيان أو زوّد الأصفر'); }
  return { d, h };
}
// ==PURE2-END==

// ===== فحص جودة الطباعة (Inline QC) =====
const qc = { src: null, pts: [], tol: [2, 4], last: null };
try { const t = JSON.parse(store.get('hayat_qc_tol', 'null')); if (Array.isArray(t) && t[0] > 0 && t[1] >= t[0]) qc.tol = t; } catch {}
const stdAll = () => { try { return JSON.parse(store.get('hayat_qc_std', '{}')); } catch { return {}; } };
const qcLogAll = () => { try { return JSON.parse(store.get('hayat_qc_log', '[]')); } catch { return []; } };
const qcSteps = () => $('#qc-mode').value === 'saved' ? ['الورق الأبيض (بدون طباعة)', 'الطبعة'] : ['الورق الأبيض (بدون طباعة)', 'المرجع المعتمد', 'الطبعة'];
function qcCode() {
  const raw = $('#qc-code').value.trim(), n = (normDigits(raw).match(/\d{2,5}/) || [])[0], col = n ? findByDigits(allColors, n) : null;
  return { key: col ? col.code : raw, col };
}
function qcGuide() {
  const s = qcSteps(), g = $('#qc-guide');
  g.textContent = !qc.src ? 'صوّر الطبعة والمرجع المعتمد والورق الأبيض في نفس الصورة.' : qc.pts.length < s.length ? `اضغط على الصورة: (${qc.pts.length + 1}) ${s[qc.pts.length]}` : 'تم التحليل.';
}
function qcStdState() {
  const { key } = qcCode(), sv = key && stdAll()[key];
  $('#qc-std-state').textContent = sv ? `✅ يوجد مرجع محفوظ لـ ${key} (${new Date(sv.ts).toLocaleDateString('ar-EG')})` : 'لا يوجد مرجع محفوظ لهذا الكود.';
}
function qcDraw() {
  const cv = $('#qc-canvas'); if (!qc.src) return; cv.width = qc.src.width; cv.height = qc.src.height;
  const c = cv.getContext('2d'); c.drawImage(qc.src, 0, 0); const R = Math.max(8, Math.round(cv.width * .02));
  qc.pts.forEach((p, i) => { c.lineWidth = 4; c.strokeStyle = ['#fff', '#14B8A6', '#F59E0B'][i % 3]; c.beginPath(); c.arc(p.x, p.y, R, 0, 7); c.stroke(); c.fillStyle = '#000'; c.font = `bold ${R}px sans-serif`; c.fillText(i + 1, p.x + R + 4, p.y - R); });
}
function qcLoad(file) {
  if (!file) return; const img = new Image(), url = URL.createObjectURL(file);
  img.onerror = () => { URL.revokeObjectURL(url); toast('تعذّر قراءة الصورة'); };
  img.onload = () => {
    const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    qc.src = c; qc.pts = []; $('#qc-result').hidden = true; qcDraw(); qcGuide();
  };
  img.src = url;
}
function qcShot(gallery) {
  if ($('#qc-mode').value === 'saved' && !stdAll()[qcCode().key]) return toast('مفيش مرجع محفوظ لهذا الكود. اختر "المرجع في نفس الصورة".');
  $(gallery ? '#qc-file-g' : '#qc-file').click();
}
$('#qc-shot').addEventListener('click', () => qcShot(false)); $('#qc-gal').addEventListener('click', () => qcShot(true));
['#qc-file', '#qc-file-g'].forEach(s => $(s).addEventListener('change', e => { qcLoad(e.target.files[0]); e.target.value = ''; }));
$('#qc-code').addEventListener('input', qcStdState); $('#qc-mode').addEventListener('change', () => { qc.pts = []; $('#qc-result').hidden = true; qcDraw(); qcGuide(); });
$('#qc-undo').addEventListener('click', () => { qc.pts.pop(); $('#qc-result').hidden = true; qcDraw(); qcGuide(); });
$('#qc-reset').addEventListener('click', () => { qc.src = null; qc.pts = []; $('#qc-result').hidden = true; const cv = $('#qc-canvas'); cv.width = cv.height = 0; qcGuide(); });
$('#qc-canvas').addEventListener('click', e => {
  if (!qc.src || qc.pts.length >= qcSteps().length) return;
  const cv = e.currentTarget, r = cv.getBoundingClientRect();
  qc.pts.push({ x: Math.round((e.clientX - r.left) * cv.width / r.width), y: Math.round((e.clientY - r.top) * cv.height / r.height) });
  qcDraw(); qcGuide(); if (qc.pts.length === qcSteps().length) qcCompute();
});
const hex2 = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase();
function qcCompute() {
  const steps = qcSteps(), { width: w, height: h } = qc.src, d = qc.src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const R = Math.max(5, Math.round(Math.min(w, h) * .012)), S = qc.pts.map(p => sampleMedian(d, w, h, p.x, p.y, R)), white = S[0].rgb, warns = [];
  if (white[0] * .299 + white[1] * .587 + white[2] * .114 < 140) warns.push('الإضاءة ضعيفة: الورق الأبيض ظاهر غامق. صوّر في إضاءة أقوى.');
  if (Math.min(...white) > 250) warns.push('الأبيض محروق (إضاءة زائدة أو وهج). قلّل الإضاءة أو غيّر زاوية الصورة.');
  S.forEach((s, i) => { if (s.sd > 14) warns.push(`نقطة "${steps[i]}" مش في منطقة ملساء، اختر مكاناً متجانساً.`); });
  const norm = S.map(s => normToWhite(s.rgb, white)), labs = norm.map(n => toLab(...n)), prt = labs[labs.length - 1], saved = $('#qc-mode').value === 'saved', { key } = qcCode();
  let std, stdHex; if (saved) { const sv = stdAll()[key]; std = sv.lab; stdHex = sv.hex; } else { std = labs[1]; stdHex = hex2(norm[1]); }
  const de = de2000(std, prt), dL = prt[0] - std[0], da = prt[1] - std[1], db = prt[2] - std[2], str = strengthIdx(std, prt);
  qc.last = { key, mode: saved ? 'saved' : 'same', de, dL, da, db, str, verdict: qcVerdict(de, qc.tol[0], qc.tol[1]), warns, stdHex, prtHex: hex2(norm[norm.length - 1]), stdLab: std, ...dirHints(dL, da, db) };
  qcShow(qc.last);
}
function mk(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function qcShow(r) {
  const box = $('#qc-result'); box.hidden = false; box.replaceChildren();
  const V = { pass: ['✅ مقبول', 'ok'], warn: ['⚠️ حدّي: راجع بجهاز القياس', 'mid'], fail: ['❌ مرفوض', 'bad'] }[r.verdict];
  box.appendChild(mk('div', 'qc-badge ' + V[1], V[0]));
  box.appendChild(mk('p', 'qc-de', `ΔE2000 = ${r.de.toFixed(1)}   (الحدود: مقبول ≤ ${qc.tol[0]}، مرفوض > ${qc.tol[1]})`));
  const sw = mk('div', 'sub-prev'); [['المرجع', r.stdHex], ['الطبعة', r.prtHex]].forEach(([l, c]) => { const d = mk('div'), i = mk('i'); i.style.background = c; d.append(i, mk('span', '', l)); sw.appendChild(d); }); box.appendChild(sw);
  if (r.d.length) box.appendChild(mk('p', 'qc-line', 'الطبعة: ' + r.d.join('، ') + `  (ΔL ${r.dL.toFixed(1)} · Δa ${r.da.toFixed(1)} · Δb ${r.db.toFixed(1)})`)); else box.appendChild(mk('p', 'qc-line', 'لا يوجد ميل لوني ملحوظ.'));
  if (r.str != null) box.appendChild(mk('p', 'qc-line', `مؤشر قوة اللون ≈ ${r.str.toFixed(0)}% (${r.str >= 100 ? 'أقوى' : 'أضعف'} بحوالي ${Math.abs(r.str - 100).toFixed(0)}%). مؤشر بصري من الكاميرا، مش كثافة بجهاز Densitometer.`));
  else box.appendChild(mk('p', 'qc-line', 'اللون فاتح جداً: مؤشر القوة غير موثوق.'));
  if (r.h.length && r.verdict !== 'pass') { const u = mk('ul', 'qc-hints'); r.h.forEach(x => u.appendChild(mk('li', '', x))); box.append(mk('p', 'qc-line', 'اتجاه التصحيح (اتجاه فقط، جرّب بكميات صغيرة):'), u); }
  r.warns.forEach(x => box.appendChild(mk('p', 'warn', '⚠️ ' + x)));
  box.appendChild(mk('p', 'muted', 'نتيجة أولية بالكاميرا. لو الحالة حدّية أو مرفوضة، أكدها بجهاز القياس.'));
  const row = mk('div', 'row qc-actions');
  const b1 = mk('button', 'btn btn-primary', '💾 سجّل الفحص'); b1.type = 'button'; b1.onclick = qcSave;
  const b2 = mk('button', 'btn btn-outline', '🤖 اشرح واقترح'); b2.type = 'button'; b2.onclick = qcAsk;
  row.append(b1, b2); box.appendChild(row);
  if (r.mode === 'same') { const b3 = mk('button', 'btn btn-secondary admin-only', '⭐ اعتمد هذه الصورة كمرجع محفوظ'); b3.type = 'button'; b3.onclick = qcSetStd; box.appendChild(b3); }
}
function qcSave() {
  const r = qc.last; if (!r) return; const log = qcLogAll();
  log.unshift({ t: Date.now(), code: r.key || '-', job: $('#qc-job').value.trim(), mode: r.mode, de: +r.de.toFixed(2), dL: +r.dL.toFixed(2), da: +r.da.toFixed(2), db: +r.db.toFixed(2), str: r.str == null ? '' : Math.round(r.str), v: r.verdict, who: store.get('hayat_role', '') });
  store.set('hayat_qc_log', JSON.stringify(log.slice(0, 300))); renderQcLog(); toast('تم تسجيل الفحص');
}
function qcSetStd() {
  const r = qc.last; if (!r || !r.key) return toast('اكتب كود البانتون أولاً');
  const all = stdAll(); all[r.key] = { lab: r.stdLab, hex: r.stdHex, ts: Date.now() }; store.set('hayat_qc_std', JSON.stringify(all)); qcStdState(); toast('تم حفظ المرجع على هذا الجهاز');
}
function qcAsk() {
  const r = qc.last, c = qcCode().col, f = c && c.formula.length ? c.formula.map(i => `${i.c} ${i.p}%`).join('، ') : 'غير معروفة';
  toggleAI(true); sendAI(`فحص جودة للون ${r.key || ''}: ΔE2000 ${r.de.toFixed(1)} والنتيجة ${{ pass: 'مقبول', warn: 'حدّي', fail: 'مرفوض' }[r.verdict]}. الطبعة ${r.d.join('، ') || 'قريبة من المرجع'}. التركيبة: ${f}. اشرح الأسباب المحتملة (سمك الطبقة، اللزوجة، الخامة) واقترح خطوات تصحيح نوعية بدون أرقام جديدة، ووضّح أنها تقديرات تحتاج تجربة.`);
}
function renderQcLog() {
  const box = $('#qc-log'); box.replaceChildren(); const log = qcLogAll().slice(0, 15);
  if (!log.length) return box.appendChild(mk('p', 'muted', 'لا توجد فحوصات مسجلة.'));
  log.forEach(e => { const d = mk('div', 'qc-row'); d.append(mk('span', '', `${new Date(e.t).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })} · ${e.code}${e.job ? ' · ' + e.job : ''}`), mk('b', { pass: 'ok', warn: 'mid', fail: 'bad' }[e.v], `ΔE ${e.de}`)); box.appendChild(d); });
}
$('#qc-csv').addEventListener('click', () => {
  const rows = [['التاريخ', 'الكود', 'الشغلة', 'الطريقة', 'dE2000', 'dL', 'da', 'db', 'مؤشر القوة', 'النتيجة', 'المستخدم'], ...qcLogAll().map(e => [new Date(e.t).toISOString(), e.code, e.job, e.mode, e.de, e.dL, e.da, e.db, e.str, e.v, e.who])];
  const csv = '\ufeff' + rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'hayat_qc_log.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
['#qc-t1', '#qc-t2'].forEach(s => $(s).addEventListener('change', () => {
  const a = parseFloat($('#qc-t1').value), b = parseFloat($('#qc-t2').value);
  if (a > 0 && b >= a) { qc.tol = [a, b]; store.set('hayat_qc_tol', JSON.stringify(qc.tol)); toast('تم حفظ الحدود'); } else toast('الحد الأعلى لازم يكون أكبر من أو يساوي الأدنى');
}));
$('#qc-t1').value = qc.tol[0]; $('#qc-t2').value = qc.tol[1]; qcGuide(); qcStdState(); renderQcLog();

// ==PURE3-START==
function encodeWav16(f32, sr) {
  const n = f32.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, f32[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
  return buf;
}
const bytesToB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
// ==PURE3-END==

// ===== الخادم: الدخول والطلبات =====
const DEFAULT_SERVER = 'https://hayat-ai.mahmoud-hamdi1.workers.dev';
const SH = ['A', 'B', 'C'], SHIFT_HRS = { A: '12 ص – 8 ص', B: '8 ص – 4 م', C: '4 م – 12 ص' };
const nextS = s => SH[(SH.indexOf(s) + 1) % 3], prevS = s => SH[(SH.indexOf(s) + 2) % 3];
const srv = { token: null, me: null, exp: 0, shift: null, locked: false, since: 0, timer: null, shown: new Set(), queue: [] };
const ERR = { unauthorized: 'انتهت الجلسة، سجّل دخولك', bad_credentials: 'الاسم أو كلمة المرور غير صحيحة', too_many_attempts: 'محاولات كتير. استنى 15 دقيقة', locked: 'الشات مقفول من المدير', slow_down: 'بطّئ شوية وجرّب تاني', bad_target: 'وردية غير صحيحة', empty: 'اكتب رسالة', bad_image: 'الصورة غير صالحة', exists: 'الاسم موجود بالفعل', bad_pin: 'كلمة المرور 6 إلى 12 حرف أو رقم', bad_name: 'اسم غير صالح', busy: 'خدمة التفريغ مشغولة، اكتب الرسالة', transcribe_failed: 'تعذّر تفريغ الصوت، اكتب الرسالة', too_large: 'الملف كبير', server_not_configured: 'السيرفر غير مُعدّ بعد', forbidden: 'غير مسموح' };
const errMsg = e => ERR[e.code] || 'تعذّر الاتصال بالسيرفر';
const fmtT = ts => new Date(ts).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
const srvBase = () => (store.get('hayat_ai_url') || DEFAULT_SERVER).replace(/\/+$/, '');
const srvSave = () => store.set('hayat_srv', JSON.stringify({ token: srv.token, me: srv.me, exp: srv.exp }));

async function api(path, body, opts = {}) {
  const h = {}; if (body) h['Content-Type'] = 'application/json'; if (srv.token && !opts.anon) h.Authorization = 'Bearer ' + srv.token;
  const r = await fetch(srvBase() + path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
  if (!r) { const e = new Error('network'); e.code = 'network'; throw e; }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && !opts.anon) srvLogout(true);
  if (!r.ok) { const e = new Error(d.error || 'HTTP ' + r.status); e.status = r.status; e.code = d.error; e.data = d; throw e; }
  return d;
}
function openSrvLogin(msg) { $('#srv-msg').textContent = msg || ''; $('#srv-login').hidden = false; setTimeout(() => $('#srv-name').focus(), 50); }
$('#srv-form').addEventListener('submit', async e => {
  e.preventDefault(); const name = $('#srv-name').value.trim(), pin = $('#srv-pin').value; if (!name || !pin) return;
  const b = $('#srv-go'); b.disabled = true;
  try {
    const d = await api('/auth/login', { name, pin }, { anon: true });
    Object.assign(srv, { token: d.token, me: d.me, exp: d.exp }); srvSave(); $('#srv-pin').value = ''; $('#srv-login').hidden = true; srvStart(); toast('أهلاً ' + d.me.name);
  } catch (er) { $('#srv-msg').textContent = errMsg(er); } finally { b.disabled = false; }
});
$('#srv-skip').addEventListener('click', () => { $('#srv-login').hidden = true; });
$('#sh-login-btn').addEventListener('click', () => openSrvLogin());
$('#sh-logout').addEventListener('click', () => srvLogout(false));
function srvLogout(expired) {
  clearInterval(srv.timer); Object.assign(srv, { token: null, me: null, exp: 0, shift: null, locked: false, since: 0, queue: [] }); srv.shown.clear();
  store.del('hayat_srv'); $('#ho-modal').hidden = true; document.body.style.overflow = ''; $('#chat-list').replaceChildren(); $('#ho-targets').dataset.cur = '';
  updateShiftUI(); if (expired) openSrvLogin('انتهت الجلسة، سجّل دخولك تاني.');
}
function srvStart() {
  clearInterval(srv.timer); srv.since = 0; srv.shown.clear(); srv.queue = []; $('#chat-list').replaceChildren();
  updateShiftUI(); pollNow(); srv.timer = setInterval(pollNow, 15000);
  if (typeof inkEnter === 'function' && $('#page-ink').classList.contains('active')) inkEnter();
}
let srvPrompted = false;
function maybeSrvPrompt() {
  if (srvPrompted || srv.token || !store.get('hayat_role')) return;
  srvPrompted = true; openSrvLogin('سجّل دخولك لاستلام رسائل الورديات واستخدام المساعد.');
}
function srvInit() {
  try { const s = JSON.parse(store.get('hayat_srv', 'null')); if (s && s.token && s.exp > Date.now()) { Object.assign(srv, { token: s.token, me: s.me, exp: s.exp }); srvStart(); return; } } catch {}
  updateShiftUI(); maybeSrvPrompt();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && srv.token) pollNow(); });

// ===== واجهة الورديات =====
function shiftEnter() { updateShiftUI(); if (srv.token) { shTab(document.querySelector('.sh-tab[aria-selected=true]')?.dataset.tab || 'handover'); pollNow(); } }
function updateShiftUI() {
  const on = !!srv.token; $('#sh-guest').hidden = on; $('#sh-app').hidden = !on; if (!on) return;
  const admin = srv.me.role === 'admin';
  $('#sh-user').textContent = srv.me.name + (admin ? ' (مدير)' : '');
  $('#sh-shift').textContent = srv.shift ? `الوردية ${srv.shift} · ${SHIFT_HRS[srv.shift]}` : '...';
  $('#sh-lock').hidden = !srv.locked;
  $$('.sh-adm').forEach(el => { el.hidden = !admin; }); $$('.sh-tech').forEach(el => { el.hidden = admin; });
  if (srv.shift && !admin) buildTargets();
  const lk = srv.locked && !admin; $('#chat-text').disabled = lk; $('#chat-send').disabled = lk; $('#chat-lock-note').hidden = !lk;
  $('#chat-lock-btn').textContent = srv.locked ? '🔓 فتح الشات' : '🔒 قفل الشات';
}
let hoTo = null;
function buildTargets() {
  const box = $('#ho-targets'), cur = srv.shift; if (box.dataset.cur === cur) return; box.dataset.cur = cur; box.replaceChildren();
  [[nextS(cur), 'التالية'], [prevS(cur), 'السابقة']].forEach(([s, l], i) => {
    const b = mk('button', 'chip' + (i === 0 ? ' active' : ''), `${l}: ${s} (${SHIFT_HRS[s]})`); b.type = 'button'; if (i === 0) hoTo = s;
    b.onclick = () => { hoTo = s; $$('#ho-targets .chip').forEach(x => x.classList.toggle('active', x === b)); }; box.appendChild(b);
  });
}
function shTab(t) {
  $$('.sh-tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t)); $$('.sh-pane').forEach(p => { p.hidden = p.id !== 'tab-' + t; });
  if (t === 'handover') loadInbox(); if (t === 'admin') { loadLog(true); loadUsers(); }
}
$$('.sh-tab').forEach(b => b.addEventListener('click', () => shTab(b.dataset.tab)));
function msgCard(m, o = {}) {
  const c = mk('div', 'msg ' + m.kind + (m.urgent ? ' urgent' : '')), head = mk('div', 'msg-h');
  head.append(mk('b', '', m.from_name), mk('span', 'muted', (m.kind === 'handover' ? `${m.from_shift} ← ${m.to_shift} · ` : m.kind === 'announce' ? '📢 إعلان · ' : '') + fmtT(m.ts)));
  c.append(head, mk('p', 'msg-t', m.text));
  if (m.has_img) {
    const b = mk('button', 'btn btn-secondary', '🖼️ عرض الصورة'); b.type = 'button';
    b.onclick = async () => { b.disabled = true; try { const d = await api('/api/img?id=' + m.id), i = mk('img', 'msg-img'); i.alt = 'صورة مرفقة'; i.src = d.img; b.replaceWith(i); } catch (e) { toast(errMsg(e)); b.disabled = false; } };
    c.appendChild(b);
  }
  if (o.note) c.appendChild(mk('span', 'muted', o.note));
  return c;
}
async function loadInbox() {
  try {
    const d = await api('/api/inbox'), box = $('#ho-inbox'); box.replaceChildren();
    if (!d.items.length) box.appendChild(mk('p', 'muted', 'لا توجد رسائل لوردية الحالية.'));
    d.items.forEach(m => box.appendChild(msgCard(m, { note: m.acked ? '✅ تم الاستلام' : '⏳ لم تُستلم بعد' })));
  } catch (e) { if (e.status !== 401) toast(errMsg(e)); }
}
function appendChat(list) {
  const box = $('#chat-list'), near = box.scrollHeight - box.scrollTop - box.clientHeight < 80; list.forEach(m => box.appendChild(msgCard(m)));
  if (near || !box.scrollTop) box.scrollTop = box.scrollHeight;
}
async function pollNow() {
  if (!srv.token) return;
  try {
    const d = await api('/api/poll?since=' + srv.since); srv.shift = d.shift; srv.locked = d.locked; updateShiftUI();
    if (d.chat.length) { srv.since = d.chat.at(-1).id; appendChat(d.chat); }
    d.inbox.forEach(m => { if (!srv.shown.has(m.id)) { srv.shown.add(m.id); srv.queue.push(m); } }); showNext();
  } catch {}
}
// إشعار قوي بيغطي الشاشة ومينفعش يتقفل غير بالاستلام
function showNext() {
  const modal = $('#ho-modal'); if (!modal.hidden || !srv.queue.length) return;
  const m = srv.queue[0]; modal.hidden = false; document.body.style.overflow = 'hidden';
  $('#ho-m-title').textContent = m.kind === 'announce' ? '📢 إعلان عاجل من المدير' : `📨 تسليم وردية من ${m.from_name} (${m.from_shift} ← ${m.to_shift})`;
  $('#ho-m-time').textContent = fmtT(m.ts) + (srv.queue.length > 1 ? `  ·  متبقي ${srv.queue.length - 1} رسالة` : '');
  $('#ho-m-text').textContent = m.text; const im = $('#ho-m-img'); im.hidden = true; im.removeAttribute('src');
  if (m.has_img) api('/api/img?id=' + m.id).then(d => { if (srv.queue[0] === m) { im.src = d.img; im.hidden = false; } }).catch(() => {});
  try { navigator.vibrate?.([250, 120, 250]); } catch {} $('#ho-m-ack').focus();
}
$('#ho-m-ack').addEventListener('click', async () => {
  const m = srv.queue[0]; if (!m) return; const b = $('#ho-m-ack'); b.disabled = true;
  try { await api('/api/ack', { ids: [m.id] }); srv.queue.shift(); $('#ho-modal').hidden = true; document.body.style.overflow = ''; showNext(); if (!$('#tab-handover').hidden) loadInbox(); }
  catch (e) { toast(errMsg(e)); } finally { b.disabled = false; }
});
$('#ho-m-read').addEventListener('click', () => { const m = srv.queue[0]; if (m) speak(m.text); });

// ===== تسليم وردية: صوت + صورة =====
const ho = { img: null }, vr = { mr: null, stream: null, chunks: [], t0: 0, timer: null, wav: null };
function recStatus(t) { $('#ho-rec-state').textContent = t || ''; }
$('#ho-mic').addEventListener('click', () => { if (vr.mr && vr.mr.state === 'recording') vr.mr.stop(); else recStart(); });
async function recStart() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('المتصفح لا يدعم التسجيل الصوتي');
  try { vr.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast('اسمح باستخدام المايك'); }
  vr.chunks = []; vr.wav = null; $('#ho-retry').hidden = true; vr.mr = new MediaRecorder(vr.stream);
  vr.mr.ondataavailable = e => { if (e.data && e.data.size) vr.chunks.push(e.data); }; vr.mr.onstop = recDone; vr.mr.start(); vr.t0 = Date.now();
  $('#ho-mic').classList.add('recording'); $('#ho-mic').textContent = '⏹️ إيقاف';
  vr.timer = setInterval(() => { const s = Math.floor((Date.now() - vr.t0) / 1000); recStatus(`🔴 يسجّل ${s} ث (الحد 60)`); if (s >= 60) vr.mr.stop(); }, 500);
}
async function blobToWavB64(blob) {
  const AC = window.AudioContext || window.webkitAudioContext, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new AC(), ab = await blob.arrayBuffer();
  const dec = await new Promise((res, rej) => { const p = ac.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); try { ac.close(); } catch {}
  const sr = 16000, off = new OAC(1, Math.max(1, Math.ceil(dec.duration * sr)), sr), src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start();
  const out = await off.startRendering(); return bytesToB64(new Uint8Array(encodeWav16(out.getChannelData(0), sr)));
}
async function recDone() {
  clearInterval(vr.timer); vr.stream.getTracks().forEach(t => t.stop()); $('#ho-mic').classList.remove('recording'); $('#ho-mic').textContent = '🎤 تسجيل صوتي';
  if (!vr.chunks.length) return recStatus('لم يُسجَّل صوت.');
  recStatus('⏳ جاري تحويل الصوت لنص...');
  try { vr.wav = await blobToWavB64(new Blob(vr.chunks, { type: vr.mr.mimeType || 'audio/mp4' })); await recTranscribe(); }
  catch (e) { recStatus('⚠️ ' + (e.code ? errMsg(e) : 'تعذّر معالجة الصوت، اكتب الرسالة.')); $('#ho-retry').hidden = !vr.wav; }
}
async function recTranscribe() {
  const d = await api('/api/transcribe', { audio: vr.wav, lang }), ta = $('#ho-text');
  if (!d.text) { recStatus('لم أسمع كلاماً واضحاً. سجّل تاني أو اكتب.'); return; }
  ta.value = (ta.value ? ta.value + '\n' : '') + d.text; $('#ho-retry').hidden = true; recStatus('✅ تم التحويل. راجع النص وصحّحه قبل الإرسال.');
}
$('#ho-retry').addEventListener('click', async () => { $('#ho-retry').hidden = true; recStatus('⏳ إعادة المحاولة...'); try { await recTranscribe(); } catch (e) { recStatus('⚠️ ' + errMsg(e)); $('#ho-retry').hidden = false; } });
function fitJpeg(img) {
  let k = Math.min(1, 900 / Math.max(img.width, img.height));
  for (let t = 0; t < 4; t++) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    for (const q of [.72, .6, .5, .4]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 480000 && d.startsWith('data:image/jpeg')) return d; }
    k *= .75;
  }
  return null;
}
$('#ho-photo').addEventListener('click', () => $('#ho-file').click());
$('#ho-file').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const img = new Image(), url = URL.createObjectURL(f);
  img.onerror = () => { URL.revokeObjectURL(url); toast('تعذّر قراءة الصورة'); };
  img.onload = () => { URL.revokeObjectURL(url); const d = fitJpeg(img); if (!d) return toast('الصورة كبيرة، جرّب صورة تانية'); ho.img = d; $('#ho-prev').src = d; $('#ho-prev-wrap').hidden = false; };
  img.src = url;
});
$('#ho-prev-del').addEventListener('click', () => { ho.img = null; $('#ho-prev-wrap').hidden = true; });
$('#ho-send').addEventListener('click', async () => {
  const text = $('#ho-text').value.trim(); if (!text) return toast('اكتب الرسالة أو سجّلها صوتياً'); if (!hoTo) return;
  const b = $('#ho-send'); b.disabled = true;
  try {
    await api('/api/send', { kind: 'handover', to: hoTo, text, img: ho.img || undefined });
    $('#ho-text').value = ''; ho.img = null; $('#ho-prev-wrap').hidden = true; vr.wav = null; $('#ho-retry').hidden = true; recStatus(''); toast(`تم الإرسال لوردية ${hoTo}`);
  } catch (e) { toast(errMsg(e)); if (e.code === 'bad_target') pollNow(); } finally { b.disabled = false; }
});

// ===== الشات الجماعي =====
$('#chat-send').addEventListener('click', chatSend); $('#chat-text').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) chatSend(); });
async function chatSend() {
  const t = $('#chat-text').value.trim(); if (!t || !srv.me) return; const admin = srv.me.role === 'admin', k = admin ? $('#chat-kind').value : 'chat';
  try { await api('/api/send', { kind: k === 'urgent' ? 'announce' : k, urgent: k === 'urgent', text: t }); $('#chat-text').value = ''; await pollNow(); }
  catch (e) { toast(errMsg(e)); if (e.code === 'locked') pollNow(); }
}
$('#chat-lock-btn').addEventListener('click', async () => { try { const d = await api('/api/admin/lock', { locked: !srv.locked }); srv.locked = d.locked; updateShiftUI(); toast(d.locked ? 'تم قفل الشات' : 'تم فتح الشات'); } catch (e) { toast(errMsg(e)); } });

// ===== غرفة عمليات المدير =====
const adm = { before: 0, items: [] };
async function loadLog(reset) {
  if (reset) { adm.before = 0; adm.items = []; $('#adm-log').replaceChildren(); }
  try {
    const k = $('#adm-kind').value, d = await api('/api/admin/log?before=' + (adm.before || '') + (k ? '&kind=' + k : ''));
    d.items.forEach(m => { adm.items.push(m); $('#adm-log').appendChild(msgCard(m, { note: m.kind === 'handover' ? (m.acks ? `✅ استلم: ${m.ackers}` : '⏳ لم يُستلم بعد') : '' })); });
    if (d.items.length) adm.before = d.items.at(-1).id; $('#adm-more').hidden = d.items.length < 50;
    if (!adm.items.length) $('#adm-log').appendChild(mk('p', 'muted', 'لا توجد رسائل.'));
  } catch (e) { toast(errMsg(e)); }
}
$('#adm-kind').addEventListener('change', () => loadLog(true)); $('#adm-more').addEventListener('click', () => loadLog(false));
$('#adm-csv').addEventListener('click', () => {
  const rows = [['الوقت', 'النوع', 'من', 'وردية المرسل', 'إلى وردية', 'عاجل', 'النص', 'استلمها'], ...adm.items.map(m => [new Date(m.ts).toISOString(), m.kind, m.from_name, m.from_shift, m.to_shift || '', m.urgent, m.text, m.ackers || ''])];
  const csv = '\ufeff' + rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'hayat_shift_log.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
async function loadUsers() {
  try {
    const d = await api('/api/admin/users'), box = $('#usr-list'); box.replaceChildren();
    d.users.forEach(u => {
      const row = mk('div', 'qc-row'), acts = mk('span', 'usr-acts');
      const t = mk('button', 'btn btn-secondary', u.active ? 'تعطيل' : 'تفعيل'); t.type = 'button'; t.onclick = () => usrAct({ action: u.active ? 'disable' : 'enable', id: u.id });
      const p = mk('button', 'btn btn-secondary', '🔑'); p.type = 'button'; p.setAttribute('aria-label', 'كلمة مرور جديدة لـ ' + u.name); p.onclick = () => { const pin = prompt('كلمة المرور الجديدة لـ ' + u.name + ' (6 إلى 12 حرف أو رقم):'); if (pin) usrAct({ action: 'reset', id: u.id, pin }); };
      acts.append(t, p); row.append(mk('span', '', u.name + (u.active ? '' : ' (معطّل)')), acts); box.appendChild(row);
    });
    if (!d.users.length) box.appendChild(mk('p', 'muted', 'لا يوجد فنيين. أضف أول حساب.'));
  } catch (e) { toast(errMsg(e)); }
}
async function usrAct(b) { try { await api('/api/admin/users', b); toast('تم'); loadUsers(); } catch (e) { toast(errMsg(e)); } }
$('#usr-add').addEventListener('click', async () => {
  const name = $('#usr-name').value.trim(), pin = $('#usr-pin').value;
  try { await api('/api/admin/users', { action: 'create', name, pin }); $('#usr-name').value = ''; $('#usr-pin').value = ''; toast('تم إنشاء الحساب'); loadUsers(); } catch (e) { toast(errMsg(e)); }
});

// ===== التشغيل =====
async function init() {
  const hideSplash = () => { const sp = $('#splash'); if (sp) { sp.style.opacity = 0; setTimeout(() => sp.remove(), 500); } };
  try { loadColors(); buildSubstrates(); buildWhatIf(); checkAuth(); applyLang(); }
  catch (e) { console.error('init', e); toast('حدث خطأ في التحميل: ' + e.message); }
  hideSplash();
  try { srvInit(); } catch (e) { console.error('srv', e); }
  try { db = await openDB(); loadPDFs(); } catch { console.warn('IndexedDB unavailable'); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
}
$('#suggest-btn').addEventListener('click', () => {
  if (!current) return; closeSheet(); toggleAI(true);
  sendAI(`اقترح تركيبة تقديرية للون ${current.code} (HEX ${current.hex}, RGB ${current.rgb}) بالأحبار المتاحة. القيمة المرجعية ثابتة ولا تغيّرها.`);
});
window.addEventListener('error', () => { const sp = $('#splash'); if (sp) sp.remove(); });
init();
