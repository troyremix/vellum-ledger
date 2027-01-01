import { cents, yuan, validMoney, makePlan, periodAmount } from './finance.js?v=4.3.1';
import { PLATFORMS, TYPES } from './constants.js?v=4.3.1';

const CATEGORY_RULES = [
  { id: 'coffee', kw: ['美式', '拿铁', '瑞幸', '星巴克', 'manner', '霸王茶姬', '喜茶', '奈雪', '蜜雪', '茶百道', '一点点', '古茗', '咖啡', '奶茶', '茶饮', '库迪', 'seesaw', 'peets'] },
  { id: 'grocery', kw: ['牛奶', '酸奶', '鲜奶', '燕麦片'] },
  { id: 'delivery', kw: ['外卖', '美团外卖', '饿了么'] },
  { id: 'dining', kw: ['饭团', '三明治', '套餐', '麦当劳', '肯德基', '汉堡', '烧烤', '夜宵', '轻食', '沙拉', '塔斯汀', '必胜客'] },
  { id: 'dining', kw: ['餐厅', '火锅', '日料', '拉面', '饭店', '小酒馆', '午餐', '晚餐', '早餐', '聚餐', '海底捞', '食堂', '粉', '面馆', '烤肉', '烧肉'] },
  { id: 'grocery', kw: ['盒马', '山姆', '叮咚', '朴朴', '超市', '便利店', '全家', '罗森', '711', '7-11', '屈臣氏', '生鲜', '水果', '日用', '纸巾', '胖东来', '奥乐齐'] },
  { id: 'shopping', kw: ['apple', 'iphone', 'ipad', 'macbook', 'watch', 'airpods', '数据线', '耳机', '京东', '淘宝', '天猫', '拼多多', '戴森', 'dyson', '优衣库', '数码', '衣服', '鞋'] },
  { id: 'transport', kw: ['滴滴', '高德打车', '打车', '地铁', '公交', '高铁', '12306', '机票', '加油', '充电', '停车', '单车', '哈啰', '青桔', '通勤'] },
  { id: 'entertainment', kw: ['电影', '会员', 'icloud', 'spotify', 'netflix', 'b站', '爱奇艺', '腾讯视频', 'steam', 'switch', '网易云', 'qq音乐', '演出', '话剧', '订阅'] },
  { id: 'living', kw: ['房租', '水费', '电费', '燃气', '宽带', '物业', '话费', '移动', '联通', '电信', '家居', '宜家'] },
  { id: 'health', kw: ['健身', '乐刻', '医院', '药房', '体检', '瑜伽', '羽毛球', '游泳', '跑步', '理发', '诊所'] }
];

const BANK_HINTS = [
  { bank: '招商银行', kw: ['招商', '招行', 'cmb'] },
  { bank: '中信银行', kw: ['中信', 'citic'] },
  { bank: '交通银行', kw: ['交通', '交行', 'bocom'] },
  { bank: '建设银行', kw: ['建行', '建设'] },
  { bank: '工商银行', kw: ['工行', '工商'] },
  { bank: '广发银行', kw: ['广发'] },
  { bank: '浦发银行', kw: ['浦发'] },
  { bank: '平安银行', kw: ['平安'] }
];

export function inferCategory(text, fallback = 'other') {
  const lower = (text || '').toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.kw.some((k) => lower.includes(k))) {
      return rule.id;
    }
  }
  return fallback;
}

// Only evaluate a complete expression. Never erase unknown characters to make one.
export function safeEvalArithmetic(expr) {
  const text = String(expr ?? '').trim();
  if (!text || text.length > 100 || /\d\s+\d/.test(text)) return null;
  const tokens = text.match(/\d+(?:\.\d{1,2})?|[+\-*/()]/g);
  if (!tokens || tokens.join('') !== text.replace(/\s/g, '')) return null;
  let i = 0;
  function factor() {
    const tok = tokens[i++];
    if (tok !== '(') return Number(tok);
    const result = sum();
    return tokens[i++] === ')' ? result : NaN;
  }
  function product() {
    let n = factor();
    while (tokens[i] === '*' || tokens[i] === '/') {
      n = tokens[i++] === '*' ? n * factor() : n / factor();
    }
    return n;
  }
  function sum() {
    let n = product();
    while (tokens[i] === '+' || tokens[i] === '-') {
      n = tokens[i++] === '+' ? n + product() : n - product();
    }
    return n;
  }
  const n = sum();
  if (i !== tokens.length || !Number.isFinite(n) || n < 0 || n >= 1e10) return null;
  return yuan(Math.round((n + Number.EPSILON) * 100));
}

