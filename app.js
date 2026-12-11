// --- 1. إعدادات الحالة العامة (State) ---
let currentLang = localStorage.getItem('hayat_lang') || 'ar';
let currentTheme = localStorage.getItem('hayat_theme') || 'light';
let currentColor = null;
let currentQty = 1;
let displayedColorsCount = 50; 
let filteredColors = [...allColors];

// --- 2. التشغيل الأولي (Init) ---
document.addEventListener('DOMContentLoaded', () => {
    applyTheme(currentTheme);
    applyLanguage(currentLang);
    renderGrid();
    setupPDFManager();
    
    document.getElementById('theme-toggle').onclick = toggleTheme;
    document.getElementById('lang-select').onchange = (e) => applyLanguage(e.target.value);
    document.getElementById('search-input').addEventListener('input', (e) => searchColor(e.target.value));
});

// --- 3. الوضع الليلي والنهاري ---
function toggleTheme() {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme(currentTheme);
    localStorage.setItem('hayat_theme', currentTheme);
}

function applyTheme(theme) {
    document.body.setAttribute('data-theme', theme);
    document.getElementById('theme-toggle').textContent = theme === 'dark' ? '☀️' : '🌙';
}

// --- 4. اللغات ---
function applyLanguage(lang) {
    currentLang = lang;
    document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', lang);
    localStorage.setItem('hayat_lang', lang);
    document.getElementById('lang-select').value = lang;
    
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[lang][key]) el.textContent = translations[lang][key];
    });
    
    document.getElementById('search-input').placeholder = translations[lang].search_placeholder;
    document.getElementById('solvent-text').textContent = translations[lang].solvent_info;
    document.getElementById('flexo-text').textContent = translations[lang].flexo_info;
}

// --- 5. التنقل والقائمة ---
function navigate(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const targetPage = document.getElementById(`page-${pageId}`);
    if(targetPage) targetPage.classList.add('active');
    window.scrollTo(0, 0);
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

// --- 6. عرض الألوان والبحث ---
function renderGrid() {
    const grid = document.getElementById('color-grid');
    grid.innerHTML = '';
    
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
    
    document.getElementById('load-more').style.display = filteredColors.length > displayedColorsCount ? 'block' : 'none';
}

function loadMoreColors() {
    displayedColorsCount += 50;
    renderGrid();
}

function searchColor(query) {
    query = query.toLowerCase();
    filteredColors = allColors.filter(c => c.code.toLowerCase().includes(query) || c.name.toLowerCase().includes(query));
    displayedColorsCount = 50; 
    renderGrid();
}

// --- 7. صفحة التفاصيل والتركيبة ---
function showDetail(color) {
    currentColor = color;
    currentQty = 1;
    
    document.getElementById('detail-swatch').style.background = color.hex;
    document.getElementById('detail-code').innerText = `Pantone ${color.code}`;
    document.getElementById('detail-name').innerText = color.name;
    document.getElementById('val-hex').innerText = color.hex;
    document.getElementById('val-rgb').innerText = color.rgb;
    document.getElementById('val-cmyk').innerText = color.cmyk;
    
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
    
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    alert(translations[currentLang].copy + ' ✅');
}

// --- 8. إدارة ملفات الـ PDF ---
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
        window.open(URL.createObjectURL(blob), '_blank');
    };
};

// --- 9. المساعد الذكي AI ---
function toggleAIChat() {
    const chatBox = document.getElementById('ai-chat-box');
    chatBox.style.display = chatBox.style.display === 'flex' ? 'none' : 'flex';
}

function handleAIKeyPress(e) {
    if (e.key === 'Enter') sendAIMessage();
}

function saveAPIKey() {
    const key = document.getElementById('api-key-input').value.trim();
    if (key) {
        localStorage.setItem('hayat_ai_key', key);
        alert('تم حفظ المفتاح بنجاح! يمكنك بدء المحادثة الآن.');
        document.getElementById('api-settings-modal').style.display = 'none';
    }
}

async function sendAIMessage() {
    const input = document.getElementById('ai-input');
    const text = input.value.trim();
    if (!text) return;

    addMessage(text, 'user');
    input.value = '';

    const apiKey = localStorage.getItem('hayat_ai_key');
    if (!apiKey) {
        addMessage("الرجاء إدخال مفتاح API أولاً من الإعدادات.", 'bot');
        document.getElementById('api-settings-modal').style.display = 'flex';
        return;
    }

    const loadingMsg = addMessage("جاري التفكير...", 'bot loading');

    try {
        // تجهيز السياق مع جزء من الألوان كمرجع
        const sampleColors = allColors.slice(0, 50).map(c => `${c.code}: ${c.name} (${c.cmyk})`).join(', ');
        const prompt = `أنت مساعد ذكي في تطبيق لخلط أحبار البانتون. أجب باختصار وبالعامية المصرية أو العربية المبسطة. 
        إليك بعض الألوان المتاحة كمرجع: ${sampleColors}. 
        سؤال المستخدم: ${text}`;

        // التعديل هنا: تمرير المفتاح في الـ Headers بدلاً من الرابط
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }]
            })
        });

        const data = await response.json();
        loadingMsg.remove();

        if (data.candidates && data.candidates[0].content.parts[0].text) {
            addMessage(data.candidates[0].content.parts[0].text, 'bot');
        } else {
            addMessage("معلش، حصلت مشكلة في الاتصال بالذكاء الاصطناعي. تأكد من صلاحية المفتاح.", 'bot');
        }

    } catch (error) {
        loadingMsg.remove();
        addMessage("خطأ في الاتصال. تأكد من اتصالك بالإنترنت.", 'bot');
        console.error(error);
    }
}

function addMessage(text, sender) {
    const msgContainer = document.getElementById('ai-chat-messages');
    const div = document.createElement('div');
    div.className = `ai-msg ${sender}`;
    div.textContent = text;
    msgContainer.appendChild(div);
    msgContainer.scrollTop = msgContainer.scrollHeight;
    return div;
}
