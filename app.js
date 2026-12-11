// --- 1. إعدادات الحالة العامة (State) ---
let currentLang = localStorage.getItem('hayat_lang') || 'ar';
let currentTheme = localStorage.getItem('hayat_theme') || 'light';
let currentColor = null;
let currentQty = 1;
let displayedColorsCount = 50; // عرض 50 لون في المرة لتسريع التطبيق
let filteredColors = [...allColors];

// --- 2. التشغيل الأولي (Init) ---
document.addEventListener('DOMContentLoaded', () => {
    applyTheme(currentTheme);
    applyLanguage(currentLang);
    renderGrid();
    setupPDFManager();
    
    // ربط الأزرار
    document.getElementById('theme-toggle').onclick = toggleTheme;
    document.getElementById('lang-select').onchange = (e) => applyLanguage(e.target.value);
    document.getElementById('search-input').addEventListener('input', (e) => searchColor(e.target.value));
});

// --- 3. الوضع الليلي والنهاري (Theme) ---
function toggleTheme() {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme(currentTheme);
    localStorage.setItem('hayat_theme', currentTheme);
}

function applyTheme(theme) {
    document.body.setAttribute('data-theme', theme);
    document.getElementById('theme-toggle').textContent = theme === 'dark' ? '☀️' : '🌙';
}

// --- 4. اللغات (Languages) ---
function applyLanguage(lang) {
    currentLang = lang;
    document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', lang);
    localStorage.setItem('hayat_lang', lang);
    document.getElementById('lang-select').value = lang;
    
    // تحديث النصوص الثابتة
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[lang][key]) {
            el.textContent = translations[lang][key];
        }
    });
    
    // تحديث الـ Placeholder
    document.getElementById('search-input').placeholder = translations[lang].search_placeholder;
    
    // تحديث نصوص صفحات المعلومات
    document.getElementById('solvent-text').textContent = translations[lang].solvent_info;
    document.getElementById('flexo-text').textContent = translations[lang].flexo_info;
}

