/* ==========================================================================
   VELLUM · 素笺 — Local-First Store, Credit Radar & Installment Projection
   Zero backend. 100% private in browser localStorage.
   ========================================================================== */

import { createSeedState } from './constants.js';

const STORAGE_KEY = 'vellum_ledger_state_v1';

class LedgerStore {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.transactions)) {
          return {
            ...createSeedState(),
            ...parsed
          };
        }
      }
    } catch {
      // Fallback to seed state
    }
    const seed = createSeedState();
    this.persist(seed);
    return seed;
  }

  persist(nextState = this.state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // Storage quota fallback
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(event = {}) {
    this.persist();
    this.listeners.forEach((fn) => fn(this.state, event));
  }

  getState() {
    return this.state;
  }

  setTheme(theme) {
    this.state.theme = theme;
    this.notify({ kind: 'theme' });
  }

  setSoundEnabled(enabled) {
    this.state.soundEnabled = Boolean(enabled);
    this.notify({ kind: 'sound' });
  }

  setBudget(amount) {
    const val = Math.max(100, Number(amount) || 5000);
    this.state.monthlyBudget = Math.round(val);
    this.notify({ kind: 'budget' });
  }

  dismissDemoBanner() {
    this.state.demoDismissed = true;
    this.notify({ kind: 'ui' });
  }

  clearDemoAndStartFresh() {
    this.state.isDemo = false;
    this.state.demoDismissed = true;
    this.state.transactions = [];
    this.state.installments = [];
    this.notify({ kind: 'reset' });
  }

  restoreDemoData() {
    const theme = this.state.theme;
    const soundEnabled = this.state.soundEnabled;
    this.state = { ...createSeedState(), theme, soundEnabled };
    this.notify({ kind: 'reset' });
  }

  addTransaction(txInput) {
    const id = 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    const dateISO = txInput.date || new Date().toISOString();
    let installmentId = txInput.installmentId || '';
    let installmentMeta = txInput.installmentMeta || null;
    let merchant = txInput.merchant || '日常消费';

    // If creating a new credit card installment plan
    if (txInput.channel === 'installment' && txInput.installmentPlan && !installmentId) {
      const plan = txInput.installmentPlan;
      installmentId = 'inst-' + Date.now().toString(36);
      const dt = new Date(dateISO);
      const startYm = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      this.state.installments.unshift({
        id: installmentId,
        title: merchant,
        cardId: txInput.cardId || (this.state.cards[0]?.id || ''),
        totalAmount: plan.totalAmount,
        periods: plan.periods,
        paidPeriods: 1,
        feeRate: plan.feeRate || 0,
        monthlyAmount: plan.monthlyAmount,
        category: txInput.category || 'shopping',
        startYm
      });
      installmentMeta = {
        current: 1,
        total: plan.periods,
        totalAmount: plan.totalAmount
      };
      merchant = `${merchant} (第 01/${String(plan.periods).padStart(2, '0')} 期)`;
    }

    const tx = {
      id,
      type: txInput.type === 'income' ? 'income' : 'expense',
      amount: Math.round(Number(txInput.amount) * 100) / 100,
      couponSaved: Math.round((Number(txInput.couponSaved) || 0) * 100) / 100,
      channel: txInput.channel || 'wechat',
      subPay: txInput.subPay || '',
      cardId: txInput.cardId || '',
      installmentId,
      installmentMeta,
      category: txInput.category || 'dining',
      merchant,
      note: txInput.note || '',
      date: dateISO,
      source: txInput.source || 'manual'
    };

    this.state.transactions.unshift(tx);
    this.notify({ kind: 'add_tx', tx });
    return tx;
  }

  updateTransaction(id, patch) {
    const idx = this.state.transactions.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    this.state.transactions[idx] = {
      ...this.state.transactions[idx],
      ...patch
    };
    this.notify({ kind: 'update_tx', id });
    return this.state.transactions[idx];
  }

  deleteTransaction(id) {
    this.state.transactions = this.state.transactions.filter((t) => t.id !== id);
    this.notify({ kind: 'delete_tx', id });
  }

  bulkImportTransactions(items) {
    const existingKeys = new Set(
      this.state.transactions.map((t) => `${t.date.slice(0, 16)}|${t.amount}|${t.merchant}`)
    );
    let added = 0;
    for (const item of items) {
      const key = `${(item.date || '').slice(0, 16)}|${item.amount}|${item.merchant}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      this.state.transactions.push({
        id: 'tx-imp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
        type: item.type || 'expense',
        amount: item.amount,
        couponSaved: item.couponSaved || 0,
        channel: item.channel || 'alipay',
        subPay: item.subPay || '',
        cardId: item.cardId || '',
        category: item.category || 'dining',
        merchant: item.merchant,
        note: item.note || '',
        date: item.date || new Date().toISOString(),
        source: 'csv'
      });
      added++;
    }
    this.state.transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    this.notify({ kind: 'import', added });
    return added;
  }

  advanceInstallment(id) {
    const plan = this.state.installments.find((p) => p.id === id);
    if (!plan || plan.paidPeriods >= plan.periods) return null;
    plan.paidPeriods += 1;
    const tx = this.addTransaction({
      type: 'expense',
      amount: plan.monthlyAmount,
      channel: 'installment',
      cardId: plan.cardId,
      installmentId: plan.id,
      installmentMeta: { current: plan.paidPeriods, total: plan.periods, totalAmount: plan.totalAmount },
      category: plan.category || 'shopping',
      merchant: `${plan.title} (第 ${String(plan.paidPeriods).padStart(2, '0')}/${String(plan.periods).padStart(2, '0')} 期)`,
      note: '分期自动/手动入账',
      source: 'installment'
    });
    return tx;
  }

  settleInstallment(id) {
    const plan = this.state.installments.find((p) => p.id === id);
    if (!plan) return;
    plan.paidPeriods = plan.periods;
    this.notify({ kind: 'installment_update' });
  }

  deleteInstallment(id) {
    this.state.installments = this.state.installments.filter((p) => p.id !== id);
    this.notify({ kind: 'installment_update' });
  }

  addCreditCard(card) {
    const id = 'cc-' + Date.now().toString(36);
    this.state.cards.push({
      id,
      bank: card.bank || '自定义银行',
      name: card.name || '信用卡',
      last4: String(card.last4 || '0000').slice(-4),
      billingDay: Math.min(28, Math.max(1, parseInt(card.billingDay, 10) || 10)),
      dueDay: Math.min(28, Math.max(1, parseInt(card.dueDay, 10) || 28)),
      limit: Number(card.limit) || 30000,
      color: card.color || '#5348E0'
    });
    this.notify({ kind: 'card_update' });
  }

  deleteCreditCard(id) {
    this.state.cards = this.state.cards.filter((c) => c.id !== id);
    this.notify({ kind: 'card_update' });
  }

  exportJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  importJSON(rawString) {
    const parsed = JSON.parse(rawString);
    if (!parsed || !Array.isArray(parsed.transactions)) {
      throw new Error('备份文件格式不正确');
    }
    this.state = {
      ...createSeedState(),
      ...parsed,
      isDemo: false
    };
    this.notify({ kind: 'import_json' });
  }
}

/* ==========================================================================
   Financial Intelligence Helpers
   ========================================================================== */

export function getMonthTransactions(transactions, year, month) {
  return transactions
    .filter((t) => {
      const d = new Date(t.date);
      return d.getFullYear() === year && d.getMonth() === month;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

export function computeMonthSummary(state, year, month) {
  const txs = getMonthTransactions(state.transactions, year, month);
  let expense = 0;
  let income = 0;
  let couponSaved = 0;
  let installmentSpent = 0;

  const byChannel = {};
  const byCategory = {};
  const byDay = {};

  for (const t of txs) {
    if (t.type === 'income') {
      income += t.amount;
      continue;
    }
    expense += t.amount;
    couponSaved += t.couponSaved || 0;
    if (t.channel === 'installment') installmentSpent += t.amount;

    byChannel[t.channel] = (byChannel[t.channel] || 0) + t.amount;
    byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
    const day = new Date(t.date).getDate();
    byDay[day] = (byDay[day] || 0) + t.amount;
  }

  // Active monthly installment commitment (those not yet settled)
  const activePlans = state.installments.filter((p) => p.paidPeriods < p.periods);
  const committedInstallments = activePlans.reduce((sum, p) => sum + p.monthlyAmount, 0);
  const remainingUnbookedInst = Math.max(0, committedInstallments - installmentSpent);

  const now = new Date();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month;
  const remainingDays = isCurrentMonth ? Math.max(1, daysInMonth - now.getDate() + 1) : daysInMonth;
  const monthProgressPct = isCurrentMonth ? Math.min(100, (now.getDate() / daysInMonth) * 100) : 100;

  const budget = state.monthlyBudget || 6000;
  const effectiveSpent = expense + remainingUnbookedInst;
  const safeRemaining = Math.max(0, budget - effectiveSpent);
  const dailySafeToSpend = safeRemaining / remainingDays;

  // Delivery & Flash Commerce specific insight
  const meituanTxs = txs.filter((t) => t.type === 'expense' && t.channel === 'meituan');
  const taobaoTxs = txs.filter((t) => t.type === 'expense' && t.channel === 'taobao_flash');

  return {
    txs,
    expense,
    income,
    couponSaved,
    installmentSpent,
    remainingUnbookedInst,
    committedInstallments,
    budget,
    safeRemaining,
    dailySafeToSpend,
    remainingDays,
    daysInMonth,
    monthProgressPct,
    isCurrentMonth,
    byChannel,
    byCategory,
    byDay,
    deliveryStats: {
      meituanCount: meituanTxs.length,
      meituanTotal: meituanTxs.reduce((s, t) => s + t.amount, 0),
      meituanSaved: meituanTxs.reduce((s, t) => s + (t.couponSaved || 0), 0),
      taobaoCount: taobaoTxs.length,
      taobaoTotal: taobaoTxs.reduce((s, t) => s + t.amount, 0),
      taobaoSaved: taobaoTxs.reduce((s, t) => s + (t.couponSaved || 0), 0)
    }
  };
}

/**
 * Computes exact interest-free grace period if swiping this credit card TODAY.
 */
export function computeCardGraceInfo(card, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  // Next statement date
  let stmtDate = new Date(y, m, card.billingDay);
  if (d >= card.billingDay) {
    stmtDate = new Date(y, m + 1, card.billingDay);
  }

  // Due date following that statement date
  let dueDate = new Date(stmtDate.getFullYear(), stmtDate.getMonth(), card.dueDay);
  if (card.dueDay <= card.billingDay) {
    dueDate = new Date(stmtDate.getFullYear(), stmtDate.getMonth() + 1, card.dueDay);
  }

  const startOfToday = new Date(y, m, d);
  const graceDays = Math.round((dueDate - startOfToday) / 86400000);
  const daysToStmt = Math.round((stmtDate - startOfToday) / 86400000);

  return {
    card,
    graceDays,
    daysToStmt,
    stmtLabel: `${stmtDate.getMonth() + 1}/${stmtDate.getDate()}`,
    dueLabel: `${dueDate.getMonth() + 1}/${dueDate.getDate()}`
  };
}

/**
 * Projects future 6 months of fixed credit card installment obligations.
 */
export function computeInstallmentWaterfall(installments, refDate = new Date()) {
  const months = [];
  for (let offset = 0; offset < 6; offset++) {
    const dt = new Date(refDate.getFullYear(), refDate.getMonth() + offset, 1);
    let total = 0;
    let activeCount = 0;
    for (const plan of installments) {
      const remaining = plan.periods - plan.paidPeriods;
      // Offset 0 = current month (if remaining > 0 or already paid this month), offset >= 1 = future remaining
      if (offset === 0) {
        if (plan.paidPeriods <= plan.periods && remaining >= 0) {
          total += plan.monthlyAmount;
          activeCount++;
        }
      } else if (remaining >= offset) {
        total += plan.monthlyAmount;
        activeCount++;
      }
    }
    months.push({
      label: `${dt.getMonth() + 1}月`,
      fullLabel: `${dt.getFullYear()}年${dt.getMonth() + 1}月`,
      total: Math.round(total * 100) / 100,
      activeCount
    });
  }
  return months;
}

export const store = new LedgerStore();
