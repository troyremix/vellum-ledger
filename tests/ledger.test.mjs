import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSmartInput as parse, parseBillCSV, SAMPLE_BILL_CSV, safeEvalArithmetic, itemParts } from '../js/parser.js';
import { LedgerStore, computeMonthSummary, previewImport, refundable, computeInstallmentWaterfall } from '../js/store.js';
import { validateRelations, parseBackup } from '../js/backup.js';
import { dayKey, onDay, payoffMonth, remainingAmount, makePlan, periodAmount, cents, installmentProgress } from '../js/finance.js';

const synthetic = csv => parseBillCSV(new TextEncoder().encode(csv));
const date = onDay('2026-12-27');
const add = (db, raw, when = date) => db.addTransaction({ ...parse(raw), date: when });
const summary = db => computeMonthSummary(db.getState(), 2026, 11);

test('金额、店名、用途与平台独立', () => {
  const t = parse('8.5 罗森 饭团');
  assert.equal(t.payment, 'unknown');
  assert.deepEqual(itemParts(t), { item: '饭团', shop: '罗森', platform: '' });
  assert.equal(parse('麦当劳 到店 22').category, 'dining');
  assert.equal(parse('京东 数据线 29').payment, 'unknown');
  assert.equal(parse('9.9 全家 冰美式').category, 'coffee');
  assert.equal(parse('淘宝闪购 纸巾 16').category, 'grocery');
  assert.equal(parse('美团 打车 27 微信').delivery, false);
  assert.equal(parse('美团 打车 27 微信').category, 'transport');
});

test('算式、套餐、型号与支付凭证', () => {
  assert.equal(parse('麦当劳 1+1 13.9').amount, 13.9);
  assert.equal(parse('麦当劳 1+1'), null);
  assert.equal(parse('iPhone 17 256GB 6999').amount, 6999);
  assert.equal(parse('招行卡 尾号 1234 支付金额 ¥1,299.50 交易订单号 123456789').amount, 1299.5);
  assert.equal(parse('44.5 减12').amount, 32.5);
  assert.equal(parse('实付32元 已优惠10元').amount, 32);
  assert.deepEqual(parse('午饭 28 30').candidates, [28, 30]);
  assert.equal(safeEvalArithmetic('(9+7)*3/2'), 24);
  for (const invalid of ['42-', '20/0', '8 9', '(3+2', '3+2)', '0.001', '3..4', '文字6', '12.']) {
    assert.equal(safeEvalArithmetic(invalid), null);
  }
});

test('退款冲减当日，收入和信用卡还款不重复计支出', () => {
  const db = new LedgerStore();
  add(db, '美团 麦当劳 32 微信');
  add(db, '美团外卖退款 32');
  add(db, '工资 5000');
  add(db, '信用卡还款 500');
  const s = summary(db);
  assert.deepEqual([s.expense, s.byDay[27], s.income], [0, 0, 5000]);
});

test('关联退款可分次、不可超退，允许跨月退款', () => {
  const db = new LedgerStore();
  const t = add(db, '100 京东 耳机');
  const refund = { type: 'refund', amount: 60, refundOf: t.id, date: onDay('2027-01-01') };
  db.addTransaction(refund);
  assert.equal(refundable(db.state, t.id), 40);
  assert.throws(() => db.addTransaction(refund));
  assert.throws(() => db.deleteTransaction(t.id));
  assert.equal(summary(db).expense, 100);
  assert.equal(computeMonthSummary(db.state, 2027, 0).expense, -60);
});

test('在本地时区补记、跨月、按月保存预算与显示超支', () => {
  const db = new LedgerStore();
  db.setBudget(1000, 2026, 11);
  db.setBudget(3000, 2027, 0);
  const t = add(db, '1200 房租', onDay('2026-12-31'));
  assert.equal(summary(db).spentPct, 120);
  assert.equal(summary(db).remaining, -200);
  db.updateTransaction(t.id, { date: onDay('2027-01-01', t.date) });
  assert.equal(summary(db).expense, 0);
  assert.equal(computeMonthSummary(db.state, 2027, 0).remaining, 1800);
  assert.throws(() => onDay('2026-02-29'));
  assert.equal(dayKey(new Date(onDay('2028-02-29'))), '2028-02-29');
});

