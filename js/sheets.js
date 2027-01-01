import { APP_VERSION, EDITIONS, CATEGORIES, PAYMENTS, PLATFORMS, TYPES } from './constants.js?v=4.3.1';
import {
  cents, yuan, dayKey, onDay, makePlan, periodAmount, installmentProgress, netTotal,
  installmentDate, dueInstallments, dueTotal
} from './finance.js?v=4.3.1';
import { safeEvalArithmetic, itemParts, platformOf } from './parser.js?v=4.3.1';
import { backupInfo } from './backup.js?v=4.3.1';
import { computeMonthSummary, refundable, newSchedule } from './store.js?v=4.3.1';
import {
  esc, money, dayLabel, monthOf, monthLabel, searchResults, renderCalendar, timeOf,
  afterPeriod, installmentItem, planProgress, nextPayment
} from './views.js?v=4.3.1';
import { icon } from './icons.js?v=4.3.1';

const closeButton = `<button class="icon-btn close" data-action="close-modal" aria-label="关闭">${icon('close', 21)}</button>`;
const options = (list, current) => Object.entries(list).map(([k, v]) =>
  `<option value="${esc(k)}" ${k === current ? 'selected' : ''}>${esc(v)}</option>`).join('');
const field = (label, content) => `<label class="field"><span>${label}</span>${content}</label>`;
const button = (action, label, style = '') => `<button type="button" class="btn ${style}" data-action="${action}">${label}</button>`;
const submit = text => `<button class="primary block" type="submit">${text}</button>`;

export function draftNumbers(d) {
  const base = safeEvalArithmetic(d.expr);
  if (!base) return { amount: 0, base, plan: null };
  if (!d.isInst) return { amount: base, base, plan: null };
  try {
    const plan = makePlan(base, Number(d.periods), Number(d.currentPeriod), Number(d.feeRate), d.monthly);
    plan.autoDay = Number(d.autoDay || 0);
    return { amount: periodAmount(plan, plan.currentPeriod), base, plan };
  } catch { return { amount: 0, base, plan: null }; }
}

export function displayAmount(d) {
  const { amount, base, plan } = draftNumbers(d);
  let label = d.isInst ? (d.monthly ? '每期月供' : '商品总价') : d.installmentId ? '本期金额' : '金额';
  if (d.isInst) {
    const total = Number(d.periods), current = Number(d.currentPeriod);
    if (!Number.isInteger(total) || total < 2 || total > 36) label += ' · 总期数需为 2 至 36 期';
    else if (!Number.isInteger(current) || current < 1 || current > total) label += ` · 本次请选择第 1 至 ${total} 期`;
    else label += ` · 第 ${current}/${total} 期 · ${afterPeriod(current, total)}`;
    if (plan && d.monthly) label += ' · 合计 ' + money(plan.totalAmount);
    if (plan?.feeRate) label += '（不含手续费）';
  }
  const calc = /[+-]/.test(d.expr);
  const shown = !calc && base && d.expr.includes('.') ? base.toFixed(2) : d.expr || '0';
  const text = (d.editId ? '保存' : '记下') + (amount ? ' ' + money(amount) : '');
  return {
    label, text, amount,
    html: `<span>¥</span><b class="${shown.length > 10 ? 'tiny' : shown.length > 7 ? 'compact' : ''}">${esc(shown)}</b>
      ${calc && base ? `<small>= ${money(base)}</small>` : ''}`
  };
}

// The database replaces the array on each committed change. Build a local
// suggestion list once per snapshot, without re-sorting on every IME event.
const recent = new WeakMap();
function recentItems(rows) {
  if (recent.has(rows)) return recent.get(rows);
  const names = new Map();
  for (const t of rows) {
    if (t.type !== 'expense' || t.installmentId || t.merchant === '日常消费' || t.merchant.length > 26) continue;
    const { shop, item, platform } = itemParts(t);
    const prefix = t.platform === 'meituan' && t.delivery ? '美团外卖' : platform;
    const title = prefix && platformOf(t.merchant) !== t.platform ? prefix + ' ' + t.merchant : t.merchant;
    const key = JSON.stringify([prefix, shop, item]);
    const time = Date.parse(t.date);
    const prior = names.get(key);
    names.set(key, {
      title: prior?.time > time ? prior.title : title, item,
      count: (prior?.count || 0) + 1, time: Math.max(time, prior?.time ?? time)
    });
  }
  const sorted = [...names.values()].sort((a, b) => b.time - a.time);
  // One-off purchases can be searched, but do not displace repeat purchases.
  const common = sorted.filter(t => t.count > 1).sort((a, b) => b.count - a.count).slice(0, 3);
  const index = { sorted, common };
  recent.set(rows, index);
  return index;
}

