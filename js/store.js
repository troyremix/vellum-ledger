import { createCleanState, PAYMENTS, PLATFORMS, EDITIONS, TYPES } from './constants.js?v=4.3.1';
import { parseBackup, requireValue, validateCard, validateTransaction } from './backup.js?v=4.3.1';
import {
  cents, yuan, dayKey, monthKey, validMoney, shiftMonth, periodAmount, pendingInMonth,
  remainingAmount, makePlan, netCents, pad, stripPeriod, dueInstallments
} from './finance.js?v=4.3.1';

const uid = prefix => prefix + '-' + crypto.randomUUID();
const find = (list, id) => {
  const item = list.find(x => x.id === id);
  requireValue(item, '记录已变更，请重新打开');
  return item;
};
const periodLabel = (p, n) => `${p.title} (第 ${pad(n)}/${pad(p.periods)} 期)`;
const periodMeta = (p, n) => ({ current: n, total: p.periods, totalAmount: p.totalAmount });

function autoDay(value = 0) {
  const day = typeof value === 'string' && /^\d{1,2}$/.test(value) ? Number(value) : value;
  requireValue(Number.isInteger(day) && day >= 0 && day <= 31, '每月还款日应在 1 到 31 日之间');
  return day;
}

// The setup preview and the write path must agree on the first unbooked month.
export function newSchedule(input, date) {
  const { currentPeriod: n, ...terms } = makePlan(input.totalAmount, input.periods, input.currentPeriod, input.feeRate);
  return {
    ...terms, paidPeriods: n, settled: n === terms.periods,
    startYm: shiftMonth(dayKey(new Date(date)).slice(0, 7), 1 - n),
    autoDay: n === terms.periods ? 0 : autoDay(input.autoDay)
  };
}

export function revisedSchedule(plan, patch) {
  const p = { ...plan };
  const periods = Number(patch.periods ?? p.periods);
  const monthly = Number(patch.monthlyAmount ?? p.monthlyAmount);
  if (monthly !== p.monthlyAmount || periods !== p.periods) {
    requireValue(periods >= p.paidPeriods && !p.settled, '总期数不能少于已记期数');
    const terms = makePlan(monthly, periods, p.paidPeriods, 0, true);
    Object.assign(p, { periods, monthlyAmount: monthly, totalAmount: terms.totalAmount, feeRate: 0,
      settled: p.paidPeriods === periods });
  }
  p.autoDay = p.settled || p.closed ? 0 : autoDay(patch.autoDay ?? p.autoDay);
  return p;
}

export function refundable(state, id, exceptId) {
  const tx = find(state.transactions, id);
  const returned = state.transactions.reduce((total, t) =>
    t.refundOf === id && t.id !== exceptId ? total + cents(t.amount) : total, 0);
  return yuan(cents(tx.amount) - returned);
}

const orderKey = item => item.orderId ? JSON.stringify([item.sourceKind, item.orderId, item.type]) : '';
const similarKey = item => [dayKey(new Date(item.date)), item.amount, item.type].join('|');

// Order IDs are authoritative within one source. Day + amount is a hint for review only.
export function previewImport(state, items) {
  const orders = new Set(state.transactions.map(orderKey).filter(Boolean));
  const buckets = new Map();
  const index = t => {
    const key = similarKey(t);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(t);
  };
  state.transactions.forEach(index);
  const fresh = [], possible = [];
  let duplicates = 0;
  for (const item of items) {
    const key = orderKey(item);
    if (key && orders.has(key)) { duplicates++; continue; }
    const matches = buckets.get(similarKey(item)) || [];
    const previous = matches.find(t => !key || !orderKey(t) || item.sourceKind !== t.sourceKind);
    if (previous) possible.push({ item, previous });
    else fresh.push(item);
    if (key) orders.add(key);
    index(item);
  }
  return { fresh, possible, duplicates };
}

