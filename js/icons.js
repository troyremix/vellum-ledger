const icons = {
  "slip": "<path d=\"M5 3h14v18l-3.5-2.5L12 21l-3.5-2.5L5 21zM9 8h6M9 12h4\"/>",
  "down": "<path d=\"m6 9 6 6 6-6\"/>",
  "gear": "<circle cx=\"12\" cy=\"12\" r=\"3.3\"/><path d=\"M10 3h4l.6 2.1 1.7.9 2.2-.7 2 3.4-1.6 1.7v3l1.6 1.8-2 3.5-2.2-.7-1.7.9-.6 2.1h-4l-.6-2.1-1.7-.9-2.2.7-2-3.5L5 13.4v-3L3.5 8.7l2-3.4 2.2.7 1.7-.9z\"/>",
  "search": "<circle cx=\"10\" cy=\"10\" r=\"6.8\"/><path d=\"m15.2 15.2 5.4 5.4\"/>",
  "plus": "<path d=\"M4 12h16m-8-8v16\"/>",
  "calendar": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"3\"/><path d=\"M3 10h18M7 3v4M17 3v4m-9 8h2m4 0h2\"/>",
  "insight": "<path d=\"M5 19V9m7 10V4m7 15V12\" stroke-width=\"2.8\"/>",
  "pencil": "<path d=\"m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4\"/>",
  "right": "<path d=\"m9 5 7 7-7 7\"/>",
  "eye": "<path d=\"M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z\"/><circle cx=\"12\" cy=\"12\" r=\"2.7\"/>",
  "coffee": "<path d=\"M4 10h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6Zm13 1h1a3 3 0 1 1 0 6h-1M8 6V3m5 3V3\"/>",
  "bag": "<path d=\"M4 8h16l1 12H3zM8 10V7a4 4 0 0 1 8 0v3\"/>",
  "rice": "<path d=\"M12 3C9 3 3 13 3 16s3 4 9 4 9-1 9-4S15 3 12 3Z\"/><path d=\"M9 20v-6h6v6\" fill=\"currentColor\"/>",
  "bowl": "<path d=\"M2 11h20a10.4 10.4 0 0 1-20 0Zm6 10h8M8 7l12-5M8 9l13-3\"/>",
  "burger": "<path d=\"M4 9c0-8 16-8 16 0ZM4 16h16v1c0 2-1 3-3 3H7c-2 0-3-1-3-3zM3 12.5c3-2.5 4 2 7 0s5 2 7 0q2-1.5 4 0\"/>",
  "check": "<path d=\"m5 12 5 5L20 7\"/>",
  "keyboard": "<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"3\"/><path d=\"M6 9h.3M10 9h.3M14 9h.3M18 9h.3M6 12h.3M10 12h.3M14 12h.3M18 12h.3M9 15h6\"/>",
  "back": "<path d=\"M9 5h12v14H9l-7-7zM12 10l4 4m0-4-4 4\"/>",
  "close": "<path d=\"M6 6l12 12M6 18 18 6\"/>",
  "clock": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>",
  "left": "<path d=\"m15 5-7 7 7 7\"/>",
  "eyeOff": "<path d=\"M3 3l18 18m-6-2c-1 .3-2 .4-3 .4C5.8 19.4 2 12 2 12s1.3-2.5 3.7-4.7M9 5.3c1-.4 2-.6 3-.6C18.5 4.7 22 12 22 12s-1.4 2.8-3.6 4.5M9.5 9.5a3.5 3.5 0 0 0 5 5\"/>",
  "car": "<path d=\"M4 11L6 5h12l2 6m-16 0h16a2 2 0 0 1 2 2v5H2v-5a2 2 0 0 1 2-2Zm0 7v2m16-2v2M6 15h1m10 0h1\"/>",
  "film": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"4\"/><path d=\"m10 9 5 3-5 3z\"/>",
  "home": "<path d=\"m3 11 9-8 9 8v9h-7v-6h-4v6H3z\"/>",
  "health": "<path d=\"M9 3h6v6h6v6h-6v6H9v-6H3V9h6z\"/>",
  "refund": "<path d=\"m9 5-6 6 6 6m-6-6h12a6 6 0 0 1 6 6v2\"/>",
  "transfer": "<path d=\"M3 8h18m-5-5 5 5M3 16h18M8 21l-5-5\"/>",
  "card": "<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"3\"/><path d=\"M2 10h20M6 15h4\"/>",
  "wallet": "<path d=\"M2 7h18v13H2zm0 0 14-4 1 4M21 12h-6v4h6z\"/>"
};

export function icon(name, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">${icons[name]}</svg>`;
}

export const pattern = `<svg class="pattern" viewBox="0 0 150 145" aria-hidden="true">${
  Array.from({ length: 18 }, (_, i) => {
    const x = i * 9;
    return `<path d="M${x} 146 Q${x - 10} ${28 + Math.floor(x / 2)}, 175 ${8 + Math.floor(x / 5)}" fill="none" stroke="currentColor" stroke-width=".8"/>`;
  }).join('')
}</svg>`;
