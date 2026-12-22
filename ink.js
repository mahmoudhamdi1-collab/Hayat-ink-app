'use strict';
// ===== المرتجعات وصرف الأحبار (المرحلة 1) =====
// كل الحسابات والقواعد على السيرفر. هنا واجهة الإدخال والعرض فقط.
Object.assign(ERR, { bad_items: 'لا توجد بيانات للإرسال', bad_weight: 'الوزن غير صالح (رقم بحد أقصى 3 خانات عشرية)', bad_field: 'في بيانات ناقصة', bad_machine: 'اختر الماكينة', bad_uuid: 'خطأ في الإرسال، حدّث الصفحة', no_lot: 'المرتجع غير موجود أو ملغي', insufficient: 'الكمية أكبر من الرصيد المتاح', has_dispenses: 'لا يمكن إلغاء مرتجع عليه صرف', bad_reason: 'اكتب سبباً (3 أحرف على الأقل)', already_void: 'السجل ملغي بالفعل', below_dispensed: 'الوزن أقل من الكمية المصروفة', not_found: 'غير موجود' });
const MACHINES = ['N1', 'M1', 'M2', 'V1', 'V2', 'Strip'];
const ink = { rows: [], lot: null, tab: 'ret', sub: 'inv', disUuid: null };
const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
const toG = s => { const t = normDigits(String(s ?? '')).trim().replace(',', '.'); if (!/^\d{1,6}(\.\d{1,3})?$/.test(t)) return null; const g = Math.round(parseFloat(t) * 1000); return g > 0 && g <= 1000000 ? g : null; };
const kg = g => (g / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' كجم';
const inkErr = e => e.code === 'insufficient' && e.data && e.data.available_g != null ? `الرصيد المتاح ${kg(e.data.available_g)} فقط` : errMsg(e);
const when = ts => new Date(ts).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short' });
function fld(label, el) { const w = mk('label', 'fld'); w.append(mk('span', '', label), el); return w; }
function inp(ph, val, on, attrs = {}) { const i = mk('input'); i.type = 'text'; i.placeholder = ph; i.value = val || ''; Object.entries(attrs).forEach(([k, v]) => i.setAttribute(k, v)); i.addEventListener('input', () => on(i.value)); return i; }
function machineSel(val, on) { const s = mk('select'); s.append(new Option('اختر الماكينة', '')); MACHINES.forEach(m => s.append(new Option(m, m))); s.value = val || ''; s.addEventListener('change', () => on(s.value)); return s; }
function dictate(ta, btn) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return toast('استخدم ميكروفون لوحة المفاتيح للإملاء');
  const r = new SR(); r.lang = { ar: 'ar-EG', en: 'en-US', tr: 'tr-TR' }[lang]; r.interimResults = false; btn.classList.add('recording');
  r.onresult = e => { ta.value = (ta.value ? ta.value + ' ' : '') + e.results[0][0].transcript; ta.dispatchEvent(new Event('input')); };
  r.onend = r.onerror = () => btn.classList.remove('recording'); try { r.start(); } catch { btn.classList.remove('recording'); }
}
function notesBox(val, on) {
  const ta = mk('textarea'); ta.rows = 2; ta.maxLength = 1000; ta.value = val || ''; ta.placeholder = 'ملاحظات (اكتب أو استخدم المايك)'; ta.addEventListener('input', () => on(ta.value));
  const mic = mk('button', 'btn btn-secondary', '🎤'); mic.type = 'button'; mic.setAttribute('aria-label', 'إملاء صوتي'); mic.onclick = () => dictate(ta, mic);
  const w = mk('div', 'notes-box'); w.append(ta, mic); return w;
}

