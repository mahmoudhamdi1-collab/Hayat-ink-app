// --- 1. إدارة الحالة والترجمة (State & i18n) ---
const translations = {
    ar: {
        brand: "Hayat", subbrand: "Dispensing Ink", nav_home: "الرئيسية", nav_pdf: "ملفات PDF", nav_about: "عن التطبيق",
        search_title: "ابحث عن كود البانتون", search_placeholder: "ابحث بالكود أو الاسم (مثال: 186 C)...",
        ink_formula: "تركيب الحبر (Ink Formula)", qty_label: "الكمية:", table_ink: "المكوّن", table_pct: "النسبة %", table_qty: "الكمية (كجم)",
        copy_btn: "📋 نسخ التركيب", print_btn: "🖨️ طباعة", back: "رجوع", pdf_title: "إدارة الملفات (PDF)",
        drag_drop: "اسحب وأفلت ملفات PDF هنا، أو", browse: "تصفح الملفات", delete: "حذف", preview: "معاينة"
    },
    en: {
        brand: "Hayat", subbrand: "Dispensing Ink", nav_home: "Home", nav_pdf: "PDF Manager", nav_about: "About",
        search_title: "Search Pantone Code", search_placeholder: "Search by code or name (e.g. 186 C)...",
        ink_formula: "Ink Formula", qty_label: "Qty:", table_ink: "Component", table_pct: "Percentage %", table_qty: "Qty (KG)",
        copy_btn: "📋 Copy Formula", print_btn: "🖨️ Print", back: "Back", pdf_title: "PDF Manager",
        drag_drop: "Drag & drop PDF files here, or", browse: "Browse Files", delete: "Delete", preview: "Preview"
    }
};

let currentLang = localStorage.getItem('lang') || 'ar';
let currentTheme = localStorage.getItem('theme') || 'light';
let currentColor = null;
let currentQty = 1;

// --- 2. عناصر DOM ---
const dom = {
    html: document.documentElement,
    splash: document.getElementById('splash'),
    themeToggle: document.getElementById('theme-toggle'),
    langToggle: document.getElementById('lang-toggle'),
    searchInput: document.getElementById('search-input'),
    colorGrid: document.getElementById('color-grid'),
    formulaBody: document.getElementById('formula-body'),
    detailSwatch: document.getElementById('detail-swatch'),
    detailCode: document.getElementById('detail-code'),
    detailName: document.getElementById('detail-name'),
    valHex: document.getElementById('val-hex'),
    valRgb: document.getElementById('val-rgb'),
    valCmyk: document.getElementById('val-cmyk')
};

// --- 3. الوظائف الأساسية ---
function init() {
    applyTheme(currentTheme);
    applyLanguage(currentLang);
    renderGrid(pantonesData);
    setupPDFManager();
    
    // إخفاء شاشة التحميل
    setTimeout(() => {
        dom.splash.style.opacity = '0';
        setTimeout(() => dom.splash.style.display = 'none', 500);
    }, 1500);
}

// تبديل الثيم
function applyTheme(theme) {
    dom.html.setAttribute('data-theme', theme);
    dom.themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
    localStorage.setItem('theme', theme);
}
dom.themeToggle.onclick = () => {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme(currentTheme);
};

// تبديل اللغة
function applyLanguage(lang) {
    dom.html.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    dom.html.setAttribute('lang', lang);
    dom.langToggle.textContent = lang === 'ar' ? 'EN' : 'ع';
    
    // تحديث النصوص
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[lang][key]) el.textContent = translations[lang][key];
    });
    dom.searchInput.placeholder = translations[lang].search_placeholder;
    localStorage.setItem('lang', lang);
    
    if(currentColor) showColorDetail(currentColor); // تحديث التفاصيل إذا كانت مفتوحة
}
dom.langToggle.onclick = () => {
    currentLang = currentLang === 'ar' ? 'en' : 'ar';
    applyLanguage(currentLang);
};