export function suggestions(state, d) {
  if (d.type !== 'expense' || d.editId || d.isInst || d.panel) return '';
  const query = d.merchant.trim().toLowerCase();
  const { common, sorted } = recentItems(state.transactions);
  const matches = [];
  for (const t of query ? sorted : common) {
    if (t.title.toLowerCase().includes(query) && t.title !== d.merchant) matches.push(t);
    if (matches.length >= 4) break;
  }
  if (!matches.length) return '';
  return (query ? '' : '<span>常记</span>') + matches.map(({ item, title }) => {
    const short = !query && matches.filter(t => t.item === item).length === 1;
    return `<button data-action="suggest" aria-label="${esc(title)}" data-name="${esc(title)}">${esc(short ? item : title)}</button>`;
  }).join('');
}

function choices(list, key, value) {
  return `<div class="choices">${Object.entries(list).map(([k, v]) =>
    `<button class="chip" aria-pressed="${k === value}" data-action="choose" data-field="${key}" data-value="${esc(k)}">${esc(v)}</button>`).join('')}</div>`;
}

export function scheduleHint(plan, hide = false) {
  if (plan.settled) return '已到最后一期，无需自动记账。';
  if (!plan.autoDay) return plan.id ? nextPayment({ ...plan, ...installmentProgress(plan) }, hide) : '';
  const due = plan.startYm ? dueInstallments(plan) : [];
  const day = plan.startYm && installmentDate(plan);
  const summary = due.length
    ? `保存时需确认补记 ${due.length} 期 · ${money(dueTotal(due), hide)}`
    : day ? `下次 ${dayLabel(day)} · 第 ${plan.paidPeriods + 1} 期 · ${money(periodAmount(plan, plan.paidPeriods + 1), hide)}` : '';
  return `${summary ? `<b>${summary}</b>` : ''}${plan.autoDay > 28 ? '当月没有这一天就记在月末。' : ''}错过的分期会在打开账本时按原日期补记。只记账，不扣款。`;
}

export function draftScheduleHint(d) {
  const { plan } = draftNumbers(d);
  return scheduleHint(plan && d.date ? newSchedule(plan, onDay(d.date)) : { autoDay: d.autoDay });
}

function scheduleField(value, hint, draft = false) {
  const days = Array.from({ length: 32 }, (_, n) => n ? `每月 ${n} 日` : '关闭');
  return `<div class="schedule-field">
    <label class="between">
      <span class="row">${icon('calendar', 17)}还款日自动记账</span>
      <select name="autoDay" ${draft ? 'data-draft="autoDay"' : ''} aria-label="还款日自动记账，选择每月还款日" aria-describedby="schedule-hint">
        ${options(days, String(value || 0))}
      </select>
    </label>
    <small id="schedule-hint" aria-live="polite">${hint}</small>
  </div>`;
}

function planFields(d) {
  return `<div class="columns">
      ${field('总期数', `<input type="number" inputmode="numeric" min="2" max="36" data-draft="periods" value="${esc(d.periods)}">`)}
      ${field('本次第几期', `<input type="number" inputmode="numeric" min="1" max="36" data-draft="currentPeriod" value="${esc(d.currentPeriod)}">`)}
      ${d.monthly ? '' : field('每期费率 %', `<input type="number" step="0.01" min="0" max="100" inputmode="decimal" data-draft="feeRate" value="${esc(d.feeRate)}">`)}
    </div>
    ${scheduleField(d.autoDay, draftScheduleHint(d), true)}`;
}