function transaction(input, id = uid('tx')) {
  const type = input.type ?? 'expense';
  const platform = input.platform ?? (Object.hasOwn(PLATFORMS, input.channel) ? input.channel : '');
  const payment = input.payment ?? (input.subPay || (Object.hasOwn(PAYMENTS, input.channel) ? input.channel : 'unknown'));
  const installmentId = input.installmentId || '';
  const tx = {
    id, type, amount: input.amount, couponSaved: input.couponSaved ?? 0,
    merchant: input.merchant?.trim() || (type === 'expense' ? '日常消费' : TYPES[type]),
    category: type === 'income' || type === 'transfer' ? type : input.category || 'other',
    platform, payment, funding: input.funding || '', cardId: input.cardId || '',
    delivery: input.delivery ?? (input.category === 'delivery'),
    channel: installmentId ? 'installment' : platform || payment,
    subPay: platform && payment !== 'unknown' ? payment : '',
    installmentId, installmentMeta: input.installmentMeta || null, refundOf: input.refundOf || '',
    note: input.note || '', date: input.date ?? new Date().toISOString(),
    source: input.source || 'manual', sourceKind: input.sourceKind || '', orderId: input.orderId || ''
  };
  validateTransaction(tx);
  return tx;
}

// Mutations run synchronously on a private working copy inside database.js.
// Transactions are immutable rows; a changed row always gets a new object.
export class LedgerStore {
  constructor(state = createCleanState()) {
    const { transactions, ...metadata } = state;
    this.state = { ...structuredClone(metadata), transactions: transactions.slice() };
  }

  getState() { return this.state; }
  exportJSON() { return JSON.stringify(this.state, null, 2); }

  importJSON(raw, confirmed = false) {
    requireValue(confirmed === true, '请先预览并确认替换账本');
    this.state = parseBackup(raw);
  }

  setTheme(theme) {
    requireValue(EDITIONS.some(e => e.id === theme), '主题无效');
    this.state.theme = theme;
  }

  setSoundEnabled(enabled) { this.state.soundEnabled = Boolean(enabled); }

  setBudget(amount, year = new Date().getFullYear(), month = new Date().getMonth()) {
    const val = Number(amount);
    requireValue(val === 0 || validMoney(val), '预算金额无效');
    this.state.budgets[monthKey(year, month)] = val;
  }

  clearAllData() {
    const { theme, soundEnabled } = this.state;
    this.state = { ...createCleanState(), theme, soundEnabled };
  }

  addTransaction(input, bookThrough) {
    let tx = transaction(input);
    if (tx.refundOf) {
      const original = find(this.state.transactions, tx.refundOf);
      requireValue(tx.type === 'refund' && original.type === 'expense' &&
        tx.amount <= refundable(this.state, original.id), '退款金额超过可退金额');
    }
    if (input.installmentPlan && tx.type === 'expense') tx = this.startPlan(tx, input.installmentPlan);
    this.state.transactions.unshift(tx);
    if (bookThrough && tx.installmentId) this.bookDueInstallments(bookThrough, tx.installmentId);
    return tx;
  }

  startPlan(tx, input) {
    const plan = {
      ...newSchedule(input, tx.date), id: uid('inst'), title: stripPeriod(tx.merchant),
      cardId: tx.cardId, category: tx.category
    };
    const n = plan.paidPeriods;
    this.state.installments.unshift(plan);
    return {
      ...tx, amount: periodAmount(plan, n), channel: 'installment', merchant: periodLabel(plan, n),
      installmentId: plan.id, installmentMeta: periodMeta(plan, n)
    };
  }

  updateTransaction(id, patch, bookThrough) {
    const prev = find(this.state.transactions, id);
    const idx = this.state.transactions.indexOf(prev);
    let tx = transaction({ ...prev, ...patch, refundOf: prev.refundOf, installmentId: prev.installmentId,
      installmentMeta: prev.installmentMeta }, id);
    if (prev.installmentId) {
      const plan = find(this.state.installments, prev.installmentId);
      requireValue(tx.type === 'expense', '请先在分期管理中解除关联');
      // A receipt edit can never change the plan's terms, progress or other receipts.
      tx.merchant = periodLabel({ ...plan, title: stripPeriod(tx.merchant) }, prev.installmentMeta.current);
    } else if (patch.installmentPlan && tx.type === 'expense') tx = this.startPlan(tx, patch.installmentPlan);
    this.state.transactions[idx] = tx;
    if (bookThrough && !prev.installmentId && tx.installmentId) this.bookDueInstallments(bookThrough, tx.installmentId);
    return tx;
  }

