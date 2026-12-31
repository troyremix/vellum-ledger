export const APP_VERSION = 'v4.2.1';

export const PAYMENTS = {
  unknown: '未指定', wechat: '微信支付', alipay: '支付宝', credit: '信用卡',
  debit: '储蓄卡', cash: '现金', huabei: '花呗', other: '其他'
};
export const PLATFORMS = {
  meituan: '美团', taobao_flash: '淘宝闪购', jd: '京东', taobao: '淘宝', dianping: '大众点评'
};
export const TYPES = { expense: '支出', income: '收入', refund: '退款', transfer: '转账还款' };
export const CATEGORIES = {
  dining: '餐饮', delivery: '外卖', coffee: '咖啡茶饮', grocery: '日用生鲜',
  shopping: '购物数码', transport: '出行', entertainment: '娱乐订阅', living: '居住账单',
  health: '健康', other: '其他', income: '收入', transfer: '转账还款'
};

export const EDITIONS = [
  { id: 'alabaster', name: '暖纸墨绿', themeColor: '#faf9f5', swatch: '#20493e' },
  { id: 'obsidian', name: '黑曜鎏金', themeColor: '#101116', swatch: '#d9b47e' },
  { id: 'celadon', name: '松烟青瓷', themeColor: '#0c1715', swatch: '#95c9bb' }
];

export function createCleanState() {
  return {
    version: 4,
    theme: 'alabaster',
    soundEnabled: true,
    monthlyBudget: 0, // Default for users with a pre-v4 recurring budget.
    budgets: {},
    cards: [],
    installments: [],
    transactions: []
  };
}
