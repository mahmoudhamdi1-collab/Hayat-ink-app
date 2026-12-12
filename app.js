// --- 1. المتغيرات الأساسية ---
let currentLang = 'ar';
let currentTheme = localStorage.getItem('hayat_theme') || 'dark';
let currentColor = null;
let currentQty = 1;
let displayedColorsCount = 50;
let filteredColors = [...allColors];
let currentCategory = 'all';

// --- 2. نظام الصلاحيات (Phase 2) ---
const ADMIN_USER = "admin";
const ADMIN_PASS = "1234";

function checkAuth() {
    const role = localStorage.getItem('hayat_role');
    const loginOverlay = document.getElementById('login-overlay');
    
    if (role === 'admin') {
        document.body.classList.add('is-admin');
        document.getElementById('user-role-badge').innerText = 'مدير النظام';
        document.getElementById('user-role-badge').style.color = 'var(--accent)';
        if(loginOverlay) loginOverlay.style.display = 'none';
    } else if (role === 'user') {
        document.body.classList.remove('is-admin');
        document.getElementById('user-role-badge').innerText = 'موظف / فني';
        document.getElementById('user-role-badge').style.color = 'var(--text-muted)';
        if(loginOverlay) loginOverlay.style.display = 'none';
    } else {
        if(loginOverlay) loginOverlay.style.display = 'flex';
    }
}

function handleLogin() {
    const user = document.getElementById('login-user').value.trim();
    const pass = document.getElementById('login-pass').value.trim();
    
    if (user === ADMIN_USER && pass === ADMIN_PASS) {
        localStorage.setItem('hayat_role', 'admin');
        checkAuth();
    } else {
        alert("بيانات الدخول غير صحيحة! (للمدير: admin / 1234)");
    }
}

function loginAsUser() {
    localStorage.setItem('hayat_role', 'user');
    checkAuth();
}

function handleLogout() {
    localStorage.removeItem('hayat_role');
    window.location.reload();
}

// --- 3. التشغيل الأولي ---
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    
    setTimeout(() => {
        const splash = document.getElementById('splash-screen');
        if(splash) splash.classList.add('hide');
    }, 1500);

    // تفعيل الثيم
    if (currentTheme === 'light') document.body.classList.add('light-mode');
    updateThemeIcon();

    renderList();
    setupPDFManager();
    
    // ربط الأحداث
    document.getElementById('search-input').addEventListener('input', (e) => searchColor(e.target.value));
});

// --- 4. الوضع الليلي والنهاري ---
function toggleTheme() {
    const isLight = document.body.classList.toggle('light-mode');
    localStorage.setItem('hayat_theme', isLight ? 'light' : 'dark');
    updateThemeIcon();
}

function updateThemeIcon() {
    const btn = document.getElementById('theme-toggle');
    if(!btn) return;
    if (document.body.classList.contains('light-mode')) {
        btn.innerHTML = '🌙 <span>الوضع الليلي</span>';
    } else {
        btn.innerHTML = '☀️ <span>الوضع النهاري</span>';
    }
}

// --- 5. التنقل ---
function navigate(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const page = document.getElementById(`page-${pageId}`);
    if(page) page.classList.add('active');
    window.scrollTo(0, 0);
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebar-overlay').classList.toggle('active');
}

