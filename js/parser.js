/* ==========================================================================
   VELLUM · 素笺 — Offline Chinese Payment NLP Parser & Bill CSV Importer
   Understands Alipay, WeChat Pay, Credit Cards, Meituan, Taobao Flash & Installments
   ========================================================================== */

const CATEGORY_RULES = [
  { id: 'coffee', kw: ['瑞幸', '星巴克', 'manner', '霸王茶姬', '喜茶', '奈雪', '蜜雪', '茶百道', '一点点', '古茗', '咖啡', '奶茶', '茶饮', '库迪', 'seesaw', 'peets'] },
  { id: 'delivery', kw: ['外卖', '美团外卖', '淘宝闪购', '饿了么', '闪购', '麦当劳', '肯德基', '汉堡', '烧烤', '夜宵', '轻食', '沙拉', '塔斯汀', '必胜客'] },
  { id: 'dining', kw: ['餐厅', '火锅', '日料', '拉面', '饭店', '小酒馆', '午餐', '晚餐', '早餐', '聚餐', '海底捞', '食堂', '粉', '面馆', '烤肉', '烧肉'] },
  { id: 'grocery', kw: ['盒马', '山姆', '叮咚', '朴朴', '超市', '便利店', '全家', '罗森', '711', '7-11', '屈臣氏', '生鲜', '水果', '日用', '纸巾', '胖东来', '奥乐齐'] },
  { id: 'shopping', kw: ['apple', 'iphone', 'ipad', 'macbook', 'watch', 'airpods', '京东', '淘宝', '天猫', '拼多多', '戴森', 'dyson', '优衣库', '数码', '衣服', '鞋', '耳机'] },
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

export function inferCategory(text, fallback = 'dining') {
  const lower = (text || '').toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.kw.some((k) => lower.includes(k))) {
      return rule.id;
    }
  }
  return fallback;
}

