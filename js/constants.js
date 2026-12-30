/* ==========================================================================
   VELLUM · 素笺 v3.0 — Harmonized Mineral Pigments & Quiet-Luxury Editions
   ========================================================================== */

export const APP_VERSION = 'v3.2';

export const CHANNELS = {
  wechat: {
    id: 'wechat',
    name: '微信支付',
    short: '微信',
    color: '#5BB98B',
    soft: 'rgba(91, 185, 139, 0.14)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 14.5c-3.6 0-6.5-2.3-6.5-5.2S5.9 4 9.5 4s6.5 2.3 6.5 5.3c0 1-.3 2-.9 2.8l.9 2.3-2.5-.9c-1.2.6-2.6 1-4 1z"/><path d="M16.2 11.4c2.7.3 4.8 2 4.8 4.2 0 1-.4 1.9-1.1 2.6l.6 1.8-2-.7c-.8.3-1.6.5-2.5.5-2.5 0-4.6-1.4-5-3.3"/></svg>`
  },
  alipay: {
    id: 'alipay',
    name: '支付宝',
    short: '支付宝',
    color: '#5B9BD5',
    soft: 'rgba(91, 155, 213, 0.14)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M7.5 8.5h9M12 6.5v4.5M8.5 11.5h7c-.4 3.5-2.8 5.5-7 6.5"/><path d="M10.5 13.5c2 1.8 4.5 3.3 7.5 4"/></svg>`
  },
  credit: {
    id: 'credit',
    name: '信用卡',
    short: '信用卡',
    color: '#9388D9',
    soft: 'rgba(147, 136, 217, 0.14)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6.5 14.5h4"/></svg>`
  },
  meituan: {
    id: 'meituan',
    name: '美团外卖',
    short: '美团外卖',
    color: '#DDA44B',
    soft: 'rgba(221, 164, 75, 0.15)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10.5A7 7 0 0 1 19 10.5"/><path d="M3.5 11.5h17l-1.4 7a2 2 0 0 1-2 1.5H6.9a2 2 0 0 1-2-1.5l-1.4-7z"/><path d="M9.5 15h5"/></svg>`
  },
  taobao_flash: {
    id: 'taobao_flash',
    name: '淘宝闪购',
    short: '淘宝闪购',
    color: '#D9785F',
    soft: 'rgba(217, 120, 95, 0.15)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 2.5 5.5 13h6l-1 8.5L18.5 11h-6l1-8.5z"/></svg>`
  },
  installment: {
    id: 'installment',
    name: '信用卡分期',
    short: '分期',
    color: '#D4A36A',
    soft: 'rgba(212, 163, 106, 0.16)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7.5 12h2M11 12h2M14.5 12h2"/><path d="M7.5 15.5h5"/></svg>`
  }
};

export const CHANNEL_LIST = Object.values(CHANNELS);

export const SUB_PAY_RAILS = [
  { id: 'wechat', label: '微信' },
  { id: 'alipay', label: '支付宝' },
  { id: 'credit', label: '信用卡' }
];

export const CATEGORIES = {
  dining: { id: 'dining', name: '餐饮', symbol: '◎' },
  delivery: { id: 'delivery', name: '外卖', symbol: '◫' },
  coffee: { id: 'coffee', name: '咖啡茶饮', symbol: '◌' },
  grocery: { id: 'grocery', name: '日用生鲜', symbol: '◰' },
  shopping: { id: 'shopping', name: '购物数码', symbol: '◇' },
  transport: { id: 'transport', name: '出行', symbol: '↗' },
  entertainment: { id: 'entertainment', name: '娱乐订阅', symbol: '▷' },
  living: { id: 'living', name: '居住账单', symbol: '⌂' },
  health: { id: 'health', name: '健康', symbol: '✦' },
  income: { id: 'income', name: '收入', symbol: '+' }
};

export const CATEGORY_LIST = Object.values(CATEGORIES);

export const EDITIONS = [
  { id: 'obsidian', name: '黑曜鎏金', en: 'OBSIDIAN', themeColor: '#0A0B0E', swatch: '#181920' },
  { id: 'alabaster', name: '温润羊皮', en: 'ALABASTER', themeColor: '#F0EDE6', swatch: '#F0EDE6' },
  { id: 'celadon', name: '松烟青瓷', en: 'CELADON', themeColor: '#0C1211', swatch: '#162421' }
];

export const DESIGN_STORY_CHAPTERS = [
  {
    num: '01 · 静奢质感',
    title: '黑曜鎏金与温润羊皮，像一件随身精密器物',
    body: '以莱卡机身与自然钛金属为灵感，用低饱和矿物色与香槟金替代刺眼荧光，配合独立微浮雕卡片与两行舒展排版，让每一笔记录边界清晰、长标题完整不吞字。'
  },
  {
    num: '02 · 分期透视',
    title: '清偿表盘 + 未来半年甘特时间轴',
    body: '把抽象的信用卡分期变成一眼看懂的空间时间轴：环形表盘呈现总体清偿进度，甘特横条直接标明每笔分期几月结清、哪个月起月供直降。'
  },
  {
    num: '03 · 真正无感',
    title: '为中国移动支付生态而生',
    body: '原生理解微信支付、支付宝、信用卡、美团外卖、淘宝闪购与信用卡分期；支持一句话速记、iPhone 轻点背面快捷指令与本地 CSV 账单导入，数据 100% 留在你的设备本地。'
  }
];

export function createCleanState() {
  return {
    version: 3,
    theme: 'obsidian',
    soundEnabled: true,
    monthlyBudget: 0,
    cards: [],
    installments: [],
    transactions: []
  };
}