function extras(d, state) {
  if (d.panel === 'date') {
    return `<div class="row date-choices">
      ${button('draft-today', '今天')}${button('draft-yesterday', '昨天')}
      <input type="date" aria-label="选择日期" data-draft="date" value="${d.date}">
    </div>`;
  }
  if (d.panel === 'category') {
    const all = Object.fromEntries(Object.entries(CATEGORIES).filter(([k]) => !['income', 'transfer'].includes(k)));
    return choices(all, 'category', d.category);
  }
  if (d.panel === 'payment') {
    const rails = ['wechat', 'alipay'].includes(d.payment);
    const cards = Object.fromEntries(state.cards.map(c => [c.id, c.name + ' · ' + c.last4]));
    return `<div class="stack">
      ${choices(PAYMENTS, 'payment', d.payment)}
      ${rails ? field('实际扣款', `<select data-draft="funding">${options({ '': '未单独指定', credit: '信用卡', debit: '储蓄卡', huabei: '花呗' }, d.funding)}</select>`) : ''}
      ${(d.payment === 'credit' || d.funding === 'credit') && state.cards.length
        ? field('卡片', `<select data-draft="cardId">${options({ '': '不指定卡片', ...cards }, d.cardId)}</select>`) : ''}
    </div>`;
  }
  if (d.panel !== 'more') return '';
  return `<div class="stack">
    ${d.type === 'expense' && !d.installmentId ?
      `<div class="between plan-mode">
        <label class="check"><input type="checkbox" data-draft="isInst" ${d.isInst ? 'checked' : ''}>分期记账</label>
        ${d.isInst ? choices({ total: '按总价', monthly: '按月供' }, 'mode', d.monthly ? 'monthly' : 'total') : ''}
      </div>` : ''}
    ${d.isInst ? planFields(d) : ''}
    ${!d.refundOf && !d.installmentId && !d.isInst ? choices(TYPES, 'type', d.type) : ''}
    ${d.type === 'expense' || d.type === 'refund' ? `<div class="columns">
      ${field('下单平台', `<select data-draft="platform">${options({ '': '未指定', ...PLATFORMS }, d.platform)}</select>`)}
      ${field('已优惠（不再扣减）', `<input type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00" data-draft="couponSaved" value="${esc(d.couponSaved)}">`)}
    </div>
    <label class="check"><input type="checkbox" data-draft="delivery" ${d.delivery ? 'checked' : ''}>外卖或闪购配送</label>` : ''}
    ${field('备注（仅本地）', `<input data-draft="note" maxlength="300" value="${esc(d.note)}">`)}
  </div>`;
}

export function renderKeypadSheet(state, d) {
  const v = displayAmount(d);
  const paneButton = (panel, label, id = '') => `<button class="chip" ${id ? `id="${id}"` : ''}
    data-action="panel" data-panel="${panel}" aria-expanded="${d.panel === panel}">
    ${icon(({ category: 'grid', payment: 'card', more: 'dots' })[panel], 16)}<span>${label}</span></button>`;
  const keys = ['7','8','9','BACK','4','5','6','-','1','2','3','+','.','0'];
  const locked = d.refundOf || d.installmentId;
  const type = locked || !['income', 'expense'].includes(d.type) ? `<b>${TYPES[d.type]}${d.editId ? ' · 修改' : ''}</b>` :
    `<div class="seg">${['expense','income'].map(k =>
      `<button aria-pressed="${d.type === k}" data-action="choose" data-field="type" data-value="${k}">${TYPES[k]}</button>`).join('')}</div>`;
  return `<h2 id="sheet-title" class="sr-only">${d.editId ? '修改记录' : '记一笔'}</h2>
    <div class="between pad-head">
      ${type}
      <button class="row date-btn" data-action="panel" data-panel="date">${icon('calendar', 18)}
        ${d.date ? dayLabel(d.date) : '选择日期'} ${icon('down', 13)}</button>${closeButton}
    </div>
    <div class="entry-fields">
      <div class="between amount-caption">
        <span id="amount-label" aria-live="polite">${v.label}</span>
        <button class="link" id="clear-amount" data-action="clear-amount" ${d.expr ? '' : 'hidden'}>清空</button>
      </div>
      <div id="pad-amount" aria-live="polite">${v.html}</div>
      <div class="between name-line">${icon('pencil', 18)}
        <input type="text" id="draft-merchant-input" aria-label="品名或店名" autocomplete="off"
          maxlength="120" enterkeyhint="done" placeholder="买了什么？" value="${esc(d.merchant)}">
        <button data-action="toggle-keyboard" aria-label="切换文字键盘" class="icon-btn">${icon('keyboard',22)}</button>
      </div>
      <div id="suggestions" class="row">${suggestions(state, d)}</div>
    </div>
    <div class="row pad-chips">
      ${['expense','refund'].includes(d.type) ? paneButton('category', d.category === 'other' && !d.categoryFixed && !d.merchant ? '分类' : CATEGORIES[d.category], 'cat-select-btn') : ''}
      ${paneButton('payment', d.payment === 'unknown' ? '支付方式' : PAYMENTS[d.payment])}
      ${paneButton('more', d.isInst ? '分期' : '更多')}
    </div>
    <div class="extra-scroll ${d.isInst && d.panel === 'more' ? 'plan-fields' : ''}" data-options="${d.panel}" ${d.panel ? '' : 'hidden'}>${extras(d, state)}</div>
    <div class="key-grid">
      ${keys.map(key => `<button data-key="${key}" ${key === 'BACK' ? 'aria-label="退格"' : ''}>
        ${key === 'BACK' ? icon('back', 22) : key === '-' ? '−' : key}</button>`).join('')}
      <button class="return-keys" data-action="panel" data-panel="${d.panel}">${icon('keyboard')} 返回键盘</button>
      <button class="primary" data-action="submit-draft" ${v.amount ? '' : 'disabled'}>${v.text}</button>
    </div>`;
}