const PLATFORM_PATTERN = /淘宝闪购|闪购|饿了么|美团外卖|美团|大众点评|京东|淘宝/;
export function platformOf(text) {
  const name = text.match(PLATFORM_PATTERN)?.[0];
  if (name === '饿了么' || name?.includes('闪购')) return 'taobao_flash';
  if (name === '美团外卖') return 'meituan';
  return Object.keys(PLATFORMS).find(k => PLATFORMS[k] === name) || '';
}

export function isDelivery(text) {
  return /外卖|闪购|饿了么/.test(text) && !/打车|到店|自提|堂食/.test(text);
}

// The same item should land in the same category from the keypad, a
// one-line entry or a bill. A marketplace is only a fallback for the item.
export function purchaseCategory(name, original = name) {
  const platform = platformOf(original);
  const fallback = /到店|堂食|自提/.test(original) ? 'dining'
    : platform === 'jd' || platform === 'taobao' ? 'shopping' : isDelivery(original) ? 'delivery' : 'other';
  return inferCategory(name.replace(PLATFORM_PATTERN, ' '), fallback);
}

const shops = /^(罗森|全家(?:便利店)?|麦当劳|肯德基|瑞幸(?:咖啡)?|星巴克|霸王茶姬|盒马(?:鲜生)?|7-11|711|山姆|喜茶|库迪(?:咖啡)?|海底捞|蜜雪冰城|必胜客|永辉超市|便利蜂)/i;

// Keep the original, editable name. The two display lines are derived from it.
export function itemParts(tx) {
  const name = tx.merchant || '';
  const platform = PLATFORMS[tx.platform] || '';
  const rest = name.replace(PLATFORM_PATTERN, '').replace(/^[\s·-]+/, '').trim();
  const known = rest.match(shops)?.[0];
  const shop = known || (rest.includes(' · ') ? rest.split(' · ')[0] : '');
  const product = rest.slice(shop.length).replace(/^[\s·-]+/, '').trim();
  return { item: product || shop || name, shop, platform };
}

