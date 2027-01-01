import { CATEGORIES, PAYMENTS, PLATFORMS, TYPES } from './constants.js?v=4.3.1';
import {
  cents, yuan, netCents, netTotal, dayKey, monthKey, pad, installmentDate, installmentProgress, payoffMonth, stripPeriod
} from './finance.js?v=4.3.1';
import { icon, productIcon } from './icons.js?v=4.3.1';
import { itemParts } from './parser.js?v=4.3.1';
import { computeMonthSummary, computeCardGraceInfo, computeInstallmentWaterfall } from './store.js?v=4.3.1';

export const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const fmt = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumSignificantDigits: 2, useGrouping: false });
export const formatMoney = n => fmt.format(n);
export const money = (n, hide = false) => hide ? '••••' : `${n < 0 ? '−' : ''}¥${formatMoney(Math.abs(n))}`;
export const timeOf = dt => `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
export const nowYM = () => dayKey().slice(0, 7);
export const monthOf = ui => monthKey(ui.year, ui.month);
export const monthLabel = ym => `${ym.slice(0, 4)} 年 ${Number(ym.slice(5))} 月`;

export function dayLabel(day) {
  if (day === dayKey()) return '今天';
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  if (day === dayKey(yest)) return '昨天';
  const [year, month, d] = day.split('-').map(Number);
  return (year === new Date().getFullYear() ? '' : year + '年') + month + '月' + d + '日';
}

export function header(ui) {
  const dt = new Date(ui.date + 'T12:00:00');
  const label = `${dt.getMonth() + 1} 月 ${dt.getDate()} 日`;
  const date = ui.tab === 'ledger' ? `<button class="hero-date row" data-action="calendar">
    ${label}<span>周${'日一二三四五六'[dt.getDay()]}</span>${icon('down', 14)}</button>` : '';
  return `<div class="between header-inner">
    <h1><button class="brand row" data-action="today" aria-label="素笺，回到今天">
      <span class="seal">${icon('logo', 28)}</span>素笺
    </button></h1>${date}
    <div class="row">
      <button class="icon-btn" aria-label="搜索账单" data-action="search">${icon('search', 21)}</button>
      <button class="icon-btn" aria-label="设置" data-action="open-settings">${icon('gear', 22)}</button>
    </div>
  </div>`;
}

export function dock(ui) {
  const tab = (key, label, symbol) =>
    `<button data-nav-tab="${key}" class="dock-tab row" ${ui.tab === key ? 'aria-current="page"' : ''}>
      ${icon(key === 'ledger' && ui.tab === key ? 'ledger' : symbol, 23)}<span>${label}</span></button>`;
  return `<nav class="dock-bar between" aria-label="主导航">
    ${tab('ledger', '账本', 'book')}${tab('insights', '统计', 'trend')}${tab('credit', '分期', 'card')}
    <button class="dock-fab row primary" data-action="open-keypad">${icon('plus')}记一笔</button>
  </nav>`;
}

export function renderCalendar(state, ym, selected, hide = false) {
  const [y, m] = ym.split('-').map(Number);
  const s = computeMonthSummary(state, y, m - 1);
  const leading = new Date(y, m - 1, 1).getDay();
  const max = Math.max(1, ...Object.values(s.byDay).map(Math.abs));
  const days = Array.from({ length: s.daysInMonth }, (_, i) => {
    const n = i + 1;
    const day = ym + '-' + pad(n);
    const spend = s.byDay[n] || 0;
    const size = !hide && spend ? 4 + 8 * Math.sqrt(Math.abs(spend) / max) : 0;
    return `<button data-action="select-day" data-day="${day}" aria-pressed="${day === selected}"
      class="calendar-cell ${day === dayKey() ? 'today' : ''}" aria-label="${m}月${n}日">
      ${n}<span class="cal-dot" style="--dot:${size}px"></span></button>`;
  }).join('');
  return `<div class="calendar">
    <div class="between">
      <button class="icon-btn" data-action="prev-month" aria-label="上个月">${icon('left')}</button>
      <button class="month-name" data-action="apply-month" data-month="${ym}">${monthLabel(ym)}</button>
      <button class="icon-btn" data-action="next-month" aria-label="下个月">${icon('right')}</button>
    </div>
    <div class="calendar-grid">${[...'日一二三四五六'].map(d => `<span>${d}</span>`).join('')}
      ${'<i></i>'.repeat(leading)}${days}
    </div>
    <div class="between calendar-actions">
      <button class="link" data-action="today">回到今天</button>
      <button class="link" data-action="apply-month" data-month="${ym}">查看整月${icon('right', 15)}</button>
    </div>
  </div>`;
}

function hero(s, ui) {
  const dt = new Date(ui.date + 'T12:00:00');
  const sum = s.byDay[dt.getDate()] || 0;
  const [whole, decimals] = formatMoney(Math.abs(sum)).split('.');
  const isToday = ui.date === dayKey();
  const month = monthOf(ui) === nowYM() ? '本月' : `${ui.year} 年 ${ui.month + 1} 月`;
  const amount = ui.mask ? '••••' : `<i>${sum < 0 ? '−' : ''}¥</i>${whole}<em>.${decimals}</em>`;
  const size = ui.mask ? '' : whole.length > 8 ? 'long' : whole.length > 3 ? 'medium' : '';
  const crowded = !ui.mask && (Math.abs(s.expense) >= 100000 || Math.abs(sum) >= 10000 || monthOf(ui) !== nowYM());
  return `<section class="hero${crowded ? ' crowded' : ''}" aria-label="支出概览"><div class="shore" aria-hidden="true"></div>
    <div class="between">
      <button class="hero-label row" data-action="toggle-mask" aria-label="${isToday ? '今日支出' : '当日支出'}，${ui.mask ? '显示' : '隐藏'}账本金额">
        ${isToday ? '今日支出' : '当日支出'}${icon(ui.mask ? 'eyeOff' : 'eye', 17)}
      </button>
    </div>
    <button data-action="toggle-day" class="hero-total ${size}" aria-pressed="${ui.dayOnly}" title="只看当日流水">${amount}</button>
    <button data-action="calendar" class="hero-month between">
      <span>${month}支出</span>
      <strong>${money(s.expense, ui.mask)}</strong>${icon('right', 15)}
    </button>
  </section>`;
}

export function afterPeriod(current, total) {
  return current === total ? '记完即结清' : `记后还剩 ${total - current} 期`;
}

export function preview(parsed, raw, date) {
  if (!raw.trim()) return '';
  if (!parsed) return `<button class="preview-note" data-action="edit-capture">补充金额或品名 ${icon('right', 16)}</button>`;
  if (parsed.candidates) return `<div class="preview-note">选择实付金额${parsed.candidates.map((n, i) =>
    `<button class="chip" data-action="choose-amount" data-index="${i}">${money(n)}</button>`).join('')}</div>`;
  const plan = parsed.installmentPlan;
  const method = [PLATFORMS[parsed.platform], parsed.payment !== 'unknown' && PAYMENTS[parsed.payment]].filter(Boolean);
  const detail = [dayLabel(date), ...method, plan
    ? `分期 · 第 ${plan.currentPeriod}/${plan.periods} 期 · ${afterPeriod(plan.currentPeriod, plan.periods)}`
    : TYPES[parsed.type]];
  return `<div class="preview between">
    <button class="preview-edit" data-action="edit-capture">
      <span>${esc(parsed.merchant)} · <strong>${money(parsed.amount)}</strong> ${icon('pencil', 14)}</span>
      <small>${detail.join(' · ')}</small>
    </button>
    <button class="primary" data-action="confirm-capture">记下</button>
  </div>`;
}

function quickBar(ui) {
  return `<section id="quick-bar">
    <div class="quick row"><span class="quick-pen">${icon('pencil', 18)}</span>
      <input id="smart-capture-input" autocomplete="off" aria-label="一句话速记" maxlength="4096"
        placeholder="速记  8.5 罗森饭团" enterkeyhint="done" value="${esc(ui.captureText)}">
      <button class="link" data-action="paste-clipboard">${icon('paste', 16)}粘贴</button>
    </div>
    <div id="quick-preview" aria-live="polite">${preview(ui.capturePreview, ui.captureText, ui.date)}</div>
  </section>`;
}

function glyph(t) {
  if (t.type !== 'expense') return t.type === 'income' ? 'wallet' : t.type;
  if (/牛奶|鲜奶|酸奶/.test(t.merchant) && !/咖啡|拿铁/.test(t.merchant)) return 'milk';
  if (t.merchant.includes('耳机')) return 'headphones';
  if (t.merchant.includes('显示器')) return 'screen';
  if (t.merchant.includes('鼠标')) return 'mouse';
  if (t.merchant.includes('饭团')) return 'rice';
  if (t.category === 'coffee' || /咖啡|美式|拿铁/.test(t.merchant)) return 'coffee';
  if (/麦当劳|肯德基|汉堡/.test(t.merchant)) return 'burger';
  return ({ dining: 'bowl', delivery: 'delivery', grocery: 'basket', shopping: 'bag', transport: 'car',
    health: 'health', living: 'home', entertainment: 'film' })[t.category] || 'slip';
}

function plansById(state) {
  return new Map(state.installments.map(p => [p.id, { ...p, ...installmentProgress(p) }]));
}

function activePlans(plans) {
  return [...plans.values()].filter(p => !p.settled).sort((a, b) =>
    a.nextYm.localeCompare(b.nextYm) || (a.autoDay || 0) - (b.autoDay || 0) || a.remainingPeriods - b.remainingPeriods);
}

export function planStatus(p) {
  if (p.remainingPeriods === null) return '已关闭';
  if (!p.remainingPeriods) return '已结清';
  return `还剩 ${p.remainingPeriods} 期`;
}

function periodTrack(p) {
  return `<span class="period-track" role="progressbar" aria-label="分期进度" aria-valuemin="0"
    aria-valuenow="${p.paidPeriods}" aria-valuemax="${p.periods}"
    aria-valuetext="已记至第 ${p.paidPeriods} 期，共 ${p.periods} 期">
    ${'<i class="done"></i>'.repeat(p.paidPeriods)}${'<i></i>'.repeat(p.periods - p.paidPeriods)}
  </span>`;
}

export function installmentItem(tx) {
  const name = stripPeriod(tx.merchant);
  const suffix = ' · 提前结清';
  const payoff = tx.source === 'installment' && tx.installmentMeta?.current === tx.installmentMeta?.total &&
    name.endsWith(suffix);
  return { name: payoff ? name.slice(0, -suffix.length) : name, payoff };
}

export function txRow(tx, hide = false, showDay = false, plan) {
  const when = new Date(tx.date);
  const inst = plan && installmentItem(tx);
  const { item, shop, platform } = itemParts(inst ? { ...tx, merchant: inst.name } : tx);
  const who = shop && shop !== item ? shop : platform && platform !== item ? platform : '';
  const sign = tx.type === 'expense' ? '−' : tx.type === 'transfer' ? '' : '+';
  const meta = tx.installmentMeta;
  const tag = tx.type !== 'expense' ? TYPES[tx.type] : meta ? '分期' : '';
  const details = [tag, who || (!tag && CATEGORIES[tx.category]),
    !plan && tx.payment !== 'unknown' && PAYMENTS[tx.payment], showDay && dayLabel(dayKey(when)),
    tx.source === 'installment-auto' ? '自动记账' : timeOf(when)];
  const amount = `<strong class="tx-money ${tx.type} ${tx.amount >= 1000000 ? 'wide' : ''}">${hide ? '••••' : sign + formatMoney(tx.amount)}</strong>`;
  if (plan) {
    const period = inst.payoff ? '提前结清' : `第 ${meta.current}/${meta.total} 期`;
    const historical = !plan.settled && meta.current < plan.paidPeriods;
    return `<button class="tx-card tx-plan" data-action="inspect-tx" data-tx-id="${tx.id}">
      <span class="glyph">${icon('card', 21)}</span>
      <span class="tx-copy"><b>${esc(item)}</b>
        <small><span class="period-tag">分期 · ${period}</span> ${esc(details.slice(1).filter(Boolean).join(' · '))}</small>
      </span>
      <span class="tx-plan-amount">${amount}<span>${historical ? '现在' : ''}${planStatus(plan)}</span></span>
      ${plan.settled ? '' : periodTrack(plan)}
    </button>`;
  }
  const symbol = glyph(tx);
  return `<button class="tx-card row" data-action="inspect-tx" data-tx-id="${tx.id}">
    <span class="glyph ${symbol}">${productIcon(symbol)}</span>
    <span class="tx-copy"><b>${esc(item)}</b><small>${esc(details.filter(Boolean).join(' · '))}</small></span>
    ${amount}
  </button>`;
}

export function matches(t, group, value) {
  if (group === 'shop') return itemParts(t).shop === value;
  if (group === 'funding') return (t.funding || t.payment) === value;
  if (group === 'convenience') return ['罗森', '全家', '全家便利店'].includes(itemParts(t).shop);
  if (group === 'delivery') return t.delivery;
  return t[group] === value;
}

function ledgerList(s, ui, plans) {
  let txs = s.txs;
  if (ui.dayOnly) txs = txs.filter(t => dayKey(new Date(t.date)) === ui.date);
  if (ui.filter) txs = txs.filter(t => matches(t, ui.filter.group, ui.filter.value));
  const groups = new Map();
  for (const tx of txs) {
    const key = dayKey(new Date(tx.date));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tx);
  }
  const caption = ui.filter || ui.dayOnly ? `<div class="filter-caption between">
    <span>${esc(ui.filter?.label || dayLabel(ui.date))} · ${txs.length} 笔 · 净支出 ${money(netTotal(txs), ui.mask)}</span>
    <button data-action="reset-filter" class="link">整月流水 ${icon('close', 16)}</button></div>` : '';
  const empty = `<section class="empty">
    <span class="empty-icon">${icon('slip', 30)}</span>
    <h2>${ui.dayOnly || ui.filter ? '没有符合条件的记录' : '还没有账单'}</h2>
    ${ui.dayOnly || ui.filter ? '' : `<p>输入金额和品名，或试一笔再撤销。</p>
      <button class="link" data-action="try-quick">试填「8.5 罗森 饭团」${icon('right', 16)}</button>`}
  </section>`;
  return caption + ([...groups.entries()].map(([day, list]) => {
    const noSubtotal = day === ui.date && !ui.filter;
    return `<section class="day-group">
      <div class="between day-title"><h2>${dayLabel(day)}</h2><span>${list.length} 笔</span>
      ${noSubtotal ? '' : `<strong>${money(netTotal(list), ui.mask)}</strong>`}</div>
      ${list.map(t => txRow(t, ui.mask, false, plans.get(t.installmentId))).join('')}
    </section>`;
  }).join('') || empty);
}

function notices(s, ui) {
  const items = [];
  const flagged = s.txs.filter(t => t.review === 'installment').length;
  if (flagged && ui.filter?.group !== 'review') {
    items.push(`<button class="notice between" data-action="filter" data-group="review" data-value="installment" data-label="旧版分期">
      ${flagged} 笔旧版分期需核对 <b>查看</b></button>`);
  }
  if (ui.date !== dayKey()) items.push(`<button data-action="today" class="notice between">正在查看 ${dayLabel(ui.date)}<b>回到今天</b></button>`);
  if (s.budget) {
    const over = s.remaining < 0;
    items.push(`<button data-action="open-budget" class="notice between ${over ? 'danger' : ''}">
      <span>预算${over ? '超支' : '剩余'} ${money(Math.abs(s.remaining), ui.mask)}</span>
      ${ui.mask ? '' : `<span>已用 ${s.spentPct}%</span>`}</button>`);
  }
  if (ui.tab === 'insights' && s.remainingUnbookedInst > 0 && monthOf(ui) === nowYM()) {
    items.push(`<button data-action="credit" class="notice between">本月待记分期 ${money(s.remainingUnbookedInst, ui.mask)} ${icon('right', 16)}</button>`);
  }
  return items.join('');
}

function nextLabel(ym, current = nowYM()) {
  if (ym === current) return '本月待记';
  const label = ym.slice(0, 4) === current.slice(0, 4) ? Number(ym.slice(5)) + ' 月' : monthLabel(ym);
  return ym < current ? label + '待核对' : '下期 ' + label;
}

function planNotice(plans, s, ui) {
  if (monthOf(ui) !== nowYM()) return '';
  const active = activePlans(plans);
  if (!active.length) return '';
  const first = active[0];
  const next = active.filter(p => p.nextYm === first.nextYm).reduce((sum, p) => sum + cents(p.nextAmount), 0);
  const singleDay = active.length === 1 && installmentDate(first);
  const reminder = singleDay ? dayLabel(singleDay) + '自动记 · ' + money(first.nextAmount, ui.mask)
    : s.remainingUnbookedInst > 0
      ? '本月待记 ' + money(s.remainingUnbookedInst, ui.mask)
      : nextLabel(first.nextYm) + ' · ' + money(yuan(next), ui.mask);
  return `<button class="plan-notice" data-action="credit">
    <span class="plan-symbol">${icon('card', 20)}</span>
    <span class="plan-blurb"><span class="row plan-reminder">
      <span>分期${active.length > 2 ? ' · ' + active.length + ' 笔' : ''}</span>
      <span>${reminder}</span>
    </span>
    <span class="plan-peek${active.length > 1 && first.title.length + active[1].title.length > 7 ? ' long' : ''}">${active.slice(0, 2).map(p =>
      `<span class="between"><span>${esc(p.title)}</span><b>${planStatus(p)}</b></span>`).join('')}</span></span>
    ${icon('right', 16)}
  </button>`;
}

export function renderLedgerView(state, ui) {
  const s = computeMonthSummary(state, ui.year, ui.month);
  const plans = plansById(state);
  return `<div class="ledger-grid">
    <div class="overview">${hero(s, ui)}${notices(s, ui)}
      <aside class="tablet-calendar">${renderCalendar(state, monthOf(ui), ui.date, ui.mask)}</aside>
    </div>
    <div class="journal">${quickBar(ui)}${planNotice(plans, s, ui)}${ledgerList(s, ui, plans)}</div>
  </div>`;
}

export function searchResults(state, ui) {
  const q = ui.query.trim().toLowerCase();
  const plans = plansById(state);
  const items = state.transactions.filter(t => {
    const keywords = [t.merchant, PLATFORMS[t.platform], PAYMENTS[t.payment], PAYMENTS[t.funding], CATEGORIES[t.category],
      TYPES[t.type], t.installmentId && '分期', t.source === 'installment-auto' && '自动记账',
      dayKey(new Date(t.date)), t.amount, t.note].filter(Boolean).join(' ').toLowerCase();
    return q.split(/\s+/).every(k => keywords.includes(k));
  }).sort((a, b) => new Date(b.date) - new Date(a.date));
  const shown = items.slice(0, ui.limit);
  return `<p class="muted">全部月份 · ${items.length} 笔 · 净支出 ${money(netTotal(items), ui.mask)}</p>
    ${shown.map(t => txRow(t, ui.mask, true, plans.get(t.installmentId))).join('')}
    ${shown.length < items.length ? '<button class="link" data-action="more-results">查看更多</button>' : ''}`;
}

const breakdowns = { category: '用途', shop: '商家', platform: '平台', payment: '支付', funding: '扣款' };

function rankedRows(txs, ui) {
  const group = ui.breakdown;
  const names = { category: CATEGORIES, platform: PLATFORMS, payment: PAYMENTS, funding: PAYMENTS }[group];
  const groups = new Map();
  for (const tx of txs) {
    const net = netCents(tx);
    if (!net) continue;
    const key = group === 'shop' ? itemParts(tx).shop : group === 'funding' ? tx.funding || tx.payment : tx[group];
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, { key, label: names ? names[key] : key, total: 0, count: 0 });
    const g = groups.get(key);
    g.total += net;
    if (net > 0) g.count++;
  }
  const sorted = [...groups.values()].sort((a, b) => b.total - a.total);
  const max = Math.max(1, ...sorted.map(x => x.total));
  return sorted.map(g => {
    const symbol = glyph({ category: g.key, merchant: '', type: 'expense' });
    return `<button class="rank row" data-action="filter" data-group="${group}" data-value="${esc(g.key)}" data-label="${esc(g.label)}">
      ${group === 'category' ? `<span class="glyph ${symbol}">${productIcon(symbol)}</span>` : ''}
      <span class="rank-info">
        <span class="between"><span>${esc(g.label)} <small>${g.count} 笔</small></span>
          <b>${money(yuan(g.total), ui.mask)}</b></span>
        ${ui.mask ? '' : `<span class="meter"><i style="width:${Math.max(0, g.total) / max * 100}%"></i></span>`}
      </span>
    </button>`;
  }).join('') || '<p class="muted">这个月还没有相关记录。</p>';
}

function frequent(txs, ui) {
  return [['convenience', '罗森和全家'], ['delivery', '外卖与闪购']].map(([group, label]) => {
    const items = txs.filter(t => matches(t, group) && netCents(t));
    const count = items.filter(t => t.type === 'expense').length;
    if (!count) return '';
    const total = netTotal(items);
    return `<button class="frequent between" data-action="filter" data-group="${group}" data-label="${label}">
      <span>${label}<small>${count} 笔 · 平均 ${money(total / count, ui.mask)}</small></span>
      <b>${money(total, ui.mask)} ${icon('right', 15)}</b></button>`;
  }).join('');
}

// Read the two monthly summaries already used for comparison. A local calendar
// date (not a 24-hour offset) keeps the seven entries aligned across DST.
function spendingWeek(s, prior, ui, end, current) {
  if (ui.mask) return '';
  const entries = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(ui.year, ui.month, end - 6 + i);
    const summary = dt.getMonth() === ui.month ? s : prior;
    const amount = summary.byDay[dt.getDate()] || 0;
    const day = dayKey(dt);
    const date = day === dayKey() ? '今天' : dt.getDate() === 1 || (!i && summary === prior)
      ? (dt.getMonth() + 1) + '/' + dt.getDate() : dt.getDate() + '日';
    return { date, day, amount };
  });
  const values = entries.map(d => d.amount);
  const refunds = Math.max(0, -Math.min(...values));
  const range = Math.max(0, ...values) + refunds;
  if (!range) return '';
  const total = yuan(values.reduce((sum, n) => sum + cents(n), 0));
  return `<section class="card week-stats">
    <div class="between"><h2>${current ? '近 7 天' : '月末 7 天'}</h2><span>净支出 ${money(total)}</span></div>
    <div class="week-chart" style="--zero:${100 * refunds / range}%">
      ${entries.map(({ day, date, amount }) => {
        const value = Math.abs(amount);
        const label = value >= 9999.5 ? compact.format(value) : value >= 1000 ? String(Math.round(value)) : value ? String(value) : '–';
        return `<button data-action="select-day" data-day="${day}" title="${dayLabel(day)} · ${money(amount)}"
          class="week-day${amount < 0 ? ' negative' : ''}${day === dayKey() ? ' today' : ''}">
          <span class="week-plot" aria-hidden="true" style="--height:${100 * value / range}%">
            <span>${amount < 0 ? '−' : ''}${label}</span>${value ? '<i></i>' : ''}
          </span>${date}<span class="sr-only">，净支出 ${money(amount)}，查看流水</span>
        </button>`;
      }).join('')}
    </div>
  </section>`;
}

export function renderInsightsView(state, ui) {
  const s = computeMonthSummary(state, ui.year, ui.month);
  const prev = new Date(ui.year, ui.month - 1, 1);
  const prior = computeMonthSummary(state, prev.getFullYear(), prev.getMonth());
  const highlights = frequent(s.txs, ui);
  const current = monthOf(ui) === nowYM();
  const days = current ? new Date().getDate() : s.daysInMonth;
  const through = current ? days : prior.daysInMonth;
  const then = prior.txs.filter(t => new Date(t.date).getDate() <= through);
  const diff = yuan(cents(s.expense) - cents(netTotal(then)));
  const basis = current ? '上月同期' : '上月';
  const change = diff ? `比${basis}${diff > 0 ? '多' : '少'} ${money(Math.abs(diff))}` : '与' + basis + '持平';
  return `<div class="stats-grid"><div class="stack">
    <section class="insight-summary">
      <div class="between">
        <button class="row month-name" data-action="calendar">${monthLabel(monthOf(ui))} ${icon('down', 16)}</button>
        <button data-action="export-monthly-poster" class="link">保存手账图</button>
      </div>
      <div class="between month-sum">
        <div>
          <button class="hero-label row" data-action="toggle-mask" aria-label="净支出，${ui.mask ? '显示' : '隐藏'}账本金额">
            净支出${icon(ui.mask ? 'eyeOff' : 'eye', 17)}
          </button>
          <strong class="stat-total">${money(s.expense, ui.mask)}</strong>
        </div>
        <div class="daily">
          <span class="between">日均 <b>${money(s.expense / days, ui.mask)}</b></span>
          <span class="between">收入 <b>${money(s.income, ui.mask)}</b></span>
        </div>
      </div>
      ${s.txs.some(t => t.type === 'refund') ? '<small>退款已按退款日冲减</small>' : ''}
      ${then.length && !ui.mask ? `<small>${change}</small>` : ''}
      ${s.budget && !ui.mask ? `<div class="meter"><i style="width:${Math.max(0, Math.min(100, s.spentPct))}%"></i></div>` : ''}
      ${notices(s, { ...ui, date: dayKey() })}
    </section>
    ${spendingWeek(s, prior, ui, days, current)}
    <section class="distribution">
      <div class="between"><h2>消费分布</h2>${s.budget ? '' : '<button class="link" data-action="open-budget">设置月预算</button>'}</div>
      <div class="seg breakdown">${Object.entries(breakdowns).map(([key, label]) => `<button data-action="breakdown"
        data-group="${key}" aria-pressed="${key === ui.breakdown}">${label}</button>`).join('')}</div>
      ${rankedRows(s.txs, ui)}
      ${['shop', 'platform'].includes(ui.breakdown) ? '<small>仅统计识别到的商家或下单平台。</small>' : ''}
      ${ui.breakdown === 'funding' ? '<small>优先按实际扣款账户统计，未指定时按支付方式归类。</small>' : ''}
      <button class="between credit-link" data-action="credit"><span class="row">${icon('card', 19)}分期与卡片</span>${icon('right', 16)}</button>
    </section>
  </div><div class="stack">
    ${highlights ? `<section class="card"><h2>日常消费</h2>${highlights}</section>` : ''}
    <section class="card"><h2>消费日历</h2>${renderCalendar(state, monthOf(ui), ui.date, ui.mask)}</section>
  </div></div>`;
}

export function planProgress(p, hide) {
  if (p.settled) return `<div class="between plan-finished">
    <b>${planStatus(p)}</b>
    <span>${p.remainingPeriods === null ? '关闭时记至第 ' + p.paidPeriods + ' 期 · ' : ''}共 ${p.periods} 期</span>
  </div>`;
  const end = payoffMonth(p);
  return `<div class="plan-progress">
    <div class="between">
      <b class="plan-left">还剩 <em>${p.remainingPeriods}</em> 期</b>
      <span>已记至第 ${p.paidPeriods} 期 · 共 ${p.periods} 期</span>
    </div>
    ${periodTrack(p)}
    <div class="between plan-forecast">
      <b>剩余 ${money(p.balance, hide)}</b>
      <span>${end < nowYM() ? '原定' : '预计'} ${monthLabel(end)}还清</span>
    </div>
  </div>`;
}

export function nextPayment(p, hide) {
  const day = installmentDate(p);
  const label = day ? dayLabel(day) + '自动记' : nextLabel(p.nextYm);
  return `<span class="next-payment"><span>${label}</span><b>${money(p.nextAmount, hide)}</b></span>`;
}

function planCard(p, hide) {
  const symbol = glyph({ type: 'expense', merchant: p.title, category: p.category });
  const advanceLabel = `${p.autoDay ? '提前记' : '记入'}第 ${p.paidPeriods + 1} 期`;
  const manage = `<button class="link" data-action="edit-installment" data-inst-id="${p.id}"
    aria-label="管理分期，${esc(p.title)}">管理 ${icon('right', 14)}</button>`;
  return `<article class="plan card" id="plan-${p.id}" tabindex="-1">
    <div class="between plan-title">
      <span class="glyph ${symbol}">${productIcon(symbol)}</span>
      <div class="plan-name"><h3>${esc(p.title)}</h3>
        ${p.autoDay && !p.settled ? `<span class="auto-badge row">${icon('calendar', 14)}每月 ${p.autoDay} 日自动记</span>` : ''}
      </div>
      ${manage}</div>
    ${planProgress(p, hide)}
    ${p.settled ? '' : `<div class="between plan-next">
      ${nextPayment(p, hide)}
      <button class="${p.autoDay ? 'btn' : 'primary'}" data-action="advance-installment" data-inst-id="${p.id}"
        aria-label="${advanceLabel}，${esc(p.title)}">${advanceLabel}</button>
    </div>`}
  </article>`;
}

function creditSummary(active, timeline, hide) {
  const balance = yuan(active.reduce((n, p) => n + cents(p.balance), 0));
  return `<section class="credit-summary columns${!hide && balance >= 100000 ? ' stacked' : ''}" aria-label="进行中的分期">
    <div><span>剩余总额 · ${active.length} 笔</span><strong>${money(balance, hide)}</strong></div>
    <div><span>本月待记</span><strong>${money(timeline[0].total, hide)}</strong></div>
  </section>`;
}

function creditTimeline(timeline, hide) {
  const max = Math.max(...timeline.map(m => m.total));
  if (!max) return '';
  return `<details class="card timeline"><summary>未来半年待记</summary>
    ${timeline.map(m => `<div class="row"><span>${m.label}</span>
      ${hide ? '' : `<span class="meter"><i style="width:${m.total / max * 100}%"></i></span>`}
      <b>${money(m.total, hide)}</b></div>`).join('')}
  </details>`;
}

export function renderCreditView(state, ui) {
  const plans = plansById(state);
  const active = activePlans(plans);
  const finished = [...plans.values()].filter(p => p.settled);
  const timeline = computeInstallmentWaterfall(active);
  const grace = state.cards.map(c => computeCardGraceInfo(c)).sort((a, b) => b.graceDays - a.graceDays);
  return `<div class="stack credit">
    <div class="between credit-head">
      <h2 class="row">分期计划<button class="icon-btn" data-action="toggle-mask" aria-label="${ui.mask ? '显示' : '隐藏'}账本金额">
        ${icon(ui.mask ? 'eyeOff' : 'eye', 18)}</button></h2>
      <button class="link" data-action="open-installment-keypad">${icon('plus', 17)}记分期</button>
    </div>
    ${active.length ? `${creditSummary(active, timeline, ui.mask)}
      ${active.map(p => planCard(p, ui.mask)).join('')}
      ${creditTimeline(timeline, ui.mask)}`
    : '<p class="muted">暂无进行中的分期。</p>'}
    ${finished.length ? `<section class="stack finished-plans"><h2>已结束 · ${finished.length} 笔</h2>
      ${finished.map(p => planCard(p, ui.mask)).join('')}</section>` : ''}
    <section class="card">
      <div class="between"><h2>信用卡</h2><button class="link" data-action="open-add-card">添加卡片</button></div>
      ${grace.map(({ card, graceDays, dueLabel }) => `<div class="between card-info">
        <span>${esc(card.name)} · ${esc(card.last4)}<small>账单日 ${card.billingDay} 日 · 预计 ${dueLabel} 还款 · 免息 ${graceDays} 天</small></span>
        <button class="link danger" data-action="delete-card" data-card-id="${card.id}">移除</button>
      </div>`).join('') || '<p class="muted">只需名称、尾号和账单日期，无需完整卡号。</p>'}
    </section>
  </div>`;
}