// ---------- مسودة (نص فقط، للحماية من إغلاق التطبيق بالغلط) ----------
const draftKey = () => 'hayat_ink_draft_' + (srv.me ? srv.me.id : 'x');
const saveDraft = () => store.set(draftKey(), JSON.stringify(ink.rows.map(({ id, uuid, design, batch, pantone, weight, machine, notes, state }) => ({ id, uuid, design, batch, pantone, weight, machine, notes, state }))));
function loadDraft() {
  if (ink.rows.length) return;
  try { const d = JSON.parse(store.get(draftKey(), '[]')); ink.rows = d.filter(r => r && r.uuid).map(r => ({ ...newRow(), ...r, img: null, err: '' })); } catch {}
  if (!ink.rows.length) ink.rows = [newRow()]; renderRows();
}
const newRow = () => ({ id: newId(), uuid: newId(), design: '', batch: '', pantone: '', weight: '', machine: '', notes: '', img: null, state: 'edit', err: '' });
function rowErr(r) {
  if (!r.design.trim() || !r.batch.trim() || !r.pantone.trim()) return 'اكمل رقم التصميم والباتش والبانتون';
  if (!toG(r.weight)) return 'اكتب الوزن بالكيلو (مثال 15 أو 7.5)'; if (!MACHINES.includes(r.machine)) return 'اختر الماكينة'; return '';
}
function renderRows() {
  const box = $('#ink-rows'); box.replaceChildren(); ink.rows.forEach((r, i) => box.appendChild(r.state === 'done' ? rowDone(r, i) : rowEdit(r, i)));
  const tot = ink.rows.reduce((s, r) => s + (toG(r.weight) || 0), 0); $('#ink-count').textContent = `${ink.rows.length} مرتجع · الإجمالي ${kg(tot)}`;
}
function rowEdit(r, i) {
  const c = mk('div', 'ink-row'); c.append(mk('h4', '', `مرتجع ${i + 1}`));
  const ch = fn => v => { fn(v); r.err = ''; saveDraft(); };
  c.append(fld('رقم التصميم (Design)', inp('15161', r.design, ch(v => { r.design = v; }), { inputmode: 'numeric', maxlength: 40 })),
    fld('رقم الباتش (Batch)', inp('10003887654', r.batch, ch(v => { r.batch = v; }), { inputmode: 'numeric', maxlength: 40 })),
    fld('البانتون (Pantone)', inp('P.2767', r.pantone, ch(v => { r.pantone = v; }), { list: 'pan-list', maxlength: 40, autocomplete: 'off' })),
    fld('الوزن (KG)', inp('15', r.weight, ch(v => { r.weight = v; }), { inputmode: 'decimal', maxlength: 10 })),
    fld('الماكينة', machineSel(r.machine, ch(v => { r.machine = v; }))));
  // صورة عينة اللون
  const fi = mk('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.setAttribute('capture', 'environment'); fi.hidden = true;
  const pb = mk('button', 'btn btn-secondary', r.img ? '📷 غيّر الصورة' : '📷 صوّر عينة اللون (White Poly)'); pb.type = 'button'; pb.onclick = () => fi.click();
  const pv = mk('img', 'ink-prev'); pv.alt = 'معاينة عينة اللون'; pv.hidden = !r.img; if (r.img) pv.src = r.img;
  fi.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const im = new Image(), u = URL.createObjectURL(f);
    im.onerror = () => { URL.revokeObjectURL(u); toast('تعذّر قراءة الصورة'); };
    im.onload = () => { URL.revokeObjectURL(u); const d = fitJpeg(im); if (!d) return toast('الصورة كبيرة، جرّب تاني'); r.img = d; pv.src = d; pv.hidden = false; pb.textContent = '📷 غيّر الصورة'; }; im.src = u; });
  c.append(pb, fi, pv, fld('ملاحظات', notesBox(r.notes, ch(v => { r.notes = v; }))));
  const er = mk('p', 'warn', r.err); er.hidden = !r.err; c.append(er);
  const row = mk('div', 'row');
  const ok = mk('button', 'btn btn-primary', '✓ تم'); ok.type = 'button'; ok.onclick = () => { const m = rowErr(r); if (m) { r.err = m; er.textContent = m; er.hidden = false; return; } r.state = 'done'; r.err = ''; saveDraft(); renderRows(); };
  row.append(ok);
  if (ink.rows.length > 1) { const del = mk('button', 'btn btn-secondary', '🗑️ حذف الصف'); del.type = 'button'; del.onclick = () => { ink.rows = ink.rows.filter(x => x !== r); saveDraft(); renderRows(); }; row.append(del); }
  c.append(row); return c;
}
function rowDone(r, i) {
  const c = mk('div', 'ink-row done'); c.append(mk('h4', '', `✓ مرتجع ${i + 1}: ${r.pantone} · ${kg(toG(r.weight))}`), mk('p', 'muted', `تصميم ${r.design} · باتش ${r.batch} · ماكينة ${r.machine}`));
  if (r.notes) c.append(mk('p', '', r.notes)); if (r.img) { const im = mk('img', 'ink-prev'); im.src = r.img; im.alt = 'عينة اللون'; c.append(im); }
  const e = mk('button', 'btn btn-secondary', '✏️ تعديل'); e.type = 'button'; e.onclick = () => { r.state = 'edit'; saveDraft(); renderRows(); }; c.append(e); return c;
}
$('#ink-add').addEventListener('click', () => { ink.rows.push(newRow()); saveDraft(); renderRows(); });
$('#ink-send').addEventListener('click', async () => {
  if (!srv.token) return openSrvLogin('سجّل دخولك لإرسال المرتجعات.');
  const rows = ink.rows; if (!rows.length) return toast('لا توجد مرتجعات');
  const pend = rows.findIndex(r => r.state !== 'done'); if (pend >= 0) { rows[pend].err = 'اضغط ✓ تم لاعتماد هذا الصف'; renderRows(); return toast('اعتمد كل الصفوف بزر ✓ تم'); }
  const total = rows.reduce((s, r) => s + toG(r.weight), 0);
  if (!confirm(`إرسال ${rows.length} مرتجع بإجمالي ${kg(total)}؟\nلا يمكن حذفها بعد الإرسال.`)) return;
  const b = $('#ink-send'); b.disabled = true;
  try {
    const d = await api('/api/ink/returns', { items: rows.map(r => ({ uuid: r.uuid, design: r.design.trim(), batch: r.batch.trim(), pantone: r.pantone.trim(), weight: normDigits(r.weight).trim().replace(',', '.'), machine: r.machine, notes: r.notes.trim(), img: r.img || undefined })) });
    const sus = d.results.filter(x => x.warnings.length).length; ink.rows = [newRow()]; saveDraft(); renderRows();
    toast(`تم إرسال ${d.results.length} مرتجع` + (sus ? ` (تنبيه: ${sus} ممكن يكون مكرر)` : ''));
  } catch (e) {
    const i = e.data && e.data.index; if (i != null && rows[i]) { rows[i].err = ERR[e.code] || 'بيانات غير صالحة'; rows[i].state = 'edit'; renderRows(); } toast(inkErr(e));
  } finally { b.disabled = false; }
});