function receipt(tx, state, hide) {
  const date = new Date(tx.date);
  const card = state.cards.find(c => c.id === tx.cardId);
  const plan = state.installments.find(p => p.id === tx.installmentId);
  const inst = plan && installmentItem(tx);
  const progress = plan && { ...plan, ...installmentProgress(plan) };
  const origin = state.transactions.find(t => t.id === tx.refundOf);
  const available = tx.type === 'expense' && refundable(state, tx.id);
  const rows = [
    ['记录日期', dayKey(date) + '\u3000' + (tx.source === 'installment-auto' ? '自动记账' : timeOf(date))],
    ['分类', CATEGORIES[tx.category]],
    ['平台', PLATFORMS[tx.platform]],
    ['支付方式', PAYMENTS[tx.payment]],
    [tx.source === 'installment-auto' ? '计划账户' : '实际扣款', PAYMENTS[tx.funding]],
    ['卡片', card && card.name + ' · ' + card.last4],
    ['优惠', tx.couponSaved > 0 && money(tx.couponSaved, hide)],
    ['关联原单', origin?.merchant],
    ['已退款', tx.type === 'expense' && available < tx.amount && money(tx.amount - available, hide)],
    ['备注', tx.note && tx.note !== '智能解析入账' && tx.note]
  ];
  return `${tx.review === 'installment' ? '<p class="danger">旧版分期期数重复或计划有变动。金额已保留，请核对后修改保存，或删除重复流水。</p>' : ''}<div class="ticket">
    <span class="muted">素笺\u3000·\u3000${plan ? '分期支出' : TYPES[tx.type]}</span>
    <h2>${esc(inst?.name ?? tx.merchant)}</h2><strong>${money(tx.amount, hide)}</strong>
    ${plan ? `<section class="receipt-plan">
      <div class="between">
        <b>${inst.payoff ? '本笔提前结清' : '本笔第 ' + tx.installmentMeta.current + ' 期'}</b>
        <button class="row" data-action="credit" data-inst-id="${plan.id}">查看分期 ${icon('right', 14)}</button>
      </div>
      ${planProgress(progress, hide)}
      ${plan.settled ? '' : nextPayment(progress, hide)}
    </section>` : ''}
    <dl>${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <span class="barcode"></span>
  </div>
  <div class="actions">
    ${button('edit-tx','修改','primary')}
    ${available > 0 ? button('refund-tx','退款') : ''}
    ${button('export-receipt-poster','保存小票')}
    ${button('tear-tx','删除','danger')}
  </div>`;
}

