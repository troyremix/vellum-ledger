/* ==========================================================================
   VELLUM · 素笺 v2 — Clean Local-First Store (Zero Fake Data)
   ========================================================================== */

import { createCleanState } from './constants.js';

const STORAGE_KEY = 'vellum_ledger_state_v2';
const LEGACY_KEY = 'vellum_ledger_state_v1';

class LedgerStore {
  constructor() {
    this.state = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.transactions)) {
          return { ...createCleanState(), ...parsed };
        }
      }
      // Migrate real user data from v1 ONLY if it was not demo data
      const legacyRaw = localStorage.getItem(LEGACY_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (legacy && legacy.isDemo === false && Array.isArray(legacy.transactions)) {
          const migrated = {
            ...createCleanState(),
            theme: legacy.theme || 'washi',
            soundEnabled: legacy.soundEnabled !== false,
            monthlyBudget: legacy.monthlyBudget || 0,
            cards: legacy.cards || [],
            installments: legacy.installments || [],
            transactions: legacy.transactions
          };
          this.persist(migrated);
          return migrated;
        }
      }
    } catch {
      // Clean start
    }
    const fresh = createCleanState();
    this.persist(fresh);
    return fresh;
  }

  persist(nextState = this.state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // Ignore quota errors
    }
  }

  getState() {
    return this.state;
  }

  setTheme(theme) {
    this.state.theme = theme;
    this.persist();
  }

  setSoundEnabled(enabled) {
    this.state.soundEnabled = Boolean(enabled);
    this.persist();
  }

  setBudget(amount) {
    const val = Math.max(0, Number(amount) || 0);
    this.state.monthlyBudget = Math.round(val);
    this.persist();
  }

  clearAllData() {
    const { theme, soundEnabled } = this.state;
    this.state = { ...createCleanState(), theme, soundEnabled };
    this.persist();
  }

  addTransaction(txInput) {
    const id = 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    const dateISO = txInput.date || new Date().toISOString();
    let installmentId = txInput.installmentId || '';
    let installmentMeta = txInput.installmentMeta || null;
    let merchant = txInput.merchant || '日常消费';

    if (txInput.channel === 'installment' && txInput.installmentPlan && !installmentId) {
      const plan = txInput.installmentPlan;
      const curPeriod = Math.min(plan.periods, Math.max(1, parseInt(plan.currentPeriod, 10) || 1));
      installmentId = 'inst-' + Date.now().toString(36);
      const dt = new Date(dateISO);
      const startYm = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      this.state.installments.unshift({
        id: installmentId,
        title: merchant,
        cardId: txInput.cardId || (this.state.cards[0]?.id || ''),
        totalAmount: plan.totalAmount,
        periods: plan.periods,
        paidPeriods: curPeriod,
        feeRate: plan.feeRate || 0,
        monthlyAmount: plan.monthlyAmount,
        category: txInput.category || 'shopping',
        startYm
      });
      installmentMeta = { current: curPeriod, total: plan.periods, totalAmount: plan.totalAmount };
      merchant = `${merchant} (第 ${String(curPeriod).padStart(2, '0')}/${String(plan.periods).padStart(2, '0')} 期)`;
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
    this.persist();
    return tx;
  }

  updateTransaction(id, patch) {
    const idx = this.state.transactions.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    this.state.transactions[idx] = { ...this.state.transactions[idx], ...patch };
    this.persist();
    return this.state.transactions[idx];
  }

  deleteTransaction(id) {
    this.state.transactions = this.state.transactions.filter((t) => t.id !== id);
    this.persist();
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
    this.persist();
    return added;
  }

  advanceInstallment(id) {
    const plan = this.state.installments.find((p) => p.id === id);
    if (!plan || plan.paidPeriods >= plan.periods) return null;
    plan.paidPeriods += 1;
    return this.addTransaction({
      type: 'expense',
      amount: plan.monthlyAmount,
      channel: 'installment',
      cardId: plan.cardId,
      installmentId: plan.id,
      installmentMeta: { current: plan.paidPeriods, total: plan.periods, totalAmount: plan.totalAmount },
      category: plan.category || 'shopping',
      merchant: `${plan.title} (第 ${String(plan.paidPeriods).padStart(2, '0')}/${String(plan.periods).padStart(2, '0')} 期)`,
      note: '分期入账',
      source: 'installment'
    });
  }

  settleInstallment(id) {
    const plan = this.state.installments.find((p) => p.id === id);
    if (!plan) return;
    plan.paidPeriods = plan.periods;
    this.persist();
  }

  deleteInstallment(id) {
    this.state.installments = this.state.installments.filter((p) => p.id !== id);
    this.persist();
  }

  addCreditCard(card) {
    const id = 'cc-' + Date.now().toString(36);
    this.state.cards.push({
      id,
      bank: card.bank || '信用卡',
      name: card.name || '我的信用卡',
      last4: String(card.last4 || '0000').slice(-4),
      billingDay: Math.min(28, Math.max(1, parseInt(card.billingDay, 10) || 10)),
      dueDay: Math.min(28, Math.max(1, parseInt(card.dueDay, 10) || 28)),
      limit: Number(card.limit) || 0
    });
    this.persist();
  }

  deleteCreditCard(id) {
    this.state.cards = this.state.cards.filter((c) => c.id !== id);
    this.persist();
  }

  exportJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  importJSON(rawString) {
    const parsed = JSON.parse(rawString);
    if (!parsed || !Array.isArray(parsed.transactions)) {
      throw new Error('备份文件格式不正确');
    }
    this.state = { ...createCleanState(), ...parsed };
    this.persist();
  }
}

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
    const day = new Date(t.date).getDate();
    byDay[day] = (byDay[day] || 0) + t.amount;
  }

  const activePlans = state.installments.filter((p) => p.paidPeriods < p.periods);
  const committedInstallments = activePlans.reduce((sum, p) => sum + p.monthlyAmount, 0);
  const remainingUnbookedInst = Math.max(0, committedInstallments - installmentSpent);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const budget = state.monthlyBudget || 0;
  const safeRemaining = budget > 0 ? Math.max(0, budget - expense - remainingUnbookedInst) : 0;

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
    daysInMonth,
    byChannel,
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