  deleteTransaction(id) {
    const t = find(this.state.transactions, id);
    requireValue(!this.state.transactions.some(x => x.refundOf === id), '请先处理这笔消费的关联退款');
    this.state.transactions = this.state.transactions.filter(x => x.id !== id);
    if (t.installmentId) {
      const plan = find(this.state.installments, t.installmentId);
      const linked = this.state.transactions.filter(x => x.installmentId === plan.id);
      if (!linked.length) this.deleteInstallment(plan.id);
      else {
        // Deleting the latest entry must not cause it to reappear on reopen.
        if (t.installmentMeta.current === plan.paidPeriods) plan.autoDay = 0;
        plan.paidPeriods = Math.max(...linked.map(x => x.installmentMeta.current));
        plan.settled = Boolean(plan.closed || plan.paidPeriods === plan.periods);
      }
    }
    return t;
  }

  bulkImportTransactions(items) {
    const orders = new Set(this.state.transactions.map(orderKey).filter(Boolean));
    const rows = [];
    for (const item of items) {
      const key = orderKey(item);
      if (key && orders.has(key)) continue;
      if (key) orders.add(key);
      rows.push(transaction({ ...item, source: 'csv' }));
    }
    this.state.transactions = rows.concat(this.state.transactions);
    return rows.length;
  }

  bookDueInstallments(today = dayKey(), onlyId) {
    const added = [];
    for (const plan of this.state.installments) {
      if (onlyId && plan.id !== onlyId) continue;
      for (const { day } of dueInstallments(plan, today)) {
        // Local calendar date, not UTC. Catch-up belongs in the original month.
        const date = new Date(day + 'T00:00:00').toISOString();
        added.push(this.advanceInstallment(plan.id, date, false, true));
      }
    }
    return added;
  }

  advanceInstallment(id, date = new Date().toISOString(), payoff = false, automatic = false) {
    const plan = find(this.state.installments, id);
    if (plan.closed || plan.settled || plan.paidPeriods >= plan.periods) return null;
    const n = payoff ? plan.periods : plan.paidPeriods + 1;
    requireValue(!this.state.transactions.some(t => t.installmentId === id && t.installmentMeta.current === n),
      '该期已记过，请刷新');
    const amount = payoff ? remainingAmount(plan) : periodAmount(plan, n);
    const previous = this.state.transactions.find(t => t.installmentId === id && t.installmentMeta.current === plan.paidPeriods);
    const tx = this.addTransaction({
      amount, date, payment: previous?.payment ?? 'credit', cardId: previous?.cardId ?? plan.cardId,
      platform: previous?.platform, funding: previous?.funding,
      installmentId: id, installmentMeta: periodMeta(plan, n), category: plan.category,
      merchant: payoff ? plan.title + ' · 提前结清' : periodLabel(plan, n),
      source: automatic ? 'installment-auto' : 'installment'
    });
    plan.paidPeriods = n;
    plan.settled = n === plan.periods;
    if (plan.settled) plan.autoDay = 0;
    return tx;
  }

  updateInstallment(id, patch, bookThrough) {
    const p = find(this.state.installments, id);
    const title = patch.title.trim();
    requireValue(title, '请填写计划名称');
    const updated = revisedSchedule(p, patch);
    // A day-only change must not overwrite manually edited receipt names.
    if (title !== p.title || updated.periods !== p.periods || updated.totalAmount !== p.totalAmount) {
      this.state.transactions = this.state.transactions.map(t => {
        if (t.installmentId !== p.id) return t;
        const n = t.installmentMeta.current;
        const merchant = title === p.title
          ? periodLabel({ ...updated, title: stripPeriod(t.merchant) }, n)
          : periodLabel({ ...updated, title }, n);
        return { ...t, merchant, installmentMeta: periodMeta(updated, n) };
      });
    }
    Object.assign(p, updated, { title });
    if (bookThrough) this.bookDueInstallments(bookThrough, id);
    return p;
  }

  settleInstallment(id, recordPayment = false, date) {
    if (recordPayment) return this.advanceInstallment(id, date, true);
    const plan = find(this.state.installments, id);
    plan.closed = true;
    plan.settled = true;
    plan.autoDay = 0;
  }

  deleteInstallment(id) {
    this.state.installments = this.state.installments.filter(p => p.id !== id);
    this.state.transactions = this.state.transactions.map(t => t.installmentId === id
      ? { ...t, installmentId: '', installmentMeta: null, channel: t.platform || t.payment } : t);
  }

  addCreditCard(card) {
    const c = { id: uid('cc'), name: card.name.trim(), bank: card.name.trim(), last4: card.last4,
      billingDay: Number(card.billingDay), dueDay: Number(card.dueDay) };
    validateCard(c);
    this.state.cards.push(c);
  }