export function safeEvalArithmetic(expr) {
  const cleaned = String(expr || '').replace(/[^\d.+\-*/()]/g, '').trim();
  if (!cleaned || !/\d/.test(cleaned)) return null;
  try {
    // Simple safe tokenizer/evaluator without eval()
    const tokens = cleaned.match(/(\d+(?:\.\d+)?|[+\-*/()])/g);
    if (!tokens) return null;
    let pos = 0;
    function parseExpr() {
      let left = parseTerm();
      while (tokens[pos] === '+' || tokens[pos] === '-') {
        const op = tokens[pos++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }
    function parseTerm() {
      let left = parseFactor();
      while (tokens[pos] === '*' || tokens[pos] === '/') {
        const op = tokens[pos++];
        const right = parseFactor();
        left = op === '*' ? left * right : (right === 0 ? left : left / right);
      }
      return left;
    }
    function parseFactor() {
      if (tokens[pos] === '(') {
        pos++;
        const v = parseExpr();
        if (tokens[pos] === ')') pos++;
        return v;
      }
      if (tokens[pos] === '-') {
        pos++;
        return -parseFactor();
      }
      return parseFloat(tokens[pos++] || '0');
    }
    const result = parseExpr();
    if (!Number.isFinite(result) || result < 0) return null;
    return Math.round(result * 100) / 100;
  } catch {
    return null;
  }
}

/**
 * Parses natural Chinese phrases, bank SMS, WeChat/Alipay alerts, Meituan & Taobao Flash orders.
 */
export function parseSmartInput(rawText, cards = []) {
  const raw = String(rawText || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  // 1. Detect income vs expense
  const isIncome = /(工资|薪资|报销|退款|收款|转入|发红包收到|分红|奖金|入账|收入)/.test(raw)
    && !/(付款|消费|支出|外卖|分期)/.test(raw);
  const type = isIncome ? 'income' : 'expense';

  // 2. Detect Installment intent (e.g., "分12期", "6期免息", "第4期", "已还3期")
  const curPeriodMatch = raw.match(/(?:当前)?第\s*(\d{1,2})\s*期/);
  const paidMatch = raw.match(/已还\s*(\d{1,2})\s*期/);
  const rawWithoutCur = raw
    .replace(/(?:当前)?第\s*\d{1,2}\s*期/g, ' ')
    .replace(/已还\s*\d{1,2}\s*期/g, ' ');
  const instMatch = rawWithoutCur.match(/(?:分|共)?\s*(\d{1,2})\s*期/);
  const periods = instMatch ? parseInt(instMatch[1], 10) : 0;
  const isInstallment = periods >= 2 && periods <= 36;
  let currentPeriod = 1;
  if (curPeriodMatch) currentPeriod = parseInt(curPeriodMatch[1], 10);
  else if (paidMatch) currentPeriod = parseInt(paidMatch[1], 10) + 1;
  if (isInstallment) currentPeriod = Math.min(periods, Math.max(1, currentPeriod));
  const feeMatch = raw.match(/费率\s*(\d+(?:\.\d+)?)\s*%?/);
  const feeRate = /免息|0息|零息/.test(raw) ? 0 : (feeMatch ? parseFloat(feeMatch[1]) : 0);

  // 3. Detect Channel & SubPay Rail
  let channel = '';
  let subPay = '';

  const hasMeituan = /(美团外卖|美团|神券)/.test(raw);
  const hasTaobaoFlash = /(淘宝闪购|闪购|饿了么)/.test(raw);
  const hasWechat = /(微信支付|微信|wechat|wx)/i.test(raw);
  const hasAlipay = /(支付宝|花呗|alipay)/i.test(raw);
  const hasCredit = /(信用卡|招行|招商|中信|交行|交通|建行|工行|广发|浦发|平安|visa|mastercard|刷卡|尾号)/i.test(raw);

  if (isInstallment) {
    channel = 'installment';
  } else if (hasMeituan) {
    channel = 'meituan';
    if (hasWechat) subPay = 'wechat';
    else if (hasAlipay) subPay = 'alipay';
    else if (hasCredit) subPay = 'credit';
  } else if (hasTaobaoFlash) {
    channel = 'taobao_flash';
    if (hasAlipay) subPay = 'alipay';
    else if (hasWechat) subPay = 'wechat';
    else if (hasCredit) subPay = 'credit';
  } else if (hasCredit) {
    channel = 'credit';
  } else if (hasAlipay) {
    channel = 'alipay';
  } else if (hasWechat) {
    channel = 'wechat';
  } else {
    channel = 'wechat';
  }

  // 4. Match Credit Card if applicable
  let matchedCardId = '';
  if (channel === 'credit' || channel === 'installment' || subPay === 'credit') {
    const tailMatch = raw.match(/尾号\s*(\d{4})/);
    if (tailMatch) {
      const found = cards.find((c) => c.last4 === tailMatch[1]);
      if (found) matchedCardId = found.id;
    }
    if (!matchedCardId) {
      for (const bh of BANK_HINTS) {
        if (bh.kw.some((k) => lower.includes(k))) {
          const found = cards.find((c) => c.bank.includes(bh.bank) || c.name.includes(bh.bank.slice(0, 2)));
          if (found) {
            matchedCardId = found.id;
            break;
          }
        }
      }
    }
    if (!matchedCardId && cards.length > 0) {
      matchedCardId = cards[0].id;
    }
  }

  // 5. Extract Coupon / Subsidy Discount (e.g., "减10", "红包6", "优惠8.5", "神券12")
  let couponSaved = 0;
  const couponMatch = raw.match(/(?:满\d+)?(?:减|立减|红包|抵扣|优惠|补贴|省|神券)\s*[¥￥]?\s*(\d+(?:\.\d{1,2})?)/);
  if (couponMatch) {
    couponSaved = parseFloat(couponMatch[1]);
  }

  // 6. Extract Main Amount (preserving model numbers like M4, iPhone 17, 15寸, 256GB!)
  let amount = null;
  let matchedPriceToken = '';

  // 6a. Arithmetic expression inline e.g. "42.5-10" or "88/2"
  const exprMatch = raw.match(/(\d+(?:\.\d+)?\s*[+\-*/]\s*\d+(?:\.\d+)?)/);
  if (exprMatch) {
    const evaluated = safeEvalArithmetic(exprMatch[1]);
    if (evaluated !== null) {
      amount = evaluated;
      matchedPriceToken = exprMatch[0];
      const subParts = exprMatch[1].match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/);
      if (subParts && couponSaved === 0) {
        couponSaved = parseFloat(subParts[2]);
      }
    }
  }

  // 6b. Currency-tagged or explicit per-month numbers (RMB / ￥ / ¥ / 元 / 块 / 每期508.8)
  if (amount === null) {
    const currMatch = raw.match(/(?:每期|每月|月供)\s*[¥￥]?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/)
      || raw.match(/(?:人民币|RMB|￥|¥)\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i)
      || raw.match(/(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:元|块|RMB)/i);
    if (currMatch) {
      amount = parseFloat(currMatch[1].replace(/,/g, ''));
      matchedPriceToken = currMatch[0];
    }
  }

  // 6c. Standalone numbers (excluding dates, tail4, periods, coupon, AND product model/spec numbers like M4, 15寸, 256GB!)
  if (amount === null) {
    const scrubbed = raw
      .replace(/尾号\s*\d{4}/g, ' ')
      .replace(/\d{1,2}月\d{1,2}日/g, ' ')
      .replace(/\d{1,2}:\d{2}/g, ' ')
      .replace(/(?:当前)?第\s*\d{1,2}\s*期/g, ' ')
      .replace(/已还\s*\d{1,2}\s*期/g, ' ')
      .replace(/(?:分|共)?\s*\d{1,2}\s*期/g, ' ')
      .replace(/费率\s*\d+(?:\.\d+)?\s*%?/g, ' ')
      .replace(/(?:满\d+)?(?:减|立减|红包|抵扣|优惠|补贴|省|神券)\s*[¥￥]?\s*\d+(?:\.\d{1,2})?/g, ' ')
      .replace(/[A-Za-z]+\d+(?:\.\d+)?/g, ' ')
      .replace(/\b(?:iphone|ipad|watch|pixel|mate|pura|xiaomi|redmi|find|x)\s*\d{1,2}\b/gi, ' ')
      .replace(/\d+(?:\.\d+)?\s*(?:寸|英寸|gb|tb|g|ml|l|kg|克|斤|杯|瓶|盒|袋|包|件|个|份|人|号|楼|层)/gi, ' ');
    const allNums = [...scrubbed.matchAll(/(?:^|[\s,，])(\d+(?:\.\d{1,2})?)(?=$|[\s,，])/g)];
    if (allNums.length > 0) {
      // Pick the last standalone numeric token (in natural Chinese phrases like "iPhone 17 6999" or "MacBook 8999", price comes after model)
      const picked = allNums[allNums.length - 1];
      amount = parseFloat(picked[1]);
      matchedPriceToken = picked[1];
    } else {
      const fallbackNum = scrubbed.match(/(\d+(?:\.\d{1,2})?)/);
      if (fallbackNum) {
        amount = parseFloat(fallbackNum[1]);
        matchedPriceToken = fallbackNum[1];
      }
    }
  }

  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  // If user wrote "44.5 减12" (original price minus discount), compute net paid.
  // Do NOT subtract again if text already states "实付 / 已优惠 / 已省 / 已减"!
  const alreadyNet = /(实付|已优惠|已省|已减|共省)/.test(raw);
  if (!exprMatch && !alreadyNet && couponSaved > 0 && couponSaved < amount) {
    amount = Math.round((amount - couponSaved) * 100) / 100;
  }

  // 7. Extract Merchant / Title cleanly
  let merchant = '';
  const smsMerchant = raw.match(/(?:商户|付款给|收款方|交易对象|商品)[：:\s]+([^，,。\n￥¥]+?)(?:\s*[¥￥]\d|\s+\d|$)/);
  if (smsMerchant) {
    merchant = smsMerchant[1].trim();
  } else {
    merchant = raw
      .replace(/【[^】]+】/g, ' ')
      .replace(/(微信支付凭证|支付宝付款成功|付款成功|付款给|消费人民币|您尾号\d+信用卡)/g, ' ')
      .replace(/(美团外卖|美团|淘宝闪购|闪购|微信支付|微信|支付宝|招行信用卡|招行卡|中信信用卡|交行信用卡|信用卡|免息|0息|零息|每期|每月|月供|实付|已优惠|已省)/g, ' ')
      .replace(/(?:满\d+)?(?:减|立减|红包|抵扣|优惠|补贴|省|神券)\s*[¥￥]?\s*\d+(?:\.\d{1,2})?/g, ' ')
      .replace(/(?:当前)?第\s*\d{1,2}\s*期/g, ' ')
      .replace(/已还\s*\d{1,2}\s*期/g, ' ')
      .replace(/(?:分|共)?\s*\d{1,2}\s*期/g, ' ')
      .replace(/费率\s*\d+(?:\.\d+)?\s*%?/g, ' ')
      .replace(/(\d+(?:\.\d+)?\s*[+\-*/]\s*\d+(?:\.\d+)?)/g, ' ');
    if (matchedPriceToken) {
      const escaped = matchedPriceToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      merchant = merchant.replace(new RegExp(`[¥￥]?\\s*${escaped}\\s*(?:元|块|RMB)?`, 'i'), ' ');
    }
    merchant = merchant
      .replace(/[，,。：:；;!！?？]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  if (!merchant) {
    const fallbackNames = {
      meituan: '美团外卖订单',
      taobao_flash: '淘宝闪购订单',
      wechat: '微信消费',
      alipay: '支付宝消费',
      credit: '信用卡消费',
      installment: '信用卡分期商品'
    };
    merchant = isIncome ? '入账收入' : (fallbackNames[channel] || '日常消费');
  }

  // 8. Category inference
  let category = isIncome ? 'income' : inferCategory(`${raw} ${merchant}`, channel === 'meituan' || channel === 'taobao_flash' ? 'delivery' : 'dining');

  // 9. Installment monthly computation (supports both total price & explicit "每期/每月/月供")
  let installmentPlan = null;
  let finalAmount = amount;
  if (isInstallment && type === 'expense') {
    const isPerMonth = /(每期|每月|月供)/.test(raw);
    const monthlyAmount = isPerMonth
      ? Math.round(amount * 100) / 100
      : Math.round(((amount / periods) + amount * (feeRate / 100)) * 100) / 100;
    const totalAmount = isPerMonth
      ? Math.round(monthlyAmount * periods * 100) / 100
      : Math.round(amount * 100) / 100;
    installmentPlan = {
      totalAmount,
      periods,
      currentPeriod,
      feeRate: isPerMonth ? 0 : feeRate,
      monthlyAmount
    };
    finalAmount = monthlyAmount;
  }

  return {
    type,
    amount: finalAmount,
    couponSaved: Math.round(couponSaved * 100) / 100,
    channel,
    subPay,
    cardId: matchedCardId,
    category,
    merchant,
    note: raw.length > 36 ? raw.slice(0, 36) + '…' : (couponSaved > 0 ? `自动识别抵扣 ¥${couponSaved}` : '智能解析入账'),
    installmentPlan
  };
}

/**
 * Simple RFC-4180 CSV line splitter supporting quoted fields
 */
function splitCSVLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parses standard Alipay or WeChat Pay exported CSV bills locally in browser.
 * Auto-detects UTF-8 vs GB18030 (Alipay default encoding).
 */
export function parseBillCSV(arrayBuffer, fileName = '') {
  let text = new TextDecoder('utf-8').decode(arrayBuffer);
  if (text.includes('\uFFFD') || (!text.includes('交易') && !text.includes('金额'))) {
    try {
      text = new TextDecoder('gb18030').decode(arrayBuffer);
    } catch {
      // Fallback to UTF-8 if browser lacks gb18030
    }
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let headerIdx = -1;
  let sourceKind = 'alipay';

  for (let i = 0; i < Math.min(lines.length, 40); i++) {
    const l = lines[i];
    if (l.includes('交易时间') && (l.includes('交易对方') || l.includes('商户'))) {
      headerIdx = i;
      sourceKind = l.includes('支付方式') || l.includes('交易类型') && l.includes('当前状态') ? 'wechat' : 'alipay';
      if (fileName.includes('微信') || l.includes('微信')) sourceKind = 'wechat';
      if (fileName.includes('alipay') || fileName.includes('支付宝') || l.includes('收/支') && l.includes('商品说明')) sourceKind = 'alipay';
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error('未识别到支付宝或微信账单表头（需包含“交易时间”与“交易对方”列）');
  }

  const headers = splitCSVLine(lines[headerIdx]);
  const col = (names) => headers.findIndex((h) => names.some((n) => h.includes(n)));

  const idxTime = col(['交易时间', '付款时间']);
  const idxCounterparty = col(['交易对方', '商户']);
  const idxProduct = col(['商品说明', '商品']);
  const idxDir = col(['收/支']);
  const idxAmt = col(['金额']);
  const idxMethod = col(['收/付款方式', '支付方式']);
  const idxStatus = col(['交易状态', '当前状态']);

  const parsed = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const row = splitCSVLine(lines[i]);
    if (row.length < 4) continue;

    const status = idxStatus >= 0 ? row[idxStatus] : '';
    if (/(已关闭|退款成功|交易失败)/.test(status)) continue;

    const dir = idxDir >= 0 ? row[idxDir] : '支出';
    if (dir.includes('不计收支') || dir === '/') continue;

    const amtRaw = (idxAmt >= 0 ? row[idxAmt] : '').replace(/[¥￥,\s]/g, '');
    const amount = parseFloat(amtRaw);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const counterparty = (idxCounterparty >= 0 ? row[idxCounterparty] : '').replace(/^"|"$/g, '');
    const product = (idxProduct >= 0 ? row[idxProduct] : '').replace(/^"|"$/g, '');
    const methodStr = idxMethod >= 0 ? row[idxMethod] : '';
    const timeStr = idxTime >= 0 ? row[idxTime] : '';

    const combined = `${counterparty} ${product}`;
    let channel = sourceKind;
    let subPay = '';

    if (/(美团外卖|美团)/.test(combined)) {
      channel = 'meituan';
      subPay = sourceKind;
    } else if (/(淘宝闪购|饿了么|闪购)/.test(combined)) {
      channel = 'taobao_flash';
      subPay = sourceKind;
    } else if (/信用卡/.test(methodStr)) {
      channel = 'credit';
    }

    const type = dir.includes('收入') ? 'income' : 'expense';
    const dt = new Date(timeStr.replace(/-/g, '/'));
    const dateISO = Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();

    const merchant = counterparty && product && product !== '/' && !product.includes(counterparty)
      ? `${counterparty} · ${product.slice(0, 14)}`
      : (counterparty || product || '账单导入项');

    parsed.push({
      type,
      amount: Math.round(amount * 100) / 100,
      couponSaved: 0,
      channel,
      subPay,
      category: type === 'income' ? 'income' : inferCategory(combined, channel === 'meituan' || channel === 'taobao_flash' ? 'delivery' : 'dining'),
      merchant,
      note: `${sourceKind === 'wechat' ? '微信账单' : '支付宝账单'}导入${methodStr ? ' · ' + methodStr : ''}`,
      date: dateISO,
      source: 'csv'
    });
  }

  return { sourceKind, items: parsed };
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