test('CSV 支付平台和实际扣款各算一次', () => {
  const db = new LedgerStore();
  const { items } = synthetic(SAMPLE_BILL_CSV);
  assert.equal(db.bulkImportTransactions(items), 4);
  const s = summary(db);
  assert.equal(s.expense, 135.2);
  assert.equal(s.byChannel.credit, 102.3);
  assert.equal(s.byPayment.alipay, 135.2);
  assert.equal(s.byPlatform.meituan, 32.5);
  assert.equal(previewImport(db.state, items).possible.length, 4);
});

test('异常日期与关闭状态不入账，重复订单按账单来源区分', () => {
  const { items, review, skipped } = synthetic(`交易时间,交易对方,收/支,金额(元),当前状态,交易单号
2026-12-27 01:02:03,"小吃,店",支出,¥28.5,支付成功,00042
2026-02-29 12:24:22,火锅,支出,¥42,支付成功,12
invalid,火锅,支出,¥42,支付成功,13
2026-12-27,地铁,支出,2,已关闭,14`);
  assert.deepEqual([items.length, items[0].merchant, items[0].orderId, review.length, skipped], [1, '小吃,店', '00042', 2, 1]);
  const db = new LedgerStore();
  db.bulkImportTransactions(items);
  assert.equal(previewImport(db.state, items).duplicates, 1);
  assert.equal(db.bulkImportTransactions([{ ...items[0], sourceKind: 'alipay' }]), 1);
});

test('首笔是第 11 期，结清月份不会随页面打开时间变化', () => {
  const db = new LedgerStore();
  add(db, '1200 耳机 分12期 第11期', onDay('2027-01-15'));
  const plan = db.state.installments[0];
  assert.equal(payoffMonth(plan), '2027-02');
  assert.deepEqual(computeInstallmentWaterfall([plan], new Date(2027, 0, 1)).map(x => x.total), [0, 100, 0, 0, 0, 0]);
  assert.equal(computeMonthSummary(db.state, 2027, 1).remainingUnbookedInst, 100);
  db.advanceInstallment(plan.id, onDay('2027-02-03'));
  assert.equal(computeMonthSummary(db.state, 2027, 1).remainingUnbookedInst, 0);
  assert.equal(db.advanceInstallment(plan.id), null);
});

test('从第 3 期开始记，剩余进度按已确认期数计算，跨年不自动减少', () => {
  const db = new LedgerStore();
  add(db, '耳机 1200 分12期 第3期');
  const [p] = db.state.installments;
  const progress = { remainingPeriods: 9, balance: 900, nextYm: '2027-01', nextAmount: 100 };
  assert.deepEqual(installmentProgress(p), progress);
  assert.equal(payoffMonth(p), '2027-09');
  assert.equal(computeMonthSummary(db.state, 2027, 4).remainingUnbookedInst, 100);
  assert.deepEqual(installmentProgress(p), progress);
  assert.equal(db.state.transactions.length, 1);
  const fourth = db.advanceInstallment(p.id, onDay('2027-01-02'));
  assert.deepEqual(installmentProgress(p), { ...progress, remainingPeriods: 8, balance: 800, nextYm: '2027-02' });
  db.deleteTransaction(fourth.id);
  assert.deepEqual(installmentProgress(p), progress);
  db.updateInstallment(p.id, { title: '耳机', periods: 6, monthlyAmount: 120 });
  assert.deepEqual(installmentProgress(p), { ...progress, remainingPeriods: 3, balance: 360, nextAmount: 120 });
});

test('剩余金额含手续费和分摊尾差，最后一期结束后不再显示下期', () => {
  const db = new LedgerStore();
  add(db, '100 耳机 分3期 费率1%');
  const [p] = db.state.installments;
  assert.deepEqual(installmentProgress(p), { remainingPeriods: 2, balance: 68.67, nextYm: '2027-01', nextAmount: 34.33 });
  db.advanceInstallment(p.id);
  assert.deepEqual(installmentProgress(p), { remainingPeriods: 1, balance: 34.34, nextYm: '2027-02', nextAmount: 34.34 });
  db.advanceInstallment(p.id);
  assert.deepEqual(installmentProgress(p), { remainingPeriods: 0, balance: 0, nextYm: null, nextAmount: null });
});

