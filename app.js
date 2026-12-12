// --- 1. المتغيرات الأساسية ---
let currentTheme = localStorage.getItem('hayat_theme') || 'dark';
let currentColor = null;
let currentQty = 1;
let displayedColorsCount = 50;
let filteredColors = [...allColors];
let currentCategory = 'all';

// --- 2. دوال مساعدة (Security) ---
function escapeHTML(str) {
    if (!str) return '';
    return String(str).replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag]));
}

// --- 3. نظام الصلاحيات ---
const ADMIN_USER = "admin";
const ADMIN_PASS = "1234"; // Hardcoded for demo. In production, use a backend.

function checkAuth() {
    const role = localStorage.getItem('hayat_role');
    const loginOverlay = document.getElementById('login-overlay');
    const htmlEl = document.documentElement;
    
    if (role === 'admin') {
        htmlEl.classList.add('is-admin');
        const badge = document.getElementById('user-role-badge');
        if(badge) { badge.innerText = 'مدير النظام'; badge.style.color = 'var(--accent-light)'; }
        if(loginOverlay) loginOverlay.style.display = 'none';
    } else if (role === 'user') {
        htmlEl.classList.remove('is-admin');
        const badge = document.getElementById('user-role-badge');
        if(badge) { badge.innerText = 'موظف / فني'; badge.style.color = 'var(--text-muted)'; }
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
        alert("بيانات الدخول غير صحيحة!");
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

// --- 4. التشغيل الأولي ---
window.addEventListener('load', () => {
    // إخفاء شاشة الترحيب
    const splash = document.getElementById('splash-screen');
    if(splash) {
        splash.style.opacity = '0';
        setTimeout(() => splash.style.display = 'none', 500);
    }

    // تطبيق الثيم
    if (currentTheme === 'light') document.documentElement.classList.add('light-mode');
    updateThemeIcon();

    checkAuth();
    
    // رسالة الترحيب
    const chatMessages = document.getElementById('ai-chat-messages');
    if (chatMessages) {
        chatMessages.innerHTML = `<div class="ai-msg bot">أهلاً بك! أنا مساعدك الذكي. يمكنك سؤالي شفهياً، أو تصوير لون لأخبرك بأقرب كود بانتون له.</div>`;
    }

    renderList();
    setupPDFManager();
    
    document.getElementById('search-input').addEventListener('input', (e) => searchColor(e.target.value));
});

// --- 5. الوضع الليلي ---
function toggleTheme() {
    const isLight = document.documentElement.classList.toggle('light-mode');
    localStorage.setItem('hayat_theme', isLight ? 'light' : 'dark');
    updateThemeIcon();
}

function updateThemeIcon() {
    const btn = document.getElementById('theme-toggle');
    if(!btn) return;
    if (document.documentElement.classList.contains('light-mode')) {
        btn.innerHTML = '🌙 <span>التبديل للوضع الليلي</span>';
    } else {
        btn.innerHTML = '☀️ <span>التبديل للوضع النهاري</span>';
    }
}

// --- 6. التنقل ---
function navigate(pageId) {
    if (pageId === 'pdf' && !document.documentElement.classList.contains('is-admin')) {
        alert("عذراً، هذه الصفحة مخصصة للمدير فقط.");
        return;
    }

    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const page = document.getElementById(`page-${pageId}`);
    if(page) page.classList.add('active');
    window.scrollTo(0, 0);
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebar-overlay').classList.toggle('active');
}

// --- 7. عرض القائمة والبحث ---
function renderList() {
    const list = document.getElementById('color-list');
    if(!list) return;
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
    
    const fragment = document.createDocumentFragment();
    toRender.forEach(color => {
        const item = document.createElement('div');
        item.className = 'color-item';
        item.setAttribute('tabindex', '0');
        item.onclick = () => showDetail(color);
        item.onkeydown = (e) => { if(e.key === 'Enter') showDetail(color); };
        
        // Safe DOM creation
        const infoDiv = document.createElement('div');
        infoDiv.className = 'item-info';
        
        const codeDiv = document.createElement('div');
        codeDiv.className = 'item-code';
        codeDiv.textContent = `PANTONE ${color.code}`;
        
        const nameDiv = document.createElement('div');
        nameDiv.className = 'item-name-ar';
        nameDiv.textContent = color.name;
        
        infoDiv.appendChild(codeDiv);
        infoDiv.appendChild(nameDiv);
        
        const swatch = document.createElement('div');
        swatch.className = 'item-swatch';
        swatch.style.background = color.hex;
        
        item.appendChild(infoDiv);
        item.appendChild(swatch);
        fragment.appendChild(item);
    });
    
    list.appendChild(fragment);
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

// --- 8. التفاصيل والتركيبة ---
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
    
    let totalPct = 0;
    let html = '';
    
    currentColor.formula.forEach(item => {
        totalPct += item.p;
        const weight = (item.p / 100) * currentQty;
        html += `<tr>
            <td>${item.p}%</td>
            <td><strong>${escapeHTML(item.c)}</strong></td>
            <td>${weight.toFixed(2)} KG</td>
        </tr>`;
    });
    
    tbody.innerHTML = html;
    
    // Warning if percentages don't sum to 100
    const warningEl = document.getElementById('formula-warning');
    if (Math.abs(totalPct - 100) > 0.1) {
        warningEl.style.display = 'block';
    } else {
        warningEl.style.display = 'none';
    }
}

function copyFormula() {
    let text = `PANTONE: ${currentColor.code}\nQty: ${currentQty} KG\n---\n`;
    currentColor.formula.forEach(i => text += `${i.c}: ${((i.p/100)*currentQty).toFixed(2)} KG (${i.p}%)\n`);
    
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text)
            .then(() => alert('تم النسخ بنجاح!'))
            .catch(() => alert('فشل النسخ، يرجى المحاولة يدوياً.'));
    } else {
        // Fallback
        const textArea = document.createElement("textarea");
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        try { document.execCommand('copy'); alert('تم النسخ!'); } 
        catch (err) { alert('فشل النسخ'); }
        document.body.removeChild(textArea);
    }
}

