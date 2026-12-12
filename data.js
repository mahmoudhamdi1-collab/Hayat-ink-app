// --- Translations ---
const translations = {
    ar: { brand_sub: "قاعدة بيانات تركيبات أحبار البانتون — قسم الأحبار (حياة مصر)", menu: "القائمة", nav_home: "الرئيسية", nav_pdf: "ملفات PDF", nav_solvent: "معلومات السولفنت", nav_flexo: "معلومات الفليكسو", theme: "الوضع الليلي", search_title: "ابحث عن كود البانتون", search_placeholder: "ابحث بالكود أو الاسم...", back: "رجوع", load_more: "تحميل المزيد", ink_formula: "تركيب الحبر", th_ratio: "Ratio", th_ink: "Ink", th_qty: "الكمية", copy: "نسخ التركيبة", edit: "تعديل / معايرة", add_formula: "إضافة تركيبة", export: "تصدير", import: "استيراد", filter_all: "الكل", filter_blue: "أزرق وتركواز", filter_green: "أخضر", filter_red: "أحمر وبرتقالي", filter_yellow: "أصفر وذهبي", pantone_list: "قائمة أكواد البانتون", pdf_title: "إدارة ملفات الـ PDF", drag_drop: "اسحب وأفلت ملفات PDF هنا أو", browse: "تصفح الملفات", solvent_info: "أحبار السولفنت تعتمد على مذيبات كيميائية سريعة التبخر. تتميز بجفافها السريع جداً وقوتها على الأسطح غير المسامية مثل البلاستيك والأفلام المعدنية.", flexo_info: "طباعة الفليكسو (Flexography) تستخدم ألواحاً مطاطية مرنة. تُستخدم في طباعة التغليف والأكياس البلاستيكية والكرتون، وتتميز بسرعتها العالية." },
    en: { brand_sub: "Pantone Ink Formulas Database — Inks Dept (Hayat Egypt)", menu: "Menu", nav_home: "Home", nav_pdf: "PDF Files", nav_solvent: "Solvent Inks", nav_flexo: "Flexo Info", theme: "Dark Mode", search_title: "Search Pantone", search_placeholder: "Search Pantone code...", back: "Back", load_more: "Load More", ink_formula: "Color Formula", th_ratio: "Ratio", th_ink: "Ink", th_qty: "Qty", copy: "Copy Formula", edit: "Edit / Calibrate", add_formula: "Add Formula", export: "Export", import: "Import", filter_all: "All", filter_blue: "Blue", filter_green: "Green", filter_red: "Red/Orange", filter_yellow: "Yellow/Gold", pantone_list: "Pantone Codes List", pdf_title: "PDF Manager", drag_drop: "Drag & drop PDFs here or", browse: "Browse", solvent_info: "Solvent-based inks rely on fast-evaporating solvents...", flexo_info: "Flexography is..." },
    tr: { brand_sub: "Pantone Mürekkep Formülleri — Mürekkep Bölümü", menu: "Menü", nav_home: "Ana Sayfa", nav_pdf: "PDF'ler", nav_solvent: "Solvent", nav_flexo: "Flekso", theme: "Karanlık Mod", search_title: "Pantone Ara", search_placeholder: "Pantone kodu ara...", back: "Geri", load_more: "Daha Fazla", ink_formula: "Formül", th_ratio: "Oran", th_ink: "Mürekkep", th_qty: "Miktar", copy: "Kopyala", edit: "Düzenle", add_formula: "Formül Ekle", export: "Dışa Aktar", import: "İçe Aktar", filter_all: "Tümü", filter_blue: "Mavi", filter_green: "Yeşil", filter_red: "Kırmızı", filter_yellow: "Sarı", pantone_list: "Pantone Listesi", pdf_title: "PDF Yöneticisi", drag_drop: "PDF'leri sürükleyin", browse: "Gözat", solvent_info: "Solvent bazlı...", flexo_info: "Fleksografi..." }
};