function settings(state, ui, hasBackup) {
  const shortcut = `${location.origin}${location.pathname}#quick=1&text=[编码后的金额和品名]`;
  const sum = computeMonthSummary(state, ui.year, ui.month);
  return `<div class="stack">
    <section class="settings">
      <h3>外观与偏好</h3>
      <div class="choices editions">${EDITIONS.map(e =>
        `<button class="chip" aria-pressed="${state.theme === e.id}" data-action="set-theme" data-theme="${e.id}"><i style="background:${e.swatch}"></i>${e.name}</button>`).join('')}</div>
      <button class="setting" data-action="toggle-sound">按键音<span>${state.soundEnabled ? '已开启' : '已静音'}</span></button>
      <button class="setting" data-action="open-budget">${ui.month + 1} 月预算<span>${sum.budget ? money(sum.budget) : '未设置'} ${icon('right',16)}</span></button>
      <button class="setting" data-action="credit">分期与信用卡 ${icon('right', 16)}</button>
    </section>
    <section class="settings">
      <h3>本地账本</h3>
      <p class="muted">保存在当前设备和浏览器。清理网站数据前，请先导出备份。备份包含完整流水，请妥善保管。</p>
      <label class="setting">导入支付宝或微信 CSV ${icon('right', 16)}
        <input type="file" id="csv-file-input" accept=".csv,text/csv" class="sr-only"></label>
      <div class="columns">
        ${button('export-json', '导出备份')}
        <label class="btn">恢复备份<input type="file" id="json-import-input" accept=".json,application/json" class="sr-only"></label>
      </div>
      ${hasBackup ? button('rollback', '找回上次恢复前的账本', 'block') : ''}
    </section>
    <details class="settings"><summary>iPhone 轻点背面记账</summary>
      <p>用快捷指令在设备上提取并确认金额和品名，再进行 URL 编码。替换方括号及其中内容，打开链接，在素笺里确认保存。</p>
      <code>${esc(shortcut)}</code>
      ${button('copy-text', '复制快捷指令链接')}
      <small>请替换旧版问号链接。只传必要文字，避免传整屏内容。链接片段仍可能出现在本机历史记录中。</small>
    </details>
    <button class="setting" data-action="force-refresh">素笺 ${APP_VERSION}<span>检查更新 ${icon('right', 16)}</span></button>
    <small id="home-size" hidden></small>
    ${button('clear-all', '清空本机数据', 'danger')}
  </div>`;
}

function csvPreview({ fresh, possible, review, skipped, duplicates, chosen }) {
  const add = fresh.concat(possible.filter((_, i) => chosen.has(i)).map(x => x.item));
  const describe = t => `${dayKey(new Date(t.date))} ${timeOf(new Date(t.date))} · ${esc(t.merchant)} · ${TYPES[t.type]} ${money(t.amount)}`;
  return `<p>新增 ${fresh.length} 笔 · 重复 ${duplicates} 笔 · 已跳过 ${skipped} 笔</p>
    ${possible.length ? `<h3>可能重复 · ${possible.length} 笔</h3>
      <p class="muted">同一天、同金额。只勾选要另外记入的账单。</p>
      ${possible.map(({ item, previous }, i) => `<label class="check verify">
        <input type="checkbox" data-import-index="${i}" ${chosen.has(i) ? 'checked' : ''}>
        <span>${describe(item)}<small>与这笔相似\u3000${describe(previous)}</small></span>
      </label>`).join('')}` : ''}
    ${review.length ? `<details><summary>待核对 ${review.length} 笔，本次不导入</summary>
      ${review.map(x => `<p>第 ${x.line} 行 · ${esc(x.name)} · ${esc(x.reason)}</p>`).join('')}</details>` : ''}
    ${fresh.length ? `<details><summary>查看新增明细</summary>${fresh.map(t => `<p>${describe(t)}</p>`).join('')}</details>` : ''}
    <div class="sticky-action">
      <button class="primary block" data-action="import-csv" ${add.length ? '' : 'disabled'}>
        导入 ${add.length} 笔 · 净支出 ${money(netTotal(add))}</button>
    </div>`;
}

function info(state, title) {
  const { count, first, last } = backupInfo(state);
  const scheduled = state.installments.filter(p => installmentDate(p));
  const due = scheduled.flatMap(p => dueInstallments(p));
  return `<section class="settings"><h3>${title} · ${count} 笔</h3>
    <p>净支出 ${money(netTotal(state.transactions))} · ${state.installments.length} 份分期 · ${state.cards.length} 张卡</p>
    ${scheduled.length ? `<small>${scheduled.length} 笔分期已开启自动记账${due.length
      ? `，将按原日期补记 ${due.length} 期，共 ${money(dueTotal(due))}` : ''}</small>` : ''}
    ${count ? `<small>${first} 至 ${last}</small>` : ''}</section>`;
}

