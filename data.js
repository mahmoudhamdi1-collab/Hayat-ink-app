// --- قاعدة البيانات (بدون ألوان عشوائية) ---
// تمت إزالة الـ 1000 لون العشوائي لحماية الإنتاج. هذه هي التركيبات الحقيقية.
const allColors = [
    { code: "P.213 C", name: "Hayat Job Ticket", category: "red_orange", hex: "#C8102E", rgb: "200, 16, 46", cmyk: "0, 100, 80, 10", formula: [{c: "Magenta", p: 85}, {c: "Yellow", p: 15}] },
    { code: "P.300 C", name: "Hayat Job Ticket", category: "blue", hex: "#005EB8", rgb: "0, 94, 184", cmyk: "100, 56, 0, 0", formula: [{c: "Cyan", p: 85}, {c: "Magenta", p: 15}] },
    { code: "P.349 C", name: "Hayat Job Ticket", category: "green", hex: "#046A38", rgb: "4, 106, 56", cmyk: "100, 0, 70, 30", formula: [{c: "Cyan", p: 60}, {c: "Yellow", p: 20}, {c: "Black", p: 20}] },
    { code: "P.375 C", name: "Hayat Job Ticket", category: "green", hex: "#97D700", rgb: "151, 215, 0", cmyk: "50, 0, 100, 0", formula: [{c: "Cyan", p: 30}, {c: "Yellow", p: 70}] },
    { code: "P.226 C", name: "Hayat Job Ticket", category: "red_orange", hex: "#D0006F", rgb: "208, 0, 111", cmyk: "0, 100, 15, 0", formula: [{c: "Magenta", p: 85}, {c: "Yellow", p: 15}] },
    { code: "P.2767 C", name: "Hayat Job Ticket", category: "blue", hex: "#1C2B39", rgb: "28, 43, 57", cmyk: "0, 0, 0, 95", formula: [{c: "Black", p: 95}] },
    { code: "Batch 18580", name: "SW PAPIA (Real)", category: "red_orange", hex: "#A52A2A", rgb: "165, 42, 42", cmyk: "0, 75, 75, 25", formula: [{c: "SW NITRO VERNIK", p: 25.98}, {c: "SW BLACK", p: 26.18}, {c: "SW GREEN", p: 5.18}, {c: "SW RHODAMINE", p: 32.19}, {c: "SW TEKNO VERNIK", p: 23.50}, {c: "SW WAX", p: 4.70}, {c: "PM", p: 3.01}, {c: "ETIL ALKOL", p: 3.01}] },
    { code: "Batch 19209", name: "MOLPEDULT (Real)", category: "red_orange", hex: "#CD5C5C", rgb: "205, 92, 92", cmyk: "0, 55, 55, 20", formula: [{c: "NITRO VERNIK", p: 1.70}, {c: "SW BLUE", p: 3.04}, {c: "SW MAGENTA", p: 32.50}, {c: "SW WARM RED", p: 23.68}, {c: "TEKNO VERNIK", p: 21.76}, {c: "WAX", p: 4.35}, {c: "PM", p: 6.49}, {c: "ETIL ALKOL", p: 6.49}] },
    { code: "Batch 15542", name: "SW PE BR (Real)", category: "purple", hex: "#800080", rgb: "128, 0, 128", cmyk: "0, 100, 0, 50", formula: [{c: "NITRO VERNIK", p: 40.70}, {c: "TEKNO VERNIK", p: 24.12}, {c: "SW MAGENTA", p: 13.43}, {c: "SW CARMINE", p: 12.90}, {c: "SW WAX", p: 4.82}, {c: "SW VIOLET", p: 0.49}, {c: "PM", p: 1.76}, {c: "ETIL ALKOL", p: 1.76}] },
    { code: "White", name: "White", category: "white", hex: "#FFFFFF", rgb: "255, 255, 255", cmyk: "0, 0, 0, 0", formula: [{c: "White", p: 100}] },
    { code: "Black C", name: "Black", category: "black", hex: "#2D2926", rgb: "45, 41, 38", cmyk: "0, 0, 0, 100", formula: [{c: "Black", p: 100}] },
    { code: "Cyan", name: "Process Cyan", category: "blue", hex: "#00AEEF", rgb: "0, 174, 239", cmyk: "100, 0, 0, 0", formula: [{c: "Cyan", p: 100}] },
    { code: "Magenta", name: "Process Magenta", category: "red_orange", hex: "#EC008C", rgb: "236, 0, 140", cmyk: "0, 100, 0, 0", formula: [{c: "Magenta", p: 100}] },
    { code: "Yellow", name: "Process Yellow", category: "yellow", hex: "#FFF200", rgb: "255, 242, 0", cmyk: "0, 0, 100, 0", formula: [{c: "Yellow", p: 100}] }
];