// --- 9. الأدوات (للمدير) ---
function exportData() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(allColors));
    const a = document.createElement('a');
    a.href = dataStr; a.download = "hayat_pantones_backup.json";
    document.body.appendChild(a); a.click(); a.remove();
}

function importData(event) {
    const file = event.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const imported = JSON.parse(e.target.result);
            if(Array.isArray(imported) && imported.length > 0) {
                allColors = imported;
                filteredColors = [...allColors];
                renderList();
                alert('تم استيراد البيانات بنجاح!');
            } else {
                alert('ملف غير صالح.');
            }
        } catch(err) {
            alert('خطأ في قراءة الملف.');
        }
    };
    reader.readAsText(file);
}

// --- 10. إدارة PDF ---
let db;
function setupPDFManager() {
    const request = indexedDB.open("HayatPDFs", 1);
    request.onupgradeneeded = e => {
        db = e.target.result;
        if (!db.objectStoreNames.contains("pdfs")) db.createObjectStore("pdfs", { keyPath: "id", autoIncrement: true });
    };
    request.onsuccess = e => { db = e.target.result; loadPDFs(); };
    request.onerror = e => console.error("IndexedDB error", e);
    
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
            const item = document.createElement('div');
            item.className = 'pdf-item';
            
            const title = document.createElement('span');
            title.textContent = `📄 ${file.name} (${file.size})`;
            title.style.fontWeight = 'bold';
            title.style.fontSize = '13px';
            
            const actions = document.createElement('div');
            
            const delBtn = document.createElement('button');
            delBtn.innerHTML = '🗑️';
            delBtn.onclick = () => {
                if(confirm('حذف الملف؟')) {
                    const tx = db.transaction("pdfs", "readwrite");
                    tx.objectStore("pdfs").delete(file.id);
                    tx.oncomplete = () => loadPDFs();
                }
            };
            
            actions.appendChild(delBtn);
            item.appendChild(title);
            item.appendChild(actions);
            list.appendChild(item);
        });
    };
}

// --- 11. الذكاء الاصطناعي والصوت ---
let currentImageBase64 = null, currentImageMime = null, recognition = null, isRecording = false;

function toggleAIChat() {
    const chatBox = document.getElementById('ai-chat-box');
    chatBox.style.display = chatBox.style.display === 'flex' ? 'none' : 'flex';
}

function handleAIKeyPress(e) { 
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendAIMessage(); 
    }
}

function saveAPIKey() {
    const key = document.getElementById('api-key-input').value.trim();
    if (key) { 
        localStorage.setItem('hayat_ai_key_sec', btoa(key)); 
        document.getElementById('api-settings-modal').style.display = 'none'; 
        alert('تم حفظ المفتاح.'); 
    }
}

function getAPIKey() {
    const sec = localStorage.getItem('hayat_ai_key_sec');
    return sec ? atob(sec) : null;
}

