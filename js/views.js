import { CATEGORIES, PAYMENTS, PLATFORMS, TYPES } from './constants.js?v=4.0';
import { yuan, netCents, netTotal, dayKey, monthKey, pad, periodAmount, remainingAmount, payoffMonth } from './finance.js?v=4.0';
import { icon, pattern } from './icons.js?v=4.0';
import { itemParts } from './parser.js?v=4.0';
import { computeMonthSummary, computeCardGraceInfo, computeInstallmentWaterfall } from './store.js?v=4.0';

export const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const fmt = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

export function header() {
  return `<div class="between header-inner">
    <h1><button class="brand row" data-action="today" aria-label="素笺，回到今天">
      <span class="seal">${icon('slip')}</span>素笺
    </button></h1>
    <div class="row">
      <button class="icon-btn" aria-label="搜索账单" data-action="search">${icon('search', 21)}</button>
      <button class="icon-btn" aria-label="设置" data-action="open-settings">${icon('gear', 22)}</button>
    </div>
  </div>`;
}

export function dock(ui) {
  const tab = (key, label, symbol) =>
    `<button data-nav-tab="${key}" class="dock-tab row" ${ui.tab === key ? 'aria-current="page"' : ''}>
      ${icon(symbol)}${label}</button>`;
  return `<nav class="dock-bar between" aria-label="主导航">
    ${tab('ledger', '账本', 'slip')}${tab('insights', '统计', 'insight')}
    <button class="dock-fab row primary" data-action="open-keypad">${icon('plus')}记一笔</button>
  </nav>`;
}