export function computeCardGraceInfo(card, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  let stmtDate = new Date(y, m, card.billingDay);
  if (d >= card.billingDay) stmtDate = new Date(y, m + 1, card.billingDay);

  let dueDate = new Date(stmtDate.getFullYear(), stmtDate.getMonth(), card.dueDay);
  if (card.dueDay <= card.billingDay) dueDate = new Date(stmtDate.getFullYear(), stmtDate.getMonth() + 1, card.dueDay);

  const startOfToday = new Date(y, m, d);
  return {
    card,
    graceDays: Math.round((dueDate - startOfToday) / 86400000),
    dueLabel: `${dueDate.getMonth() + 1}/${dueDate.getDate()}`
  };
}

export function computeInstallmentWaterfall(installments, refDate = new Date()) {
  const months = [];
  for (let offset = 0; offset < 6; offset++) {
    const dt = new Date(refDate.getFullYear(), refDate.getMonth() + offset, 1);
    let total = 0;
    for (const plan of installments) {
      const remaining = plan.periods - plan.paidPeriods;
      if (offset === 0) {
        if (plan.paidPeriods <= plan.periods && remaining >= 0) total += plan.monthlyAmount;
      } else if (remaining >= offset) {
        total += plan.monthlyAmount;
      }
    }
    months.push({
      label: `${dt.getMonth() + 1}月`,
      fullLabel: `${dt.getFullYear()}年${dt.getMonth() + 1}月`,
      total: Math.round(total * 100) / 100
    });
  }
  return months;
}

export const store = new LedgerStore();
