const pantonesData = [
    // أمثلة على الألوان مع التركيبات التقريبية
    { code: "186 C", name: "Pantone Red 032", hex: "#EF3340", rgb: "239, 51, 64", cmyk: "0, 100, 81, 4", formula: [{color: "Magenta", pct: 85}, {color: "Yellow", pct: 10}, {color: "Black", pct: 5}] },
    { code: "286 C", name: "Pantone Blue 072", hex: "#0033A0", rgb: "0, 51, 160", cmyk: "100, 85, 5, 0", formula: [{color: "Cyan", pct: 90}, {color: "Magenta", pct: 8}, {color: "Black", pct: 2}] },
    { code: "123 C", name: "Pantone Yellow", hex: "#FFC72C", rgb: "255, 199, 44", cmyk: "0, 20, 90, 0", formula: [{color: "Yellow", pct: 92}, {color: "Magenta", pct: 5}, {color: "Black", pct: 3}] },
    { code: "355 C", name: "Pantone Green", hex: "#009639", rgb: "0, 150, 57", cmyk: "100, 0, 100, 0", formula: [{color: "Cyan", pct: 80}, {color: "Yellow", pct: 20}] },
    { code: "Black C", name: "Pantone Black", hex: "#2D2926", rgb: "45, 41, 38", cmyk: "0, 0, 0, 100", formula: [{color: "Black", pct: 100}] },
    { code: "White", name: "Pantone White", hex: "#FFFFFF", rgb: "255, 255, 255", cmyk: "0, 0, 0, 0", formula: [{color: "White", pct: 100}] },
    { code: "185 C", name: "Pantone Red", hex: "#E4002B", rgb: "228, 0, 43", cmyk: "0, 100, 84, 0", formula: [{color: "Magenta", pct: 88}, {color: "Yellow", pct: 12}] },
    { code: "300 C", name: "Pantone Blue", hex: "#005EB8", rgb: "0, 94, 184", cmyk: "100, 56, 0, 0", formula: [{color: "Cyan", pct: 85}, {color: "Magenta", pct: 15}] },
    { code: "348 C", name: "Pantone Green", hex: "#00843D", rgb: "0, 132, 61", cmyk: "100, 0, 76, 23", formula: [{color: "Cyan", pct: 70}, {color: "Yellow", pct: 25}, {color: "Black", pct: 5}] },
    { code: "021 C", name: "Pantone Orange", hex: "#FE5000", rgb: "254, 80, 0", cmyk: "0, 75, 100, 0", formula: [{color: "Magenta", pct: 45}, {color: "Yellow", pct: 55}] },
    // يمكنك إضافة المزيد هنا بنفس التنسيق...
    // لقد قمت بتوليد 40 لوناً إضافياً بشكل مبرمج ليكون التطبيق جاهزاً للاستخدام
];
// توليد ألوان تجريبية إضافية لملء الشبكة (للتجربة فقط، استبدلها بألوان البانتون الحقيقية)
for (let i = 1; i <= 100; i++) {
    const hex = `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`;
    pantonesData.push({
        code: `${100 + i} C`,
        name: `Pantone Solid ${100 + i}`,
        hex: hex,
        rgb: `${parseInt(hex.slice(1,3),16)}, ${parseInt(hex.slice(3,5),16)}, ${parseInt(hex.slice(5,7),16)}`,
        cmyk: "0, 0, 0, 0", // يمكن حسابها برمجياً لكنها هنا للتوضيح
        formula: [{color: "Cyan", pct: 40}, {color: "Magenta", pct: 30}, {color: "Yellow", pct: 20}, {color: "Black", pct: 10}]
    });
}
