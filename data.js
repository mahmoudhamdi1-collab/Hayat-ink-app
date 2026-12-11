// --- Translations ---
const translations = {
    ar: { brand_sub: "قاعدة بيانات تركيبات أحبار البانتون — قسم الأحبار (حياة مصر)", menu: "القائمة", nav_home: "الرئيسية", nav_pdf: "ملفات PDF", nav_solvent: "معلومات السولفنت", nav_flexo: "معلومات الفليكسو", theme: "الوضع الليلي", search_title: "ابحث عن كود البانتون", search_placeholder: "ابحث عن كود البانتون...", back: "رجوع", load_more: "تحميل المزيد", ink_formula: "تركيب الحبر", th_ratio: "Ratio", th_ink: "Ink", th_qty: "الكمية", copy: "نسخ التركيبة", edit: "تعديل / معايرة", add_formula: "إضافة تركيبة", export: "تصدير", import: "استيراد", filter_all: "الكل", filter_blue: "أزرق وتركواز", filter_green: "أخضر", filter_red: "أحمر وبرتقالي", filter_yellow: "أصفر وذهبي", pantone_list: "قائمة أكواد البانتون", pdf_title: "إدارة ملفات الـ PDF", drag_drop: "اسحب وأفلت ملفات PDF هنا أو", browse: "تصفح الملفات", solvent_info: "أحبار السولفنت هي أحبار تعتمد على مذيبات كيميائية سريعة التبخر. تتميز بجفافها السريع جداً وقوتها على الأسطح غير المسامية مثل البلاستيك والأفلام المعدنية، مما يجعلها مثالية لتغليف المواد الغذائية.", flexo_info: "طباعة الفليكسو (Flexography) هي تقنية طباعة بارزة تستخدم ألواحاً مطاطية مرنة. تُستخدم على نطاق واسع في طباعة التغليف، الأكياس البلاستيكية، والكرتون المموج، وتتميز بسرعتها العالية وقدرتها على الطباعة على مواد متنوعة." },
    en: { brand_sub: "Pantone Ink Formulas Database — Inks Dept (Hayat Egypt)", menu: "Menu", nav_home: "Home", nav_pdf: "PDF Files", nav_solvent: "Solvent Inks", nav_flexo: "Flexo Info", theme: "Dark Mode", search_title: "Search Pantone", search_placeholder: "Search Pantone code...", back: "Back", load_more: "Load More", ink_formula: "Color Formula", th_ratio: "Ratio", th_ink: "Ink", th_qty: "Qty", copy: "Copy Formula", edit: "Edit / Calibrate", add_formula: "Add Formula", export: "Export", import: "Import", filter_all: "All", filter_blue: "Blue", filter_green: "Green", filter_red: "Red/Orange", filter_yellow: "Yellow/Gold", pantone_list: "Pantone Codes List", pdf_title: "PDF Manager", drag_drop: "Drag & drop PDFs here or", browse: "Browse", solvent_info: "Solvent-based inks...", flexo_info: "Flexography is..." },
    tr: { brand_sub: "Pantone Mürekkep Formülleri — Mürekkep Bölümü", menu: "Menü", nav_home: "Ana Sayfa", nav_pdf: "PDF'ler", nav_solvent: "Solvent", nav_flexo: "Flekso", theme: "Karanlık Mod", search_title: "Pantone Ara", search_placeholder: "Pantone kodu ara...", back: "Geri", load_more: "Daha Fazla", ink_formula: "Formül", th_ratio: "Oran", th_ink: "Mürekkep", th_qty: "Miktar", copy: "Kopyala", edit: "Düzenle", add_formula: "Formül Ekle", export: "Dışa Aktar", import: "İçe Aktar", filter_all: "Tümü", filter_blue: "Mavi", filter_green: "Yeşil", filter_red: "Kırmızı", filter_yellow: "Sarı", pantone_list: "Pantone Listesi", pdf_title: "PDF Yöneticisi", drag_drop: "PDF'leri sürükleyin", browse: "Gözat", solvent_info: "Solvent bazlı...", flexo_info: "Fleksografi..." }
};