  deleteCreditCard(id) {
    this.state.cards = this.state.cards.filter(c => c.id !== id);
    this.state.transactions = this.state.transactions.map(t => t.cardId === id ? { ...t, cardId: '' } : t);
    for (const p of this.state.installments) if (p.cardId === id) p.cardId = '';
  }
}

export const store = new LedgerStore();

export function getMonthTransactions(transactions, year, month) {
  return transactions.filter(t => {
    const d = new Date(t.date);
    return d.getFullYear() === year && d.getMonth() === month;
  }).sort((a, b) => new Date(b.date) - new Date(a.date));
}

export function computeMonthSummary(state, year, month) {
  const txs = getMonthTransactions(state.transactions, year, month);
  const byChannel = {}, byDay = {}, byPlatform = {}, byPayment = {};
  let expense = 0, income = 0, couponSaved = 0, installmentSpent = 0;
  const add = (map, key, value) => { map[key] = (map[key] || 0) + value; };
  const deliveryStats = { meituanCount: 0, meituanTotal: 0, taobaoCount: 0, taobaoTotal: 0 };
  for (const t of txs) {
    if (t.type === 'income') income += cents(t.amount);
    const net = netCents(t);
    if (!net) continue;
    expense += net;
    if (t.installmentId) installmentSpent += net;
    if (t.type === 'expense') couponSaved += cents(t.couponSaved || 0);
    add(byDay, new Date(t.date).getDate(), net);
    add(byChannel, t.funding || t.payment || 'unknown', net);
    add(byPayment, t.payment || 'unknown', net);
    if (t.platform) add(byPlatform, t.platform, net);
    if (t.delivery && ['meituan', 'taobao_flash'].includes(t.platform)) {
      const rail = t.platform === 'meituan' ? 'meituan' : 'taobao';
      if (t.type === 'expense') deliveryStats[rail + 'Count']++;
      deliveryStats[rail + 'Total'] += net;
    }
  }
  for (const map of [byChannel, byDay, byPlatform, byPayment]) {
    for (const key of Object.keys(map)) map[key] = yuan(map[key]);
  }
  deliveryStats.taobaoTotal = yuan(deliveryStats.taobaoTotal);
  deliveryStats.meituanTotal = yuan(deliveryStats.meituanTotal);
  const ym = monthKey(year, month);
  const budget = state.budgets?.[ym] ?? state.monthlyBudget ?? 0;
  const pending = state.installments.reduce((n, p) => n + cents(pendingInMonth(p, ym)), 0);
  return {
    txs, byDay, byChannel, byPayment, byPlatform, deliveryStats, expense: yuan(expense), income: yuan(income),
    couponSaved: yuan(couponSaved), installmentSpent: yuan(installmentSpent), remainingUnbookedInst: yuan(pending),
    daysInMonth: new Date(year, month + 1, 0).getDate(), budget,
    safeRemaining: yuan(cents(budget) - expense - pending), remaining: yuan(cents(budget) - expense),
    spentPct: budget > 0 ? Math.round(expense / cents(budget) * 100) : 0
  };
}

export function computeInstallmentWaterfall(plans, refDate = new Date()) {
  return Array.from({ length: 6 }, (_, offset) => {
    const date = new Date(refDate.getFullYear(), refDate.getMonth() + offset, 1);
    const ym = monthKey(date.getFullYear(), date.getMonth());
    const total = plans.reduce((sum, p) => sum + cents(pendingInMonth(p, ym)), 0);
    return { ym, label: `${date.getMonth() + 1}月`, total: yuan(total) };
  });
}
export function computeCardGraceInfo(card, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  // Spending ON billingDay still enters current statement; spending AFTER billingDay enters next statement
  let stmtDate = new Date(y, m, card.billingDay);
  if (d > card.billingDay) stmtDate = new Date(y, m + 1, card.billingDay);

  let dueDate = new Date(stmtDate.getFullYear(), stmtDate.getMonth(), card.dueDay);
  if (card.dueDay <= card.billingDay) dueDate = new Date(stmtDate.getFullYear(), stmtDate.getMonth() + 1, card.dueDay);

  const startOfToday = new Date(y, m, d);
  return {
    card,
    graceDays: Math.round((dueDate - startOfToday) / 86400000),
    dueLabel: `${dueDate.getMonth() + 1}/${dueDate.getDate()}`
  };
}