function paymentInfo(text, cards, source = '') {
  const bank = BANK_HINTS.find(b => b.kw.some(k => text.toLowerCase().includes(k)) && !/交通费|公共交通/.test(text));
  const debit = /借记卡|储蓄卡/.test(text);
  const credit = !debit && (bank || /信用卡|visa|mastercard|刷卡|尾号/i.test(text));
  const tail = text.match(/(?:尾号\s*|卡\s*[(（])(\d{4})/);
  const match = credit && cards.filter(c => {
    if (tail) return c.last4 === tail[1];
    return bank && [...bank.kw, bank.bank].some(w => c.bank.includes(w) || c.name.includes(w));
  });
  const cardId = match?.length === 1 ? match[0].id : '';
  const pay = source || (/微信|wechat|\bwx\b/i.test(text) ? 'wechat'
    : /支付宝|alipay/i.test(text) ? 'alipay' : '');
  const funding = debit ? 'debit' : credit ? 'credit' : /花呗/.test(text) ? 'huabei' : /现金/.test(text) ? 'cash' : '';
  return { payment: pay || funding || 'unknown', funding: pay ? funding : '', cardId };
}

const DATE = /(?:\d{4}[-/.年])?\d{1,2}月\d{1,2}[日号]?|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}:\d{2}(?::\d{2})?/g;
const META = /尾号\s*\d{4}|(?:信用卡|储蓄卡)\s*[(（]\d{4}[）)]|(?:交易单号|交易订单号|商户单号|订单(?:号|编号)?|流水号|卡号|单号)\s*[:：]?\s*[\da-z_-]+|(?:当前第|已还|第|分|共)?\s*\d+\s*期|费率\s*\d+(?:\.\d+)?\s*%?|免息|0息|零息/gi;
const COUPON = /(?:满\s*\d+(?:\.\d+)?\s*)?(?:已|共)?(?:立减|减|红包抵扣|抵扣|优惠|补贴|省|神券)\s*[:：]?\s*[¥￥]?\s*(\d+(?:\.\d{1,2})?)\s*元?/g;
const PRICE = /(?:(实付(?:金额|款)?|实际支付|实际付款|支付金额|付款金额|交易金额|每期|每月|月供|原价|总价)\s*[:：]?\s*)?(人民币|RMB|￥|¥)?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(元|块|RMB)?/gi;
const MODEL = /(?:双11|双12|双十一|双十二)|\b(?:iphone|ipad|watch|pixel|mate|pura|xiaomi|redmi|find|x)\s*\d{1,2}\b|[a-z]+\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:英?寸|gb|tb|g|ml|l|kg|克|斤|杯|瓶|盒|袋|包|件|个|份|人|号|楼|层|折|%)|\d+(?:\.\d+)?(?:\s*[-+*/×]\s*\d+(?:\.\d+)?)+/gi;
const blank = m => ' '.repeat(m.length);

function extractPrice(raw) {
  if (/^[\d\s.+*/()-]+$/.test(raw)) {
    if (/\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(raw)) return null;
    const amount = safeEvalArithmetic(raw);
    return amount ? { amount, rest: '', couponSaved: 0 } : null;
  }
  const discount = [...raw.matchAll(COUPON)].reduce((sum, m) => sum + cents(Number(m[1])), 0);
  const cleaned = raw.replace(DATE, blank).replace(META, blank).replace(COUPON, blank);
  const masked = cleaned.replace(MODEL, blank);
  const choices = [];
  for (const m of masked.matchAll(PRICE)) {
    const [, label, prefix, digits, decimal = '', suffix] = m;
    const value = Number(digits.replaceAll(',', '') + decimal);
    if (!validMoney(value) || decimal.length > 3) continue;
    const start = m.index + m[0].length - m[0].trimStart().length;
    const end = m.index + m[0].trimEnd().length;
    if (masked[start - 1] === '.' || masked[end] === '.') continue;
    const priority = /^实/.test(label) ? 4 : /^(每|月供|支付|付款|交易)/.test(label) ? 3
      : prefix || suffix || label ? 2 : 1;
    choices.push({ value, start, end, priority, label });
  }
  if (!choices.length) return null;
  const best = Math.max(...choices.map(c => c.priority));
  const options = choices.filter(c => c.priority === best);
  const picked = options[0];
  if (new Set(options.map(c => c.value)).size > 1) {
    return { candidates: [...new Set(options.map(c => c.value))], rest: cleaned, amount: null };
  }
  const alreadyNet = best >= 3 || /已优惠|共省|已减|已省|已支付/.test(raw);
  const amount = yuan(cents(picked.value) - (alreadyNet ? 0 : discount));
  if (!validMoney(amount)) return null;
  let rest = cleaned.slice(0, picked.start) + ' ' + cleaned.slice(picked.end);
  if (best >= 3) rest = rest.replace(/(?:原价|总价)\s*[:：]?\s*[¥￥]?\s*\d[\d,.]*元?/g, ' ');
  return { amount, rest, couponSaved: yuan(discount), monthly: /^(每|月供)/.test(picked.label) };
}