function handleImageCapture(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onerror = () => addMessage("❌ خطأ في قراءة الصورة.", 'bot');
        img.onload = function() {
            const canvas = document.createElement('canvas');
            // Resize only if larger than 600, don't upscale
            const MAX_WIDTH = 600;
            const scale = Math.min(1, MAX_WIDTH / img.width);
            canvas.width = img.width * scale; 
            canvas.height = img.height * scale;
            
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            
            const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
            currentImageBase64 = dataUrl.split(',')[1];
            currentImageMime = 'image/jpeg';
            
            addMessage("📷 تم التقاط الصورة، جاري تحليل اللون...", 'user');
            analyzeColorFromImage();
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function hexToRgb(hex) {
    let result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : null;
}

function getClosestColors(targetHex, topCount = 3) {
    const targetRgb = hexToRgb(targetHex);
    if(!targetRgb) return [];

    // Euclidean distance (approximate)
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
        addMessage("لا يمكن تحليل الصورة بدون مفتاح API. (للمدير)", 'bot');
        return;
    }
    
    const loading = addMessage("جاري استخراج كود اللون...", 'bot loading');
    
    try {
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
            const hexMatch = aiText.match(/#([0-9A-Fa-f]{6})/);
            
            if (hexMatch) {
                const extractedHex = hexMatch[0];
                const closest = getClosestColors(extractedHex, 3);
                
                let matchHtml = `<div>اللون المستخرج: <strong>${extractedHex}</strong><br>أقرب أكواد:</div><br>`;
                closest.forEach(c => {
                    // XSS Fix: using escapeHTML and onclick via data attribute
                    matchHtml += `<div class="match-card" data-code="${escapeHTML(c.code)}" onclick="showDetailFromChat(this.dataset.code)">
                        <div class="match-color" style="background:${escapeHTML(c.hex)}"></div>
                        <div><strong>PANTONE ${escapeHTML(c.code)}</strong> - ${escapeHTML(c.name)}</div>
                    </div>`;
                });
                addMessage(matchHtml, 'bot', true);
            } else {
                addMessage("لم أتمكن من التعرف على كود اللون من الصورة.", 'bot');
            }
        } else {
            addMessage("حدث خطأ في تحليل الصورة.", 'bot');
        }
    } catch (error) { 
        loading.remove(); 
        addMessage("خطأ في الاتصال بالإنترنت.", 'bot'); 
    }
}

window.showDetailFromChat = (code) => {
    const color = allColors.find(c => c.code === code);
    if(color) {
        showDetail(color);
        document.getElementById('ai-chat-box').style.display = 'none';
    }
};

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
    recognition.lang = 'ar-EG';
    recognition.interimResults = false;

    recognition.onstart = function() { isRecording = true; micBtn.classList.add('recording'); };
    recognition.onresult = function(event) {
        const transcript = event.results[0][0].transcript;
        aiInput.value = transcript;
        isRecording = false;
        micBtn.classList.remove('recording');
        parseVoiceCommand(transcript);
    };
    recognition.onerror = function() { isRecording = false; micBtn.classList.remove('recording'); };
    recognition.onend = function() { isRecording = false; micBtn.classList.remove('recording'); };

    recognition.start();
}

function parseVoiceCommand(text) {
    // Look for exact patterns: "5 kilo 213" or "Pantone 300 C" or "احسبلي 5 كيلو من 3265 سي"
    const qtyMatch = text.match(/(\d+)\s*(كيلو|كجم|كج|kg|kilo)/i);
    const pantoneMatch = text.match(/(?:بانتون|pantone|كود)?\s*(\d{3,4})\s*([A-Za-z]?)/i); 
    
    if (pantoneMatch) {
        const codeToFind = pantoneMatch[1] + (pantoneMatch[2] ? ' ' + pantoneMatch[2].toUpperCase() : '');
        
        // Exact match or very close match
        const color = allColors.find(c => c.code.toUpperCase() === codeToFind || c.code.includes(pantoneMatch[1]));
        
        // Prevent matching "5 kilo" as Pantone 5 if no color found
        if (color) {
            let qty = 1;
            if (qtyMatch) qty = parseInt(qtyMatch[1]);

            showDetail(color);
            if (qty > 0) {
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
    // Fallback to AI if not a direct command
    sendAIMessage();
}

async function sendAIMessage() {
    const input = document.getElementById('ai-input');
    const text = input.value.trim();
    if (!text) return;

    addMessage(text, 'user');
    input.value = '';
    
    const apiKey = getAPIKey();
    if (!apiKey) { addMessage("الرجاء إدخال مفتاح API أولاً (للمدير).", 'bot'); return; }
    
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
    if(isHtml) div.innerHTML = content; // Only for trusted internal HTML
    else div.textContent = content; // Safe for user input
    msgContainer.appendChild(div);
    msgContainer.scrollTop = msgContainer.scrollHeight;
    return div;
}