// التنقل بين الصفحات
function navigate(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${pageId}`).classList.add('active');
    
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    if(pageId === 'home') document.querySelector('.nav-btn').classList.add('active'); // تبسيط
}

// --- 4. عرض شبكة الألوان والبحث ---
function renderGrid(data) {
    dom.colorGrid.innerHTML = '';
    if(data.length === 0) {
        dom.colorGrid.innerHTML = `<p style="grid-column: 1/-1; text-align:center;">No colors found</p>`;
        return;
    }
    
    data.slice(0, 100).forEach(color => { // عرض 100 لون لتسريع الأداء
        const card = document.createElement('div');
        card.className = 'color-card';
        card.innerHTML = `
            <div class="color-card-swatch" style="background-color: ${color.hex}"></div>
            <div class="color-card-info">
                <h4>${color.code}</h4>
                <p>${color.name}</p>
            </div>
        `;
        card.onclick = () => showColorDetail(color);
        dom.colorGrid.appendChild(card);
    });
}

// البحث الفوري
dom.searchInput.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const filtered = pantonesData.filter(c => 
        c.code.toLowerCase().includes(term) || 
        c.name.toLowerCase().includes(term)
    );
    renderGrid(filtered);
});

// --- 5. صفحة تفاصيل اللون والحاسبة ---
function showColorDetail(color) {
    currentColor = color;
    currentQty = 1; // إعادة تعيين الكمية
    
    // تعبئة البيانات
    dom.detailSwatch.style.backgroundColor = color.hex;
    dom.detailCode.textContent = color.code;
    dom.detailName.textContent = color.name;
    dom.valHex.textContent = color.hex;
    dom.valRgb.textContent = color.rgb;
    dom.valCmyk.textContent = color.cmyk;
    
    // إعادة تعيين أزرار الكمية
    document.querySelectorAll('.qty-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('.qty-btn').classList.add('active');
    
    updateFormulaTable();
    navigate('detail');
}

function setQuantity(qty) {
    currentQty = qty;
    document.querySelectorAll('.qty-btn').forEach(b => b.classList.remove('active'));
    event.target.classList.add('active');
    updateFormulaTable();
}

function updateFormulaTable() {
    if(!currentColor) return;
    dom.formulaBody.innerHTML = '';
    
    currentColor.formula.forEach(item => {
        const amount = (item.pct / 100) * currentQty;
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${item.color}</strong></td>
            <td>${item.pct}%</td>
            <td>${amount.toFixed(2)} KG</td>
        `;
        dom.formulaBody.appendChild(tr);
    });
}

function copyFormula() {
    if(!currentColor) return;
    let text = `Pantone: ${currentColor.code}\nQuantity: ${currentQty} KG\n---\n`;
    currentColor.formula.forEach(i => {
        text += `${i.color}: ${((i.pct/100)*currentQty).toFixed(2)} KG (${i.pct}%)\n`;
    });
    navigator.clipboard.writeText(text).then(() => {
        alert(currentLang === 'ar' ? 'تم نسخ التركيبة!' : 'Formula copied!');
    });
}

// --- 6. إدارة ملفات PDF باستخدام IndexedDB ---
let db;
const dbName = "HayatPDFs";
const storeName = "pdfs";

function setupPDFManager() {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = e => {
        db = e.target.result;
        if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: "id", autoIncrement: true });
        }
    };
    request.onsuccess = e => {
        db = e.target.result;
        loadPDFs();
    };

    // Drag & Drop
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', e => {
        e.preventDefault(); dropZone.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener('change', e => handleFiles(e.target.files));
}

function handleFiles(files) {
    for (let file of files) {
        if (file.type !== "application/pdf") {
            alert(currentLang === 'ar' ? 'الرجاء رفع ملفات PDF فقط.' : 'Please upload PDF files only.');
            continue;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            const tx = db.transaction(storeName, "readwrite");
            tx.objectStore(storeName).add({
                name: file.name,
                size: (file.size / 1024 / 1024).toFixed(2) + " MB",
                date: new Date().toLocaleDateString(),
                data: e.target.result // ArrayBuffer
            });
            tx.oncomplete = () => loadPDFs();
        };
        reader.readAsArrayBuffer(file);
    }
}

function loadPDFs() {
    const list = document.getElementById('pdf-list');
    list.innerHTML = '';
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    
    req.onsuccess = () => {
        if(req.result.length === 0) {
            list.innerHTML = `<p style="text-align:center; opacity:0.5;">No PDFs uploaded yet.</p>`;
            return;
        }
        req.result.forEach(file => {
            const div = document.createElement('div');
            div.className = 'pdf-item';
            div.innerHTML = `
                <div>
                    <h4>📄 ${file.name}</h4>
                    <small>${file.size} • ${file.date}</small>
                </div>
                <div class="pdf-actions">
                    <button class="btn btn-outline" onclick="previewPDF(${file.id})">${translations[currentLang].preview}</button>
                    <button class="btn btn-outline" style="color:red; border-color:red;" onclick="deletePDF(${file.id})">${translations[currentLang].delete}</button>
                </div>
            `;
            list.appendChild(div);
        });
    };
}

window.deletePDF = (id) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => loadPDFs();
};

window.previewPDF = (id) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => {
        const blob = new Blob([req.result.data], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
    };
};

// تشغيل التطبيق
window.onload = init;