function recognizeName(text, platform, type) {
  const name = text.replace(/【[^】]+】/g, ' ')
    .replace(/(微信支付凭证|支付宝付款成功|付款成功|付款给|交易时间|付款时间|支付时间|支付成功|商户名称|收款方|消费人民币|商品说明|付款方式|已支付|交易详情|支付凭证)/g, ' ')
    .replace(PLATFORM_PATTERN, ' ')
    .replace(/微信支付|微信|支付宝|招行信用卡|招行卡|中信信用卡|交行信用卡|信用卡|储蓄卡|花呗|现金|退款成功|退款|已退回|退回|成功/g, ' ')
    .replace(/[，,。：:；;!！?？¥￥]/g, ' ').replace(/\s+/g, ' ').trim();
  return name.slice(0, 100) || PLATFORMS[platform] || (type === 'expense' ? '日常消费' : TYPES[type]);
}

export function parseSmartInput(rawText, cards = []) {
  const raw = String(rawText || '').normalize('NFKC').trim();
  if (!raw || raw.length > 4096) return null;
  const price = extractPrice(raw);
  if (!price) return null;
  const type = /退款|已退回|退货款|退回款/.test(raw) ? 'refund'
    : /还信用卡|信用卡还款|还款|还花呗|转账|转入|转出/.test(raw) ? 'transfer'
    : /工资|薪资|报销|收款(?!方|人)|收到红包|到账|分红|奖金|入账|收入/.test(raw) ? 'income' : 'expense';
  const platform = platformOf(raw);
  const merchant = recognizeName(price.rest, platform, type);
  const pay = paymentInfo(raw, cards);
  const period = raw.match(/(?:当前)?第\s*(\d+)\s*期/);
  const paid = raw.match(/已还\s*(\d+)\s*期/);
  const term = raw.replace(/(?:第|已还)\s*\d+\s*期/g, '').match(/(?:分|共)?\s*(\d+)\s*期/);
  let plan = null;
  if (term && type === 'expense' && price.amount) {
    const fee = /免息|零息/.test(raw) ? 0 : Number(raw.match(/费率\s*(\d+(?:\.\d+)?)/)?.[1] || 0);
    try {
      plan = makePlan(price.amount, Number(term[1]), Number(period?.[1] || 1) + (period ? 0 : Number(paid?.[1] || 0)), fee, price.monthly);
    } catch { return null; }
  }
  const channel = plan ? 'installment' : platform || pay.payment;
  const category = ['income', 'transfer'].includes(type) ? type : purchaseCategory(merchant, raw);
  return {
    type, platform, ...pay, channel, subPay: platform && pay.payment !== 'unknown' ? pay.payment : '',
    merchant, category, delivery: isDelivery(raw),
    amount: plan ? periodAmount(plan, plan.currentPeriod) : price.amount,
    candidates: price.candidates, couponSaved: price.couponSaved || 0, installmentPlan: plan
  };
}

// Read quoted fields including embedded commas, quotes and newlines.
function csvRows(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(field.trim());
      field = '';
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw new Error('CSV 引号没有闭合，请重新导出账单');
  return rows;
}

function billDate(text) {
  const m = text?.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  const [, year, month, day, h = 0, min = 0, sec = 0] = m.map(numberOrUndefined);
  const dt = new Date(year, month - 1, day, h, min, sec);
  if (year !== dt.getFullYear() || month !== dt.getMonth() + 1 || day !== dt.getDate() ||
      h !== dt.getHours() || min !== dt.getMinutes() || sec !== dt.getSeconds()) return null;
  return dt.toISOString();
}

function numberOrUndefined(v) {
  return v === undefined ? undefined : Number(v);
}

