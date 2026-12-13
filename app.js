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
  setQty(q); $('#sheet').classList.add('open'); $('#overlay').classList.add('active');
}
function setQty(q) {
  qty = q; $$('.qty-btn').forEach(b => { const on = +b.dataset.qty === q; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  $('#f-body').innerHTML = ''; const frag = document.createDocumentFragment();
  current.formula.forEach(i => {
    const tr = document.createElement('tr');
    [`${i.p}%`, i.c, `${(i.p / 100 * q).toFixed(3)} KG`].forEach((v, n) => { const td = document.createElement('td'); td.textContent = v; if (n === 1) td.style.fontWeight = 700; tr.appendChild(td); });
    frag.appendChild(tr);
  });
  $('#f-body').appendChild(frag);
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
  const url = store.get('hayat_ai_url');
  if (!url) return addMsg('المساعد غير مُفعّل: يحتاج المدير لإدخال رابط السيرفر الوسيط.', 'bot');
  const wait = addMsg('...', 'bot');
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: text, lang, inks: [...new Set(allColors.flatMap(c => c.formula.map(i => i.c)))].slice(0, 60) }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    wait.textContent = (await r.json()).text || 'لا توجد إجابة.';
    if (forced || /(بانتون|pantone)/i.test(text)) addMsg('⚠️ تركيبة تقديرية غير معتمدة. جرّبها في المعمل قبل الإنتاج.', 'bot');
  } catch (e) { wait.textContent = 'تعذّر الاتصال بالمساعد (' + e.message + ')'; }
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

// ===== التشغيل =====
async function init() {
  const hideSplash = () => { const sp = $('#splash'); if (sp) { sp.style.opacity = 0; setTimeout(() => sp.remove(), 500); } };
  try { loadColors(); checkAuth(); applyLang(); }
  catch (e) { console.error('init', e); toast('حدث خطأ في التحميل: ' + e.message); }
  hideSplash();
  try { db = await openDB(); loadPDFs(); } catch { console.warn('IndexedDB unavailable'); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW', e));
}
$('#suggest-btn').addEventListener('click', () => {
  if (!current) return; closeSheet(); toggleAI(true);
  sendAI(`اقترح تركيبة تقديرية للون ${current.code} (HEX ${current.hex}, RGB ${current.rgb}) بالأحبار المتاحة. القيمة المرجعية ثابتة ولا تغيّرها.`);
});
window.addEventListener('error', () => { const sp = $('#splash'); if (sp) sp.remove(); });
init();
