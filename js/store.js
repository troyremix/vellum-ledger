/* ==========================================================================
   VELLUM · 素笺 v2 — Clean Local-First Store (Zero Fake Data)
   ========================================================================== */

import { createCleanState } from './constants.js?v=3.2';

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
          const validThemes = ['obsidian', 'alabaster', 'celadon'];
          let nextTheme = parsed.theme;
          // Smoothly upgrade legacy v2 theme defaults to v3 Obsidian Champagne once
          if ((parsed.version || 2) < 3 || !validThemes.includes(nextTheme)) {
            nextTheme = nextTheme === 'braun' ? 'alabaster' : 'obsidian';
          }
          const upgraded = { ...createCleanState(), ...parsed, version: 3, theme: nextTheme };
          if (parsed.version !== 3) this.persist(upgraded);
          return upgraded;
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

    const txType = txInput.type === 'income' ? 'income' : 'expense';
    if (txType === 'expense' && txInput.channel === 'installment' && txInput.installmentPlan && !installmentId) {
      const plan = txInput.installmentPlan;
      const curPeriod = Math.min(plan.periods, Math.max(1, parseInt(plan.currentPeriod, 10) || 1));
      installmentId = 'inst-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      const dt = new Date(dateISO);
      const startYm = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      this.state.installments.unshift({
        id: installmentId,
        title: merchant,
        cardId: txInput.cardId || (this.state.cards[0]?.id || ''),
        totalAmount: Math.round(plan.totalAmount * 100) / 100,
        periods: plan.periods,
        paidPeriods: curPeriod,
        settled: curPeriod >= plan.periods,
        feeRate: plan.feeRate || 0,
        monthlyAmount: Math.round(plan.monthlyAmount * 100) / 100,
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
    const prev = this.state.transactions[idx];
    const nextChannel = patch.channel || prev.channel;
    const nextType = patch.type || prev.type;

    // Case A: Was an installment, switched away from installment or switched to income -> detach & clean up orphaned plan
    if (prev.installmentId && (nextChannel !== 'installment' || nextType === 'income')) {
      const oldInstId = prev.installmentId;
      const otherLinked = this.state.transactions.filter((t) => t.id !== id && t.installmentId === oldInstId);
      if (otherLinked.length === 0) {
        this.state.installments = this.state.installments.filter((p) => p.id !== oldInstId);
      }
      this.state.transactions[idx] = {
        ...prev,
        ...patch,
        installmentId: '',
        installmentMeta: null
      };
      this.persist();
      return this.state.transactions[idx];
    }

    // Case B: Still an installment with existing plan -> sync plan fields & title cleanly
    if (prev.installmentId && nextChannel === 'installment' && nextType === 'expense') {
      const plan = this.state.installments.find((p) => p.id === prev.installmentId);
      const cleanBaseTitle = (patch.merchant || prev.merchant).replace(/\s*\(第\s*\d+\/\d+\s*期\)\s*$/, '').trim();
      const instPatch = patch.installmentPlan;
      if (plan) {
        const periods = instPatch?.periods || plan.periods;
        const curPeriod = Math.min(periods, Math.max(1, instPatch?.currentPeriod || prev.installmentMeta?.current || plan.paidPeriods));
        const monthly = Math.round((instPatch?.monthlyAmount ?? Number(patch.amount ?? prev.amount)) * 100) / 100;
        const totalAmt = Math.round((instPatch?.totalAmount ?? monthly * periods) * 100) / 100;
        plan.title = cleanBaseTitle || plan.title;
        plan.periods = periods;
        plan.paidPeriods = curPeriod;
        plan.monthlyAmount = monthly;
        plan.totalAmount = totalAmt;
        plan.settled = curPeriod >= periods;

        this.state.transactions[idx] = {
          ...prev,
          ...patch,
          amount: monthly,
          merchant: `${plan.title} (第 ${String(curPeriod).padStart(2, '0')}/${String(periods).padStart(2, '0')} 期)`,
          installmentMeta: { current: curPeriod, total: periods, totalAmount: totalAmt }
        };
        delete this.state.transactions[idx].installmentPlan;
        this.persist();
        return this.state.transactions[idx];
      }
    }

    // Case C: Normal expense converted INTO a new installment -> create linked installment plan
    if (!prev.installmentId && nextChannel === 'installment' && nextType === 'expense' && patch.installmentPlan) {
      const plan = patch.installmentPlan;
      const curPeriod = Math.min(plan.periods, Math.max(1, parseInt(plan.currentPeriod, 10) || 1));
      const newInstId = 'inst-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      const baseTitle = (patch.merchant || prev.merchant || '分期消费').replace(/\s*\(第\s*\d+\/\d+\s*期\)\s*$/, '').trim();
      const dt = new Date(prev.date);
      const startYm = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      this.state.installments.unshift({
        id: newInstId,
        title: baseTitle,
        cardId: patch.cardId || prev.cardId || (this.state.cards[0]?.id || ''),
        totalAmount: Math.round(plan.totalAmount * 100) / 100,
        periods: plan.periods,
        paidPeriods: curPeriod,
        settled: curPeriod >= plan.periods,
        feeRate: plan.feeRate || 0,
        monthlyAmount: Math.round(plan.monthlyAmount * 100) / 100,
        category: patch.category || prev.category || 'shopping',
        startYm
      });
      this.state.transactions[idx] = {
        ...prev,
        ...patch,
        amount: Math.round(plan.monthlyAmount * 100) / 100,
        merchant: `${baseTitle} (第 ${String(curPeriod).padStart(2, '0')}/${String(plan.periods).padStart(2, '0')} 期)`,
        installmentId: newInstId,
        installmentMeta: { current: curPeriod, total: plan.periods, totalAmount: Math.round(plan.totalAmount * 100) / 100 }
      };
      delete this.state.transactions[idx].installmentPlan;
      this.persist();
      return this.state.transactions[idx];
    }

    // Standard update
    const cleanPatch = { ...patch };
    delete cleanPatch.installmentPlan;
    this.state.transactions[idx] = { ...prev, ...cleanPatch };
    this.persist();
    return this.state.transactions[idx];
  }

  deleteTransaction(id) {
    const target = this.state.transactions.find((t) => t.id === id);
    this.state.transactions = this.state.transactions.filter((t) => t.id !== id);
    // Keep linked installment plan synchronized when deleting an installment transaction
    if (target && target.installmentId) {
      const remainingLinked = this.state.transactions.filter((t) => t.installmentId === target.installmentId);
      if (remainingLinked.length === 0) {
        this.state.installments = this.state.installments.filter((p) => p.id !== target.installmentId);
      } else {
        const plan = this.state.installments.find((p) => p.id === target.installmentId);
        if (plan && plan.paidPeriods > 1) {
          plan.paidPeriods -= 1;
          plan.settled = false;
        }
      }
    }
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
    if (!plan || plan.settled || plan.paidPeriods >= plan.periods) return null;
    plan.paidPeriods += 1;
    if (plan.paidPeriods >= plan.periods) plan.settled = true;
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

  updateInstallment(id, patch) {
    const plan = this.state.installments.find((p) => p.id === id);
    if (!plan) return null;
    const periods = Math.max(2, Math.min(36, parseInt(patch.periods, 10) || plan.periods));
    const paidPeriods = Math.max(1, Math.min(periods, parseInt(patch.paidPeriods, 10) || plan.paidPeriods));
    const monthlyAmount = Math.round((Number(patch.monthlyAmount) || plan.monthlyAmount) * 100) / 100;
    const totalAmount = patch.totalAmount !== undefined
      ? Math.round(Number(patch.totalAmount) * 100) / 100
      : Math.round(monthlyAmount * periods * 100) / 100;

    plan.title = (patch.title || plan.title).trim();
    plan.periods = periods;
    plan.paidPeriods = paidPeriods;
    plan.monthlyAmount = monthlyAmount;
    plan.totalAmount = totalAmount;
    plan.settled = paidPeriods >= periods;

    // Also sync the latest linked transaction amount & label so ledger and installment tab match
    const latestTx = this.state.transactions.find((t) => t.installmentId === id);
    if (latestTx) {
      latestTx.amount = monthlyAmount;
      latestTx.merchant = `${plan.title} (第 ${String(paidPeriods).padStart(2, '0')}/${String(periods).padStart(2, '0')} 期)`;
      latestTx.installmentMeta = { current: paidPeriods, total: periods, totalAmount };
    }
    this.persist();
    return plan;
  }

  settleInstallment(id) {
    const plan = this.state.installments.find((p) => p.id === id);
    if (!plan) return;
    plan.paidPeriods = plan.periods;
    plan.settled = true;
    this.persist();
  }

  deleteInstallment(id) {
    this.state.installments = this.state.installments.filter((p) => p.id !== id);
    // Clear dangling installmentId references on historical transactions
    this.state.transactions.forEach((t) => {
      if (t.installmentId === id) {
        t.installmentId = '';
      }
    });
    this.persist();
  }

  addCreditCard(card) {
    const id = 'cc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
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

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month;
  const bookedPlanIds = new Set(txs.filter((t) => t.installmentId).map((t) => t.installmentId));
  const activePlans = isCurrentMonth
    ? state.installments.filter((p) => !p.settled && p.paidPeriods < p.periods)
    : [];
  const committedInstallments = activePlans.reduce((sum, p) => sum + p.monthlyAmount, 0);
  const remainingUnbookedInst = activePlans
    .filter((p) => !bookedPlanIds.has(p.id))
    .reduce((sum, p) => sum + p.monthlyAmount, 0);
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

export function computeInstallmentWaterfall(installments, refDate = new Date()) {
  const active = installments.filter((p) => !p.settled && p.paidPeriods < p.periods);
  const months = [];
  for (let offset = 0; offset < 6; offset++) {
    const dt = new Date(refDate.getFullYear(), refDate.getMonth() + offset, 1);
    let total = 0;
    for (const plan of active) {
      const remaining = plan.periods - plan.paidPeriods;
      // offset 0 = current month's ongoing monthly commitment; offset >= 1 = remaining future months
      if (offset === 0 || remaining >= offset) {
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
