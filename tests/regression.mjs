// 素笺回归检查，建议 Node.js 22.7 或更新版本，无需安装依赖。
// 在仓库根目录运行 node tests/regression.mjs
// 或在任意目录运行 node tests/regression.mjs /路径/vellum-ledger
// 仅使用合成数据，逐例重建内存账本。返回码 1 表示存在未通过的检查。
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const moduleURL = name => pathToFileURL(resolve(process.argv[2] || process.cwd(), 'js', name)).href;
const memory = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: key => memory.delete(key),
  clear: () => memory.clear()
}});
const { parseSmartInput: parse, parseBillCSV } = await import(moduleURL('parser.js'));

const header = '交易时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,交易状态,交易订单号';
const order = (id, sec, status = '交易成功') =>
  `2026-12-27 12:18:${sec},餐饮美食,美团外卖,麦当劳,支出,32,支付宝余额,${status},${id}`;
function bill(...rows) {
  const data = new TextEncoder().encode([header, ...rows].join('\n'));
  return parseBillCSV(data.buffer, '支付宝.csv').items;
}

const checks = [
  ['金额在前时保留商品名称', [8.5, '罗森 饭团'], () => {
    const t = parse('8.5 罗森 饭团');
    return [t.amount, t.merchant];
  }],
  ['单独输入算式仍可计算', 32, () => parse('42-10')?.amount],
  ['麦当劳 1+1 是套餐名，金额在前', [13.9, '麦当劳 1+1'], () => {
    const t = parse('13.9 麦当劳 1+1');
    return [t.amount, t.merchant];
  }],
  ['今日支出与本月支出都排除收入', [72, 111], ({ store, computeMonthSummary }) => {
    const add = (line, day) => store.addTransaction({
      ...parse(line), date: new Date(2026, 11, day, 12, 30).toISOString()
    });
    add('京东 数据线 39', 26);
    for (const line of ['8.5 罗森 饭团', '25 麦当劳 午餐', '9.9 全家 冰美式', '28.6 淘宝闪购 晚餐', '工资 5000']) add(line, 27);
    const s = computeMonthSummary(store.getState(), 2026, 11);
    return [s.byDay[27], s.expense];
  }],
  ['速记保留商家、平台与支付工具', ['麦当劳', 32, 'meituan', 'wechat'], () => {
    const t = parse('美团 麦当劳 32 微信');
    return [t.merchant, t.amount, t.channel, t.subPay];
  }],
  ['付款日期不参与金额运算', 32, () =>
    parse('微信支付 付款成功 ¥32.00 交易时间 2026-12-27 12:18:45')?.amount],
  ['原价、优惠、实付并列时按实付入账', 32, () =>
    parse('美团 外卖 原价42元 优惠10元 实付32元')?.amount],
  ['重复导入同一订单只留一笔', 1, ({ store }) => {
    for (let i = 0; i < 2; i++) store.bulkImportTransactions(bill(order('10001', 45)));
    return store.getState().transactions.length;
  }],
  ['同分钟同商户同金额的两个独立订单均保留', 2, ({ store }) => {
    store.bulkImportTransactions(bill(order('10001', 45), order('10002', 56)));
    return store.getState().transactions.length;
  }],
  ['交易关闭的订单不计入支出', 0, ({ store, computeMonthSummary }) => {
    store.bulkImportTransactions(bill(order('10003', 45, '交易关闭')));
    return computeMonthSummary(store.getState(), 2026, 11).expense;
  }],
  ['按本地自然月统计，排除下月第一天', 32, ({ store, computeMonthSummary }) => {
    store.addTransaction({ amount: 32, date: new Date(2026, 11, 31, 23, 59).toISOString() });
    store.addTransaction({ amount: 50, date: new Date(2027, 0, 1, 0, 0).toISOString() });
    return computeMonthSummary(store.getState(), 2026, 11).expense;
  }],
  ['总价 1899 元分 12 期的月供', 158.25, () => parse('招行卡 耳机 1899 分12期')?.amount],
  ['已记到第 2 期，修改第 1 期名称后进度保持不变', 2, ({ store }) => {
    const first = store.addTransaction(parse('耳机 1200 分12期'));
    store.advanceInstallment(first.installmentId);
    store.updateTransaction(first.id, { merchant: '无线耳机' });
    return store.getState().installments[0].paidPeriods;
  }],
  ['100 元免息分 3 期，全部入账合计恰好 10000 分', 10000, ({ store }) => {
    const first = store.addTransaction(parse('耳机 100 分3期 免息'));
    for (let i = 1; i < 3; i++) store.advanceInstallment(first.installmentId);
    return store.getState().transactions.reduce((sum, t) => sum + Math.round(t.amount * 100), 0);
  }]
];

let failures = 0;
for (const [i, [name, expected, run]] of checks.entries()) {
  memory.clear();
  const ledger = await import(`${moduleURL('store.js')}?case=${i}`);
  let actual;
  try { actual = await run(ledger); }
  catch (error) { actual = String(error); }
  const passed = isDeepStrictEqual(actual, expected);
  if (!passed) failures++;
  console.log(`${passed ? '通过' : '失败'}  ${name}  预期 ${JSON.stringify(expected)}  实际 ${JSON.stringify(actual)}`);
}
console.log(`共 ${checks.length} 项，通过 ${checks.length - failures} 项，失败 ${failures} 项。`);
process.exitCode = failures ? 1 : 0;
