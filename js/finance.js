// Stored and exported amounts are yuan for backup compatibility. All sums use fen.
export const cents = n => Math.round(n * 100);
export const yuan = n => n / 100;
export const validMoney = n => Number.isFinite(n) && n > 0 && n < 1e10 && yuan(cents(n)) === n;
export const netCents = t => t.type === 'expense' ? cents(t.amount) : t.type === 'refund' ? -cents(t.amount) : 0;
export const netTotal = txs => yuan(txs.reduce((n, t) => n + netCents(t), 0));
export const pad = n => String(n).padStart(2, '0');
export const monthKey = (year, month) => `${year}-${pad(month + 1)}`;
export const dayKey = (dt = new Date()) => `${monthKey(dt.getFullYear(), dt.getMonth())}-${pad(dt.getDate())}`;

export function shiftMonth(ym, offset) {
  const [year, m] = ym.split('-').map(Number);
  const dt = new Date(year, m - 1 + offset, 1);
  return monthKey(dt.getFullYear(), dt.getMonth());
}

// Do not parse a calendar day as UTC. Preserve the local wall clock while editing.
export function onDay(day, time = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('请选择有效日期');
  const [year, month, date] = day.split('-').map(Number);
  const dt = new Date(time);
  dt.setFullYear(year, month - 1, date);
  if (dayKey(dt) !== day) throw new Error('日期不存在，请重新选择');
  return dt.toISOString();
}

export function makePlan(amount, periods, currentPeriod = 1, feeRate = 0, monthly = false) {
  if (!Number.isInteger(periods) || periods < 2 || periods > 36 ||
      !Number.isInteger(currentPeriod) || currentPeriod < 1 || currentPeriod > periods ||
      !Number.isFinite(feeRate) || feeRate < 0 || feeRate > 100 || !validMoney(amount)) {
    throw new Error('请检查分期金额、期数和费率');
  }
  const totalAmount = monthly ? yuan(cents(amount) * periods) : amount;
  if (!validMoney(totalAmount) || cents(totalAmount) < periods) throw new Error('请检查分期总额');
  const plan = { totalAmount, periods, currentPeriod, feeRate: monthly ? 0 : feeRate };
  return { ...plan, monthlyAmount: periodAmount(plan, 1) };
}

// Distribute cents over the last installments. Fee is a per-period % of principal.
export function periodAmount(plan, period) {
  const total = cents(plan.totalAmount);
  const extra = period > plan.periods - (total % plan.periods) ? 1 : 0;
  return yuan(Math.floor(total / plan.periods) + extra + Math.round(total * (plan.feeRate || 0) / 100));
}

export function remainingAmount(plan) {
  let total = 0;
  if (!plan.settled) {
    for (let n = plan.paidPeriods + 1; n <= plan.periods; n++) total += cents(periodAmount(plan, n));
  }
  return yuan(total);
}

export function periodInMonth(plan, ym) {
  const [startYear, startMonth] = plan.startYm.split('-').map(Number);
  const [year, month] = ym.split('-').map(Number);
  return (year - startYear) * 12 + month - startMonth + 1;
}

export function pendingInMonth(plan, ym) {
  const n = periodInMonth(plan, ym);
  return (!plan.settled && n > plan.paidPeriods && n <= plan.periods) ? periodAmount(plan, n) : 0;
}

export const payoffMonth = plan => shiftMonth(plan.startYm, plan.periods - 1);

// Compute each deadline from the original month and day. A short February
// must never move a plan set to the 31st to the 28th in later months.
export function installmentDate(plan, period = plan.paidPeriods + 1) {
  if (!plan.autoDay || plan.closed || plan.settled || period > plan.periods) return null;
  const ym = shiftMonth(plan.startYm, period - 1);
  const [year, month] = ym.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return ym + '-' + pad(Math.min(plan.autoDay, lastDay));
}

export function dueInstallments(plan, today = dayKey()) {
  const due = [];
  for (let n = plan.paidPeriods + 1; n <= plan.periods; n++) {
    const day = installmentDate(plan, n);
    if (!day || day > today) break;
    due.push({ day, period: n, amount: periodAmount(plan, n) });
  }
  return due;
}

export const dueTotal = due => yuan(due.reduce((n, t) => n + cents(t.amount), 0));

// Progress follows the latest confirmed period, even if tracking began mid-plan.
// Closing reminders is not evidence of repayment.
export function installmentProgress(plan) {
  const { paidPeriods, periods, settled } = plan;
  const closed = settled && (plan.closed || paidPeriods < periods);
  return {
    remainingPeriods: closed ? null : periods - paidPeriods,
    balance: closed ? null : remainingAmount(plan),
    nextYm: settled ? null : shiftMonth(plan.startYm, paidPeriods),
    nextAmount: settled ? null : periodAmount(plan, paidPeriods + 1)
  };
}

export const stripPeriod = text => text.replace(/\s*\(第\s*\d+\/\d+\s*期\)\s*$/, '').trim();
