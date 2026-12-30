/* ==========================================================================
   VELLUM · 素笺 — Domain Constants, Bespoke Geometric Sigils & Seed Story
   ========================================================================== */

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
  { id: 'wechat', label: '微信扣款' },
  { id: 'alipay', label: '支付宝扣款' },
  { id: 'credit', label: '信用卡扣款' },
  { id: 'monthly', label: '月付/花呗' }
];

export const CATEGORIES = {
  delivery: { id: 'delivery', name: '外卖速达', symbol: '◫' },
  coffee: { id: 'coffee', name: '咖啡茶饮', symbol: '◌' },
  dining: { id: 'dining', name: '正餐聚会', symbol: '◎' },
  grocery: { id: 'grocery', name: '生鲜日用', symbol: '◰' },
  shopping: { id: 'shopping', name: '数码好物', symbol: '◇' },
  transport: { id: 'transport', name: '出行通勤', symbol: '↗' },
  entertainment: { id: 'entertainment', name: '影音订阅', symbol: '▷' },
  living: { id: 'living', name: '居住账单', symbol: '⌂' },
  health: { id: 'health', name: '运动健康', symbol: '✦' },
  income: { id: 'income', name: '入账回血', symbol: '+' }
};

export const CATEGORY_LIST = Object.values(CATEGORIES);

export const EDITIONS = [
  { id: 'washi', name: '和纸', en: 'WASHI PAPER', themeColor: '#F4F1EA' },
  { id: 'obsidian', name: '墨钛', en: 'OBSIDIAN INK', themeColor: '#0B0C0E' },
  { id: 'braun', name: '工坊', en: 'BRAUN ATELIER', themeColor: '#E4E2DC' }
];

export const DESIGN_STORY_CHAPTERS = [
  {
    num: 'PROLOGUE · 序章',
    style: '问题本质 · The Paradox of Weightless Money',
    title: '当支付只需要 0.3 秒，钱失去了重量',
    body: '刷脸、碰一碰、25 分钟送达的美团与淘宝闪购、悄无声息滑入未来十二个月的信用卡分期——现代支付极致丝滑，却也让我们对生活的节奏彻底“失重”。传统记账软件用焦虑的红色数字和广告弹窗惩罚你，于是每个人都在第三天放弃。素笺 VELLUM 的出发点不是“管住你”，而是把数字流动还原为有触感、有美感的生活留痕。'
  },
  {
    num: 'ACT I · 灵动捕手',
    style: 'Apple Liquid Glass × Linear Command Bar',
    title: '无感接入：比支付多出的动作不超过 1 秒',
    body: '顶部的灵动捕获条融合了 iOS 流体玻璃与命令栏直觉。粘贴银行短信、微信/支付宝凭证，或随口说一句“美团外卖麦当劳 42.5 减 10 微信”，本地解析引擎在 2 毫秒内完成渠道、商户、满减与分期拆解。配合 iPhone「轻点背面两下」快捷指令 URL 协议，真正做到付款即印刻、零云端上传。'
  },
  {
    num: 'ACT II · 机械印刻',
    style: 'Dieter Rams Braun ET66 × Teenage Engineering',
    title: '像把玩一台袖珍工业仪器一样记账',
    body: '向博朗 ET66 与 Teenage Engineering 致敬：数字键帽拥有真实按压行程与 Web Audio 实时合成的微弱机械木质敲击声，支持原地算式（输入 42.5-10 自动记录省下的神券金额）。那枚标志性的博朗国际橙「印刻」键按下瞬间，伴随轻微热敏出纸声，把一次消费落墨成纸。'
  },
  {
    num: 'ACT III · 和纸与热敏小票',
    style: 'Japanese Washi Stationery × Swiss Grid × Thermal Aging',
    title: '有呼吸感的瑞士网格，会随时间褪色的热敏油墨',
    body: '3.8% 细微纤维噪点让屏幕泛起日本和纸的柔光；等宽数字（Tabular Numerals）让每一列金额如瑞士铁路时刻表般严谨。当日消费如刚出纸的热敏小票般墨色浓黑，随天数推移油墨微微泛柔——时间在你指尖可视化。点击任意记录，展开锯齿撕边小票，还能一键生成小红书质感高清小票海报。'
  },
  {
    num: 'ACT IV · 穿透未来',
    style: 'Credit Card Radar × Installment Tape Reels',
    title: '真正理解中国移动支付与分期生态',
    body: '不套用欧美银行思维：第一公民级支持微信支付、支付宝、美团外卖、淘宝闪购、信用卡免息期雷达（自动计算今天刷哪张卡免息期最长），并将每一笔信用卡分期可视化为瑞士刻度磁带轨与未来 6 个月现金流瀑布，提前看见哪个月将迎来“分期解脱日”。'
  }
];