// --- 5. التنقل والقائمة الجانبية (Navigation) ---
function navigate(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const targetPage = document.getElementById(`page-${pageId}`);
    if(targetPage) targetPage.classList.add('active');
    window.scrollTo(0, 0);
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

// --- 6. عرض الألوان والبحث (Grid & Search) ---
function renderGrid() {
    const grid = document.getElementById('color-grid');
    grid.innerHTML = '';
    
    // قص الألوان عشان نعرض جزء منها بس في البداية
    const toRender = filteredColors.slice(0, displayedColorsCount);
    
    if (toRender.length === 0) {
        grid.innerHTML = '<p style="grid-column: 1/-1; text-align: center;">لا توجد نتائج / No results found</p>';
        document.getElementById('load-more').style.display = 'none';
        return;
    }
    
    toRender.forEach(color => {
        const card = document.createElement('div');
        card.className = 'card';
        card.onclick = () => showDetail(color);
        card.innerHTML = `
            <div class="card-color" style="background:${color.hex}"></div>
            <div class="card-info">
                <h4>${color.code}</h4>
                <p>${color.name}</p>
            </div>
        `;
        grid.appendChild(card);
    });
    
    // إظهار أو إخفاء زر "تحميل المزيد"
    const loadMoreBtn = document.getElementById('load-more');
    if (filteredColors.length > displayedColorsCount) {
        loadMoreBtn.style.display = 'block';
    } else {
        loadMoreBtn.style.display = 'none';
    }
}

function loadMoreColors() {
    displayedColorsCount += 50;
    renderGrid();
}

function searchColor(query) {
    query = query.toLowerCase();
    filteredColors = allColors.filter(c => 
        c.code.toLowerCase().includes(query) || 
        c.name.toLowerCase().includes(query)
    );
    displayedColorsCount = 50; 
    renderGrid();
}

// --- 7. صفحة التفاصيل والتركيبة (Detail View & Formula) ---
function showDetail(color) {
    currentColor = color;
    currentQty = 1;
    
    document.getElementById('detail-swatch').style.background = color.hex;
    document.getElementById('detail-code').innerText = `Pantone ${color.code}`;
    document.getElementById('detail-name').innerText = color.name;
    document.getElementById('val-hex').innerText = color.hex;
    document.getElementById('val-rgb').innerText = color.rgb;
    document.getElementById('val-cmyk').innerText = color.cmyk;
    
    // إعادة ضبط أزرار الكمية
    document.querySelectorAll('.qty-btn').forEach((btn, i) => {
        if(i === 0) btn.classList.add('active');
        else btn.classList.remove('active');
    });
    
    updateFormula();
    navigate('detail');
}

function setQty(qty, btn) {
    currentQty = qty;
    document.querySelectorAll('.qty-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    updateFormula();
}

function updateFormula() {
    const tbody = document.getElementById('formula-body');
    tbody.innerHTML = '';
    currentColor.formula.forEach(item => {
        const weight = (item.p / 100) * currentQty;
        tbody.innerHTML += `
            <tr>
                <td><strong>${item.c}</strong></td>
                <td>${item.p}%</td>
                <td>${weight.toFixed(2)} KG</td>
            </tr>
        `;
    });
}

function copyFormula() {
    let text = `Pantone: ${currentColor.code}\nQty: ${currentQty} KG\n---\n`;
    currentColor.formula.forEach(i => {
        text += `${i.c}: ${((i.p/100)*currentQty).toFixed(2)} KG (${i.p}%)\n`;
    });
    
    // طريقة النسخ للموبايل
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    
    alert(translations[currentLang].copy + ' ✅');
}

// --- 8. إدارة ملفات الـ PDF (IndexedDB) ---
let db;

function setupPDFManager() {
    const request = indexedDB.open("HayatPDFs", 1);
    
    request.onupgradeneeded = e => {
        db = e.target.result;
        if (!db.objectStoreNames.contains("pdfs")) {
            db.createObjectStore("pdfs", { keyPath: "id", autoIncrement: true });
        }
    };
    
    request.onsuccess = e => {
        db = e.target.result;
        loadPDFs();
    };

    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    
    // أحداث السحب والإفلات
    dropZone.addEventListener('dragover', e => { 
        e.preventDefault(); 
        dropZone.style.background = 'rgba(2,132,199,0.1)'; 
    });
    
    dropZone.addEventListener('dragleave', () => dropZone.style.background = 'transparent');
    
    dropZone.addEventListener('drop', e => {
        e.preventDefault(); 
        dropZone.style.background = 'transparent';
        handleFiles(e.dataTransfer.files);
    });
    
    fileInput.addEventListener('change', e => handleFiles(e.target.files));
}

function handleFiles(files) {
    for (let file of files) {
        if (file.type !== "application/pdf") {
            alert(currentLang === 'ar' ? 'الرجاء رفع ملفات PDF فقط' : 'Please upload PDF files only');
            continue;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            const tx = db.transaction("pdfs", "readwrite");
            tx.objectStore("pdfs").add({
                name: file.name,
                size: (file.size / 1024 / 1024).toFixed(2) + " MB",
                date: new Date().toLocaleDateString(),
                data: e.target.result
            });
            tx.oncomplete = () => loadPDFs();
        };
        reader.readAsArrayBuffer(file);
    }
}

function loadPDFs() {
    const list = document.getElementById('pdf-list');
    list.innerHTML = '';
    const tx = db.transaction("pdfs", "readonly");
    const req = tx.objectStore("pdfs").getAll();
    
    req.onsuccess = () => {
        if (req.result.length === 0) {
            list.innerHTML = '<p style="text-align:center; opacity:0.5; margin-top:20px;">لا توجد ملفات مرفوعة</p>';
            return;
        }
        
        req.result.forEach(file => {
            const div = document.createElement('div');
            div.className = 'pdf-item';
            div.innerHTML = `
                <div>
                    <h4 style="font-size:14px; margin-bottom:5px;">📄 ${file.name}</h4>
                    <small style="opacity:0.6;">${file.size} • ${file.date}</small>
                </div>
                <div style="display:flex; gap:5px;">
                    <button class="btn btn-outline" style="padding:8px;" onclick="previewPDF(${file.id})">👁️</button>
                    <button class="btn btn-outline" style="padding:8px; color:red; border-color:red;" onclick="deletePDF(${file.id})">🗑️</button>
                </div>
            `;
            list.appendChild(div);
        });
    };
}

window.deletePDF = (id) => {
    if(confirm('هل أنت متأكد من حذف الملف؟')) {
        const tx = db.transaction("pdfs", "readwrite");
        tx.objectStore("pdfs").delete(id);
        tx.oncomplete = () => loadPDFs();
    }
};

window.previewPDF = (id) => {
    const tx = db.transaction("pdfs", "readonly");
    const req = tx.objectStore("pdfs").get(id);
    req.onsuccess = () => {
        const blob = new Blob([req.result.data], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
    };
};