export function renderSheet(state, ui, draft, hasBackup) {
  const sheet = (name, body) => `<div class="between sheet-head"><h2 id="sheet-title">${name}</h2>${closeButton}</div>
    <div class="sheet-scroll">${body}</div>`;
  const current = state.installments.find(p => p.id === ui.planId);
  const plan = current && { ...current, ...installmentProgress(current) };
  switch (ui.modal) {
    case 'keypad': return renderKeypadSheet(state, draft);
    case 'settings': return sheet('设置', settings(state, ui, hasBackup));
    case 'inspector': {
      const t = state.transactions.find(tx => tx.id === ui.txId);
      return sheet('账单小票', t ? receipt(t, state, ui.mask) : '该笔记录已移除');
    }
    case 'search': return sheet('搜索账单', `
      <input type="search" id="query" class="block" placeholder="搜品名、商家、金额或支付方式" aria-label="搜索条件" value="${esc(ui.query)}">
      <div id="results">${searchResults(state, ui)}</div>`);
    case 'calendar': return sheet('选择日期', `
      ${renderCalendar(state, ui.cursor, ui.date, ui.mask)}
      <p class="muted">点日期查看当日流水。补记时会沿用所选日期。</p>`);
    case 'budget': {
      const s = computeMonthSummary(state, ui.year, ui.month);
      return sheet(monthLabel(monthOf(ui)) + '预算', `<form id="budget-form" class="stack">
        ${field('月预算金额，填 0 关闭本月预算', `<input name="amount" type="number" inputmode="decimal" step="0.01" min="0" required value="${s.budget || ''}">`)}
        ${submit('保存预算')}</form>`);
    }
    case 'csv': return sheet('核对账单', csvPreview(ui.csv));
    case 'restore': return sheet('确认恢复', `<div class="stack">
      ${info(state, '当前账本')}${info(ui.restore.data, '所选备份')}
      <p>恢复将替换当前账本，并保留一份替换前的副本。再次恢复会更新这份副本。</p>
      ${button('import-json', '确认替换账本', 'primary')}
    </div>`);
    case 'card': return sheet('添加信用卡', `<form id="add-card-form" class="stack">
      ${field('卡片名称', '<input name="name" required maxlength="30" placeholder="招行信用卡">')}
      ${field('尾号', '<input name="last4" pattern="[0-9]{4}" inputmode="numeric" maxlength="4" required placeholder="四位数字">')}
      <div class="columns">
        ${field('账单日', '<input name="billingDay" inputmode="numeric" type="number" min="1" max="28" value="10" required>')}
        ${field('还款日', '<input name="dueDay" inputmode="numeric" type="number" min="1" max="28" value="28" required>')}
      </div>${submit('添加卡片')}</form>`);
    case 'advance': return sheet('确认记入分期', `<form class="stack" id="advance-form">
      <section class="plan-preview stack">
        <h3>${esc(plan.title)}</h3>
        <div class="between"><span>第 ${plan.paidPeriods + 1} 期 · ${monthLabel(plan.nextYm)}</span><b>${money(plan.nextAmount, ui.mask)}</b></div>
        <b>${afterPeriod(plan.paidPeriods + 1, plan.periods)}${plan.remainingPeriods > 1
          ? ' · ' + money(yuan(cents(plan.balance) - cents(plan.nextAmount)), ui.mask) : ''}</b>
      </section>
      ${plan.autoDay ? '<small>提前记入后，还款日不会重复记这一期。</small>' : ''}
      ${field('入账日期', `<input name="date" type="date" required value="${dayKey()}">`)}
      ${submit('确认记入')}</form>`);
    case 'plan': return sheet('管理分期', `<div class="stack">
      <section class="plan-preview">${planProgress(plan, ui.mask)}</section>
      <form class="stack" id="plan-form">
        ${plan.settled ? '' : scheduleField(plan.autoDay, scheduleHint(plan, ui.mask))}
        ${field('计划名称', `<input name="title" maxlength="100" required value="${esc(plan.title)}">`)}
        ${plan.settled ? '' : `<div class="columns">
          ${field('每期金额', `<input type="number" name="monthlyAmount" value="${plan.monthlyAmount}" step="0.01" min="0.01" required>`)}
          ${field('总期数', `<input type="number" name="periods" min="${Math.max(2, plan.paidPeriods)}" max="36" value="${plan.periods}" required>`)}
        </div>
        <small>修改金额或期数会改为等额月供，保留历史流水金额。</small>`}
        ${submit('保存修改')}
      </form>
      ${plan.settled ? '' : `${button('payoff', '今天提前还款并记入 ' + money(plan.balance, ui.mask))}
        ${button('settle-installment', '只关闭计划，不记支出')}`}
      ${button('delete-installment', '移除计划，保留流水', 'danger')}
    </div>`);
  }
}
