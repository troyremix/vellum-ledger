/* ==========================================================================
   VELLUM · 素笺 v2 — Clean Domain Constants & Bespoke Geometric Sigils
   Zero fake seed data. Pure, ready-to-use personal ledger.
   ========================================================================== */

export const APP_VERSION = 'v2.5';

export const CHANNELS = {
  wechat: {
    id: 'wechat',
    name: '微信支付',
    short: '微信',
    color: '#07B85B',
    soft: 'rgba(7, 184, 91, 0.12)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 14.5c-3.6 0-6.5-2.3-6.5-5.2S5.9 4 9.5 4s6.5 2.3 6.5 5.3c0 1-.3 2-.9 2.8l.9 2.3-2.5-.9c-1.2.6-2.6 1-4 1z"/><path d="M16.2 11.4c2.7.3 4.8 2 4.8 4.2 0 1-.4 1.9-1.1 2.6l.6 1.8-2-.7c-.8.3-1.6.5-2.5.5-2.5 0-4.6-1.4-5-3.3"/></svg>`
  },
  alipay: {
    id: 'alipay',
    name: '支付宝',
    short: '支付宝',
    color: '#1677FF',
    soft: 'rgba(22, 119, 255, 0.12)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M7.5 8.5h9M12 6.5v4.5M8.5 11.5h7c-.4 3.5-2.8 5.5-7 6.5"/><path d="M10.5 13.5c2 1.8 4.5 3.3 7.5 4"/></svg>`
  },
  credit: {
    id: 'credit',
    name: '信用卡',
    short: '信用卡',
    color: '#5348E0',
    soft: 'rgba(83, 72, 224, 0.12)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6.5 14.5h4"/></svg>`
  },
  meituan: {
    id: 'meituan',
    name: '美团外卖',
    short: '美团外卖',
    color: '#E59700',
    soft: 'rgba(229, 151, 0, 0.14)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10.5A7 7 0 0 1 19 10.5"/><path d="M3.5 11.5h17l-1.4 7a2 2 0 0 1-2 1.5H6.9a2 2 0 0 1-2-1.5l-1.4-7z"/><path d="M9.5 15h5"/></svg>`
  },
  taobao_flash: {
    id: 'taobao_flash',
    name: '淘宝闪购',
    short: '淘宝闪购',
    color: '#F24E1E',
    soft: 'rgba(242, 78, 30, 0.13)',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 2.5 5.5 13h6l-1 8.5L18.5 11h-6l1-8.5z"/></svg>`
  },
  installment: {
    id: 'installment',
    name: '信用卡分期',
    short: '分期',
    color: '#D94814',
    soft: 'rgba(217, 72, 20, 0.13)',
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
  { id: 'washi', name: '和纸', en: 'WASHI', themeColor: '#F4F1EA' },
  { id: 'obsidian', name: '墨钛', en: 'OBSIDIAN', themeColor: '#0B0C0E' },
  { id: 'braun', name: '工坊', en: 'BRAUN', themeColor: '#E4E2DC' }
];

export const DESIGN_STORY_CHAPTERS = [
  {
    num: '01 · 少即是多',
    title: '把界面还给生活，而非按钮',
    body: '灵感来自日本和纸手账与迪特·拉姆斯（Dieter Rams）的“少，但更好”。打开素笺时，你面对的是一张温润安静的白纸：零广告、零假数据、零焦虑红字，只有一个焦点——记录当下。'
  },
  {
    num: '02 · 触觉与声学',
    title: '像按下一台博朗袖珍计算器',
    body: '实体键帽的物理按压行程配合 Web Audio 实时合成的微弱木质轻响与热敏出纸声，支持直接输入算式（如 42-10 自动记录满减优惠），让每次记账从“填表”变成一次轻盈的仪式。'
  },
  {
    num: '03 · 真正无感',
    title: '为中国移动支付生态而生',
    body: '原生理解微信支付、支付宝、信用卡、美团外卖、淘宝闪购与信用卡分期；一句话输入、剪贴板自动识别、iPhone 轻点背面快捷指令与本地 CSV 账单导入，数据 100% 留在你自己的设备上。'
  }
];

export function createCleanState() {
  return {
    version: 2,
    theme: 'washi',
    soundEnabled: true,
    monthlyBudget: 0,
    cards: [],
    installments: [],
    transactions: []
  };
}