// ---------- صرف مرتجع ----------
async function loadLots() {
  const q = $('#dis-q').value.trim(), box = $('#dis-lots'); box.replaceChildren();
  try {
    const d = await api('/api/ink/lots' + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (!d.items.length) box.append(mk('p', 'muted', 'لا توجد مرتجعات متاحة للصرف.'));
    d.items.forEach(l => { const b = mk('button', 'lot' + (ink.lot && ink.lot.id === l.id ? ' sel' : '')); b.type = 'button';
      b.append(mk('b', '', `${l.pantone} · ${kg(l.remaining_g)} متاح`), mk('span', 'muted', `تصميم ${l.design} · باتش ${l.batch} · ${l.machine} · ${l.user_name} · ${when(l.ts)}`)); b.onclick = () => selectLot(l); box.append(b); });
  } catch (e) { if (e.status !== 401) toast(errMsg(e)); }
}
function disLeft() {
  const l = ink.lot; if (!l) return; const g = toG($('#dis-w').value), el = $('#dis-left'); ink.disUuid = null;
  if (!g) { el.textContent = ''; return; } el.className = g > l.remaining_g ? 'warn' : 'muted';
  el.textContent = g > l.remaining_g ? `⚠️ أكبر من الرصيد (${kg(l.remaining_g)})` : `المتبقي بعد الصرف: ${kg(l.remaining_g - g)}`;
}
function selectLot(l) {
  ink.lot = l; ink.disUuid = null; $('#dis-form').hidden = false;
  $('#dis-orig').textContent = `الأصلي: تصميم ${l.design} · باتش ${l.batch} · ${l.pantone}`; $('#dis-avail').textContent = `الكمية المتاحة: ${kg(l.remaining_g)}`;
  $('#dis-w').value = ''; $('#dis-np').value = l.pantone; $('#dis-nd').value = ''; $('#dis-nb').value = ''; $('#dis-machine').value = ''; $('#dis-notes').value = ''; disLeft();
  $$('#dis-lots .lot').forEach(x => x.classList.remove('sel')); $('#dis-form').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
$('#dis-search').addEventListener('click', loadLots);
$('#dis-all').addEventListener('click', () => { if (ink.lot) { $('#dis-w').value = String(ink.lot.remaining_g / 1000); disLeft(); } });
$('#dis-half').addEventListener('click', () => { if (ink.lot) { $('#dis-w').value = String(Math.floor(ink.lot.remaining_g / 2) / 1000); disLeft(); } });
['#dis-w'].forEach(s => $(s).addEventListener('input', disLeft)); ['#dis-nd', '#dis-nb', '#dis-np', '#dis-machine', '#dis-notes'].forEach(s => $(s).addEventListener('input', () => { ink.disUuid = null; }));
$('#dis-mic').addEventListener('click', () => dictate($('#dis-notes'), $('#dis-mic')));
$('#dis-go').addEventListener('click', async () => {
  const l = ink.lot; if (!l) return; const g = toG($('#dis-w').value), nd = $('#dis-nd').value.trim(), nb = $('#dis-nb').value.trim(), np = $('#dis-np').value.trim(), mc = $('#dis-machine').value;
  if (!g) return toast('اكتب الكمية المصروفة'); if (g > l.remaining_g) return toast(`الكمية أكبر من الرصيد (${kg(l.remaining_g)})`);
  if (!nd || !nb || !np) return toast('اكمل التصميم والباتش والبانتون الجديد'); if (!mc) return toast('اختر الماكينة');
  if (!confirm(`صرف ${kg(g)} من ${l.pantone} إلى ${np} على ${mc}؟`)) return;
  if (!ink.disUuid) ink.disUuid = newId(); const b = $('#dis-go'); b.disabled = true;
  try {
    const d = await api('/api/ink/dispenses', { uuid: ink.disUuid, return_id: l.id, weight: normDigits($('#dis-w').value).trim().replace(',', '.'), new_design: nd, new_batch: nb, new_pantone: np, machine: mc, notes: $('#dis-notes').value.trim() });
    ink.disUuid = null; ink.lot = null; $('#dis-form').hidden = true; toast(d.duplicate ? 'العملية مسجلة من قبل' : `تم الصرف. المتبقي من المصدر ${kg(d.remaining_g)}`); loadLots();
  } catch (e) { toast(inkErr(e)); if (e.code === 'insufficient' && e.data) { l.remaining_g = e.data.available_g; selectLot(l); } } finally { b.disabled = false; }
});

// ---------- سجلاتي ----------
async function loadMine() {
  const box = $('#ink-mine-out'); box.replaceChildren();
  try {
    const d = await api('/api/ink/mine'); box.append(mk('h3', 'qc-h', 'مرتجعاتي (آخر 14 يوم)'));
    if (!d.returns.length) box.append(mk('p', 'muted', 'لا توجد.'));
    d.returns.forEach(r => box.append(recCard(`${r.pantone} · ${kg(r.weight_g)}${r.status === 'void' ? ' (ملغي)' : ''}`, `تصميم ${r.design} · باتش ${r.batch} · ${r.machine} · وردية ${r.shift} · ${when(r.ts)}`, r.status === 'void' ? '' : `المتبقي: ${kg(r.remaining_g)}`)));
    box.append(mk('h3', 'qc-h', 'عمليات الصرف'));
    if (!d.dispenses.length) box.append(mk('p', 'muted', 'لا توجد.'));
    d.dispenses.forEach(x => box.append(recCard(`${x.o_pantone} ← ${x.new_pantone} · ${kg(x.weight_g)}${x.status === 'void' ? ' (ملغي)' : ''}`, `تصميم جديد ${x.new_design} · باتش ${x.new_batch} · ${x.machine} · وردية ${x.shift} · ${when(x.ts)}`, x.converted ? '♻️ إعادة استخدام بلون آخر' : 'نفس اللون')));
  } catch (e) { if (e.status !== 401) toast(errMsg(e)); }
}
function recCard(t, sub, note) { const c = mk('div', 'msg'); c.append(mk('b', '', t), mk('p', 'muted', sub)); if (note) c.append(mk('span', 'muted', note)); return c; }

// ---------- الإدارة ----------
const tbl = (heads, rows) => { const w = mk('div', 'table-wrap'), t = mk('table', 'ftable'), h = mk('tr'); heads.forEach(x => h.append(mk('th', '', x))); t.append(mk('thead')); t.firstChild.append(h); const tb = mk('tbody'); rows.forEach(r => { const tr = mk('tr'); r.forEach(c => { const td = mk('td'); if (c instanceof Node) td.append(c); else td.textContent = c ?? ''; tr.append(td); }); tb.append(tr); }); t.append(tb); w.append(t); return w; };
const btn = (t, fn, cls = 'btn btn-secondary') => { const b = mk('button', cls, t); b.type = 'button'; b.onclick = fn; return b; };
async function showPhoto(id) { try { const d = await api('/api/ink/photo?id=' + id); $('#ink-photo-img').src = d.img; $('#ink-photo').hidden = false; } catch (e) { toast(errMsg(e)); } }
$('#ink-photo-close').addEventListener('click', () => { $('#ink-photo').hidden = true; });
async function voidRec(kind, id) { const reason = prompt('سبب الإلغاء (إجباري):'); if (!reason) return; try { await api('/api/ink/admin/void', { kind, id, reason }); toast('تم الإلغاء وتسجيله'); loadAdm(); } catch (e) { toast(errMsg(e)); } }
function admQuery() {
  const p = new URLSearchParams(); [['q', '#af-q'], ['shift', '#af-shift'], ['machine', '#af-machine'], ['user', '#af-user'], ['from', '#af-from'], ['to', '#af-to']].forEach(([k, s]) => { const v = $(s).value.trim(); if (v) p.set(k, v); }); return p.toString();
}
async function loadAdm() {
  const out = $('#ink-adm-out'); out.replaceChildren(); $('#adm-filters').hidden = !['ret', 'dis'].includes(ink.sub); $('#af-group-wrap').hidden = ink.sub !== 'inv'; $('#act-filters').hidden = ink.sub !== 'act';
  $$('.ink-sub').forEach(b => b.setAttribute('aria-selected', b.dataset.sub === ink.sub));
  try {
    if (ink.sub === 'inv') {
      const [s, v] = await Promise.all([api('/api/ink/admin/summary'), api('/api/ink/admin/inventory?group=' + $('#af-group').value)]);
      const cards = mk('div', 'cards'); [['إجمالي المرتجع', s.returned_g], ['إجمالي الصرف', s.dispensed_g], ['الرصيد الحالي', s.remaining_g], ['محوّل لألوان أخرى (إعادة استخدام)', s.converted_g]].forEach(([l, g]) => { const c = mk('div', 'card'); c.append(mk('span', 'muted', l), mk('b', '', kg(g))); cards.append(c); }); out.append(cards, mk('p', 'muted', `نسبة الاستفادة من المرتجعات: ${s.utilization_pct}%`));
      out.append(mk('h3', 'qc-h', 'الرصيد'), tbl(['العنصر', 'مرتجع', 'مصروف', 'تسويات', 'الرصيد'], v.items.map(x => [x.label, kg(x.returned_g), kg(x.dispensed_g), x.adjusted_g ? sgn(x.adjusted_g) : '-', kg(x.remaining_g)])));
      out.append(mk('h3', 'qc-h', 'التحويلات بين الألوان'), s.conversions.length ? tbl(['من', 'إلى', 'الكمية'], s.conversions.map(c => [c.from_p, c.to_p, kg(c.g)])) : mk('p', 'muted', 'لا توجد تحويلات.'));
    } else if (ink.sub === 'ret') {
      const d = await api('/api/ink/admin/returns?' + admQuery());
      out.append(tbl(['الوقت', 'الموظف', 'وردية', 'تصميم', 'باتش', 'بانتون', 'ماكينة', 'وزن', 'متبقي', ''], d.items.map(r => [when(r.ts), r.user_name, r.shift, r.design, r.batch, r.pantone, r.machine, kg(r.weight_g), r.status === 'void' ? 'ملغي' : kg(r.remaining_g), (() => { const a = mk('span', 'usr-acts'); if (r.has_photo) a.append(btn('🖼️', () => showPhoto(r.id))); if (r.status === 'active') { a.append(btn('✏️', () => openEdit(r))); a.append(btn('إلغاء', () => voidRec('return', r.id))); } return a; })()])));
      if (!d.items.length) out.append(mk('p', 'muted', 'لا توجد نتائج.'));
    } else if (ink.sub === 'dis') {
      const d = await api('/api/ink/admin/dispenses?' + admQuery());
      out.append(tbl(['الوقت', 'الموظف', 'وردية', 'من', 'إلى', 'تصميم جديد', 'باتش جديد', 'ماكينة', 'كمية', ''], d.items.map(x => [when(x.ts), x.user_name, x.shift, `${x.o_pantone} (${x.o_design}/${x.o_batch})`, x.status === 'void' ? 'ملغي' : x.new_pantone, x.new_design, x.new_batch, x.machine, kg(x.weight_g), x.status === 'active' ? btn('إلغاء', () => voidRec('dispense', x.id)) : ''])));
      if (!d.items.length) out.append(mk('p', 'muted', 'لا توجد نتائج.'));
    } else if (ink.sub === 'rep') { await renderReports(out);
    } else if (ink.sub === 'ana') { await renderAnalytics(out);
    } else if (ink.sub === 'cnt') { await renderCount(out);
    } else if (ink.sub === 'act') { await renderActivity(out);
    } else {
      const d = await api('/api/ink/admin/audit'); out.append(tbl(['الوقت', 'المستخدم', 'العملية', 'السجل', 'السبب'], d.items.map(a => [when(a.ts), a.user_name, a.action, `${a.entity} #${a.entity_id}`, a.reason || ''])));
    }
  } catch (e) { if (e.status !== 401) toast(errMsg(e)); }
}
$$('.ink-sub').forEach(b => b.addEventListener('click', () => { ink.sub = b.dataset.sub; loadAdm(); }));
$('#af-go').addEventListener('click', loadAdm); $('#af-group').addEventListener('change', loadAdm);


// ---------- المرحلة 2: الجرد الفعلي ----------
Object.assign(ERR, { stale_count: 'الرصيد اتغيّر بعد الجرد، اعمل جرد جديد لهذا البند', already_adjusted: 'تمت التسوية من قبل', unlisted: 'عنصر غير مسجل: سجّله كمرتجع بدل التسوية', nothing_to_adjust: 'البند مطابق، لا يحتاج تسوية', below_zero: 'التسوية تجعل الرصيد سالباً' });
const cnt = { vals: new Map(), extras: [], uuid: null };
const toG0 = s => { const t = normDigits(String(s ?? '')).trim().replace(',', '.'); if (!/^\d{1,6}(\.\d{1,3})?$/.test(t)) return null; const g = Math.round(parseFloat(t) * 1000); return g <= 1000000 ? g : null; };
const sgn = g => (g > 0 ? '+' : g < 0 ? '-' : '') + kg(Math.abs(g));
const resTxt = (res, d) => res === 'matched' ? '✅ مطابق' : res === 'shortage' ? `⬇️ عجز ${kg(-d)}` : `⬆️ زيادة ${kg(d)}`;
const resCls = res => res === 'matched' ? 'ok' : res === 'shortage' ? 'bad' : 'mid';
async function renderCount(out) {
  out.append(btn('➕ جرد جديد', startCount, 'btn btn-primary ho-send')); const panel = mk('div'); panel.id = 'cnt-panel'; out.append(panel, mk('h3', 'qc-h', 'سجل الجرد'));
  const d = await api('/api/ink/admin/counts'); if (!d.items.length) out.append(mk('p', 'muted', 'لا يوجد جرد سابق.'));
  d.items.forEach(c => { const card = mk('div', 'msg'); card.append(mk('b', '', `${c.count_date} · ${c.user_name}`), mk('p', 'muted', `${c.lines} بند · مطابق ${c.matched} · عجز ${kg(c.shortage_g)} · زيادة ${kg(c.surplus_g)}` + (c.note ? ' · ' + c.note : '')), btn('عرض التفاصيل', () => showCount(c.id))); out.append(card); });
}
async function startCount() {
  const p = $('#cnt-panel'); p.replaceChildren(); cnt.vals = new Map(); cnt.extras = []; cnt.uuid = newId();
  let sheet; try { sheet = (await api('/api/ink/admin/count-sheet')).items; } catch (e) { return toast(errMsg(e)); }
  p.append(mk('h3', 'qc-h', 'جرد جديد'), mk('p', 'muted', 'اكتب الكمية الموجودة فعلاً بالكيلو. اترك الخانة فاضية للبنود اللي ما اتجردتش. رصيد النظام بيتثبّت لحظة اعتماد الجرد.'));
  const q = inp('ابحث في البنود', '', () => {}); q.setAttribute('aria-label', 'بحث في البنود'); p.append(q);
  const list = mk('div', 'lots'); p.append(list); if (!sheet.length) list.append(mk('p', 'muted', 'لا توجد بنود برصيد في النظام.'));
  const rows = sheet.map(l => {
    const r = mk('div', 'cnt-row'), diff = mk('span', 'muted');
    const i = inp('الفعلي (كجم)', '', v => {
      cnt.vals.set(l.id, v); const g = toG0(v);
      if (v.trim() === '') { diff.textContent = ''; diff.className = 'muted'; } else if (g == null) { diff.textContent = '⚠️ رقم غير صالح'; diff.className = 'warn'; } else { const df = g - l.remaining_g, res = df === 0 ? 'matched' : df < 0 ? 'shortage' : 'surplus'; diff.textContent = resTxt(res, df); diff.className = resCls(res); }
    }, { inputmode: 'decimal', maxlength: 10 }); i.setAttribute('aria-label', 'الكمية الفعلية ' + l.pantone);
    r.append(mk('b', '', `${l.pantone} · النظام: ${kg(l.remaining_g)}`), mk('span', 'muted', `تصميم ${l.design} · باتش ${l.batch} · ${l.machine}`), i, diff); r.dataset.t = `${l.pantone} ${l.design} ${l.batch}`.toLowerCase(); list.append(r); return r;
  });
  q.addEventListener('input', () => rows.forEach(r => { r.hidden = !!q.value.trim() && !r.dataset.t.includes(q.value.trim().toLowerCase()); }));
  const ex = mk('div'); p.append(mk('h4', '', 'عناصر موجودة وغير مسجلة'), ex);
  p.append(btn('+ عنصر غير مسجل', () => {
    const o = { pantone: '', design: '', batch: '', weight: '' }; cnt.extras.push(o); const r = mk('div', 'cnt-row');
    r.append(inp('البانتون', '', v => { o.pantone = v; }, { maxlength: 40, list: 'pan-list' }), inp('التصميم', '', v => { o.design = v; }, { maxlength: 40 }), inp('الباتش', '', v => { o.batch = v; }, { maxlength: 40 }), inp('الوزن (كجم)', '', v => { o.weight = v; }, { inputmode: 'decimal', maxlength: 10 }), btn('حذف', () => { cnt.extras = cnt.extras.filter(x => x !== o); r.remove(); })); ex.append(r);
  }));
  const note = mk('textarea'); note.rows = 2; note.maxLength = 500; note.placeholder = 'ملاحظات الجرد'; note.setAttribute('aria-label', 'ملاحظات الجرد'); p.append(note, btn('✅ اعتماد الجرد', () => submitCount(note.value), 'btn btn-primary ho-send'));
}
async function submitCount(note) {
  const lines = []; let bad = false;
  cnt.vals.forEach((v, id) => { if (String(v).trim() === '') return; if (toG0(v) == null) bad = true; else lines.push({ return_id: id, weight: normDigits(v).trim().replace(',', '.') }); });
  if (bad) return toast('في أرقام غير صالحة');
  const extras = cnt.extras.filter(x => x.pantone || x.design || x.batch || x.weight).map(x => ({ pantone: x.pantone.trim(), design: x.design.trim(), batch: x.batch.trim(), weight: normDigits(x.weight).trim().replace(',', '.') }));
  if (!lines.length && !extras.length) return toast('اكتب الكمية الفعلية لبند واحد على الأقل');
  if (!confirm(`اعتماد الجرد: ${lines.length} بند + ${extras.length} غير مسجل؟\nمش هيتعدّل الرصيد إلا لما تضغط "تسوية" على كل بند.`)) return;
  try { const d = await api('/api/ink/admin/counts', { uuid: cnt.uuid, note: note.trim(), lines, extras }); cnt.uuid = null; toast(d.duplicate ? 'الجرد مسجل من قبل' : 'تم اعتماد الجرد'); await loadAdm(); showCount(d.id); }
  catch (e) { const i = e.data && e.data.index; toast(i != null ? `${inkErr(e)} (البند ${i + 1})` : inkErr(e)); }
}
async function showCount(id) {
  let p = $('#cnt-panel'); if (!p) return; p.replaceChildren();
  try {
    const d = await api('/api/ink/admin/count?id=' + id), t = d.totals;
    p.append(mk('h3', 'qc-h', `جرد ${d.count.count_date} · ${d.count.user_name}`)); if (d.count.note) p.append(mk('p', 'muted', d.count.note));
    const cards = mk('div', 'cards'); [['رصيد النظام', kg(t.system_g)], ['الفعلي', kg(t.actual_g)], ['الفرق (فعلي − نظام)', sgn(t.diff_g)], ['مطابق / عجز / زيادة', `${t.matched} / ${t.shortage_n} / ${t.surplus_n}`]].forEach(([l, v]) => { const c = mk('div', 'card'); c.append(mk('span', 'muted', l), mk('b', '', v)); cards.append(c); }); p.append(cards);
    p.append(tbl(['البند', 'تصميم / باتش', 'النظام', 'الفعلي', 'النتيجة', ''], d.lines.map(l => [l.pantone, `${l.design} / ${l.batch}`, kg(l.system_g), kg(l.actual_g), (() => { const s = mk('span', resCls(l.result), resTxt(l.result, l.diff_g)); return s; })(),
      !l.return_id ? 'سجّله كمرتجع' : l.adjusted ? '✅ تمت التسوية' : l.diff_g ? btn('تسوية', () => adjustLine(l.id, id)) : ''])));
    p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (e) { toast(errMsg(e)); }
}
async function adjustLine(lid, cid) {
  const reason = prompt('سبب التسوية (إجباري). هتتعدّل الرصيد ليطابق الكمية الفعلية:'); if (!reason) return;
  try { const d = await api('/api/ink/admin/adjust', { line_id: lid, reason }); toast(`تمت التسوية. الرصيد الآن ${kg(d.remaining_g)}`); showCount(cid); } catch (e) { toast(inkErr(e)); }
}
// ---------- المرحلة 2: نشاط الموظفين ----------
async function renderActivity(out) {
  const q = new URLSearchParams(); if ($('#act-from').value) q.set('from', $('#act-from').value); if ($('#act-to').value) q.set('to', $('#act-to').value);
  const d = await api('/api/ink/admin/activity?' + q), t = d.totals;
  out.append(mk('p', 'muted', `الفترة: ${d.from} إلى ${d.to}`));
  const cards = mk('div', 'cards'); [['عمليات الإرجاع', `${t.return_ops} · ${kg(t.return_g)}`], ['عمليات الصرف', `${t.disp_ops} · ${kg(t.disp_g)}`], ['محوّل لألوان أخرى', kg(t.conv_g)], ['إجمالي العمليات', String(t.return_ops + t.disp_ops)]].forEach(([l, v]) => { const c = mk('div', 'card'); c.append(mk('span', 'muted', l), mk('b', '', v)); cards.append(c); }); out.append(cards);
  const T = (title, rows) => [mk('h3', 'qc-h', title), rows.length ? tbl(['', 'عمليات إرجاع', 'كجم مرتجع', 'عمليات صرف', 'كجم مصروف', 'محوّل', 'الإجمالي'], rows.map(r => [r.k, r.return_ops, kg(r.return_g), r.disp_ops, kg(r.disp_g), kg(r.conv_g), r.ops])) : mk('p', 'muted', 'لا توجد حركات في الفترة.')];
  out.append(...T('حسب الموظف', d.by_user), ...T('حسب الوردية', d.by_shift.map(r => ({ ...r, k: 'وردية ' + r.k }))), ...T('حسب الماكينة', d.by_machine));
}
// ---------- المرحلة 2: تعديل مرتجع (المدير، موثّق) ----------
let editId = null;
function openEdit(r) {
  editId = r.id; $('#ed-design').value = r.design; $('#ed-batch').value = r.batch; $('#ed-pantone').value = r.pantone; $('#ed-weight').value = String(r.weight_g / 1000); $('#ed-machine').value = r.machine; $('#ed-notes').value = r.notes || ''; $('#ed-reason').value = ''; $('#ink-edit').hidden = false;
}
$('#ed-cancel').addEventListener('click', () => { $('#ink-edit').hidden = true; });
$('#ed-save').addEventListener('click', async () => {
  const reason = $('#ed-reason').value.trim(); if (reason.length < 3) return toast('اكتب سبب التعديل (إجباري)');
  try { await api('/api/ink/admin/edit', { id: editId, reason, fields: { design: $('#ed-design').value, batch: $('#ed-batch').value, pantone: $('#ed-pantone').value, weight: normDigits($('#ed-weight').value).trim().replace(',', '.'), machine: $('#ed-machine').value, notes: $('#ed-notes').value } }); $('#ink-edit').hidden = true; toast('تم التعديل وتسجيله'); loadAdm(); }
  catch (e) { toast(inkErr(e)); }
});
$('#act-go').addEventListener('click', loadAdm);

// ---------- الصفحة ----------
function inkBar() {
  const pg = $('#page-ink'); if (!pg || !pg.classList.contains('active') || !srv.token) return;
  const t = new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'full', timeStyle: 'short' });
  $('#ink-bar').textContent = `${srv.me.name} · الوردية ${srv.shift || '...'} · ${t}`;
}
function fillPanList() {
  const dl = $('#pan-list'); if (dl.childElementCount) return; const seen = new Set();
  [...baseColors.map(c => c.code), ...PANTONE_REF.map(r => r[0].replace(/^Pantone\s+/i, ''))].forEach(v => { if (!seen.has(v)) { seen.add(v); dl.append(new Option(v, v)); } });
}
function inkTab(t) {
  ink.tab = t; $$('.ink-tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t)); $$('.ink-pane').forEach(p => { p.hidden = p.id !== 'ink-' + t; });
  if (t === 'dis') loadLots(); if (t === 'mine') loadMine(); if (t === 'adm') loadAdm();
}
$$('.ink-tab').forEach(b => b.addEventListener('click', () => inkTab(b.dataset.tab)));
$('#ink-login-btn').addEventListener('click', () => openSrvLogin());
function inkEnter() {
  const on = !!srv.token; $('#ink-guest').hidden = on; $('#ink-app').hidden = !on; if (!on) return;
  $$('.ink-adm').forEach(el => { el.hidden = srv.me.role !== 'admin'; }); fillPanList(); loadDraft(); if (!srv.shift) pollNow(); inkBar(); inkTab(ink.tab);
}
setInterval(inkBar, 30000);
