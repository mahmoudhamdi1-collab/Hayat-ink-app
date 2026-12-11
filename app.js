"use strict";

/* =========================================================
   HAYAT | DISPENSING INK PRO
   APPLICATION ENGINE 2026
   ========================================================= */

/* 1. إعدادات التطبيق والحالة */

const APP_CONFIG = {
    storage: {
        language: "hayat_lang",
        theme: "hayat_theme",
        apiKey: "hayat_ai_key",
        aiModel: "hayat_ai_model"
    },
    pageSize: 50,
    pdfDatabase: "HayatPDFs",
    pdfStore: "pdfs",
    defaultAIModel: "gemini-2.5-flash"
};

let currentLang = localStorage.getItem(APP_CONFIG.storage.language) || "ar";
let currentColor = null;
let currentQty = 1;
let displayedColorsCount = APP_CONFIG.pageSize;
let currentCategory = "all";
let searchQuery = "";
let db = null;
let pdfDatabaseReady = false;

/*
  ملاحظة:
  نقرأ allColors و translations من data.js
  حتى لو كان تعريفهما باستخدام const.
*/

let appColors = typeof allColors !== "undefined"
    ? [...allColors]
    : [];

const appTranslations = typeof translations !== "undefined"
    ? translations
    : {};

let filteredColors = [...appColors];


/* 2. أدوات مساعدة */

