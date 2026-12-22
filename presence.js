'use strict';
// ===== التواجد الفعلي (يعمل والتطبيق مفتوح فقط) =====
Object.assign(ERR, { no_profile: 'المدير لم يحدد ورديتك بعد', no_factory: 'موقع المصنع غير محدد', test_disabled: 'وضع الاختبار معطّل', exists: 'الرقم أو الاسم مستخدم' });
const PS = { inside: ['🟢', 'داخل المصنع', 'Inside (verified)'], outside: ['🔴', 'خارج المصنع', 'Outside (verified)'], stale: ['🟡', 'آخر تحديث قديم', 'Stale location'], unknown: ['⚪', 'غير معروف', 'Unknown'], denied: ['🟠', 'صلاحية الموقع مرفوضة', 'Permission denied'], offline: ['⚫', 'غير متصل', 'Offline'] };
const DUTY = { leave: ['إجازة', 'Leave'], rest: ['راحة', 'Day off'] };
const pr = { test: false, timer: null };
const psText = e => `${PS[e.status][0]} ${T(PS[e.status][1], PS[e.status][2])}`;
const pel = (tag, text, cls) => mk(tag, cls || '', text);
const pbtn = (text, fn, cls = 'btn btn-secondary') => { const b = mk('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const psel = (opts, val) => { const s = mk('select'); opts.forEach(([v, l]) => s.append(new Option(l, v))); s.value = val; return s; };
function empCard(e) {
  const c = pel('div', '', 'msg'), when = t => t ? fmtT(t) : '-';
  c.append(pel('b', `${e.name} · ${e.code || T('بدون رقم', 'No ID')}`), pel('p', `${psText(e)}${DUTY[e.duty] ? ' · ' + T(...DUTY[e.duty]) : ''}${pr.test ? ' · TEST MODE' : ''}`),
    pel('span', `${T('ورديته', 'Assigned')}: ${e.shift || '-'}${e.type === 'fixed_day' ? T(' (ثابت نهاري)', ' (fixed day)') : ''} · ${T('آخر تحقق', 'Verified')}: ${when(e.verified)} · ${T('دخول', 'In')}: ${when(e.entered)} · ${T('خروج', 'Out')}: ${when(e.exited)}${e.accuracy != null ? ' · ±' + e.accuracy + 'm' : ''}`, 'muted'));
  return c;
}
async function reportGps() {
  if (!srv.token || srv.me.role === 'admin' || document.visibilityState !== 'visible' || !navigator.geolocation) return;
  const body = await new Promise(res => navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }), e => res({ error: e.code === 1 ? 'denied' : 'unavailable' }), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 }));
  try { await api('/api/presence/report', body); } catch {}
}
async function presenceRender() {
  const box = $('#pr-out'); if (!$('#page-presence').classList.contains('active')) return;
  if (!srv.token) { box.replaceChildren(pbtn(T('🔐 تسجيل الدخول', '🔐 Sign in'), () => openSrvLogin(), 'btn btn-primary')); return; }
  try {
    if (srv.me.role !== 'admin') {
      const e = await api('/api/presence/me');
      box.replaceChildren(empCard(e), pel('p', `${T('الوردية الحالية', 'Current shift')}: ${e.current}`), pel('p', T('التحقق من الموقع شغال والتطبيق مفتوح فقط، ووقت ورديتك فقط. لا يتم حفظ إحداثياتك.', 'Location is checked only while the app is open and during your shift. Coordinates are not stored.'), 'muted'), pbtn(T('📍 تحقق الآن', '📍 Check now'), async () => { await reportGps(); presenceRender(); }, 'btn btn-primary')); return;
    }
    const d = await api(pr.test ? '/api/presence/test' : '/api/presence/board'), list = d.employees, n = s => list.filter(e => s.includes(e.status)).length;
    const out = [pel('p', pr.test ? '🧪 TEST MODE: ' + T('محاكاة وليست حضوراً حقيقياً', 'simulation, not real presence') : T('بيانات حقيقية', 'Live data'), pr.test ? 'warn' : 'muted'),
      pel('p', `${T('الإجمالي', 'Total')} ${list.length} · 🟢 ${n(['inside'])} · 🔴 ${n(['outside'])} · 🟡⚪🟠 ${n(['stale', 'unknown', 'denied'])} · ⚫ ${n(['offline'])}`), pel('p', `${T('الوردية الحالية', 'Current shift')}: ${d.current} · ${fmtT(d.now)}`, 'muted')];
    for (const s of ['A', 'B', 'C', null]) {
      const g = list.filter(e => (e.shift || null) === s).sort((a, b) => (b.status === 'inside') - (a.status === 'inside')); if (!g.length) continue;
      out.push(pel('h3', s ? 'SHIFT ' + s : T('بدون وردية', 'No shift'), 'qc-h'));
      g.forEach(e => { const c = empCard(e); if (pr.test) { const a = psel([['', T('حاكِ...', 'Simulate...')], ['enter', T('دخول', 'Enter')], ['exit', T('خروج', 'Exit')], ['leave', T('إجازة', 'Leave')], ['rest', T('راحة', 'Day off')], ['work', T('عمل', 'Working')], ['offline', T('انقطاع النت', 'Go offline')], ['online', T('عودة النت', 'Back online')], ['denied', T('رفض الصلاحية', 'Deny permission')], ['stale', T('تحديث قديم / توقف الخلفية / إغلاق / إعادة تشغيل', 'Stale: background stopped / force quit / reboot')]], ''); a.onchange = () => sim({ id: e.id, action: a.value }); c.append(a); } out.push(c); });
    }
    if (d.testOn) out.push(pbtn(pr.test ? T('الرجوع للبيانات الحقيقية', 'Back to live data') : T('🧪 وضع اختبار المؤسس', '🧪 Founder test mode'), () => { pr.test = !pr.test; presenceRender(); }));
    if (pr.test) out.push(pbtn(T('مسح بيانات الاختبار', 'Reset test data'), () => sim({ action: 'reset' })));
    else out.push(pbtn(T('⚙️ إعدادات المصنع والموظفين', '⚙️ Factory & employees'), presenceSettings));
    box.replaceChildren(...out);
  } catch (e) { toast(errMsg(e)); }
}
async function sim(b) { try { await api('/api/presence/test', b); presenceRender(); } catch (e) { toast(errMsg(e)); } }
async function presenceSettings() {
  clearInterval(pr.timer); const box = $('#pr-out');
  try {
    const f = await api('/api/presence/factory'), board = await api('/api/presence/board'), form = pel('div', '', 'qc-form'), inputs = {};
    [['name', 'اسم المصنع', 'Factory name'], ['lat', 'Latitude', 'Latitude'], ['lng', 'Longitude', 'Longitude'], ['radius', 'نصف القطر (متر)', 'Radius (m)'], ['fresh_min', 'صلاحية التحقق (دقيقة)', 'Freshness (min)'], ['offline_min', 'غير متصل بعد (دقيقة)', 'Offline after (min)'], ['max_acc', 'أقصى خطأ GPS (متر)', 'Max GPS error (m)']].forEach(([k, ar, en]) => { const i = mk('input'); i.type = 'text'; i.value = f[k] ?? ''; inputs[k] = i; form.append(pel('label', T(ar, en)), i); });
    const wo = psel([['1', T('المراقبة وقت الوردية فقط', 'Only during shift')], ['0', T('أي وقت (للاختبار)', 'Any time (testing)')]], f.work_only ? '1' : '0');
    form.append(wo, pbtn(T('📍 استخدم موقعي الحالي', '📍 Use my location'), () => navigator.geolocation.getCurrentPosition(p => { inputs.lat.value = p.coords.latitude; inputs.lng.value = p.coords.longitude; toast('±' + Math.round(p.coords.accuracy) + 'm'); }, () => toast(T('تعذّر تحديد الموقع', 'Location unavailable')), { enableHighAccuracy: true })),
      pbtn(T('🗺️ افتح على الخريطة', '🗺️ Open in Maps'), () => window.open(`https://maps.google.com/?q=${encodeURIComponent(inputs.lat.value + ',' + inputs.lng.value)}`, '_blank', 'noopener')),
      pbtn(T('حفظ المصنع', 'Save factory'), async () => { const b = { work_only: wo.value === '1' }; for (const k in inputs) b[k] = inputs[k].value.trim(); try { await api('/api/presence/factory', b); toast(T('تم الحفظ', 'Saved')); } catch (e) { toast(errMsg(e)); } }, 'btn btn-primary'));
    const out = [pbtn(T('→ رجوع', '← Back'), () => { startPresence(); }), form, pel('h3', T('الموظفين (أنشئ الحساب من تسليم الورديات ← العمليات)', 'Employees (create accounts in Shift Handover → Operations)'), 'qc-h')];
    board.employees.forEach(e => {
      const c = pel('div', '', 'msg qc-form'), code = mk('input'); code.type = 'text'; code.placeholder = T('الرقم الوظيفي', 'Employee ID'); code.value = e.code || '';
      const s = psel([['A', 'A'], ['B', 'B'], ['C', 'C']], e.shift || 'A'), t = psel([['rotating', T('متناوب', 'Rotating')], ['fixed_day', T('ثابت نهاري (B)', 'Fixed day (B)')]], e.type || 'rotating'), du = psel([['work', T('عمل', 'Working')], ['leave', T('إجازة', 'Leave')], ['rest', T('راحة', 'Day off')]], e.duty);
      c.append(pel('b', e.name), code, s, t, du, pbtn(T('حفظ', 'Save'), async () => { try { await api('/api/presence/profile', { id: e.id, code: code.value.trim(), shift: s.value, type: t.value, duty: du.value }); toast(T('تم الحفظ', 'Saved')); } catch (x) { toast(errMsg(x)); } })); out.push(c);
    });
    box.replaceChildren(...out);
  } catch (e) { toast(errMsg(e)); }
}
function startPresence() { clearInterval(pr.timer); presenceRender(); pr.timer = setInterval(() => { if ($('#page-presence').classList.contains('active') && !document.querySelector('#pr-out select:focus')) presenceRender(); }, 15000); }
document.addEventListener('click', e => { if (e.target.closest('[data-nav="presence"]')) setTimeout(startPresence, 0); });
setInterval(reportGps, 120000); setTimeout(reportGps, 4000);
document.addEventListener('visibilitychange', reportGps);
