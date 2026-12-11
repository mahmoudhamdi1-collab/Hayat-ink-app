// --- 1. إعدادات الحالة ---
let currentLang = localStorage.getItem('hayat_lang') || 'ar';
let currentColor = null;
let currentQty = 1;
let displayedColorsCount = 50; 
let filteredColors = [...allColors];
let currentCategory = 'all';

// --- 2. التشغيل الأولي ---
document.addEventListener('DOMContentLoaded', () => {
    // إخفاء شاشة الترحيب بعد 2.5 ثانية
    setTimeout(() => {
        const splash = document.getElementById('splash-screen');
        if(splash) splash.classList.add('hide');
    }, 2500);

    applyLanguage(currentLang);
    renderList();
    setupPDFManager();
    
    document.getElementById('lang-select').onchange = (e) => applyLanguage(e.target.value);
    document.getElementById('search-input').addEventListener('input', (e) => searchColor(e.target.value));
});

// --- 3. اللغات ---
function applyLanguage(lang) {
    currentLang = lang;
    document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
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

// --- 4. التنقل والقائمة الجانبية ---
function navigate(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const page = document.getElementById(`page-${pageId}`);
    if(page) page.classList.add('active');
    window.scrollTo(0, 0);
}

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if(sidebar && overlay) {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('active');
    }
}

// --- 5. عرض القائمة (List View) ---
function renderList() {
    const list = document.getElementById('color-list');
    if(!list) return;
    
    list.innerHTML = '';
    
    let displayData = filteredColors;
    if (currentCategory !== 'all') {
        displayData = filteredColors.filter(c => c.category === currentCategory);
    }

    const toRender = displayData.slice(0, displayedColorsCount);
    const countEl = document.getElementById('color-count');
    if(countEl) countEl.textContent = displayData.length;

    if (toRender.length === 0) {
        list.innerHTML = '<p style="text-align:center; padding: 20px; color: var(--text-muted);">لا توجد نتائج</p>';
        document.getElementById('load-more').style.display = 'none';
        return;
    }
    
    toRender.forEach(color => {
        const item = document.createElement('div');
        item.className = 'color-item';
        item.onclick = () => showDetail(color);
        item.innerHTML = `
            <div class="item-info">
                <div class="item-code">PANTONE ${color.code}</div>
                <div class="item-name-ar">${color.name}</div>
            </div>
            <div class="item-swatch" style="background:${color.hex}"></div>
        `;
        list.appendChild(item);
    });
    
    document.getElementById('load-more').style.display = displayData.length > displayedColorsCount ? 'block' : 'none';
}

function loadMoreColors() {
    displayedColorsCount += 50;
    renderList();
}

function searchColor(query) {
    query = query.toLowerCase();
    filteredColors = allColors.filter(c => 
        c.code.toLowerCase().includes(query) || 
        c.name.toLowerCase().includes(query)
    );
    displayedColorsCount = 50; 
    renderList();
}

function filterCategory(cat, btn) {
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = cat;
    displayedColorsCount = 50;
    renderList();
}

// --- 6. Bottom Sheet (التفاصيل) ---
function showDetail(color) {
    currentColor = color;
    currentQty = 1;
    
    document.getElementById('detail-code').innerText = `PANTONE ${color.code}`;
    document.getElementById('detail-name').innerText = color.name;
    
    const colorBox = document.getElementById('detail-color-box');
    colorBox.style.background = color.hex;
    
    const r = parseInt(color.hex.slice(1,3),16), g = parseInt(color.hex.slice(3,5),16), b = parseInt(color.hex.slice(5,7),16);
    const isLight = (r * 0.299 + g * 0.587 + b * 0.114) > 186;
    colorBox.style.color = isLight ? '#000' : '#fff';
    
    document.getElementById('val-hex').innerText = color.hex;
    document.getElementById('val-rgb').innerText = color.rgb;
    document.getElementById('val-cmyk').innerText = color.cmyk;
    
    document.querySelectorAll('.qty-btn').forEach((btn, i) => {
        if(i === 0) btn.classList.add('active');
        else btn.classList.remove('active');
    });
    
    updateFormula();
    
    document.getElementById('bottom-sheet').classList.add('open');
    document.getElementById('sheet-overlay').classList.add('active');
}