function getElement(id) {
    return document.getElementById(id);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function notify(message, type = "info") {
    let container = getElement("hayat-notifications");

    if (!container) {
        container = document.createElement("div");
        container.id = "hayat-notifications";
        container.style.cssText = `
            position:fixed;
            top:20px;
            left:50%;
            transform:translateX(-50%);
            z-index:99999;
            display:flex;
            flex-direction:column;
            gap:8px;
            width:min(90%,420px);
            pointer-events:none;
        `;
        document.body.appendChild(container);
    }

    const item = document.createElement("div");

    const colors = {
        success: "#15803d",
        error: "#dc2626",
        warning: "#d97706",
        info: "#0f766e"
    };

    item.textContent = message;
    item.style.cssText = `
        background:${colors[type] || colors.info};
        color:white;
        padding:13px 17px;
        border-radius:12px;
        font-size:14px;
        box-shadow:0 5px 20px rgba(0,0,0,.2);
        opacity:0;
        transform:translateY(-8px);
        transition:.25s ease;
        pointer-events:auto;
    `;

    container.appendChild(item);

    requestAnimationFrame(() => {
        item.style.opacity = "1";
        item.style.transform = "translateY(0)";
    });

    setTimeout(() => {
        item.style.opacity = "0";
        item.style.transform = "translateY(-8px)";

        setTimeout(() => item.remove(), 300);
    }, 3000);
}

function safeNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function formatWeight(value) {
    return safeNumber(value).toFixed(3);
}

function getColorByCode(code) {
    return appColors.find(color =>
        String(color.code).toLowerCase() === String(code).toLowerCase()
    );
}

function validateColor(color) {
    if (!color || typeof color !== "object") return false;

    if (color.code === undefined || !String(color.code).trim()) {
        return false;
    }

    if (!Array.isArray(color.formula)) {
        return false;
    }

    if (!/^#[0-9a-fA-F]{6}$/.test(color.hex || "")) {
        return false;
    }

    return color.formula.every(item =>
        item &&
        String(item.c ?? "").trim() !== "" &&
        Number.isFinite(Number(item.p)) &&
        Number(item.p) >= 0
    );
}

function getFormulaTotal(color) {
    if (!color || !Array.isArray(color.formula)) return 0;

    return color.formula.reduce(
        (total, item) => total + safeNumber(item.p),
        0
    );
}


/* 3. التشغيل الأولي */

document.addEventListener("DOMContentLoaded", initializeApp);

function initializeApp() {
    const splash = getElement("splash-screen");

    if (splash) {
        setTimeout(() => splash.classList.add("hide"), 1500);
    }

    if (!appColors.length) {
        console.error("Hayat: لم يتم العثور على بيانات allColors في data.js");
        notify("لم يتم تحميل قاعدة الألوان. راجع ملف data.js.", "error");
    }

    applyLanguage(currentLang);
    renderList();
    setupPDFManager();
    setupTheme();
    setupSearch();
    setupDragAndDrop();
    setupKeyboardShortcuts();
    setupDynamicButtons();
}


/* 4. اللغات */

function applyLanguage(lang) {
    if (!appTranslations[lang]) {
        lang = appTranslations.ar ? "ar" : Object.keys(appTranslations)[0] || "ar";
    }

    currentLang = lang;

    document.documentElement.setAttribute(
        "dir",
        lang === "ar" ? "rtl" : "ltr"
    );

    document.documentElement.setAttribute("lang", lang);

    localStorage.setItem(APP_CONFIG.storage.language, lang);

    const langSelect = getElement("lang-select");
    if (langSelect) langSelect.value = lang;

    const dictionary = appTranslations[lang] || {};

    document.querySelectorAll("[data-i18n]").forEach(element => {
        const key = element.getAttribute("data-i18n");

        if (dictionary[key] !== undefined) {
            element.textContent = dictionary[key];
        }
    });

    const searchInput = getElement("search-input");

    if (searchInput && dictionary.search_placeholder) {
        searchInput.placeholder = dictionary.search_placeholder;
    }

    const solventText = getElement("solvent-text");
    if (solventText && dictionary.solvent_info) {
        solventText.textContent = dictionary.solvent_info;
    }

    const flexoText = getElement("flexo-text");
    if (flexoText && dictionary.flexo_info) {
        flexoText.textContent = dictionary.flexo_info;
    }

    renderList();
}


/* 5. التنقل والقائمة الجانبية */

function navigate(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
    });

    const target = getElement(`page-${pageId}`);

    if (target) {
        target.classList.add("active");
    } else {
        console.warn(`Hayat: الصفحة غير موجودة: ${pageId}`);
    }

    toggleSidebar(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function toggleSidebar(forceState) {
    const sidebar = getElement("sidebar");
    const overlay = getElement("sidebar-overlay");

    if (!sidebar || !overlay) return;

    const shouldOpen = typeof forceState === "boolean"
        ? forceState
        : !sidebar.classList.contains("open");

    sidebar.classList.toggle("open", shouldOpen);
    overlay.classList.toggle("active", shouldOpen);
}


/* 6. البحث والفلاتر */

function setupSearch() {
    const searchInput = getElement("search-input");

    if (!searchInput) return;

    searchInput.addEventListener("input", event => {
        searchColor(event.target.value);
    });
}

function searchColor(query) {
    searchQuery = String(query || "").trim().toLowerCase();

    filteredColors = appColors.filter(color => {
        const code = String(color.code || "").toLowerCase();
        const name = String(color.name || "").toLowerCase();
        const englishName = String(color.nameEn || color.name_en || "").toLowerCase();

        return (
            code.includes(searchQuery) ||
            name.includes(searchQuery) ||
            englishName.includes(searchQuery)
        );
    });

    displayedColorsCount = APP_CONFIG.pageSize;
    renderList();
}

function filterCategory(category, button) {
    currentCategory = category || "all";

    document.querySelectorAll(".chip").forEach(chip => {
        chip.classList.remove("active");
    });

    if (button) {
        button.classList.add("active");
    }

    displayedColorsCount = APP_CONFIG.pageSize;
    renderList();
}

// دعم الاسمين لتوافق HTML القديم
function filterColors(category, button) {
    filterCategory(category, button);
}


/* 7. عرض قائمة الألوان */

function renderList() {
    const list = getElement("color-list");

    if (!list) return;

    list.innerHTML = "";

    let displayData = filteredColors;

    if (currentCategory !== "all") {
        displayData = displayData.filter(color =>
            color.category === currentCategory
        );
    }

    const visibleColors = displayData.slice(0, displayedColorsCount);

    const countElement = getElement("color-count");

    if (countElement) {
        countElement.textContent = displayData.length;
    }

    if (!visibleColors.length) {
        list.innerHTML = `
            <div class="empty-state" style="text-align:center;padding:30px;color:var(--text-muted)">
                <div style="font-size:30px;margin-bottom:10px">🔍</div>
                <p>${currentLang === "ar" ? "لا توجد نتائج مطابقة" : "No matching colors found"}</p>
            </div>
        `;

        const loadMore = getElement("load-more");
        if (loadMore) loadMore.style.display = "none";

        return;
    }

    const fragment = document.createDocumentFragment();

    visibleColors.forEach(color => {
        const item = document.createElement("div");

        item.className = "color-item";
        item.setAttribute("role", "button");
        item.setAttribute("tabindex", "0");

        const info = document.createElement("div");
        info.className = "item-info";

        const code = document.createElement("div");
        code.className = "item-code";
        code.textContent = `PANTONE ${color.code}`;

        const name = document.createElement("div");
        name.className = "item-name-ar";
        name.textContent = color.name || "";

        const swatch = document.createElement("div");
        swatch.className = "item-swatch";
        swatch.style.backgroundColor = color.hex;

        info.append(code, name);
        item.append(info, swatch);

        item.addEventListener("click", () => showDetail(color));

        item.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                showDetail(color);
            }
        });

        fragment.appendChild(item);
    });

    list.appendChild(fragment);

    const loadMore = getElement("load-more");

    if (loadMore) {
        loadMore.style.display =
            displayData.length > displayedColorsCount ? "block" : "none";
    }
}

