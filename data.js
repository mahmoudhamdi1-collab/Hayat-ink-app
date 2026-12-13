'use strict';
// ===== الترجمات =====
const I18N = {
  ar: {welcome:"مرحباً بك في Hayat",user:"اسم المستخدم",pass:"كلمة المرور",login_admin:"دخول كمدير",login_user:"دخول كموظف",db:"قاعدة بيانات تركيبات أحبار البانتون",menu:"القائمة",nav_home:"الرئيسية",nav_pdf:"ملفات PDF",nav_solvent:"معلومات السولفنت",nav_flexo:"معلومات الفليكسو",logout:"🚪 تسجيل الخروج",export:"⬇️ تصدير",import:"⬆️ استيراد",search:"ابحث عن كود البانتون أو اسمه...",list:"قائمة الألوان",more:"تحميل المزيد",back:"رجوع",drop:"اسحب وأفلت ملفات PDF هنا أو",browse:"تصفح الملفات",solvent_t:"معلومات عن أحبار السولفنت",solvent_p:"أحبار السولفنت تعتمد على مذيبات كيميائية سريعة التبخر. تتميز بجفافها السريع جداً وقوتها على الأسطح غير المسامية مثل البلاستيك والأفلام المعدنية.",flexo_t:"معلومات عن طباعة الفليكسو",flexo_p:"طباعة الفليكسو تستخدم ألواحاً مطاطية مرنة. تُستخدم في طباعة التغليف والأكياس البلاستيكية والكرتون، وتتميز بسرعتها العالية.",formula:"تركيب الحبر",pct:"النسبة",ink:"الحبر",amt:"الكمية",copy:"📋 نسخ التركيبة",ai_t:"مساعد Hayat الذكي",ask:"اكتب سؤالك أو استخدم المايك...",to_dark:"🌙 التبديل للوضع الليلي",to_light:"☀️ التبديل للوضع النهاري",all:"الكل",admin:"مدير النظام",staff:"موظف / فني",none:"لا توجد نتائج",unverified:"⚠️ تركيبة غير معتمدة. راجع المعمل قبل الاستخدام.",badsum:"⚠️ مجموع النسب = %s% وليس 100%. لا تستخدم هذه التركيبة قبل المراجعة."},
  en: {welcome:"Welcome to Hayat",user:"Username",pass:"Password",login_admin:"Sign in as admin",login_user:"Sign in as staff",db:"Pantone ink formulation database",menu:"Menu",nav_home:"Home",nav_pdf:"PDF files",nav_solvent:"Solvent inks",nav_flexo:"Flexo info",logout:"🚪 Sign out",export:"⬇️ Export",import:"⬆️ Import",search:"Search Pantone code or name...",list:"Colors",more:"Load more",back:"Back",drop:"Drag & drop PDF files here or",browse:"Browse files",solvent_t:"About solvent inks",solvent_p:"Solvent inks rely on fast-evaporating chemical solvents. They dry very quickly and bond well to non-porous surfaces such as plastics and metallized films.",flexo_t:"About flexo printing",flexo_p:"Flexo printing uses flexible rubber or photopolymer plates. It is widely used for packaging, plastic bags and cartons, and is known for its high speed.",formula:"Ink formula",pct:"Ratio",ink:"Ink",amt:"Amount",copy:"📋 Copy formula",ai_t:"Hayat AI assistant",ask:"Type a question or use the mic...",to_dark:"🌙 Switch to dark mode",to_light:"☀️ Switch to light mode",all:"All",admin:"Administrator",staff:"Staff / Technician",none:"No results",unverified:"⚠️ Unverified formula. Check with the lab before use.",badsum:"⚠️ Ratios total %s%, not 100%. Do not use before review."},
  tr: {welcome:"Hayat'a hoş geldiniz",user:"Kullanıcı adı",pass:"Şifre",login_admin:"Yönetici girişi",login_user:"Personel girişi",db:"Pantone mürekkep reçeteleri",menu:"Menü",nav_home:"Ana Sayfa",nav_pdf:"PDF Dosyaları",nav_solvent:"Solvent",nav_flexo:"Flekso",logout:"🚪 Çıkış",export:"⬇️ Dışa aktar",import:"⬆️ İçe aktar",search:"Pantone kodu veya adı ara...",list:"Renkler",more:"Daha fazla",back:"Geri",drop:"PDF dosyalarını buraya sürükleyin veya",browse:"Dosya seç",solvent_t:"Solvent mürekkepler",solvent_p:"Solvent mürekkepler hızlı buharlaşan kimyasal çözücülere dayanır. Çok hızlı kurur ve plastik gibi gözeneksiz yüzeylere iyi yapışır.",flexo_t:"Fleksografi hakkında",flexo_p:"Fleksografi esnek kauçuk veya fotopolimer klişeler kullanır. Ambalaj, poşet ve karton baskısında yüksek hızıyla bilinir.",formula:"Mürekkep reçetesi",pct:"Oran",ink:"Mürekkep",amt:"Miktar",copy:"📋 Reçeteyi kopyala",ai_t:"Hayat yapay zekâ asistanı",ask:"Soru yazın veya mikrofonu kullanın...",to_dark:"🌙 Karanlık moda geç",to_light:"☀️ Aydınlık moda geç",all:"Tümü",admin:"Yönetici",staff:"Personel",none:"Sonuç yok",unverified:"⚠️ Onaysız reçete. Kullanmadan önce laboratuvara danışın.",badsum:"⚠️ Oranlar toplamı %s%, 100% değil. İncelemeden kullanmayın."}
};

