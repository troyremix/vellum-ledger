const icons = {
  logo: '<path fill="currentColor" stroke="none" d="M2 5a2 2 0 0 1 2-2h12L9 14l-7-4z"/><path fill="currentColor" stroke="none" opacity=".58" d="m2 11 7 4 13-12v12L10 22 2 18Z"/><path fill="currentColor" stroke="none" d="m10 15 12-7v9l-12 5z"/>',
  paste: '<path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="8" y="2" width="8" height="5" rx="2"/><path d="M8 12h8m-8 4h5"/>',
  book: '<rect x="4" y="3" width="16" height="18" rx="3.5"/><path d="M8.5 3v18M12 8h4"/>',
  ledger: '<path fill="currentColor" stroke="none" d="M7 2h10a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z"/><path stroke="var(--paper)" d="M8 3v18m4.2-13.7h4.1"/>',
  trend: '<path d="M3 16.5 9 10l4 3 7-8m-5 0h5v5M3 21h18"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.3"/>',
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

// Small product illustrations have a shared 32-unit canvas and stay local when offline.
const products = {
  delivery: '<path d="M5 12h22l-2 13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z" fill="#ffbe83" stroke="#a45035"/><path d="M4 13V9l5-4h14l5 4v4Z" stroke="#a45035" fill="#ffefcf"/><path d="M5 9h22M16 9v4" stroke="#b85332"/><path d="m16 14-5 7h4l-1 5 7-8h-5l2-4z" fill="#b3462a"/>',
  basket: '<path d="M10 16C-2 9 8 2 13 10L18 17Z" stroke="#4c925a" fill="#94cc82"/><path d="M16 16 23 5c3-4 7-1 5 3l-7 11" fill="#f8bf71" stroke="#985834"/><path d="M23 7l4 2m-6 1 4 2" stroke="#bc794a"/><path d="M4 14h24l-3 12H7Z" stroke="#327368" fill="#8bccc0"/><path d="M10 18l1 5m5-5v5m6-5-1 5M10 14l6-10 4 7" stroke="#317466" stroke-width="2"/>',
  car: '<path d="m6 14 3-8h14l3 8" stroke="#465f90" fill="#eff7ff"/><path d="M7 22v4m18-4v4" stroke="#3d5169" stroke-width="4"/><rect x="3" y="13" width="26" height="11" rx="4" fill="#86ace5" stroke="#435f8d"/><path d="M7 17h3m12 0h3" stroke="#fff5cd" stroke-width="3"/><path d="M13 21h6M4 11h3m18 0h3" stroke="#3b5b84"/>',
  film: '<rect x="4" y="10" width="24" height="17" rx="3" stroke="#7a5360" fill="#edaaa8"/><path d="m3 9 23-6 1 5-23 6Z" fill="#685261" stroke="#685261"/><path d="m7 9 3 3m3-5 3 3m3-5 3 3" stroke="#fff" stroke-width="2.6"/><path d="M14 16v8l7-4Z" fill="#fff5e7"/>',
  coffee: '<path d="m18 12 3-9h4" stroke="#996042" stroke-width="2.1"/><path d="m7 9 2.4 18a2 2 0 0 0 2 1.7h9.2a2 2 0 0 0 2-1.7L25 9" fill="#fcddab" stroke="#955835"/><path d="m9 12 14 1-1.7 11.5c-3-1.6-7.5 3-10.6-.6Z" fill="#ad6a3f"/><path d="m11 15 1 5m4-5 2 2" stroke="#e8aa6e" stroke-width="2.2"/><rect x="5.5" y="7" width="21" height="4.2" rx="1.8" fill="#fff9e9" stroke="#955835"/><path d="M18 22q3-2 1-4-3 1-1 4" fill="#6a3c2a"/>',
  milk: '<path d="M11 4h12v3H11z" fill="#bbdaf9" stroke="#4973a6"/><path d="m11 7-4 6v15h13V13l3-6z" fill="#fff" stroke="#4973a6"/><path d="m23 7 3 6v13l-6 2V13z" fill="#accdee" stroke="#4973a6"/><path d="M7.5 13h12M11 7l3 6" stroke="#4973a6"/><path d="M8 23q3-3 6-1t5-1v6H8z" fill="#79ace6"/><path d="M16 19a2.55 2.55 0 1 1-5 0q0-1.7 2.5-4.5Q16 17.4 16 19" fill="#538bca"/>',
  burger: '<rect x="4.2" y="17" width="23.6" height="6" rx="3" fill="#84472d" stroke="#7a3c28"/><path d="M5 21.5h22q0 6-5 6H10q-5 0-5-6Z" fill="#efaa52" stroke="#ac5925"/><path d="M5 16h22l-6 5-7-4-6 2Z" fill="#ffdc54"/><path d="M4 16q2-4 5-1t5-1q3 4 6 1t8 0" stroke="#669447" stroke-width="3.5"/><path d="M4.5 12q1-8 11.5-8t11.5 8q.1 1.5-1.7 1.5H6q-1.7 0-1.5-1.5Z" fill="#f7b951" stroke="#b36327"/><path d="m10 9 .9-.6m5-1.3.8.4m4 1.5.8.6" stroke="#fffad8" stroke-width="2"/>',
  rice: '<path d="M16 4c-4 0-12 13.4-12 18s5.4 5.7 12 5.7S28 26.6 28 22 20 4 16 4Z" fill="#fffdf6" stroke="#5d846c" stroke-width="1.6"/><path d="m6 22 12 3 8-3c0 3-4 4.6-10 4.6S6 25 6 22" fill="#dbe6cf"/><path d="m11 28 .6-9.5q.1-1.4 1.5-1.4h6q1.3 0 1.4 1.4L21 28Z" fill="#285f51"/><path d="m12 14 .6-.9m3-2.7.8.6m4.5 3.3.6.8" stroke="#d8ab72" stroke-width="1.9"/>',
  bag: '<path d="M7 10h18l2 17H5z" fill="#edaa66" stroke="#a8612a"/><path d="m23 11 1 15h-3v-9z" fill="#df8d41"/><path d="M12 13V8a4 4 0 0 1 8 0v5" stroke="#945027" stroke-width="1.9"/><path d="M12 18q4 5 8 0" stroke="#fff4ce" stroke-width="1.8"/>',
  mouse: '<rect x="7" y="3" width="18" height="26" rx="9" fill="#fbfcff" stroke="#617599" stroke-width="1.6"/><path d="M17 4q7 4 6 12-1 10-10 11 10 3 11-8v-7q0-6-7-8" fill="#bed1ee"/><path d="M8 14h16M16 4v10" stroke="#647595"/><rect x="14.6" y="7" width="2.8" height="5" rx="1.4" fill="#647595"/>',
  bowl: '<path d="M4 14h24q-1 11-12 11T4 14Z" fill="#fbf9ed" stroke="#aa6438"/><path d="m7 13 3-4 6 3 4-3 6 4" stroke="#f5b54f" stroke-width="3"/><path d="M12 10 25 3m-9 8 11-4" stroke="#8b5330"/><path d="M12 27h8M6 18h20" stroke="#dd7343" stroke-width="2"/>',
  headphones: '<path d="M5 19v-4C5 0 27 0 27 15v4" stroke="#35666f" stroke-width="3"/><rect x="3" y="15" width="8.5" height="12" rx="3" fill="#58989b" stroke="#28585f"/><rect x="20.5" y="15" width="8.5" height="12" rx="3" fill="#58989b" stroke="#28585f"/><path d="M10 16v10m12-10v10" stroke="#28585f" stroke-width="2"/>',
  screen: '<rect x="2.5" y="5" width="27" height="18" rx="3" fill="#9ebef1" stroke="#445f92"/><path d="M4 19 10 12l4 3 6-5 8 9v2H4" fill="#688fcf"/><path d="M16 23v4m-6 0h12" stroke="#40527b" stroke-width="2.4"/><circle cx="10" cy="10" r="2" fill="#ffedb2"/>'
};

export function productIcon(name) {
  return products[name] ? `<svg aria-hidden="true" width="29" height="29" viewBox="0 0 32 32" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" fill="none">${products[name]}</svg>` : icon(name, 22);
}