// --- 6. عرض القائمة ---
function renderList() {
    const list = document.getElementById('color-list');
    list.innerHTML = '';
    
    let displayData = filteredColors;
    if (currentCategory !== 'all') displayData = filteredColors.filter(c => c.category === currentCategory);

    const toRender = displayData.slice(0, displayedColorsCount);
    document.getElementById('color-count').textContent = displayData.length;

    if (toRender.length === 0) {
        list.innerHTML = '<p style="text-align:center; padding: 20px;">لا توجد نتائج</p>';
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

function loadMoreColors() { displayedColorsCount += 50; renderList(); }

function searchColor(query) {
    query = query.toLowerCase();
    filteredColors = allColors.filter(c => c.code.toLowerCase().includes(query) || c.name.toLowerCase().includes(query));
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

// --- 7. صفحة التفاصيل والتركيبة ---
function showDetail(color) {
    currentColor = color;
    currentQty = 1;
    
    document.getElementById('detail-code').innerText = `PANTONE ${color.code}`;
    document.getElementById('detail-name').innerText = color.name;
    
    const colorBox = document.getElementById('detail-color-box');
    colorBox.style.background = color.hex;
    
    const r = parseInt(color.hex.slice(1,3),16), g = parseInt(color.hex.slice(3,5),16), b = parseInt(color.hex.slice(5,7),16);
    colorBox.style.color = ((r * 0.299 + g * 0.587 + b * 0.114) > 186) ? '#000' : '#fff';
    
    document.getElementById('val-hex').innerText = color.hex;
    document.getElementById('val-rgb').innerText = color.rgb;
    document.getElementById('val-cmyk').innerText = color.cmyk;
    
    document.querySelectorAll('.qty-btn').forEach((btn, i) => {
        btn.classList.toggle('active', i === 0);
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
        tbody.innerHTML += `<tr><td>${item.p}%</td><td><strong>${item.c}</strong></td><td>${weight.toFixed(2)} KG</td></tr>`;
    });
}

function copyFormula() {
    let text = `PANTONE: ${currentColor.code}\nQty: ${currentQty} KG\n---\n`;
    currentColor.formula.forEach(i => text += `${i.c}: ${((i.p/100)*currentQty).toFixed(2)} KG (${i.p}%)\n`);
    navigator.clipboard.writeText(text).then(() => alert('تم النسخ بنجاح!'));
}

// --- 8. الأدوات (للمدير) ---
function exportData() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(allColors));
    const a = document.createElement('a');
    a.href = dataStr; a.download = "hayat_pantones.json";
    document.body.appendChild(a); a.click(); a.remove();
}
function importData(e) { alert('سيتم تفعيل الاستيراد قريباً'); }

// --- 9. إدارة PDF ---
let db;
function setupPDFManager() {
    const request = indexedDB.open("HayatPDFs", 1);
    request.onupgradeneeded = e => {
        db = e.target.result;
        if (!db.objectStoreNames.contains("pdfs")) db.createObjectStore("pdfs", { keyPath: "id", autoIncrement: true });
    };
    request.onsuccess = e => { db = e.target.result; loadPDFs(); };
    document.getElementById('file-input')?.addEventListener('change', e => handleFiles(e.target.files));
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
    db.transaction("pdfs", "readonly").objectStore("pdfs").getAll().onsuccess = (e) => {
        e.target.result.forEach(file => {
            list.innerHTML += `<div class="pdf-item"><h4>📄 ${file.name}</h4><span>${file.size}</span></div>`;
        });
    };
}

// --- 10. الذكاء الاصطناعي والصوت (Phase 3) ---
let currentImageBase64 = null, currentImageMime = null, recognition = null, isRecording = false;

function toggleAIChat() {
    const chatBox = document.getElementById('ai-chat-box');
    chatBox.style.display = chatBox.style.display === 'flex' ? 'none' : 'flex';
}

function handleAIKeyPress(e) { if (e.key === 'Enter') sendAIMessage(); }

function saveAPIKey() {
    const key = document.getElementById('api-key-input').value.trim();
    if (key) { 
        // تشفير بسيط للـ Key (Base64) لمنع العين المجردة للموظف العادي
        localStorage.setItem('hayat_ai_key_sec', btoa(key)); 
        document.getElementById('api-settings-modal').style.display = 'none'; 
        alert('تم حفظ المفتاح بنجاح!'); 
    }
}

function getAPIKey() {
    const sec = localStorage.getItem('hayat_ai_key_sec');
    return sec ? atob(sec) : null;
}

// التقاط الصورة ومطابقة الألوان
function handleImageCapture(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            const MAX_WIDTH = 600;
            const scale = MAX_WIDTH / img.width;
            canvas.width = MAX_WIDTH; canvas.height = img.height * scale;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            
            const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
            currentImageBase64 = dataUrl.split(',')[1];
            currentImageMime = 'image/jpeg';
            
            addMessage("📷 تم التقاط الصورة، جاري تحليل اللون...", 'user');
            analyzeColorFromImage(); // استدعاء دالة المطابقة
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

// خوارزمية مطابقة الألوان (Color Matching)
function hexToRgb(hex) {
    let result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : null;
}

function getClosestColors(targetHex, topCount = 3) {
    const targetRgb = hexToRgb(targetHex);
    if(!targetRgb) return [];

    const distances = allColors.map(color => {
        const cRgb = hexToRgb(color.hex);
        if(!cRgb) return { color, dist: 999999 };
        const dist = Math.sqrt(Math.pow(targetRgb.r - cRgb.r, 2) + Math.pow(targetRgb.g - cRgb.g, 2) + Math.pow(targetRgb.b - cRgb.b, 2));
        return { color, dist };
    });

    distances.sort((a, b) => a.dist - b.dist);
    return distances.slice(0, topCount).map(d => d.color);
}

async function analyzeColorFromImage() {
    const apiKey = getAPIKey();
    if (!apiKey) {
        addMessage("لا يمكن تحليل الصورة بدون مفتاح API. يرجى إدخاله من الإعدادات.", 'bot');
        return;
    }
    
    const loading = addMessage("جاري استخراج كود اللون...", 'bot loading');
    
    try {
        // نطلب من الـ AI استخراج HEX فقط
        const prompt = "Analyze this image and return ONLY the HEX color code (e.g., #FF0000) of the most dominant color. No text, no explanations.";
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`, {
            method: 'POST', 
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: currentImageMime, data: currentImageBase64 } }] }] })
        });
        
        const data = await res.json();
        loading.remove();
        currentImageBase64 = null; 
        
        if(data.candidates && data.candidates[0].content.parts[0].text) {
            let aiText = data.candidates[0].content.parts[0].text;
            // استخراج كود HEX من نص الـ AI
            const hexMatch = aiText.match(/#([0-9A-Fa-f]{6})/);
            
            if (hexMatch) {
                const extractedHex = hexMatch[0];
                const closest = getClosestColors(extractedHex, 3);
                
                // عرض النتائج
                let matchHtml = `<div>تم استخراج اللون <strong>${extractedHex}</strong>.<br>أقرب أكواد بانتون في قاعدة بياناتنا:</div><br>`;
                closest.forEach(c => {
                    matchHtml += `<div class="match-card" onclick="showDetailFromChat('${c.code}')">
                        <div class="match-color" style="background:${c.hex}"></div>
                        <div><strong>PANTONE ${c.code}</strong> - ${c.name}</div>
                    </div>`;
                });
                addMessage(matchHtml, 'bot', true); // true = يسمح بـ HTML
            } else {
                addMessage("لم أتمكن من التعرف على كود اللون من الصورة. جرب صورة أوضح وإضاءة أفضل.", 'bot');
            }
        } else {
            addMessage("حدث خطأ في تحليل الصورة.", 'bot');
        }
    } catch (error) { 
        loading.remove(); 
        addMessage("خطأ في الاتصال بالإنترنت.", 'bot'); 
    }
}

// فتح اللون من داخل الشات
window.showDetailFromChat = (code) => {
    const color = allColors.find(c => c.code === code);
    if(color) {
        showDetail(color);
        // إغلاق الشات
        document.getElementById('ai-chat-box').style.display = 'none';
    }
};

// الأوامر الصوتية (Voice Commands)
function startVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return alert("متصفحك لا يدعم المايك.");

    const micBtn = document.getElementById('mic-btn');
    const aiInput = document.getElementById('ai-input');

    if (isRecording) {
        recognition.stop();
        return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = 'ar-EG'; // يمكن تغييرها ديناميكياً
    recognition.interimResults = false;

    recognition.onstart = function() {
        isRecording = true;
        micBtn.classList.add('recording');
        aiInput.placeholder = "جاري الاستماع...";
    };

    recognition.onresult = function(event) {
        const transcript = event.results[0][0].transcript;
        aiInput.value = transcript;
        isRecording = false;
        micBtn.classList.remove('recording');
        aiInput.placeholder = "اكتب أو استخدم المايك...";
        
        // تحليل الأمر الصوتي (Phase 3)
        parseVoiceCommand(transcript);
    };

    recognition.onerror = function() {
        isRecording = false;
        micBtn.classList.remove('recording');
        aiInput.placeholder = "اكتب أو استخدم المايك...";
    };

    recognition.onend = function() {
        isRecording = false;
        micBtn.classList.remove('recording');
    };

    recognition.start();
}

function parseVoiceCommand(text) {
    // 1. البحث عن كود بانتون (أرقام)
    const pantoneMatch = text.match(/(\d{3,4})\s*([A-Za-z]?)/); 
    
    // 2. البحث عن كمية (رقم متبوع بكيلو أو كجم)
    const qtyMatch = text.match(/(\d+)\s*(كيلو|كجم|كج|kg|kilo)/i);

    if (pantoneMatch) {
        const code = pantoneMatch[1] + (pantoneMatch[2] ? ' ' + pantoneMatch[2].toUpperCase() : '');
        const color = allColors.find(c => c.code.includes(pantoneMatch[1]));
        
        if (color) {
            let qty = 1;
            if (qtyMatch) qty = parseInt(qtyMatch[1]);

            // فتح اللون فوراً
            showDetail(color);
            if (qty > 0) {
                // تغيير الكمية أوتوماتيك
                const qtyBtn = Array.from(document.querySelectorAll('.qty-btn')).find(b => b.innerText.includes(qty.toString()));
                if(qtyBtn) setQty(qty, qtyBtn);
                else {
                    currentQty = qty;
                    document.querySelectorAll('.qty-btn').forEach(b => b.classList.remove('active'));
                    updateFormula();
                }
            }
            addMessage(`تم فتح البانتون ${color.code} بحجم ${qty} كجم.`, 'bot');
            document.getElementById('ai-chat-box').style.display = 'none';
            return;
        }
    }
    
    // لو ملقاش كود مباشر، يبعت الكلام للـ AI يرد عليه
    sendAIMessage();
}

async function sendAIMessage() {
    const input = document.getElementById('ai-input');
    const text = input.value.trim();
    if (!text) return;

    addMessage(text, 'user');
    input.value = '';
    
    const apiKey = getAPIKey();
    if (!apiKey) { 
        addMessage("الرجاء إدخال مفتاح API أولاً من الإعدادات (للمدير فقط).", 'bot'); 
        return; 
    }
    
    const loading = addMessage("جاري التفكير...", 'bot loading');
    
    try {
        const prompt = `أنت مساعد ذكي في مصنع أحبار. أجب باختصار بالعربية. سؤال المستخدم: ${text}`;
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`, {
            method: 'POST', 
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        });
        
        const data = await res.json();
        loading.remove();
        
        if(data.candidates && data.candidates[0].content.parts[0].text) {
            addMessage(data.candidates[0].content.parts[0].text, 'bot');
        } else {
            addMessage(`❌ خطأ: ${data.error?.message || 'غير معروف'}`, 'bot');
        }
    } catch (error) { 
        loading.remove(); 
        addMessage(`❌ خطأ في الاتصال.`, 'bot'); 
    }
}

function addMessage(content, sender, isHtml = false) {
    const msgContainer = document.getElementById('ai-chat-messages');
    if(!msgContainer) return null;
    const div = document.createElement('div');
    div.className = `ai-msg ${sender}`;
    if(isHtml) div.innerHTML = content;
    else div.textContent = content;
    msgContainer.appendChild(div);
    msgContainer.scrollTop = msgContainer.scrollHeight;
    return div;
}