export const SIMULATOR_PRESETS = [
  {
    label: '美团外卖 + 神券',
    channel: 'meituan',
    text: '美团外卖 麦当劳双层吉士堡套餐 44.5 减12 微信'
  },
  {
    label: '淘宝闪购 · 茶饮',
    channel: 'taobao_flash',
    text: '淘宝闪购 霸王茶姬伯牙绝弦 21.0 红包6 支付宝'
  },
  {
    label: '微信支付凭证',
    channel: 'wechat',
    text: '微信支付凭证 付款给 瑞幸咖啡 ￥16.90'
  },
  {
    label: '支付宝消费',
    channel: 'alipay',
    text: '支付宝付款成功 盒马鲜生 78.60元'
  },
  {
    label: '银行信用卡短信',
    channel: 'credit',
    text: '【招商银行】您尾号8821信用卡消费人民币156.00元，商户：Manner Coffee 烘焙店'
  },
  {
    label: '信用卡 12 期分期',
    channel: 'installment',
    text: '招行信用卡 Apple Watch Ultra 5999 分12期 免息'
  }
];

export function getContextualQuickChips(now = new Date()) {
  const h = now.getHours();
  if (h >= 6 && h < 11) {
    return [
      { label: '瑞幸咖啡', channel: 'alipay', category: 'coffee', merchant: '瑞幸咖啡', hintAmount: '16.9' },
      { label: '通勤地铁', channel: 'alipay', category: 'transport', merchant: '城市地铁', hintAmount: '5' },
      { label: '便利店早餐', channel: 'wechat', category: 'dining', merchant: '全家便利店', hintAmount: '14.5' },
      { label: '淘宝闪购早餐', channel: 'taobao_flash', category: 'delivery', merchant: '淘宝闪购·早餐', hintAmount: '18.8' }
    ];
  }
  if (h >= 11 && h < 15) {
    return [
      { label: '美团外卖午餐', channel: 'meituan', category: 'delivery', merchant: '美团外卖·午餐', hintAmount: '29.8' },
      { label: '淘宝闪购饮品', channel: 'taobao_flash', category: 'coffee', merchant: '霸王茶姬', hintAmount: '16.0' },
      { label: '工作简餐', channel: 'wechat', category: 'dining', merchant: '轻食沙拉', hintAmount: '34.0' },
      { label: '信用卡刷卡', channel: 'credit', category: 'dining', merchant: '商务午宴', hintAmount: '' }
    ];
  }
  if (h >= 15 && h < 18) {
    return [
      { label: '淘宝闪购下午茶', channel: 'taobao_flash', category: 'coffee', merchant: '喜茶·淘宝闪购', hintAmount: '18.0' },
      { label: 'Manner 咖啡', channel: 'wechat', category: 'coffee', merchant: 'Manner Coffee', hintAmount: '20.0' },
      { label: '美团甜点', channel: 'meituan', category: 'delivery', merchant: '美团外卖·甜品', hintAmount: '26.5' },
      { label: '盒马生鲜', channel: 'alipay', category: 'grocery', merchant: '盒马鲜生', hintAmount: '' }
    ];
  }
  if (h >= 18 && h < 22) {
    return [
      { label: '美团外卖晚餐', channel: 'meituan', category: 'delivery', merchant: '美团外卖·晚餐', hintAmount: '36.5' },
      { label: '淘宝闪购超市', channel: 'taobao_flash', category: 'grocery', merchant: '淘宝闪购·百货', hintAmount: '45.0' },
      { label: '聚餐刷卡', channel: 'credit', category: 'dining', merchant: '朋友聚餐', hintAmount: '' },
      { label: '滴滴回家', channel: 'alipay', category: 'transport', merchant: '滴滴出行', hintAmount: '24.5' }
    ];
  }
  return [
    { label: '美团夜宵', channel: 'meituan', category: 'delivery', merchant: '美团外卖·烧烤夜宵', hintAmount: '48.0' },
    { label: '淘宝闪购急送', channel: 'taobao_flash', category: 'grocery', merchant: '淘宝闪购·24h便利', hintAmount: '25.0' },
    { label: '深夜打车', channel: 'alipay', category: 'transport', merchant: '滴滴快车', hintAmount: '32.0' },
    { label: '数码分期', channel: 'installment', category: 'shopping', merchant: '数码好物', hintAmount: '' }
  ];
}