function loadMoreColors() {
    displayedColorsCount += APP_CONFIG.pageSize;
    renderList();
}


/* 8. تفاصيل اللون والتركيبة */

function showDetail(color) {
    if (!validateColor(color)) {
        notify("بيانات اللون أو التركيبة غير مكتملة.", "error");
        return;
    }

    currentColor = color;
    currentQty = 1;

    const codeElement = getElement("detail-code");
    const nameElement = getElement("detail-name");
    const colorBox = getElement("detail-color-box");

    if (codeElement) {
        codeElement.textContent = `PANTONE ${color.code}`;
    }

    if (nameElement) {
        nameElement.textContent = color.name || "";
    }

    if (colorBox) {
        colorBox.style.backgroundColor = color.hex;

        const r = parseInt(color.hex.slice(1, 3), 16);
        const g = parseInt(color.hex.slice(3, 5), 16);
        const b = parseInt(color.hex.slice(5, 7), 16);

        const brightness = (r * 299 + g * 587 + b * 114) / 1000;

        colorBox.style.color = brightness > 186 ? "#000" : "#fff";
    }

    const hexElement = getElement("val-hex");
    const rgbElement = getElement("val-rgb");
    const cmykElement = getElement("val-cmyk");

    if (hexElement) hexElement.textContent = color.hex;
    if (rgbElement) rgbElement.textContent = color.rgb || "—";
    if (cmykElement) cmykElement.textContent = color.cmyk || "—";

    document.querySelectorAll(".qty-btn").forEach((button, index) => {
        button.classList.toggle("active", index === 0);
    });

    updateFormula();

    const sheet = getElement("bottom-sheet");
    const overlay = getElement("sheet-overlay");

    if (sheet) sheet.classList.add("open");
    if (overlay) overlay.classList.add("active");
}

function closeDetail() {
    const sheet = getElement("bottom-sheet");
    const overlay = getElement("sheet-overlay");

    if (sheet) sheet.classList.remove("open");
    if (overlay) overlay.classList.remove("active");
}

function setQty(quantity, button) {
    const value = Number(quantity);

    if (!Number.isFinite(value) || value <= 0) {
        notify("أدخل كمية صحيحة.", "warning");
        return;
    }

    currentQty = value;

    document.querySelectorAll(".qty-btn").forEach(item => {
        item.classList.remove("active");
    });

    if (button) button.classList.add("active");

    updateFormula();
}