test('关闭提醒不等于还清，提前结清和最终一期都没有待记金额', () => {
  for (const book of [true, false]) {
    const db = new LedgerStore();
    add(db, '耳机 100 分3期');
    const [p] = db.state.installments;
    db.settleInstallment(p.id, book, date);
    const value = book ? 0 : null;
    assert.deepEqual(installmentProgress(p), { remainingPeriods: value, balance: value, nextYm: null, nextAmount: null });
    assert.equal(computeMonthSummary(db.state, 2027, 0).remainingUnbookedInst, 0);
  }
});

test('改名、删除旧流水不回退，删除最后一笔恢复可记期数', () => {
  const db = new LedgerStore();
  const first = add(db, '1200 耳机 分12期');
  const id = first.installmentId;
  const plan = db.state.installments[0];
  db.advanceInstallment(id);
  db.advanceInstallment(id);
  db.updateTransaction(first.id, { merchant: '耳机（黑色）' });
  assert.deepEqual([plan.paidPeriods, remainingAmount(plan)], [3, 900]);
  db.deleteTransaction(first.id);
  const fourth = db.advanceInstallment(id);
  assert.equal(fourth.installmentMeta.current, 4);
  db.deleteTransaction(fourth.id);
  assert.equal(plan.paidPeriods, 3);
  validateRelations(db.state);
});

test('提前结清与只关闭计划有不同的现金流', () => {
  for (const book of [true, false]) {
    const db = new LedgerStore();
    const t = add(db, '100 分3期');
    db.settleInstallment(t.installmentId, book, date);
    assert.equal(summary(db).expense, book ? 100 : 33.33);
    validateRelations(db.state);
  }
});

test('2 到 36 期免息分摊精确到分', () => {
  for (let n = 2; n <= 36; n++) {
    for (const total of [0.36, 9.99, 100, 128.19, 1899, 5000.12]) {
      const p = makePlan(total, n);
      let sum = 0;
      for (let i = 1; i <= n; i++) sum += cents(periodAmount(p, i));
      assert.equal(sum, cents(total));
    }
  }
});

test('备份要求显式确认，错误文件不能覆盖现有内容', () => {
  const db = new LedgerStore();
  add(db, '12 午餐');
  const raw = db.exportJSON();
  assert.throws(() => db.importJSON(raw));
  for (const value of ['{}', '{"transactions":[]}', raw.replace('"amount": 12', '"amount": -1'),
      raw.replace('"category": "dining"', '"category": "invalid"'), raw.replace(/2026-12-2\d/, '2026-02-31')]) {
    assert.throws(() => db.importJSON(value, true));
    assert.equal(db.exportJSON(), raw);
  }
  assert.deepEqual(parseBackup(raw), db.state);
});

test('旧版分期如曾出现重复期数，保留原金额和日期并标出需要核对的流水', () => {
  const db = new LedgerStore();
  const first = add(db, '1200 耳机 分12期');
  const second = db.advanceInstallment(first.installmentId, onDay('2027-01-01'));
  db.state.version = 3;
  db.state.installments[0].paidPeriods = 1;
  db.state.transactions.push({ ...second, id: 'duplicate', date: onDay('2027-01-02') });
  const recovered = parseBackup(db.exportJSON());
  assert.equal(recovered.installments[0].paidPeriods, 2);
  assert.equal(recovered.transactions.length, 3);
  const marked = recovered.transactions.find(t => t.review);
  assert.equal(marked.id, 'duplicate');
  assert.equal(marked.amount, 100);
  assert.equal(marked.date, db.state.transactions.at(-1).date);
  assert.equal(marked.installmentId, '');
  assert.equal(computeMonthSummary(recovered, 2027, 0).expense, 200);
  validateRelations(recovered);
});