function isoDaysAgo(daysAgo, hour = 12, minute = 30) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  // Keep within current month if today is early in month
  const now = new Date();
  if (d.getMonth() !== now.getMonth()) {
    const clamped = new Date(now.getFullYear(), now.getMonth(), 1, hour, minute, 0, 0);
    return clamped.toISOString();
  }
  return d.toISOString();
}

export function createSeedState() {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const cards = [
    { id: 'cc-cmb', bank: '招商银行', name: '招行经典白', last4: '8821', billingDay: 5, dueDay: 23, limit: 60000, color: '#D93829' },
    { id: 'cc-citic', bank: '中信银行', name: '中信 i 白金', last4: '4392', billingDay: 15, dueDay: 4, limit: 45000, color: '#5348E0' },
    { id: 'cc-bocom', bank: '交通银行', name: '交行优逸白', last4: '1067', billingDay: 22, dueDay: 16, limit: 35000, color: '#1677FF' }
  ];

  const installments = [
    {
      id: 'inst-macbook',
      title: 'MacBook Air M4 · Apple Store',
      cardId: 'cc-cmb',
      totalAmount: 8999,
      periods: 12,
      paidPeriods: 4,
      feeRate: 0,
      monthlyAmount: 749.92,
      category: 'shopping',
      startYm: ym
    },
    {
      id: 'inst-airpods',
      title: 'AirPods Pro 3 · 京东自营',
      cardId: 'cc-citic',
      totalAmount: 1899,
      periods: 6,
      paidPeriods: 3,
      feeRate: 0,
      monthlyAmount: 316.50,
      category: 'shopping',
      startYm: ym
    },
    {
      id: 'inst-dyson',
      title: 'Dyson 吹风机 Supersonic',
      cardId: 'cc-bocom',
      totalAmount: 2990,
      periods: 6,
      paidPeriods: 5,
      feeRate: 0.35,
      monthlyAmount: 508.80,
      category: 'living',
      startYm: ym
    }
  ];

  const transactions = [
    {
      id: 'tx-101',
      type: 'expense',
      amount: 16.9,
      couponSaved: 6.0,
      channel: 'alipay',
      subPay: '',
      category: 'coffee',
      merchant: '瑞幸咖啡 · 生椰拿铁',
      note: '早安续命 · 9.9元券抵扣',
      date: isoDaysAgo(0, 9, 18),
      source: 'shortcut'
    },
    {
      id: 'tx-102',
      type: 'expense',
      amount: 31.5,
      couponSaved: 11.0,
      channel: 'meituan',
      subPay: 'wechat',
      category: 'delivery',
      merchant: '美团外卖 · 轻食能量碗',
      note: '神券满35减11 · 微信免密',
      date: isoDaysAgo(0, 12, 14),
      source: 'shortcut'
    },
    {
      id: 'tx-103',
      type: 'expense',
      amount: 15.8,
      couponSaved: 7.2,
      channel: 'taobao_flash',
      subPay: 'alipay',
      category: 'coffee',
      merchant: '淘宝闪购 · 霸王茶姬伯牙绝弦',
      note: '闪购红包叠加 · 22分钟送达',
      date: isoDaysAgo(1, 15, 42),
      source: 'nlp'
    },
    {
      id: 'tx-104',
      type: 'expense',
      amount: 168.0,
      couponSaved: 0,
      channel: 'credit',
      cardId: 'cc-cmb',
      category: 'dining',
      merchant: '小酒馆 · 朋友晚酌',
      note: '招行经典白 · 享超长免息期',
      date: isoDaysAgo(1, 20, 35),
      source: 'manual'
    },
    {
      id: 'tx-105',
      type: 'expense',
      amount: 84.6,
      couponSaved: 15.0,
      channel: 'alipay',
      category: 'grocery',
      merchant: '盒马鲜生 · 水果与鲜奶',
      note: '晚间折扣生鲜',
      date: isoDaysAgo(2, 19, 10),
      source: 'csv'
    },
    {
      id: 'tx-106',
      type: 'expense',
      amount: 28.4,
      couponSaved: 9.0,
      channel: 'meituan',
      subPay: 'wechat',
      category: 'delivery',
      merchant: '美团外卖 · 麦当劳麦辣鸡腿堡',
      note: '周五快乐餐 · 神券膨胀',
      date: isoDaysAgo(3, 12, 26),
      source: 'shortcut'
    },
    {
      id: 'tx-107',
      type: 'expense',
      amount: 42.9,
      couponSaved: 12.0,
      channel: 'taobao_flash',
      subPay: 'alipay',
      category: 'grocery',
      merchant: '淘宝闪购 · 屈臣氏日用急送',
      note: '家里纸巾和洗漱品补货',
      date: isoDaysAgo(4, 21, 5),
      source: 'manual'
    },
    {
      id: 'tx-108',
      type: 'expense',
      amount: 34.0,
      couponSaved: 0,
      channel: 'wechat',
      category: 'transport',
      merchant: '滴滴出行 · 机场快线',
      note: '微信免密代扣',
      date: isoDaysAgo(5, 8, 45),
      source: 'manual'
    },
    {
      id: 'tx-109',
      type: 'expense',
      amount: 749.92,
      couponSaved: 0,
      channel: 'installment',
      cardId: 'cc-cmb',
      installmentId: 'inst-macbook',
      installmentMeta: { current: 4, total: 12, totalAmount: 8999 },
      category: 'shopping',
      merchant: 'MacBook Air M4 (第 04/12 期)',
      note: '招行 12 期 0 息分期自动入账',
      date: isoDaysAgo(6, 10, 0),
      source: 'installment'
    },
    {
      id: 'tx-110',
      type: 'expense',
      amount: 268.0,
      couponSaved: 0,
      channel: 'credit',
      cardId: 'cc-citic',
      category: 'grocery',
      merchant: '山姆会员商店 · 周末采购',
      note: '中信卡周末双倍积分',
      date: isoDaysAgo(7, 16, 20),
      source: 'manual'
    },
    {
      id: 'tx-111',
      type: 'expense',
      amount: 38.0,
      couponSaved: 0,
      channel: 'wechat',
      category: 'entertainment',
      merchant: 'Apple Music & iCloud+ 200GB',
      note: '月度数字订阅',
      date: isoDaysAgo(8, 11, 0),
      source: 'manual'
    },
    {
      id: 'tx-112',
      type: 'expense',
      amount: 19.5,
      couponSaved: 8.5,
      channel: 'taobao_flash',
      subPay: 'alipay',
      category: 'delivery',
      merchant: '淘宝闪购 · 喜茶烤黑糖波波',
      note: '下午茶闪购补贴',
      date: isoDaysAgo(9, 15, 12),
      source: 'shortcut'
    },
    {
      id: 'tx-113',
      type: 'expense',
      amount: 99.0,
      couponSaved: 0,
      channel: 'wechat',
      category: 'health',
      merchant: '乐刻健身 · 月卡续费',
      note: '保持每周三次运动',
      date: isoDaysAgo(10, 18, 30),
      source: 'manual'
    },
    {
      id: 'tx-114',
      type: 'income',
      amount: 320.0,
      couponSaved: 0,
      channel: 'alipay',
      category: 'income',
      merchant: '差旅交通报销入账',
      note: '公司财务报销打款',
      date: isoDaysAgo(4, 14, 15),
      source: 'manual'
    }
  ];

  return {
    version: 1,
    isDemo: true,
    demoDismissed: false,
    theme: 'washi',
    soundEnabled: true,
    monthlyBudget: 6500,
    cards,
    installments,
    transactions
  };
}