function updateFormula() {
    const tbody = getElement("formula-body");

    if (!tbody || !currentColor || !Array.isArray(currentColor.formula)) {
        return;
    }

    tbody.innerHTML = "";

    currentColor.formula.forEach(item => {
        const percentage = safeNumber(item.p);
        const weight = (percentage / 100) * currentQty;

        const row = document.createElement("tr");

        const percentageCell = document.createElement("td");
        percentageCell.textContent = `${percentage}%`;

        const componentCell = document.createElement("td");
        const strong = document.createElement("strong");
        strong.textContent = item.c;
        componentCell.appendChild(strong);

        const weightCell = document.createElement("td");
        weightCell.textContent = `${formatWeight(weight)} KG`;

        row.append(percentageCell, componentCell, weightCell);
        tbody.appendChild(row);
    });

    const total = getFormulaTotal(currentColor);

    const totalElement = getElement("formula-total");

    if (totalElement) {
        totalElement.textContent = `${total.toFixed(2)}%`;
    }

    const warning = getElement("formula-warning");

    if (warning) {
        warning.textContent = Math.abs(total - 100) > 0.01
            ? `تنبيه: مجموع نسب التركيبة ${total.toFixed(2)}% وليس 100%.`
            : "";
    }
}


/* 9. نسخ التركيبة */

async function copyFormula() {
    if (!currentColor) {
        notify("اختر لوناً أولاً.", "warning");
        return;
    }

    let text = [
        `PANTONE: ${currentColor.code}`,
        `Name: ${currentColor.name || ""}`,
        `Quantity: ${currentQty} KG`,
        "-------------------------"
    ].join("\n");

    currentColor.formula.forEach(item => {
        const weight = (safeNumber(item.p) / 100) * currentQty;

        text += `\n${item.c}: ${formatWeight(weight)} KG (${item.p}%)`;
    });

    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
        } else {
            const textarea = document.createElement("textarea");
            textarea.value = text;
            textarea.style.position = "fixed";
            textarea.style.opacity = "0";

            document.body.appendChild(textarea);
            textarea.select();

            const copied = document.execCommand("copy");
            textarea.remove();

            if (!copied) throw new Error("Copy failed");
        }

        notify("تم نسخ التركيبة بنجاح.", "success");
    } catch (error) {
        console.error(error);
        notify("تعذر النسخ. حاول مرة أخرى.", "error");
    }
}


/* 10. تصدير قاعدة البيانات */

function exportData() {
    try {
        const exportObject = {
            application: "Hayat Dispensing Ink Pro",
            version: "2026",
            exportedAt: new Date().toISOString(),
            colorsCount: appColors.length,
            colors: appColors
        };

        const blob = new Blob(
            [JSON.stringify(exportObject, null, 2)],
            { type: "application/json;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");

        anchor.href = url;
        anchor.download = `hayat_pantones_${new Date().toISOString().slice(0, 10)}.json`;

        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        URL.revokeObjectURL(url);

        notify("تم تصدير قاعدة الألوان.", "success");
    } catch (error) {
        console.error(error);
        notify("حدث خطأ أثناء تصدير البيانات.", "error");
    }
}


/* 11. استيراد قاعدة البيانات */

function importData(event) {
    const file = event?.target?.files?.[0];

    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".json")) {
        notify("من فضلك اختر ملف JSON.", "warning");
        event.target.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);

            const importedColors = Array.isArray(parsed)
                ? parsed
                : parsed.colors;

            if (!Array.isArray(importedColors) || !importedColors.length) {
                throw new Error("Invalid database format");
            }

            const invalidColors = importedColors.filter(
                color => !validateColor(color)
            );

            if (invalidColors.length) {
                throw new Error(
                    `يوجد ${invalidColors.length} سجل غير صالح.`
                );
            }

            const confirmed = confirm(
                `تم العثور على ${importedColors.length} لون.\n` +
                "هل تريد استبدال قاعدة الألوان الحالية؟\n\n" +
                "يفضل تصدير نسخة احتياطية قبل الاستبدال."
            );

            if (!confirmed) return;

            appColors = importedColors.map(color => ({
                ...color,
                formula: color.formula.map(item => ({
                    c: String(item.c),
                    p: Number(item.p)
                }))
            }));

            filteredColors = [...appColors];
            currentCategory = "all";
            searchQuery = "";
            displayedColorsCount = APP_CONFIG.pageSize;

            const searchInput = getElement("search-input");
            if (searchInput) searchInput.value = "";

            renderList();

            notify("تم استيراد قاعدة الألوان بنجاح.", "success");

        } catch (error) {
            console.error(error);
            notify(`تعذر استيراد الملف: ${error.message}`, "error");
        } finally {
            event.target.value = "";
        }
    };

    reader.onerror = () => {
        notify("تعذر قراءة الملف.", "error");
        event.target.value = "";
    };

    reader.readAsText(file);
}