function closeDetail() {
    document.getElementById('bottom-sheet').classList.remove('open');
    document.getElementById('sheet-overlay').classList.remove('active');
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
                <td>${item.p}%</td>
                <td><strong>${item.c}</strong></td>
                <td>${weight.toFixed(2)} KG</td>
            </tr>
        `;
    });
}

function copyFormula() {
    let text = `PANTONE: ${currentColor.code}\nQty: ${currentQty} KG\n---\n`;
    currentColor.formula.forEach(i => {
        text += `${i.c}: ${((i.p/100)*currentQty).toFixed(2)} KG (${i.p}%)\n`;
    });
    navigator.clipboard.writeText(text).then(() => alert('تم النسخ بنجاح!'));
}

// --- 7. (الميزات الإضافية: استيراد وتصدير) ---
function exportData() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(allColors));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "hayat_pantones.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
}

function importData(event) {
    alert('سيتم تفعيل الاستيراد قريباً');
}

// --- 8. إدارة PDF ---
let db;
function setupPDFManager() {
    const request = indexedDB.open("HayatPDFs", 1);
    request.onupgradeneeded = e => {
        db = e.target.result;
        if (!db.objectStoreNames.contains("pdfs")) db.createObjectStore("pdfs", { keyPath: "id", autoIncrement: true });
    };
    request.onsuccess = e => { db = e.target.result; loadPDFs(); };
    
    const fileInput = document.getElementById('file-input');
    if(fileInput) fileInput.addEventListener('change', e => handleFiles(e.target.files));
}

function handleFiles(files) {
    for (let file of files) {
        if (file.type !== "application/pdf") continue;
        const reader = new FileReader();
        reader.onload = (e) => {
            const tx = db.transaction("pdfs", "readwrite");
            tx.objectStore("pdfs").add({ name: file.name, size: (file.size/1024/1024).toFixed(2)+" MB", data: e.target.result });
            tx.oncomplete = () => loadPDFs();
        };
        reader.readAsArrayBuffer(file);
    }
}

function loadPDFs() {
    const list = document.getElementById('pdf-list');
    if(!list) return;
    list.innerHTML = '';
    const tx = db.transaction("pdfs", "readonly");
    tx.objectStore("pdfs").getAll().onsuccess = (e) => {
        e.target.result.forEach(file => {
            list.innerHTML += `<div class="pdf-item"><h4>📄 ${file.name}</h4><span>${file.size}</span></div>`;
        });
    };
}

// --- 9. المساعد الذكي AI ---
function toggleAIChat() {
    const chatBox = document.getElementById('ai-chat-box');
    if(chatBox) chatBox.style.display = chatBox.style.display === 'flex' ? 'none' : 'flex';
}

function handleAIKeyPress(e) { 
    if (e.key === 'Enter') sendAIMessage(); 
}

function saveAPIKey() {
    const key = document.getElementById('api-key-input').value.trim();
    if (key) { 
        localStorage.setItem('hayat_ai_key', key); 
        document.getElementById('api-settings-modal').style.display = 'none'; 
        alert('تم حفظ المفتاح بنجاح!'); 
    }
}

async function sendAIMessage() {
    const input = document.getElementById('ai-input');
    const text = input.value.trim();
    if (!text) return;

    addMessage(text, 'user'); 
    input.value = '';
    
    const apiKey = localStorage.getItem('hayat_ai_key');
    
    if (!apiKey || apiKey.trim() === '') { 
        addMessage("الرجاء إدخال مفتاح API أولاً من الإعدادات.", 'bot'); 
        document.getElementById('api-settings-modal').style.display = 'flex'; 
        return; 
    }
    
    const loading = addMessage("جاري التفكير...", 'bot loading');
    
    try {
        // جلب عينة من الألوان لإعطائها كسياق للمساعد
        const sampleColors = allColors.slice(0, 20).map(c => `${c.code}: ${c.name}`).join(', ');
        const prompt = `أنت مساعد ذكي في تطبيق لخلط أحبار البانتون. أجب باختصار وبالعامية المصرية. الألوان المتاحة تتضمن: ${sampleColors}. سؤال المستخدم: ${text}`;

        // استخدام المفتاح في الـ Header
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent`, {
            method: 'POST', 
            headers: { 
                'Content-Type': 'application/json', 
                'x-goog-api-key': apiKey 
            },
            body: JSON.stringify({ 
                contents: [{ parts: [{ text: prompt }] }] 
            })
        });
        
        const data = await res.json();
        loading.remove();
        
        // التحقق من وجود الرد
        if(data.candidates && data.candidates[0].content.parts[0].text) {
            addMessage(data.candidates[0].content.parts[0].text, 'bot');
        } else {
            // إظهار رسالة الخطأ الحقيقية من جوجل
            let errorMsg = "خطأ غير معروف";
            if(data.error && data.error.message) {
                errorMsg = data.error.message;
            }
            addMessage(`❌ خطأ من جوجل: ${errorMsg}`, 'bot');
        }
    } catch (error) { 
        loading.remove(); 
        addMessage(`❌ خطأ في الاتصال: ${error.message}`, 'bot'); 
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