// --- قاعدة بيانات البانتون وتركيبات حياة الحقيقية ---
const baseColors = [
    // 1. ألوان البانتون (من الـ Job Tickets)
    { code: "P.213 C", name: "Hayat Job Ticket", category: "red_orange", hex: "#C8102E", rgb: "200, 16, 46", cmyk: "0, 100, 80, 10", formula: [{c: "Magenta", p: 85}, {c: "Yellow", p: 15}] },
    { code: "P.300 C", name: "Hayat Job Ticket", category: "blue", hex: "#005EB8", rgb: "0, 94, 184", cmyk: "100, 56, 0, 0", formula: [{c: "Cyan", p: 85}, {c: "Magenta", p: 15}] },
    { code: "P.349 C", name: "Hayat Job Ticket", category: "green", hex: "#046A38", rgb: "4, 106, 56", cmyk: "100, 0, 70, 30", formula: [{c: "Cyan", p: 60}, {c: "Yellow", p: 20}, {c: "Black", p: 20}] },
    { code: "P.375 C", name: "Hayat Job Ticket", category: "green", hex: "#97D700", rgb: "151, 215, 0", cmyk: "50, 0, 100, 0", formula: [{c: "Cyan", p: 30}, {c: "Yellow", p: 70}] },
    { code: "P.226 C", name: "Hayat Job Ticket", category: "red_orange", hex: "#D0006F", rgb: "208, 0, 111", cmyk: "0, 100, 15, 0", formula: [{c: "Magenta", p: 85}, {c: "Yellow", p: 15}] },
    { code: "P.2767 C", name: "Hayat Job Ticket", category: "blue", hex: "#1C2B39", rgb: "28, 43, 57", cmyk: "0, 0, 0, 95", formula: [{c: "Black", p: 95}] },

    // 2. تركيبات الخلط الحقيقية (Calipso Batches)
    { code: "Batch 18580", name: "SW PAPIA (Real Batch)", category: "red_orange", hex: "#A52A2A", rgb: "165, 42, 42", cmyk: "0, 75, 75, 25", formula: [{c: "SW NITRO VERNIK", p: 25.98}, {c: "SW BLACK", p: 26.18}, {c: "SW GREEN", p: 5.18}, {c: "SW RHODAMINE", p: 32.19}, {c: "SW TEKNO VERNIK", p: 23.50}, {c: "SW WAX", p: 4.70}, {c: "PM", p: 3.01}, {c: "ETIL ALKOL", p: 3.01}] },
    { code: "Batch 19209", name: "MOLPEDULT (Real Batch)", category: "red_orange", hex: "#CD5C5C", rgb: "205, 92, 92", cmyk: "0, 55, 55, 20", formula: [{c: "NITRO VERNIK", p: 1.70}, {c: "SW BLUE", p: 3.04}, {c: "SW MAGENTA", p: 32.50}, {c: "SW WARM RED", p: 23.68}, {c: "TEKNO VERNIK", p: 21.76}, {c: "WAX", p: 4.35}, {c: "PM", p: 6.49}, {c: "ETIL ALKOL", p: 6.49}] },
    { code: "Batch 15542", name: "SW PE BR (Real Batch)", category: "purple", hex: "#800080", rgb: "128, 0, 128", cmyk: "0, 100, 0, 50", formula: [{c: "NITRO VERNIK", p: 40.70}, {c: "TEKNO VERNIK", p: 24.12}, {c: "SW MAGENTA", p: 13.43}, {c: "SW CARMINE", p: 12.90}, {c: "SW WAX", p: 4.82}, {c: "SW VIOLET", p: 0.49}, {c: "PM", p: 1.76}, {c: "ETIL ALKOL", p: 1.76}] },
    
    // 3. ألوان أساسية
    { code: "White", name: "White", category: "white", hex: "#FFFFFF", rgb: "255, 255, 255", cmyk: "0, 0, 0, 0", formula: [{c: "White", p: 100}] },
    { code: "Black C", name: "Black", category: "black", hex: "#2D2926", rgb: "45, 41, 38", cmyk: "0, 0, 0, 100", formula: [{c: "Black", p: 100}] }
];

let allColors = [...baseColors];

// توليد ألوان إضافية لملء الشبكة (للتجربة)
for (let i = 100; i <= 1100; i++) {
    const randomHex = `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`;
    const cats = ["blue", "green", "red_orange", "yellow"];
    const randomCat = cats[Math.floor(Math.random() * cats.length)];
    
    allColors.push({
        code: `${i} C`,
        name: `Pantone ${i}`,
        category: randomCat,
        hex: randomHex,
        rgb: `${parseInt(randomHex.slice(1,3),16)}, ${parseInt(randomHex.slice(3,5),16)}, ${parseInt(randomHex.slice(5,7),16)}`,
        cmyk: "0, 0, 0, 0",
        formula: [{c: "Cyan", p: 40}, {c: "Magenta", p: 30}, {c: "Yellow", p: 20}, {c: "Black", p: 10}]
    });
}