export function renderCalendar(state, ym, selected) {
  const [y, m] = ym.split('-').map(Number);
  const s = computeMonthSummary(state, y, m - 1);
  const leading = new Date(y, m - 1, 1).getDay();
  const max = Math.max(1, ...Object.values(s.byDay).map(Math.abs));
  const days = Array.from({ length: s.daysInMonth }, (_, i) => {
    const n = i + 1;
    const day = ym + '-' + pad(n);
    const spend = s.byDay[n] || 0;
    const size = spend ? 4 + 8 * Math.sqrt(Math.abs(spend) / max) : 0;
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
  const caption = `${dt.getMonth() + 1} 月 ${dt.getDate()} 日 · 周${'日一二三四五六'[dt.getDay()]}`;
  const amount = ui.mask ? '••••' : `<i>${sum < 0 ? '−' : ''}¥</i>${whole}<em>.${decimals}</em>`;
  return `<section class="hero" aria-label="支出概览">${pattern}
    <div class="between">
      <button class="hero-label row" data-action="toggle-mask" aria-label="${isToday ? '今日支出' : '当日支出'}，${ui.mask ? '显示' : '隐藏'}账本金额">
        ${isToday ? '今日支出' : '当日支出'}${icon(ui.mask ? 'eyeOff' : 'eye', 17)}
      </button>
      <button class="hero-date" data-action="calendar">${caption}</button>
    </div>
    <button data-action="toggle-day" class="hero-total ${whole.length > 8 ? 'long' : ''}" aria-pressed="${ui.dayOnly}">${amount}</button>
    <button data-action="calendar" class="hero-month between">
      <span class="row">${month}支出 ${icon('down', 15)}</span>
      <strong>${money(s.expense, ui.mask)}</strong>
    </button>
  </section>`;
}

export function preview(parsed, raw, date) {
  if (!raw.trim()) return '';
  if (!parsed) return `<button class="preview-note" data-action="edit-capture">补充金额或品名 ${icon('right', 16)}</button>`;
  if (parsed.candidates) return `<div class="preview-note">选择实付金额${parsed.candidates.map((n, i) =>
    `<button class="chip" data-action="choose-amount" data-index="${i}">${money(n)}</button>`).join('')}</div>`;
  const plan = parsed.installmentPlan;
  const method = [PLATFORMS[parsed.platform], parsed.payment !== 'unknown' && PAYMENTS[parsed.payment]].filter(Boolean);
  const detail = [dayLabel(date), ...method, plan ? `第 ${plan.currentPeriod}/${plan.periods} 期` : TYPES[parsed.type]];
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
    <div class="quick row">${icon('pencil', 18)}
      <input id="smart-capture-input" autocomplete="off" aria-label="一句话速记" maxlength="4096"
        placeholder="速记\u30008.5 罗森 饭团" enterkeyhint="done" value="${esc(ui.captureText)}">
      <button class="link" data-action="paste-clipboard">粘贴</button>
    </div>
    <div id="quick-preview" aria-live="polite">${preview(ui.capturePreview, ui.captureText, ui.date)}</div>
  </section>`;
}

function glyph(t) {
  if (t.type !== 'expense') return t.type === 'income' ? 'wallet' : t.type;
  if (t.installmentId) return 'card';
  if (t.merchant.includes('饭团')) return 'rice';
  if (t.category === 'coffee' || /咖啡|美式|拿铁/.test(t.merchant)) return 'coffee';
  if (/麦当劳|肯德基|汉堡/.test(t.merchant)) return 'burger';
  return ({ dining: 'bowl', delivery: 'bowl', grocery: 'bag', shopping: 'bag', transport: 'car',
    health: 'health', living: 'home', entertainment: 'film' })[t.category] || 'slip';
}

export function txRow(tx, hide = false, showDay = false) {
  const when = new Date(tx.date);
  const { item, shop, platform } = itemParts(tx);
  const who = shop && shop !== item ? shop : platform && platform !== item ? platform : '';
  const symbol = glyph(tx);
  const sign = tx.type === 'expense' ? '−' : tx.type === 'transfer' ? '' : '+';
  const tag = tx.type !== 'expense' ? TYPES[tx.type] : tx.installmentMeta ? '分期' : '';
  const details = [tag, who || (!tag && CATEGORIES[tx.category]), showDay && dayLabel(dayKey(when)), timeOf(when)];
  return `<button class="tx-card row" data-action="inspect-tx" data-tx-id="${tx.id}">
    <span class="glyph ${symbol}">${icon(symbol, 21)}</span>
    <span class="tx-copy"><b>${esc(item)}</b><small>${esc(details.filter(Boolean).join('\u3000'))}</small></span>
    <strong class="tx-money ${tx.type} ${tx.amount >= 1000000 ? 'wide' : ''}">${hide ? '••••' : sign + formatMoney(tx.amount)}</strong>
  </button>`;
}

export function matches(t, group, value) {
  if (group === 'shop') return itemParts(t).shop === value;
  if (group === 'funding') return (t.funding || t.payment) === value;
  if (group === 'convenience') return ['罗森', '全家', '全家便利店'].includes(itemParts(t).shop);
  if (group === 'delivery') return t.delivery;
  return t[group] === value;
}

function ledgerList(s, ui) {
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
      <div class="between day-title"><h2>${dayLabel(day)}</h2>
      <span>${list.length} 笔${noSubtotal ? '' : '\u3000' + money(netTotal(list), ui.mask)}</span></div>
      ${list.map(t => txRow(t, ui.mask)).join('')}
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
  if (s.remainingUnbookedInst > 0 && monthOf(ui) === nowYM()) {
    items.push(`<button data-action="credit" class="notice between">本月待记分期 ${money(s.remainingUnbookedInst, ui.mask)} ${icon('right', 16)}</button>`);
  }
  return items.join('');
}

export function renderLedgerView(state, ui) {
  const s = computeMonthSummary(state, ui.year, ui.month);
  return `<div class="ledger-grid">
    <div class="overview">${hero(s, ui)}${notices(s, ui)}
      <aside class="tablet-calendar">${renderCalendar(state, monthOf(ui), ui.date)}</aside>
    </div>
    <div class="journal">${quickBar(ui)}${ledgerList(s, ui)}</div>
  </div>`;
}

export function searchResults(state, ui) {
  const q = ui.query.trim().toLowerCase();
  const items = state.transactions.filter(t => {
    const keywords = [t.merchant, PLATFORMS[t.platform], PAYMENTS[t.payment], PAYMENTS[t.funding], CATEGORIES[t.category],
      TYPES[t.type], dayKey(new Date(t.date)), t.amount, t.note].filter(Boolean).join(' ').toLowerCase();
    return q.split(/\s+/).every(k => keywords.includes(k));
  }).sort((a, b) => new Date(b.date) - new Date(a.date));
  const shown = items.slice(0, ui.limit);
  return `<p class="muted">全部月份 · ${items.length} 笔 · 净支出 ${money(netTotal(items), ui.mask)}</p>
    ${shown.map(t => txRow(t, ui.mask, true)).join('')}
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
  return sorted.map(g => `<button class="rank" data-action="filter" data-group="${group}" data-value="${esc(g.key)}" data-label="${esc(g.label)}">
    <span class="between"><span>${esc(g.label)} <small>${g.count} 笔</small></span>
      <b>${money(yuan(g.total), ui.mask)}</b></span>
    <span class="meter"><i style="width:${Math.max(0, g.total) / max * 100}%"></i></span>
  </button>`).join('') || '<p class="muted">这个月还没有相关记录。</p>';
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

export function renderInsightsView(state, ui) {
  const s = computeMonthSummary(state, ui.year, ui.month);
  const prev = new Date(ui.year, ui.month - 1, 1);
  const prior = computeMonthSummary(state, prev.getFullYear(), prev.getMonth());
  const highlights = frequent(s.txs, ui);
  const days = monthOf(ui) === nowYM() ? new Date().getDate() : s.daysInMonth;
  const through = monthOf(ui) === nowYM() ? days : prior.daysInMonth;
  const then = prior.txs.filter(t => new Date(t.date).getDate() <= through);
  const diff = s.expense - netTotal(then);
  return `<div class="stats-grid"><div class="stack">
    <section class="card insight-summary">
      <div class="between">
        <button class="row month-name" data-action="calendar">${monthLabel(monthOf(ui))} ${icon('down', 16)}</button>
        <button data-action="export-monthly-poster" class="link">保存手账图</button>
      </div>
      <p class="muted">净支出 · 退款按退款日冲减</p>
      <strong class="stat-total">${money(s.expense, ui.mask)}</strong>
      ${then.length ? `<p class="muted">比上月${monthOf(ui) === nowYM() ? '同期' : ''}${diff > 0 ? '多' : '少'} ${money(Math.abs(diff), ui.mask)}</p>` : ''}
      <div class="between daily"><span>日均 ${money(s.expense / days, ui.mask)}</span><span>收入 ${money(s.income, ui.mask)}</span></div>
      ${s.budget ? `<div class="meter"><i style="width:${Math.max(0, Math.min(100, s.spentPct))}%"></i></div>${notices(s, { ...ui, date: dayKey() })}` : '<button class="link" data-action="open-budget">设置月预算</button>'}
    </section>
    <section class="card">
      <div class="between"><h2>消费分布</h2><button class="link" data-action="credit">分期与卡片 ${icon('right', 15)}</button></div>
      <div class="seg breakdown">${Object.entries(breakdowns).map(([key, label]) => `<button data-action="breakdown"
        data-group="${key}" aria-pressed="${key === ui.breakdown}">${label}</button>`).join('')}</div>
      ${rankedRows(s.txs, ui)}
      ${['shop', 'platform'].includes(ui.breakdown) ? '<small>仅统计识别到的商家或下单平台。</small>' : ''}
      ${ui.breakdown === 'funding' ? '<small>优先按实际扣款账户统计，未指定时按支付方式归类。</small>' : ''}
    </section>
  </div><div class="stack">
    ${highlights ? `<section class="card"><h2>日常消费</h2>${highlights}</section>` : ''}
    <section class="card"><h2>消费日历</h2>${renderCalendar(state, monthOf(ui), ui.date)}</section>
  </div></div>`;
}

export function renderCreditView(state, ui) {
  const active = state.installments.filter(p => !p.settled);
  const timeline = computeInstallmentWaterfall(active);
  const max = Math.max(1, ...timeline.map(m => m.total));
  const grace = state.cards.map(c => computeCardGraceInfo(c)).sort((a, b) => b.graceDays - a.graceDays);
  return `<div class="stack credit">
    <div class="between"><button class="link" data-nav-tab="insights">${icon('left', 18)}统计</button>
      <button class="link" data-action="open-installment-keypad">${icon('plus', 17)}记分期</button></div>
    <section class="card">
      <h2>分期计划</h2>
      ${active.length ? `<p class="muted">未来半年待记 · 已记入的期数不再计入</p>
        <div class="timeline">${timeline.map(m => `<div><small>${money(m.total, ui.mask)}</small>
        <i style="height:${Math.round(m.total / max * 60) + 2}px"></i>${m.label}</div>`).join('')}</div>` :
        '<p class="muted">暂无进行中的分期。</p>'}
      ${state.installments.map(p => {
        const amount = periodAmount(p, p.paidPeriods + 1);
        return `<article class="plan"><div class="between"><h3>${esc(p.title)}</h3>
          <button class="link" data-action="edit-installment" data-inst-id="${p.id}">更多 ···</button></div>
          <p>已记至 ${p.paidPeriods}/${p.periods} 期 · ${p.settled ? (p.closed ? '已关闭' : '已结清') :
            `${payoffMonth(p).replace('-', ' 年 ')} 月还清`}</p>
          ${p.settled ? '' : `<div class="meter"><i style="width:${p.paidPeriods / p.periods * 100}%"></i></div>
            <p class="muted">剩余 ${money(remainingAmount(p), ui.mask)} · 下期 ${money(amount, ui.mask)}</p>
            <button class="primary" data-action="advance-installment" data-inst-id="${p.id}">记入第 ${p.paidPeriods + 1} 期</button>`}
        </article>`;
      }).join('')}
    </section>
    <section class="card">
      <div class="between"><h2>信用卡</h2><button class="link" data-action="open-add-card">添加卡片</button></div>
      ${grace.map(({ card, graceDays, dueLabel }) => `<div class="between card-info">
        <span>${esc(card.name)} · ${esc(card.last4)}<small>账单日 ${card.billingDay} 日 · 预计 ${dueLabel} 还款 · 免息 ${graceDays} 天</small></span>
        <button class="link danger" data-action="delete-card" data-card-id="${card.id}">移除</button>
      </div>`).join('') || '<p class="muted">只需名称、尾号和账单日期，无需完整卡号。</p>'}
    </section>
  </div>`;
}
