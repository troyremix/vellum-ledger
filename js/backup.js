import { CATEGORIES, EDITIONS, PAYMENTS, PLATFORMS, TYPES, createCleanState } from './constants.js?v=4.2.1';
import { cents, dayKey, monthKey, shiftMonth, validMoney } from './finance.js?v=4.2.1';
import { platformOf } from './parser.js?v=4.2.1';

export function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

const text = v => typeof v === 'string';
const idOK = id => text(id) && /^[a-z0-9_-]{1,128}$/i.test(id);
const monthOK = str => text(str) && /^\d{4}-(0[1-9]|1[0-2])$/.test(str);
const moneyOrZero = n => n === 0 || validMoney(n);
const integer = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const known = (list, key) => text(key) && Object.hasOwn(list, key);

function isoDate(value) {
  if (!text(value) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return false;
  const d = new Date(value.slice(0, 10) + 'T00:00:00Z');
  return Number.isFinite(Date.parse(value)) && Number.isFinite(+d) && d.toISOString().slice(0,10) === value.slice(0,10);
}

export function validateTransaction(t) {
  requireValue(idOK(t.id) && text(t.merchant) && t.merchant.trim() && validMoney(t.amount) &&
    isoDate(t.date) && known(TYPES, t.type) && known(CATEGORIES, t.category) &&
    known(PAYMENTS, t.payment) && (!t.funding || known(PAYMENTS, t.funding)) &&
    (!t.platform || known(PLATFORMS, t.platform)) && moneyOrZero(t.couponSaved ?? 0) &&
    (!t.orderId || text(t.orderId)) && (!t.note || text(t.note)) &&
    (!t.refundOf || idOK(t.refundOf)) && (!t.cardId || idOK(t.cardId)) &&
    (t.delivery == null || typeof t.delivery === 'boolean') &&
    (!t.sourceKind || ['alipay', 'wechat'].includes(t.sourceKind)) &&
    (!t.installmentId || idOK(t.installmentId)), '流水的金额、日期、名称或分类无效');
  if (t.installmentMeta) {
    const m = t.installmentMeta;
    requireValue(integer(m.total, 2, 36) && integer(m.current, 1, m.total) && validMoney(m.totalAmount), '分期流水无效');
  }
}

export function validateCard(c) {
  requireValue(idOK(c.id) && text(c.name) && c.name.trim() && text(c.bank) &&
    text(c.last4) && /^\d{4}$/.test(c.last4) && integer(c.billingDay, 1, 28) &&
    integer(c.dueDay, 1, 28), '请检查卡名、四位尾号、账单日和还款日');
}

function indexById(list) {
  requireValue(Array.isArray(list) && list.every(x => idOK(x?.id)), '缺少流水、分期或卡片的编号');
  const index = new Map(list.map(o => [o.id, o]));
  requireValue(index.size === list.length, '备份中有重复编号');
  return index;
}

export function validateRelations(state) {
  const cards = indexById(state.cards);
  const plans = indexById(state.installments);
  const txs = indexById(state.transactions);
  const periods = new Set(), refunded = new Map(), orders = new Set();
  for (const c of state.cards) validateCard(c);
  for (const p of state.installments) {
    requireValue(text(p.title) && p.title.trim() && validMoney(p.totalAmount) && validMoney(p.monthlyAmount) &&
      integer(p.periods, 2, 36) && cents(p.totalAmount) >= p.periods && integer(p.paidPeriods, 1, p.periods) &&
      (p.autoDay === undefined || integer(p.autoDay, 0, 31)) &&
      typeof p.settled === 'boolean' && (p.settled || p.paidPeriods < p.periods) &&
      Number.isFinite(p.feeRate) && p.feeRate >= 0 && p.feeRate <= 100 &&
      monthOK(p.startYm) && known(CATEGORIES, p.category) && (!p.cardId || cards.has(p.cardId)), '分期计划或关联卡片无效');
  }
  for (const tx of state.transactions) {
    validateTransaction(tx);
    requireValue(!tx.cardId || cards.has(tx.cardId), '账单中的卡片不存在');
    if (tx.orderId) {
      const key = JSON.stringify([tx.sourceKind, tx.orderId, tx.type]);
      requireValue(tx.sourceKind && !orders.has(key), '导入账单缺少来源或存在重复的订单号');
      orders.add(key);
    }
    if (tx.installmentId) {
      const p = plans.get(tx.installmentId), m = tx.installmentMeta;
      requireValue(tx.type === 'expense' && p && m && m.total === p.periods && m.current <= p.paidPeriods &&
        m.totalAmount === p.totalAmount, '流水与分期计划不一致');
      const key = tx.installmentId + '/' + m.current;
      requireValue(!periods.has(key), '同一计划中包含重复期数，请先核对原账本');
      periods.add(key);
    }
    if (tx.refundOf) {
      const original = txs.get(tx.refundOf);
      requireValue(original?.type === 'expense' && tx.type === 'refund', '退款原单不存在或已变更');
      const amount = (refunded.get(original.id) || 0) + cents(tx.amount);
      requireValue(amount <= cents(original.amount), '累计退款不能超过原单金额');
      refunded.set(original.id, amount);
    }
  }
}

function upgradeLegacy(data) {
  // v3 mixed platforms with payment methods. Keep recorded amounts and times unchanged.
  const s = { ...createCleanState(), ...data, version: 4 };
  s.theme = ({ braun: 'alabaster', washi: 'alabaster' })[s.theme] || s.theme;
  const cardIds = new Set(s.cards.map(c => c.id));
  const plans = new Map(s.installments.map(p => [p.id, p]));
  const seen = new Set();
  // Older releases could create two receipts for the same period after a rename.
  // Keep every amount and date, but only attach one receipt to the schedule.
  for (const t of [...s.transactions].sort((a, b) => new Date(a.date) - new Date(b.date))) {
    const ch = t.channel;
    requireValue(!ch || known(PAYMENTS, ch) || known(PLATFORMS, ch) || ch === 'installment', '备份包含未知支付方式');
    t.platform = known(PLATFORMS, ch) ? ch : platformOf(t.merchant || '');
    t.payment = t.subPay || (known(PAYMENTS, ch) ? ch : ch === 'installment' ? 'credit' : 'unknown');
    const importedCard = t.source === 'csv' && /信用卡/.test(t.note);
    t.funding = importedCard && t.payment !== 'credit' ? 'credit' : '';
    t.delivery = t.category === 'delivery' || /外卖|闪购/.test(t.merchant) || ch === 'taobao_flash';
    if (!cardIds.has(t.cardId)) t.cardId = '';
    if (t.installmentId) {
      const p = plans.get(t.installmentId);
      const m = t.installmentMeta;
      requireValue(p && m, '旧版分期关联不完整，请核对原文件');
      const key = p.id + '/' + m.current;
      if (seen.has(key) || m.total !== p.periods || m.totalAmount !== p.totalAmount) {
        t.review = 'installment';
        t.installmentId = '';
        t.installmentMeta = null;
        t.channel = t.payment;
      } else {
        seen.add(key);
        p.paidPeriods = Math.max(p.paidPeriods, m.current);
      }
    }
  }
  for (const p of s.installments) {
    delete p.autoDay; // Legacy ledgers never opted into automatic recording.
    const first = s.transactions.filter(t => t.installmentId === p.id)
      .sort((a, b) => a.installmentMeta.current - b.installmentMeta.current)[0];
    if (first && isoDate(first.date) && first.installmentMeta.current > 1 &&
        p.startYm === dayKey(new Date(first.date)).slice(0, 7)) {
      const dt = new Date(first.date);
      p.startYm = shiftMonth(monthKey(dt.getFullYear(), dt.getMonth()), 1 - first.installmentMeta.current);
    }
    if (!cardIds.has(p.cardId)) p.cardId = '';
    p.feeRate ??= 0;
    p.category ||= 'shopping';
    p.settled = Boolean(p.settled || p.paidPeriods === p.periods);
  }
  return s;
}

export function parseBackup(raw) {
  let data;
  try { data = JSON.parse(raw); }
  catch { throw new Error('文件不是有效的 JSON 备份'); }
  requireValue(data && [1, 2, 3, 4].includes(data.version) && Array.isArray(data.transactions) &&
    Array.isArray(data.cards) && Array.isArray(data.installments) && !data.isDemo, '备份不完整或版本不受支持');
  const s = data.version < 4 ? upgradeLegacy(data) : data;
  requireValue(EDITIONS.some(t => t.id === s.theme) && typeof s.soundEnabled === 'boolean' &&
    moneyOrZero(s.monthlyBudget) && s.budgets && typeof s.budgets === 'object' && !Array.isArray(s.budgets) &&
    Object.entries(s.budgets).every(([k, v]) => monthOK(k) && moneyOrZero(v)), '备份中的预算或设置无效');
  validateRelations(s);
  return s;
}

export function backupInfo(state) {
  let first = '', last = '';
  for (const t of state.transactions) {
    const d = dayKey(new Date(t.date));
    if (!first || d < first) first = d;
    if (d > last) last = d;
  }
  return { count: state.transactions.length, first, last };
}