// --- قاعدة البيانات مع التصنيفات (Category) ---
const baseColors = [
    { code: "293 C", name: "أزرق كحلي مشرق", category: "blue", hex: "#003DA5", rgb: "0, 61, 165", cmyk: "100, 80, 0, 0", formula: [{c: "Cyan", p: 90}, {c: "Magenta", p: 10}] },
    { code: "151 C", name: "برتقالي دافئ", category: "red_orange", hex: "#FF8200", rgb: "255, 130, 0", cmyk: "0, 60, 100, 0", formula: [{c: "Yellow", p: 50}, {c: "Magenta", p: 50}] },
    { code: "368 C", name: "أخضر تفاحي مشرق", category: "green", hex: "#78BE20", rgb: "120, 190, 32", cmyk: "60, 0, 100, 0", formula: [{c: "Cyan", p: 40}, {c: "Yellow", p: 60}] },
    { code: "7548 C", name: "أصفر كهرماني ذهبي", category: "yellow", hex: "#FFC72C", rgb: "255, 199, 44", cmyk: "0, 20, 90, 0", formula: [{c: "Yellow", p: 92}, {c: "Magenta", p: 5}, {c: "Black", p: 3}] },
    { code: "Cool Gray 8 C", name: "رمادي بارد متوسط", category: "gray", hex: "#888B8D", rgb: "136, 139, 141", cmyk: "0, 0, 0, 50", formula: [{c: "Black", p: 50}] },
    { code: "Black C", name: "أسود فاحم قياسي", category: "black", hex: "#2D2926", rgb: "45, 41, 38", cmyk: "0, 0, 0, 100", formula: [{c: "Black", p: 100}] },
    { code: "186 C", name: "أحمر قوي", category: "red_orange", hex: "#EF3340", rgb: "239, 51, 64", cmyk: "0, 100, 81, 4", formula: [{c: "Magenta", p: 85}, {c: "Yellow", p: 10}, {c: "Black", p: 5}] },
    { code: "286 C", name: "أزرق قوي", category: "blue", hex: "#0033A0", rgb: "0, 51, 160", cmyk: "100, 85, 5, 0", formula: [{c: "Cyan", p: 90}, {c: "Magenta", p: 8}, {c: "Black", p: 2}] },
    { code: "355 C", name: "أخضر يانع", category: "green", hex: "#009639", rgb: "0, 150, 57", cmyk: "100, 0, 100, 0", formula: [{c: "Cyan", p: 80}, {c: "Yellow", p: 20}] },
    { code: "3265 C", name: "تركواز", category: "blue", hex: "#00c1a2", rgb: "0, 193, 162", cmyk: "80, 0, 40, 0", formula: [{c: "Cyan", p: 75}, {c: "Yellow", p: 25}] },
    { code: "021 C", name: "برتقالي صارخ", category: "red_orange", hex: "#FE5000", rgb: "254, 80, 0", cmyk: "0, 75, 100, 0", formula: [{c: "Magenta", p: 45}, {c: "Yellow", p: 55}] },
    { code: "109 C", name: "أصفر ساطع", category: "yellow", hex: "#FFD100", rgb: "255, 209, 0", cmyk: "0, 10, 100, 0", formula: [{c: "Yellow", p: 90}, {c: "Magenta", p: 10}] }
];

let allColors = [...baseColors];

// إضافة ألوان عشوائية لملء القائمة (توليد 100 لون تجريبي للتصفح)
for (let i = 100; i <= 200; i++) {
    const randomHex = `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`;
    // توزيع عشوائي للتصنيفات
    const cats = ["blue", "green", "red_orange", "yellow"];
    const randomCat = cats[Math.floor(Math.random() * cats.length)];
    
    allColors.push({
        code: `${i} C`,
        name: `لون بانتون ${i}`,
        category: randomCat,
        hex: randomHex,
        rgb: `${parseInt(randomHex.slice(1,3),16)}, ${parseInt(randomHex.slice(3,5),16)}, ${parseInt(randomHex.slice(5,7),16)}`,
        cmyk: "0, 0, 0, 0",
        formula: [{c: "Cyan", p: 40}, {c: "Magenta", p: 30}, {c: "Yellow", p: 20}, {c: "Black", p: 10}]
    });
}