const CATEGORIES = { blue:{ar:"أزرق وتركواز",en:"Blue",tr:"Mavi"}, green:{ar:"أخضر",en:"Green",tr:"Yeşil"}, red_orange:{ar:"أحمر وبرتقالي",en:"Red / Orange",tr:"Kırmızı / Turuncu"}, yellow:{ar:"أصفر وذهبي",en:"Yellow",tr:"Sarı"}, purple:{ar:"بنفسجي",en:"Purple",tr:"Mor"}, neutral:{ar:"أبيض وأسود",en:"White / Black",tr:"Beyaz / Siyah"} };

// ===== البيانات (مرجعية فقط: verified=false حتى يعتمدها المعمل) =====
// أُزيلت الألوان العشوائية المولّدة لأنها خطر في التصنيع.
const baseColors = [
  {code:"P.213 C",name:"Hayat Job Ticket 213",category:"red_orange",hex:"#C8102E",rgb:"200, 16, 46",cmyk:"0, 100, 80, 10",verified:false,formula:[{c:"Magenta",p:85},{c:"Yellow",p:15}]},
  {code:"P.300 C",name:"Hayat Job Ticket 300",category:"blue",hex:"#005EB8",rgb:"0, 94, 184",cmyk:"100, 56, 0, 0",verified:false,formula:[{c:"Cyan",p:85},{c:"Magenta",p:15}]},
  {code:"P.349 C",name:"Hayat Job Ticket 349",category:"green",hex:"#046A38",rgb:"4, 106, 56",cmyk:"100, 0, 70, 30",verified:false,formula:[{c:"Cyan",p:60},{c:"Yellow",p:20},{c:"Black",p:20}]},
  {code:"P.375 C",name:"Hayat Job Ticket 375",category:"green",hex:"#97D700",rgb:"151, 215, 0",cmyk:"50, 0, 100, 0",verified:false,formula:[{c:"Cyan",p:30},{c:"Yellow",p:70}]},
  {code:"P.226 C",name:"Hayat Job Ticket 226",category:"red_orange",hex:"#D0006F",rgb:"208, 0, 111",cmyk:"0, 100, 15, 0",verified:false,formula:[{c:"Magenta",p:85},{c:"Yellow",p:15}]},
  {code:"P.2767 C",name:"Hayat Job Ticket 2767",category:"neutral",hex:"#1C2B39",rgb:"28, 43, 57",cmyk:"0, 0, 0, 95",verified:false,formula:[{c:"Black",p:95}]},
  {code:"Batch 18580",name:"SW PAPIA (Real Batch)",category:"red_orange",hex:"#A52A2A",rgb:"165, 42, 42",cmyk:"0, 75, 75, 25",verified:false,formula:[{c:"SW NITRO VERNIK",p:25.98},{c:"SW BLACK",p:26.18},{c:"SW GREEN",p:5.18},{c:"SW RHODAMINE",p:32.19},{c:"SW TEKNO VERNIK",p:23.50},{c:"SW WAX",p:4.70},{c:"PM",p:3.01},{c:"ETIL ALKOL",p:3.01}]},
  {code:"Batch 19209",name:"MOLPEDULT (Real Batch)",category:"red_orange",hex:"#CD5C5C",rgb:"205, 92, 92",cmyk:"0, 55, 55, 20",verified:false,formula:[{c:"NITRO VERNIK",p:1.70},{c:"SW BLUE",p:3.04},{c:"SW MAGENTA",p:32.50},{c:"SW WARM RED",p:23.68},{c:"TEKNO VERNIK",p:21.76},{c:"WAX",p:4.35},{c:"PM",p:6.49},{c:"ETIL ALKOL",p:6.49}]},
  {code:"Batch 15542",name:"SW PE BR (Real Batch)",category:"purple",hex:"#800080",rgb:"128, 0, 128",cmyk:"0, 100, 0, 50",verified:false,formula:[{c:"NITRO VERNIK",p:40.70},{c:"TEKNO VERNIK",p:24.12},{c:"SW MAGENTA",p:13.43},{c:"SW CARMINE",p:12.90},{c:"SW WAX",p:4.82},{c:"SW VIOLET",p:0.49},{c:"PM",p:1.76},{c:"ETIL ALKOL",p:1.76}]},
  {code:"White",name:"White",category:"neutral",hex:"#FFFFFF",rgb:"255, 255, 255",cmyk:"0, 0, 0, 0",verified:true,formula:[{c:"White",p:100}]},
  {code:"Black C",name:"Black",category:"neutral",hex:"#2D2926",rgb:"45, 41, 38",cmyk:"0, 0, 0, 100",verified:true,formula:[{c:"Black",p:100}]}
];

const formulaSum = c => Math.round(c.formula.reduce((s, i) => s + i.p, 0) * 100) / 100;
baseColors.forEach(c => { c.sum = formulaSum(c); if (Math.abs(c.sum - 100) > 0.1) console.warn(`[Hayat] ${c.code}: مجموع النسب ${c.sum}%`); });
Object.freeze(baseColors);

// خامات الطباعة للمحاكاة: base = لون الخامة، a = قدرة تغطية الحبر (1 = مرجع). قيم تقريبية قابلة للمعايرة.
const SUBSTRATES = Object.freeze([
  { id: 'paper', ar: 'ورق أبيض', base: '#FFFFFF', a: 1 },
  { id: 'pe_white', ar: 'PE أبيض', base: '#F4F4F2', a: .96 },
  { id: 'pet_clear', ar: 'PET شفاف', base: '#FFFFFF', a: .9 },
  { id: 'kraft', ar: 'ورق كرافت', base: '#B38B5D', a: .85 },
  { id: 'foil', ar: 'فويل / ميتالايز', base: '#B9BCC0', a: .65, metal: true }
]);