export function parseBillCSV(buffer, fileName = '', cards = []) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    text = new TextDecoder('gb18030', { fatal: true }).decode(buffer);
  }
  const rows = csvRows(text.replace(/\r\n?/g, '\n') + '\n');
  const start = rows.findIndex(r => r.some(x => /^(交易时间|付款时间)$/.test(x)) && r.some(x => /^(交易对方|商户|商户名称)$/.test(x)));
  if (start < 0) throw new Error('请使用微信或支付宝导出的 CSV 账单');
  const header = rows[start];
  const col = re => header.findIndex(h => re.test(h));
  const time = col(/^(交易时间|付款时间)$/);
  const party = col(/^(交易对方|商户|商户名称)$/);
  const product = col(/^商品(说明)?$/);
  const direction = col(/^收\/支/);
  const amountCol = col(/^金额/);
  const method = col(/^(收\/付款方式|支付方式)$/);
  const status = col(/^(交易状态|当前状态)$/);
  const kind = col(/^(交易类型|交易分类)$/);
  const orderId = col(/^(交易单号|交易订单号|交易号|订单号)$/);
  const sourceKind = header.includes('当前状态') || /微信|wechat/i.test(fileName) ? 'wechat' : 'alipay';
  if (direction < 0 || amountCol < 0) throw new Error('账单中缺少收支或金额列');

  const items = [], review = [];
  let skipped = 0;
  for (const [index, row] of rows.entries()) {
    if (index <= start || row.length < 2) continue;
    const issue = reason => review.push({ line: index + 1, reason, name: row[party] || '' });
    const state = row[status] || '';
    const dir = row[direction] || '';
    if (/关闭|失败|撤销|取消|已作废/.test(state)) { skipped++; continue; }
    const isRefund = /退款|退回/.test(row[kind] || '') || /退款成功|已全额退款/.test(state) && dir !== '支出';
    if (!isRefund && /不计收支|不计入|^\/$|中性/.test(dir)) { skipped++; continue; }
    if ((!isRefund && !['收入', '支出'].includes(dir)) ||
        (status >= 0 && !/成功|已收款|已支付|已完成|已转账|已存入|已到账|已全额退款/.test(state)) ||
        /待|处理中|退款中|部分退/.test(state) || (dir === '支出' && /退款|退回/.test(state))) {
      issue('需核对交易状态或退款');
      continue;
    }
    const date = billDate(row[time]);
    if (!date) { issue('日期无效'); continue; }
    const price = (row[amountCol] || '').replace(/[¥￥\s]/g, '');
    const amount = Number(price.replaceAll(',', ''));
    if (!/^(?:\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(price) || !validMoney(amount)) {
      issue('金额无效');
      continue;
    }
    const merchant = [row[party], row[product]].filter((v, i, a) => v && v !== '/' && a.indexOf(v) === i).join(' · ');
    if (!merchant) { issue('缺少商家与商品'); continue; }
    const type = isRefund ? 'refund' : /信用卡还款|还信用卡|花呗还款/.test(merchant + row[kind]) ? 'transfer'
      : dir === '收入' ? 'income' : 'expense';
    const pay = paymentInfo(row[method] || '', cards, sourceKind);
    const platform = platformOf(merchant);
    const order = (row[orderId] || '').replace(/^['\s]+/, '');
    items.push({
      date, type, amount, merchant, platform, ...pay, channel: platform || pay.payment, subPay: platform ? pay.payment : '',
      category: ['transfer', 'income'].includes(type) ? type : purchaseCategory(merchant),
      delivery: isDelivery(merchant),
      source: 'csv', sourceKind, orderId: order === '/' || order === '-' ? '' : order
    });
  }
  return { sourceKind, items, review, skipped };
}
export const SAMPLE_BILL_CSV = `------------------------------------------------------------------------------------
支付宝交易记录明细查询
------------------------------------------------------------------------------------
交易时间,交易分类,交易对方,对方账号,商品说明,收/支,金额,收/付款方式,交易状态
2026-12-27 08:52:10,餐饮美食,瑞幸咖啡,luckin@alipay,生椰拿铁大杯,支出,15.90,支付宝余额,交易成功
2026-12-27 12:18:45,餐饮美食,美团外卖,meituan@alipay,老乡鸡番茄炒蛋套餐,支出,32.50,招商银行信用卡(8821),交易成功
2026-12-26 15:30:02,餐饮美食,淘宝闪购-霸王茶姬,flash@alipay,花田乌龙中杯,支出,17.00,花呗,交易成功
2026-12-26 20:11:30,日用百货,盒马鲜生,hema@alipay,草莓车厘子生鲜,支出,69.80,招商银行信用卡(8821),交易成功
`;