/* 12. إضافة تركيبة جديدة */

function openAddModal() {
    let modal = getElement("add-color-modal");

    if (!modal) {
        modal = document.createElement("div");
        modal.id = "add-color-modal";

        modal.style.cssText = `
            position:fixed;
            inset:0;
            z-index:10000;
            background:rgba(0,0,0,.7);
            display:flex;
            align-items:center;
            justify-content:center;
            padding:15px;
        `;

        modal.innerHTML = `
            <div style="
                background:var(--panel,#111827);
                color:var(--text,#fff);
                width:min(100%,460px);
                max-height:90vh;
                overflow:auto;
                border-radius:18px;
                padding:22px;
            ">
                <h3 style="margin-top:0">إضافة تركيبة جديدة</h3>

                <label>كود Pantone</label>
                <input id="new-color-code" placeholder="مثال: 3265 C">

                <label>اسم اللون</label>
                <input id="new-color-name" placeholder="اسم اللون">

                <label>تصنيف اللون</label>
                <select id="new-color-category">
                    <option value="blue">Blue</option>
                    <option value="green">Green</option>
                    <option value="red_orange">Red / Orange</option>
                    <option value="yellow">Yellow</option>
                    <option value="all">Other</option>
                </select>

                <label>كود HEX</label>
                <input id="new-color-hex" type="color" value="#14b8a6">

                <label>RGB</label>
                <input id="new-color-rgb" placeholder="20, 184, 166">

                <label>CMYK</label>
                <input id="new-color-cmyk" placeholder="89, 0, 10, 28">

                <label>مكونات التركيبة</label>
                <textarea
                    id="new-color-formula"
                    rows="5"
                    placeholder="Yellow: 20&#10;Cyan: 80"
                ></textarea>

                <p style="font-size:12px;opacity:.7">
                    اكتب كل مكون في سطر بالشكل: اسم اللون: النسبة
                </p>

                <div style="display:flex;gap:10px;margin-top:15px">
                    <button id="save-new-color" style="flex:1">حفظ التركيبة</button>
                    <button id="cancel-new-color" style="flex:1">إلغاء</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        getElement("cancel-new-color").onclick = closeAddModal;
        getElement("save-new-color").onclick = saveNewColor;

        modal.addEventListener("click", event => {
            if (event.target === modal) closeAddModal();
        });
    }

    modal.style.display = "flex";
}

function closeAddModal() {
    const modal = getElement("add-color-modal");
    if (modal) modal.style.display = "none";
}

function saveNewColor() {
    const code = getElement("new-color-code")?.value.trim();
    const name = getElement("new-color-name")?.value.trim();
    const category = getElement("new-color-category")?.value;
    const hex = getElement("new-color-hex")?.value;
    const rgb = getElement("new-color-rgb")?.value.trim();
    const cmyk = getElement("new-color-cmyk")?.value.trim();
    const formulaText = getElement("new-color-formula")?.value.trim();

    if (!code || !name || !formulaText) {
        notify("أكمل كود اللون والاسم والتركيبة.", "warning");
        return;
    }

    if (getColorByCode(code)) {
        notify("هذا الكود موجود بالفعل.", "warning");
        return;
    }

    const formula = formulaText.split("\n")
        .map(line => {
            const separator = line.lastIndexOf(":");

            if (separator === -1) return null;

            return {
                c: line.slice(0, separator).trim(),
                p: Number(line.slice(separator + 1).replace("%", "").trim())
            };
        })
        .filter(item =>
            item &&
            item.c &&
            Number.isFinite(item.p) &&
            item.p >= 0
        );

    if (!formula.length) {
        notify("صيغة المكونات غير صحيحة.", "error");
        return;
    }

    const total = formula.reduce((sum, item) => sum + item.p, 0);

    if (Math.abs(total - 100) > 0.01) {
        notify(`مجموع النسب يساوي ${total}% وليس 100%. راجع التركيبة.`, "warning");
        return;
    }

    const newColor = {
        code,
        name,
        category,
        hex,
        rgb,
        cmyk,
        formula
    };

    appColors.push(newColor);
    filteredColors = [...appColors];

    renderList();
    closeAddModal();

    notify("تمت إضافة التركيبة إلى الجلسة الحالية.", "success");
}


/* 13. قاعدة بيانات ملفات PDF */

function setupPDFManager() {
    if (!("indexedDB" in window)) {
        notify("المتصفح لا يدعم تخزين ملفات PDF.", "error");
        return;
    }

    const request = indexedDB.open(APP_CONFIG.pdfDatabase, 1);

    request.onupgradeneeded = event => {
        const database = event.target.result;

        if (!database.objectStoreNames.contains(APP_CONFIG.pdfStore)) {
            database.createObjectStore(APP_CONFIG.pdfStore, {
                keyPath: "id",
                autoIncrement: true
            });
        }
    };

    request.onsuccess = event => {
        db = event.target.result;
        pdfDatabaseReady = true;
        loadPDFs();
    };

    request.onerror = event => {
        console.error(event.target.error);
        notify("تعذر فتح قاعدة ملفات PDF.", "error");
    };

    const fileInput = getElement("file-input");

    if (fileInput) {
        fileInput.addEventListener("change", event => {
            handleFiles(event.target.files);
            event.target.value = "";
        });
    }
}

function handleFiles(files) {
    if (!db || !files?.length) {
        notify("قاعدة ملفات PDF غير جاهزة.", "warning");
        return;
    }

    Array.from(files).forEach(file => {
        if (file.type !== "application/pdf") {
            notify(`${file.name}: الملف ليس PDF.`, "warning");
            return;
        }

        const reader = new FileReader();

        reader.onload = event => {
            const transaction = db.transaction(
                APP_CONFIG.pdfStore,
                "readwrite"
            );

            transaction.objectStore(APP_CONFIG.pdfStore).add({
                name: file.name,
                size: file.size,
                sizeLabel: `${(file.size / 1024 / 1024).toFixed(2)} MB`,
                data: event.target.result,
                addedAt: new Date().toISOString()
            });

            transaction.oncomplete = () => {
                loadPDFs();
                notify(`تم حفظ ${file.name}.`, "success");
            };

            transaction.onerror = () => {
                notify(`تعذر حفظ ${file.name}.`, "error");
            };
        };

        reader.onerror = () => {
            notify(`تعذرت قراءة ${file.name}.`, "error");
        };

        reader.readAsArrayBuffer(file);
    });
}

function loadPDFs() {
    const list = getElement("pdf-list");

    if (!list || !db || !pdfDatabaseReady) return;

    list.innerHTML = "";

    const transaction = db.transaction(APP_CONFIG.pdfStore, "readonly");
    const request = transaction.objectStore(APP_CONFIG.pdfStore).getAll();

    request.onsuccess = () => {
        const files = request.result || [];

        if (!files.length) {
            list.innerHTML = `
                <p style="text-align:center;padding:25px;color:var(--text-muted)">
                    لا توجد ملفات PDF محفوظة.
                </p>
            `;
            return;
        }

        files.forEach(file => {
            const item = document.createElement("div");
            item.className = "pdf-item";

            const title = document.createElement("h4");
            title.textContent = `📄 ${file.name}`;

            const size = document.createElement("span");
            size.textContent = file.sizeLabel ||
                `${(file.size / 1024 / 1024).toFixed(2)} MB`;

            const openButton = document.createElement("button");
            openButton.textContent = "فتح";
            openButton.onclick = () => openPDF(file.id);

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "حذف";
            deleteButton.onclick = () => deletePDF(file.id);

            item.append(title, size, openButton, deleteButton);
            list.appendChild(item);
        });
    };

    request.onerror = () => {
        notify("تعذر تحميل قائمة ملفات PDF.", "error");
    };
}

function openPDF(id) {
    if (!db) return;

    const transaction = db.transaction(APP_CONFIG.pdfStore, "readonly");
    const request = transaction.objectStore(APP_CONFIG.pdfStore).get(id);

    request.onsuccess = () => {
        const file = request.result;

        if (!file) {
            notify("الملف غير موجود.", "error");
            return;
        }

        const blob = new Blob([file.data], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);

        const newWindow = window.open(url, "_blank");

        if (!newWindow) {
            notify("اسمح بفتح النوافذ المنبثقة لعرض الملف.", "warning");
        }

        setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
}

function deletePDF(id) {
    if (!db) return;

    if (!confirm("هل تريد حذف ملف PDF؟")) return;

    const transaction = db.transaction(APP_CONFIG.pdfStore, "readwrite");

    transaction.objectStore(APP_CONFIG.pdfStore).delete(id);

    transaction.oncomplete = () => {
        loadPDFs();
        notify("تم حذف الملف.", "success");
    };

    transaction.onerror = () => {
        notify("تعذر حذف الملف.", "error");
    };
}


/* 14. السحب والإفلات لملفات PDF */

function setupDragAndDrop() {
    const dropArea = getElement("pdf-drop-zone") ||
        getElement("pdf-upload-area");

    if (!dropArea) return;

    ["dragenter", "dragover"].forEach(eventName => {
        dropArea.addEventListener(eventName, event => {
            event.preventDefault();
            dropArea.classList.add("drag-over");
        });
    });

    ["dragleave", "drop"].forEach(eventName => {
        dropArea.addEventListener(eventName, event => {
            event.preventDefault();
            dropArea.classList.remove("drag-over");
        });
    });

    dropArea.addEventListener("drop", event => {
        handleFiles(event.dataTransfer.files);
    });
}


/* 15. الثيم الليلي والنهاري */

function setupTheme() {
    const savedTheme = localStorage.getItem(APP_CONFIG.storage.theme) || "dark";

    document.documentElement.setAttribute("data-theme", savedTheme);

    const toggle = getElement("theme-toggle");

    if (toggle) {
        toggle.addEventListener("click", toggleTheme);
    }
}

function toggleTheme() {
    const currentTheme =
        document.documentElement.getAttribute("data-theme") || "dark";

    const newTheme = currentTheme === "dark" ? "light" : "dark";

    document.documentElement.setAttribute("data-theme", newTheme);

    localStorage.setItem(APP_CONFIG.storage.theme, newTheme);
}


/* 16. المساعد الذكي AI */

function toggleAIChat() {
    const chatBox = getElement("ai-chat-box");

    if (!chatBox) return;

    const isVisible = getComputedStyle(chatBox).display !== "none";

    chatBox.style.display = isVisible ? "none" : "flex";
}

function handleAIKeyPress(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendAIMessage();
    }
}

function saveAPIKey() {
    const input = getElement("api-key-input");
    const key = input?.value.trim();

    if (!key) {
        notify("أدخل مفتاح API أولاً.", "warning");
        return;
    }

    localStorage.setItem(APP_CONFIG.storage.apiKey, key);

    const modal = getElement("api-settings-modal");
    if (modal) modal.style.display = "none";

    if (input) input.value = "";

    notify("تم حفظ المفتاح على هذا الجهاز.", "success");
}

function openAPISettings() {
    const modal = getElement("api-settings-modal");

    if (modal) {
        modal.style.display = "flex";
    }
}

async function sendAIMessage() {
    const input = getElement("ai-input");
    const message = input?.value.trim();

    if (!message) return;

    addMessage(message, "user");
    input.value = "";

    const apiKey = localStorage.getItem(APP_CONFIG.storage.apiKey);

    if (!apiKey) {
        addMessage("من فضلك أضف مفتاح Gemini API من الإعدادات أولاً.", "bot");
        openAPISettings();
        return;
    }

    const loading = addMessage("جاري التفكير...", "bot loading");

    const model = localStorage.getItem(APP_CONFIG.storage.aiModel) ||
        APP_CONFIG.defaultAIModel;

    const prompt = `
أنت مساعد فني متخصص في صناعة الأحبار والطباعة الفلكسوغرافية.

مجالات تخصصك:
- Flexographic Printing Inks
- Solvent Based Inks
- NC / PA / PU Ink Systems
- Pigments and Color Matching
- CMYK Color Adjustment
- Viscosity and Density
- Spectrophotometer
- Anilox and Drawdown
- Solvents and Resins
- Ink Troubleshooting

قواعد الإجابة:
1. أجب باللغة التي يستخدمها السائل.
2. اشرح المصطلحات الفنية بطريقة واضحة وعملية.
3. لا تخترع تركيبات كيميائية أو نسب خلط غير موثوقة.
4. وضح الفرق بين المعلومات العامة والتركيبة التي تحتاج اعتماد المعمل.
5. اهتم بالسلامة عند التعامل مع المذيبات والكيماويات.
6. اجعل الإجابة منظمة ومباشرة.

سؤال المستخدم:
${message}
`;

    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{ text: prompt }]
                    }],
                    generationConfig: {
                        temperature: 0.4,
                        maxOutputTokens: 2048
                    }
                })
            }
        );

        const data = await response.json();

        loading.remove();

        if (!response.ok) {
            const errorMessage = data.error?.message ||
                `HTTP ${response.status}`;

            throw new Error(errorMessage);
        }

        const answer = data.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join("\n")
            .trim();

        if (!answer) {
            throw new Error("لم يصل رد نصي من Gemini.");
        }

        addMessage(answer, "bot");

    } catch (error) {
        console.error("Gemini Error:", error);

        loading.remove();

        addMessage(`تعذر الحصول على إجابة: ${error.message}`, "bot");

        notify("حدث خطأ أثناء الاتصال بالمساعد الذكي.", "error");
    }
}

function addMessage(message, sender) {
    const container = getElement("ai-chat-messages");

    if (!container) return null;

    const div = document.createElement("div");

    div.className = `ai-msg ${sender}`;
    div.textContent = message;

    container.appendChild(div);
    container.scrollTop = container.scrollHeight;

    return div;
}


/* 17. اختصارات لوحة المفاتيح */

function setupKeyboardShortcuts() {
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeDetail();
            closeAddModal();
            toggleSidebar(false);
        }

        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            getElement("search-input")?.focus();
        }
    });
}


/* 18. ربط الأزرار الإضافية */

function setupDynamicButtons() {
    const languageSelect = getElement("lang-select");

    if (languageSelect) {
        languageSelect.addEventListener("change", event => {
            applyLanguage(event.target.value);
        });
    }
}


/* 19. أدوات تشخيص التطبيق */

function getAppStatus() {
    return {
        application: "Hayat Dispensing Ink Pro",
        version: "2026",
        colors: appColors.length,
        language: currentLang,
        theme: document.documentElement.getAttribute("data-theme"),
        pdfDatabaseReady,
        aiKeySaved: Boolean(
            localStorage.getItem(APP_CONFIG.storage.apiKey)
        )
    };
}

console.log("Hayat Dispensing Ink Pro loaded successfully.");
console.log("Application status:", getAppStatus());
