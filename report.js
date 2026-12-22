'use strict';
// ===== المرحلة 3: التقارير (Excel/PDF) + التحليلات + تقرير الذكاء الاصطناعي + اقتراح إعادة الاستخدام =====
const T = (ar, en) => lang === 'en' ? en : ar;
// ==PURE4-START==
const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const U8 = s => new TextEncoder().encode(s);
function zipStore(files) {
  const le16 = n => [n & 255, (n >> 8) & 255], le32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255], parts = [], cen = []; let off = 0;
  for (const f of files) {
    const nm = U8(f.name), crc = crc32(f.data), sz = f.data.length;
    const lh = new Uint8Array([0x50, 0x4b, 3, 4, ...le16(20), ...le16(0x0800), ...le16(0), ...le16(0), ...le16(0x21), ...le32(crc), ...le32(sz), ...le32(sz), ...le16(nm.length), ...le16(0), ...nm]);
    cen.push(new Uint8Array([0x50, 0x4b, 1, 2, ...le16(20), ...le16(20), ...le16(0x0800), ...le16(0), ...le16(0), ...le16(0x21), ...le32(crc), ...le32(sz), ...le32(sz), ...le16(nm.length), ...le16(0), ...le16(0), ...le16(0), ...le16(0), ...le32(0), ...le32(off), ...nm]));
    parts.push(lh, f.data); off += lh.length + sz;
  }
  const cdSize = cen.reduce((s, c) => s + c.length, 0), end = new Uint8Array([0x50, 0x4b, 5, 6, ...le16(0), ...le16(0), ...le16(files.length), ...le16(files.length), ...le32(cdSize), ...le32(off), ...le16(0)]);
  const all = [...parts, ...cen, end], out = new Uint8Array(all.reduce((s, c) => s + c.length, 0)); let p = 0; for (const c of all) { out.set(c, p); p += c.length; } return out;
}
const xmlEsc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
// الخلية: رقم | نص | {v, s} حيث s: 1 عنوان، 2 كيلو (0.000)
function sheetXml(rows, o) {
  let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"' + (o.rtl ? ' rightToLeft="1"' : '') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
  if (o.widths) x += '<cols>' + o.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
  x += '<sheetData>';
  rows.forEach((row, r) => {
    x += `<row r="${r + 1}">`;
    row.forEach((c, i) => {
      if (c === null || c === undefined || c === '') return; const cell = typeof c === 'object' ? c : { v: c }, s = cell.s ?? (r === 0 ? 1 : 0), ref = colName(i) + (r + 1), sa = s ? ` s="${s}"` : '';
      x += typeof cell.v === 'number' && Number.isFinite(cell.v) ? `<c r="${ref}"${sa}><v>${cell.v}</v></c>` : `<c r="${ref}"${sa} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(cell.v)}</t></is></c>`;
    });
    x += '</row>';
  });
  return x + '</sheetData></worksheet>';
}
function xlsxBuild(sheets, rtl) {
  const names = []; const uniq = n => { let b = String(n).replace(/[\[\]:*?\/\\]/g, ' ').trim().slice(0, 28) || 'Sheet', k = b, i = 2; while (names.includes(k)) k = b + ' ' + i++; names.push(k); return k; };
  sheets = sheets.map(s => ({ ...s, name: uniq(s.name) }));
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files = [
    { name: '[Content_Types].xml', data: U8(H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>') },
    { name: '_rels/.rels', data: U8(H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { name: 'xl/workbook.xml', data: U8(H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>') },
    { name: 'xl/_rels/workbook.xml.rels', data: U8(H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
    { name: 'xl/styles.xml', data: U8(H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EEF0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>') },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: U8(sheetXml(s.rows, { rtl, widths: s.widths })) }))];
  return zipStore(files);
}
const addDays = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function periodRange(type, v, v2) {
  if (type === 'daily') return [v, v]; if (type === 'weekly') return [addDays(v, -6), v];
  if (type === 'monthly') { const [y, m] = v.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return [`${v}-01`, `${v}-${String(last).padStart(2, '0')}`]; }
  return [v, v2];
}
// ==PURE4-END==

const todayCairo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const stampOf = ts => new Date(ts).toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).slice(0, 16);
const kgN = g => ({ v: Math.round(g) / 1000, s: 2 });
function download(name, bytes, mime) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: mime })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function printNode(node) {
  const pa = $('#print-area'); pa.replaceChildren(node); document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); pa.replaceChildren(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done); setTimeout(() => window.print(), 50);
}

// ---------- التقارير ----------
const rep = { data: null };
function reportSheets(r) {
  const H = {
    ar: { summary: 'الملخص', metric: 'البند', value: 'القيمة', period: 'الفترة', rops: 'عمليات الإرجاع', rkg: 'المرتجع (كجم)', dops: 'عمليات الصرف', dkg: 'المصروف (كجم)', ckg: 'محوّل لألوان أخرى (كجم)', skg: 'نفس اللون (كجم)', bal: 'الرصيد الحالي (كجم)', vr: 'مرتجعات ملغاة', vd: 'صرف ملغي', gen: 'تاريخ الإنشاء', ops: 'إجمالي العمليات', by: ['حسب الوردية', 'حسب الموظف', 'حسب الماكينة', 'حسب البانتون', 'حسب الباتش'], key: ['الوردية', 'الموظف', 'الماكينة', 'البانتون', 'الباتش'], rets: 'المرتجعات', disp: 'الصرف', time: 'الوقت', emp: 'الموظف', shift: 'الوردية', design: 'التصميم', batch: 'الباتش', pan: 'البانتون', mach: 'الماكينة', kg: 'الوزن (كجم)', rem: 'المتبقي (كجم)', notes: 'ملاحظات', opan: 'البانتون الأصلي', odes: 'التصميم الأصلي', obat: 'الباتش الأصلي', npan: 'البانتون الجديد', ndes: 'التصميم الجديد', nbat: 'الباتش الجديد', conv: 'تحويل لون', yes: 'نعم', no: 'لا' },
    en: { summary: 'Summary', metric: 'Item', value: 'Value', period: 'Period', rops: 'Return operations', rkg: 'Returned (KG)', dops: 'Dispense operations', dkg: 'Dispensed (KG)', ckg: 'Converted to other colors (KG)', skg: 'Same color (KG)', bal: 'Current balance (KG)', vr: 'Voided returns', vd: 'Voided dispenses', gen: 'Generated', ops: 'Total operations', by: ['By shift', 'By employee', 'By machine', 'By pantone', 'By batch'], key: ['Shift', 'Employee', 'Machine', 'Pantone', 'Batch'], rets: 'Returns', disp: 'Dispenses', time: 'Time', emp: 'Employee', shift: 'Shift', design: 'Design', batch: 'Batch', pan: 'Pantone', mach: 'Machine', kg: 'Weight (KG)', rem: 'Remaining (KG)', notes: 'Notes', opan: 'Original pantone', odes: 'Original design', obat: 'Original batch', npan: 'New pantone', ndes: 'New design', nbat: 'New batch', conv: 'Color conversion', yes: 'Yes', no: 'No' } }[lang === 'en' ? 'en' : 'ar'], t = r.totals;
  const grp = (rows, i) => ({ name: H.by[i], widths: [26, 14, 14, 14, 14, 18, 14], rows: [[H.key[i], H.rops, H.rkg, H.dops, H.dkg, H.ckg, H.ops], ...rows.map(x => [(i === 3 || i === 4) ? (x.label || x.k) : (i === 0 ? x.k : x.k), x.return_ops, kgN(x.return_g), x.disp_ops, kgN(x.disp_g), kgN(x.conv_g), x.ops])] });
  return [
    { name: H.summary, widths: [34, 26], rows: [[H.metric, H.value], [H.period, `${r.from} → ${r.to}`], [H.rops, t.return_ops], [H.rkg, kgN(t.return_g)], [H.dops, t.disp_ops], [H.dkg, kgN(t.disp_g)], [H.ckg, kgN(t.conv_g)], [H.skg, kgN(t.same_g)], [H.bal, kgN(t.remaining_now_g)], [H.vr, t.voided_returns], [H.vd, t.voided_dispenses], [H.gen, stampOf(r.generated_at)]] },
    grp(r.by_shift, 0), grp(r.by_user, 1), grp(r.by_machine, 2), grp(r.by_pantone, 3), grp(r.by_batch, 4),
    { name: H.rets, widths: [17, 16, 8, 14, 16, 14, 10, 12, 12, 30], rows: [[H.time, H.emp, H.shift, H.design, H.batch, H.pan, H.mach, H.kg, H.rem, H.notes], ...r.returns.map(x => [stampOf(x.ts), x.user_name, x.shift, x.design, x.batch, x.pantone, x.machine, kgN(x.weight_g), kgN(x.remaining_g), x.notes || ''])] },
    { name: H.disp, widths: [17, 16, 8, 14, 14, 16, 14, 14, 16, 10, 12, 12, 30], rows: [[H.time, H.emp, H.shift, H.opan, H.odes, H.obat, H.npan, H.ndes, H.nbat, H.mach, H.kg, H.conv, H.notes], ...r.dispenses.map(x => [stampOf(x.ts), x.user_name, x.shift, x.o_pantone, x.o_design, x.o_batch, x.new_pantone, x.new_design, x.new_batch, x.machine, kgN(x.weight_g), x.converted ? H.yes : H.no, x.notes || ''])] }];
}
function exportXlsx() { if (!rep.data) return; const r = rep.data; download(`hayat_ink_report_${r.from}_${r.to}.xlsx`, xlsxBuild(reportSheets(r), lang !== 'en'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast(T('تم تنزيل ملف Excel', 'Excel file downloaded')); }
function groupTable(rows, keyLabel, useLabel) {
  return tbl([keyLabel, T('عمليات إرجاع', 'Returns ops'), T('كجم مرتجع', 'KG returned'), T('عمليات صرف', 'Dispense ops'), T('كجم مصروف', 'KG dispensed'), T('محوّل', 'Converted'), T('الإجمالي', 'Total')], rows.map(x => [useLabel ? (x.label || x.k) : x.k, x.return_ops, kg(x.return_g), x.disp_ops, kg(x.disp_g), kg(x.conv_g), x.ops]));
}
const GROUPS = () => [['by_shift', T('الوردية', 'Shift'), false], ['by_user', T('الموظف', 'Employee'), false], ['by_machine', T('الماكينة', 'Machine'), false], ['by_pantone', T('البانتون', 'Pantone'), true], ['by_batch', T('الباتش', 'Batch'), false]];
function cardsOf(items) { const c = mk('div', 'cards'); items.forEach(([l, v]) => { const d = mk('div', 'card'); d.append(mk('span', 'muted', l), mk('b', '', v)); c.append(d); }); return c; }
function reportCards(r) { const t = r.totals; return cardsOf([[T('إجمالي المرتجع', 'Returned'), `${kg(t.return_g)} (${t.return_ops})`], [T('إجمالي الصرف', 'Dispensed'), `${kg(t.disp_g)} (${t.disp_ops})`], [T('الرصيد الحالي', 'Current balance'), kg(t.remaining_now_g)], [T('محوّل لألوان أخرى', 'Converted (reuse)'), kg(t.conv_g)]]); }
function printReport(r) {
  const n = mk('div', 'print-doc'); n.append(mk('h1', '', T('تقرير المرتجعات والصرف - Hayat Egypt', 'Ink Returns & Dispensing Report - Hayat Egypt')), mk('p', '', `${T('الفترة', 'Period')}: ${r.from} → ${r.to}  ·  ${T('تاريخ الإنشاء', 'Generated')}: ${stampOf(r.generated_at)}`), reportCards(r));
  GROUPS().forEach(([k, label, ul]) => { n.append(mk('h3', '', T('حسب ', 'By ') + label), groupTable(r[k].slice(0, 60), label, ul)); });
  n.append(mk('h3', '', T('المرتجعات', 'Returns')), tbl([T('الوقت', 'Time'), T('الموظف', 'Employee'), T('وردية', 'Shift'), T('تصميم', 'Design'), T('باتش', 'Batch'), T('بانتون', 'Pantone'), T('ماكينة', 'Machine'), T('كجم', 'KG')], r.returns.slice(0, 300).map(x => [stampOf(x.ts), x.user_name, x.shift, x.design, x.batch, x.pantone, x.machine, kg(x.weight_g)])));
  n.append(mk('h3', '', T('الصرف', 'Dispenses')), tbl([T('الوقت', 'Time'), T('الموظف', 'Employee'), T('من', 'From'), T('إلى', 'To'), T('ماكينة', 'Machine'), T('كجم', 'KG')], r.dispenses.slice(0, 300).map(x => [stampOf(x.ts), x.user_name, x.o_pantone, x.new_pantone, x.machine, kg(x.weight_g)])));
  if (r.returns.length > 300 || r.dispenses.length > 300 || r.truncated) n.append(mk('p', 'muted', T('ملحوظة: القوائم مقتطعة في الطباعة. التفاصيل الكاملة في ملف Excel.', 'Note: lists are truncated in print. Full detail is in the Excel file.')));
  printNode(n);
}
async function renderReports(out) {
  const ty = mk('select'); ty.id = 'rp-type'; ty.setAttribute('aria-label', T('نوع التقرير', 'Report type')); [['daily', T('يومي', 'Daily')], ['weekly', T('أسبوعي (آخر 7 أيام)', 'Weekly (last 7 days)')], ['monthly', T('شهري', 'Monthly')], ['custom', T('فترة مخصصة', 'Custom range')]].forEach(([v, l]) => ty.append(new Option(l, v)));
  const d1 = mk('input'), d2 = mk('input'), mo = mk('input'); d1.type = d2.type = 'date'; mo.type = 'month'; d1.id = 'rp-d1'; d2.id = 'rp-d2'; mo.id = 'rp-mo'; d1.value = d2.value = todayCairo(); mo.value = todayCairo().slice(0, 7); [d1, d2, mo].forEach(x => x.setAttribute('aria-label', T('التاريخ', 'Date')));
  const sync = () => { mo.hidden = ty.value !== 'monthly'; d1.hidden = ty.value === 'monthly'; d2.hidden = ty.value !== 'custom'; }; ty.addEventListener('change', sync); sync();
  const view = mk('select'); view.id = 'rp-view'; view.setAttribute('aria-label', T('عرض حسب', 'View by')); GROUPS().forEach(([k, l]) => view.append(new Option(T('عرض حسب ', 'View by ') + l, k)));
  const form = mk('div', 'qc-form'); form.append(ty, mo, d1, d2, view, btn(T('عرض التقرير', 'Show report'), runReport, 'btn btn-primary')); const res = mk('div'); res.id = 'rp-out'; out.append(form, res);
  view.addEventListener('change', () => rep.data && showReport());
  if (rep.data) showReport();
}
async function runReport() {
  const ty = $('#rp-type').value; let [from, to] = periodRange(ty, ty === 'monthly' ? $('#rp-mo').value : $('#rp-d1').value, $('#rp-d2').value);
  if (!from || !to || from > to) return toast(T('اختر فترة صحيحة', 'Choose a valid period'));
  try { rep.data = await api(`/api/ink/admin/report?from=${from}&to=${to}`); showReport(); } catch (e) { toast(e.code === 'bad_range' ? T('الفترة لازم تكون أقل من سنة', 'Period must be under one year') : inkErr(e)); }
}
function showReport() {
  const r = rep.data, o = $('#rp-out'); if (!r || !o) return; o.replaceChildren(); const k = $('#rp-view').value, g = GROUPS().find(x => x[0] === k);
  o.append(mk('p', 'muted', `${T('الفترة', 'Period')}: ${r.from} → ${r.to}`), reportCards(r));
  if (r.totals.voided_returns || r.totals.voided_dispenses) o.append(mk('p', 'muted', T(`ملغي في الفترة: ${r.totals.voided_returns} مرتجع، ${r.totals.voided_dispenses} صرف`, `Voided in period: ${r.totals.voided_returns} returns, ${r.totals.voided_dispenses} dispenses`)));
  if (r.truncated) o.append(mk('p', 'warn', T('⚠️ الفترة كبيرة: القوائم مقتطعة عند 3000 سجل (الإجماليات دقيقة).', '⚠️ Large period: lists truncated at 3000 rows (totals are exact).')));
  o.append(mk('h3', 'qc-h', g[1]), r[k].length ? groupTable(r[k], g[1], g[2]) : mk('p', 'muted', T('لا توجد حركات في الفترة.', 'No movements in this period.')));
  const row = mk('div', 'row'); row.append(btn('⬇️ Excel', exportXlsx, 'btn btn-primary'), btn('🖨️ PDF', () => printReport(r), 'btn btn-secondary')); o.append(row, mk('p', 'muted', T('PDF: من نافذة الطباعة اختر "حفظ كـ PDF" (على الآيفون: مشاركة ← حفظ في الملفات).', 'PDF: in the print dialog choose "Save as PDF" (iPhone: Share → Save to Files).')));
}

// ---------- التحليلات + تقرير الذكاء الاصطناعي ----------
const SEV = { high: '🔴', medium: '🟠', low: '🟡' };
function anomalyLine(a) {
  const j = x => x.join(T('، ', ', ')), i = a.items || [];
  switch (a.type) {
    case 'rejected_overdispense': return [T('محاولات صرف أكبر من المتاح', 'Over-dispense attempts'), `${a.count}: ` + j(i.map(x => T(`${x.user} طلب ${x.requested_kg} كجم والمتاح ${x.available_kg} كجم`, `${x.user} asked ${x.requested_kg} KG, available ${x.available_kg} KG`)))];
    case 'possible_duplicate': return [T('احتمال تكرار إدخال نفس المرتجع', 'Possible duplicate return entries'), `${a.count}: ` + j(i.map(x => T(`${x.user} · ${x.pantone} · باتش ${x.batch} · ${x.kg} كجم (بفارق ${x.minutes_apart} دقيقة)`, `${x.user} · ${x.pantone} · batch ${x.batch} · ${x.kg} KG (${x.minutes_apart} min apart)`)))];
    case 'outlier_weight': return [T('وزن مرتجع غير معتاد', 'Unusual return weight'), `${a.count}: ` + j(i.map(x => T(`${x.user} · ${x.pantone} · ${x.kg} كجم (الحد المعتاد ${a.threshold_kg} كجم)`, `${x.user} · ${x.pantone} · ${x.kg} KG (usual limit ${a.threshold_kg} KG)`)))];
    case 'repeat_batch': return [T('باتش رجع أكثر من مرة', 'Batch returned more than once'), j(i.map(x => T(`${x.batch} (${x.pantone}) ${x.ops} مرات · ${x.kg} كجم`, `${x.batch} (${x.pantone}) ${x.ops} times · ${x.kg} KG`)))];
    case 'no_photo': return [T('مرتجعات بدون صورة عينة', 'Returns without sample photo'), j(i.map(x => T(`${x.user}: ${x.missing} من ${x.ops}`, `${x.user}: ${x.missing} of ${x.ops}`)))];
    case 'old_stock': return [T('مخزون راكد أكثر من 30 يوم', 'Stock older than 30 days'), T(`${a.count} مرتجع · ${a.kg} كجم`, `${a.count} lots · ${a.kg} KG`)];
    case 'count_shortage': return [T('عجز في الجرد', 'Inventory count shortage'), j(i.map(x => T(`${x.date} (${x.user}): ${x.shortage_kg} كجم`, `${x.date} (${x.user}): ${x.shortage_kg} KG`)))];
    case 'voids': return [T('سجلات ملغاة كثيرة', 'Many voided records'), String(a.count)];
    default: return [a.type, ''];
  }
}
const aiBox = { facts: null, res: null };
async function renderAnalytics(out) {
  const a = mk('input'), b = mk('input'); a.type = b.type = 'date'; a.id = 'an-from'; b.id = 'an-to'; b.value = todayCairo(); a.value = addDays(todayCairo(), -29); [a, b].forEach(x => x.setAttribute('aria-label', T('التاريخ', 'Date')));
  const form = mk('div', 'qc-form'), row = mk('div', 'row'); row.append(a, b); form.append(row, btn(T('تحليل الفترة', 'Analyze period'), () => loadAnalytics(), 'btn btn-primary'), btn(T('🤖 تقرير الذكاء الاصطناعي للمدير', '🤖 AI management report'), aiReport, 'btn btn-secondary')); const res = mk('div'); res.id = 'an-out'; out.append(form, res);
  await loadAnalytics();
}
async function loadAnalytics() {
  const o = $('#an-out'); if (!o) return; o.replaceChildren();
  try {
    const f = aiBox.facts = await api(`/api/ink/admin/analytics?from=${$('#an-from').value}&to=${$('#an-to').value}`), t = f.totals;
    o.append(mk('p', 'muted', T('كل الأرقام محسوبة من قاعدة البيانات بمعادلات برمجية. الذكاء الاصطناعي بيشرح بس ولا يحسب.', 'All numbers are computed from the database by code. AI only explains, it never calculates.')));
    o.append(cardsOf([[T('إجمالي المرتجع', 'Returned'), `${t.returned_kg} KG`], [T('إجمالي الصرف', 'Dispensed'), `${t.dispensed_kg} KG`], [T('الرصيد الحالي', 'Current balance'), `${t.remaining_now_kg} KG`], [T('محوّل لألوان أخرى', 'Converted (reuse)'), `${t.converted_kg} KG`], [T('نسبة الاستفادة (كل الفترات)', 'Utilization (all time)'), t.utilization_alltime_pct == null ? '-' : t.utilization_alltime_pct + '%']]));
    const list = (title, rows, fn) => { o.append(mk('h3', 'qc-h', title)); if (!rows.length) return o.append(mk('p', 'muted', T('لا يوجد.', 'None.'))); const u = mk('ul', 'qc-hints'); rows.forEach(x => u.append(mk('li', '', fn(x)))); o.append(u); };
    list(T('الأكثر إرجاعاً', 'Most returned'), f.top_returned, x => `${x.pantone}: ${x.kg} KG (${x.ops})`);
    list(T('ألوان بترجع كتير (3 مرات فأكثر)', 'Frequently returned (3+ times)'), f.frequent_returns, x => `${x.pantone}: ${x.ops} × · ${x.kg} KG`);
    list(T('الأكثر استفادة منه (المصدر)', 'Most reused (source)'), f.top_reused_source, x => `${x.pantone}: ${x.kg} KG`);
    list(T('التحويلات بين الألوان', 'Color conversions'), f.conversions, x => `${x.from} → ${x.to}: ${x.kg} KG (${x.ops})`);
    o.append(mk('h3', 'qc-h', T('فرص إعادة الاستخدام (قبل طلب حبر جديد)', 'Reuse opportunities (before ordering new ink)')));
    o.append(f.reuse_opportunities.length ? tbl([T('بانتون', 'Pantone'), T('تصميم/باتش', 'Design/Batch'), T('ماكينة', 'Machine'), T('المتاح', 'Available'), T('العمر (يوم)', 'Age (days)')], f.reuse_opportunities.map(x => [x.pantone, `${x.design}/${x.batch}`, x.machine, x.remaining_kg + ' KG', x.age_days])) : mk('p', 'muted', T('لا يوجد مرتجع متاح.', 'No available lots.')));
    o.append(mk('h3', 'qc-h', T('تنبيهات واكتشاف الشذوذ', 'Alerts & anomaly detection')));
    if (!f.anomalies.length) o.append(mk('p', 'ok', T('✅ لا توجد تنبيهات في الفترة.', '✅ No alerts in this period.')));
    f.anomalies.forEach(an => { const [h, d] = anomalyLine(an), c = mk('div', 'msg'); c.append(mk('b', '', `${SEV[an.severity] || ''} ${h}`), mk('p', 'muted', d)); o.append(c); });
  } catch (e) { toast(e.code === 'bad_range' ? T('الفترة لازم تكون أقل من سنة', 'Period must be under one year') : inkErr(e)); }
}
async function aiReport() {
  const o = $('#an-out'); if (!o) return; let box = $('#ai-box2'); if (box) box.remove(); box = mk('div', 'ink-row'); box.id = 'ai-box2'; box.append(mk('p', 'muted', T('⏳ جاري إنشاء التقرير...', '⏳ Generating the report...'))); o.prepend(box);
  try {
    const d = aiBox.res = await api('/api/ink/admin/ai-report', { from: $('#an-from').value, to: $('#an-to').value, lang: lang === 'en' ? 'en' : 'ar' }); box.replaceChildren(mk('h3', '', T('📊 تقرير الإدارة', '📊 Management report')), mk('pre', 'rep-sum', d.summary));
    if (d.ai_used) box.append(mk('h4', '', T('تحليل الذكاء الاصطناعي (من الأرقام أعلاه فقط)', 'AI analysis (based only on the numbers above)')), mk('p', 'msg-t', d.text));
    else box.append(mk('p', 'muted', d.ai_rejected ? T('ℹ️ تم تجاهل نص الذكاء الاصطناعي لأنه احتوى أرقاماً غير موجودة في البيانات. الأرقام أعلاه من قاعدة البيانات.', 'ℹ️ The AI text was discarded because it contained numbers not present in the data. The figures above come from the database.') : T('ℹ️ التحليل الذكي غير متاح الآن. الأرقام أعلاه من قاعدة البيانات.', 'ℹ️ AI analysis is unavailable right now. The figures above come from the database.')));
    const row = mk('div', 'row'); row.append(btn(T('📋 نسخ', '📋 Copy'), async () => { try { await navigator.clipboard.writeText(d.summary + (d.ai_used ? '\n\n' + d.text : '')); toast(T('تم النسخ', 'Copied')); } catch { toast(T('تعذّر النسخ', 'Copy failed')); } }), btn('🖨️ PDF', () => { const n = mk('div', 'print-doc'); n.append(mk('h1', '', T('تقرير الإدارة - المرتجعات', 'Management report - Ink returns')), mk('pre', 'rep-sum', d.summary)); if (d.ai_used) n.append(mk('h3', '', T('تحليل الذكاء الاصطناعي', 'AI analysis')), mk('p', '', d.text)); printNode(n); })); box.append(row);
  } catch (e) { box.replaceChildren(mk('p', 'warn', e.code === 'slow_down' ? T('وصلت للحد المسموح (10 تقارير/ساعة).', 'Limit reached (10 reports/hour).') : inkErr(e))); }
}

// ---------- اقتراح إعادة الاستخدام (للموظفين والمدير) ----------
const REFHEX = (() => { const m = new Map(); try { PANTONE_REF.forEach(([l, h]) => m.set(refKey(l), h)); baseColors.forEach(c => { if (!m.has(refKey(c.code))) m.set(refKey(c.code), c.hex); }); } catch {} return m; })();
const hexOfP = s => REFHEX.get(refKey(s)) || null;
const labOfHex = h => toLab(...hexRgb(h));
function lotCard(l, target, need) {
  const b = mk('button', 'lot'); b.type = 'button'; const enough = need ? l.remaining_g >= need : null;
  b.append(mk('b', '', `${l.pantone} · ${kg(l.remaining_g)}${enough === true ? ' ✅' : enough === false ? ' ⚠️' : ''}`), mk('span', 'muted', `${T('تصميم', 'Design')} ${l.design} · ${T('باتش', 'Batch')} ${l.batch} · ${l.machine}${l.de != null ? ` · ΔE≈${l.de.toFixed(1)}` : ''}`));
  b.onclick = () => { inkTab('dis'); selectLot({ ...l }); $('#dis-np').value = target; ink.disUuid = null; }; return b;
}
async function runSuggest() {
  const target = $('#sug-p').value.trim(), need = toG($('#sug-kg').value), o = $('#sug-out'); o.replaceChildren(); if (!target) return toast(T('اكتب البانتون المطلوب', 'Enter the target pantone'));
  try {
    const [r, all] = await Promise.all([api('/api/ink/reuse?pantone=' + encodeURIComponent(target)), api('/api/ink/lots?limit=500')]);
    o.append(mk('h3', 'qc-h', T('1) نفس اللون (الأقدم أولاً)', '1) Same color (oldest first)')), r.exact.length ? Object.assign(mk('div', 'lots'), {}) : mk('p', 'muted', T('لا يوجد مرتجع بنفس اللون.', 'No lot with the same color.')));
    if (r.exact.length) { const bx = o.lastChild; bx.className = 'lots'; r.exact.forEach(l => bx.append(lotCard(l, target, need))); }
    o.append(mk('h3', 'qc-h', T('2) تم تحويلها لهذا اللون قبل كده', '2) Previously converted into this color')));
    if (!r.history.length) o.append(mk('p', 'muted', T('لا توجد تحويلات سابقة.', 'No previous conversions.')));
    r.history.forEach(h => { o.append(mk('p', '', T(`من ${h.from_pantone}: ${kg(h.converted_g)} في ${h.ops} عملية`, `From ${h.from_pantone}: ${kg(h.converted_g)} in ${h.ops} operation(s)`))); const bx = mk('div', 'lots'); h.lots.forEach(l => bx.append(lotCard(l, target, need))); o.append(bx); if (!h.lots.length) o.append(mk('p', 'muted', T('لا يوجد رصيد حالياً من هذا اللون.', 'No current stock of that color.'))); });
    o.append(mk('h3', 'qc-h', T('3) ألوان قريبة (بقيم الشاشة، تقريبي)', '3) Close colors (screen values, approximate)')));
    const th = hexOfP(target), seen = new Set([...r.exact.map(l => l.id), ...r.history.flatMap(h => h.lots.map(l => l.id))]);
    if (!th) o.append(mk('p', 'muted', T('اللون مش موجود في مرجع بانتون، مفيش مقارنة قريبة.', 'Color not found in the Pantone reference, no close-color comparison.')));
    else {
      const tl = labOfHex(th), near = all.items.filter(l => !seen.has(l.id)).map(l => { const h = hexOfP(l.pantone); return h ? { ...l, de: de2000(tl, labOfHex(h)) } : null; }).filter(x => x && x.de <= 6).sort((a, b) => a.de - b.de).slice(0, 10);
      if (!near.length) o.append(mk('p', 'muted', T('لا توجد ألوان قريبة متاحة.', 'No close colors available.'))); else { const bx = mk('div', 'lots'); near.forEach(l => bx.append(lotCard(l, target, need))); o.append(bx, mk('p', 'muted', T('⚠️ القرب بقيم الشاشة، لازم تجربة وقياس قبل الاستخدام.', '⚠️ Closeness uses screen values: test and measure before use.'))); }
    }
  } catch (e) { toast(inkErr(e)); }
}
$('#sug-go').addEventListener('click', runSuggest);
