import { APP_VERSION, EDITIONS, CATEGORIES, PLATFORMS, PAYMENTS } from './constants.js?v=4.3.1';
import { sound } from './sound.js?v=4.3.1';
import {
  dayKey, onDay, shiftMonth, stripPeriod, validMoney, netTotal,
  installmentProgress, installmentDate, dueInstallments, dueTotal
} from './finance.js?v=4.3.1';
import { store, computeMonthSummary, previewImport, refundable, newSchedule, revisedSchedule } from './store.js?v=4.3.1';
import { database, legacyFile } from './database.js?v=4.3.1';
import { parseBackup } from './backup.js?v=4.3.1';
import { parseSmartInput, purchaseCategory, isDelivery, parseBillCSV, platformOf } from './parser.js?v=4.3.1';
import { exportReceiptPoster, exportMonthlyPoster } from './poster.js?v=4.3.1';
import {
  esc, money, monthOf, header, dock, preview, searchResults, renderLedgerView,
  renderInsightsView, renderCreditView, planStatus
} from './views.js?v=4.3.1';
import { renderSheet, suggestions, draftNumbers, displayAmount, scheduleHint, draftScheduleHint } from './sheets.js?v=4.3.1';

const $ = id => document.getElementById(id);
const iosHome = document.documentElement.classList.contains('ios-home');
const scroller = iosHome ? document.querySelector('.app-shell') : window;
const sheet = $('sheet');
const panel = $('sheet-panel');
const notice = $('island-toast');
const today = dayKey();
const ui = {
  tab: 'ledger', date: today, year: new Date().getFullYear(), month: new Date().getMonth(),
  dayOnly: false, filter: null, mask: false, breakdown: 'category',
  modal: '', query: '', limit: 60, captureText: '', capturePreview: null
};
let lastDay = today;
let draft, toastTimer, opener, modalRevision, busy = false, ready = false;
let keyboardHeight = 0;
let savedSearch = false;
let syncing, syncQueued = false;
let audioPending = false;

function soundEffect(method, arg) {
  if (!sound.enabled || document.hidden || audioPending) return;
  const play = () => {
    try { sound[method](arg); } catch { /* Audio support is optional. */ }
  };
  if (sound.ctx) return play();
  // Starting Web Audio for the first time can block the main thread. Let
  // the first digit or the committed totals paint before opening the device.
  audioPending = true;
  requestAnimationFrame(() => setTimeout(() => {
    audioPending = false;
    if (!document.hidden && sound.enabled) play();
  }, 0));
}

function toast(text, undo = false, backup = false) {
  clearTimeout(toastTimer);
  $('island-toast-text').textContent = text;
  notice.querySelector('[data-action="undo"]').hidden = !undo;
  notice.querySelector('[data-action="export-json"]').hidden = !backup;
  (sheet.open ? sheet : document.body).append(notice);
  notice.hidden = false;
  toastTimer = setTimeout(() => { notice.hidden = true; }, undo || backup ? 6000 : 3600);
}

function message(error) {
  if (error.name === 'QuotaExceededError') return '空间不足，未保存。请先导出备份或释放空间后重试。';
  if (error.name === 'AbortError') return '操作已中断，请重试';
  if (error instanceof DOMException) return '无法读写本地账本，请检查浏览器存储权限后重试';
  return error.message || '操作未完成，请重试';
}

function updateTheme() {
  const { theme, soundEnabled } = store.state;
  const ed = EDITIONS.find(e => e.id === theme);
  document.documentElement.dataset.theme = ed.id;
  $('theme-color-meta').content = ed.themeColor;
  const status = document.querySelector('[name="apple-mobile-web-app-status-bar-style"]');
  const style = theme === 'alabaster' ? 'default' : 'black-translucent';
  if (status.content !== style) status.content = style;
  sound.setEnabled(soundEnabled);
}

function navigate(date, single = false) {
  ui.date = date;
  const d = new Date(date + 'T12:00:00');
  ui.year = d.getFullYear();
  ui.month = d.getMonth();
  ui.dayOnly = single;
  ui.filter = null;
}

function toMonth(ym) {
  const [year, month] = ym.split('-').map(Number);
  const date = Math.min(new Date(year, month, 0).getDate(), new Date().getDate());
  navigate(ym === dayKey().slice(0, 7) ? dayKey() : dayKey(new Date(year, month - 1, date)));
}

function render(keepPosition = false) {
  const active = document.activeElement;
  const editing = active?.id === 'smart-capture-input';
  const caret = editing && active.selectionStart;
  updateTheme();
  $('top-bar').innerHTML = header(ui);
  $('dock').hidden = false;
  $('dock').innerHTML = dock(ui);
  const view = { ledger: renderLedgerView, insights: renderInsightsView, credit: renderCreditView }[ui.tab];
  $('stage-body').innerHTML = view(store.state, ui);
  if (editing && keepPosition && $('smart-capture-input')) {
    const input = $('smart-capture-input');
    input.focus({ preventScroll: true });
    input.setSelectionRange(caret, caret);
  }
  if (!keepPosition) scroller.scrollTo(0, 0);
}

function drawSheet(keep = false) {
  const old = panel.querySelector('.sheet-scroll');
  const scroll = keep ? old?.scrollTop || 0 : 0;
  sheet.dataset.mode = ui.modal;
  panel.innerHTML = renderSheet(store.state, ui, draft, database.hasBackup);
  if (ui.modal === 'settings') fitHomeWindow();
  if (!sheet.open) {
    sheet.showModal();
    document.documentElement.classList.add('modal-open');
  }
  if (!keep) panel.focus({ preventScroll: true });
  const current = panel.querySelector('.sheet-scroll');
  if (current) current.scrollTop = scroll;
  if (ui.modal === 'search') $('query').focus();
  adjustViewport();
}

function openSheet(name) {
  if (!sheet.open) opener = document.activeElement;
  notice.hidden = true;
  ui.modal = name;
  modalRevision = database.revision;
  drawSheet();
}

function closeSheet(reset = true) {
  if (sheet.open) sheet.close();
  document.documentElement.classList.remove('modal-open');
  panel.replaceChildren();
  ui.modal = '';
  ui.restore = null;
  ui.csv = null;
  if (reset) savedSearch = false;
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
  adjustViewport();
  if (hasDue(dayKey())) sync();
}

function dismiss() {
  if (ui.modal === 'inspector' && savedSearch) {
    savedSearch = false;
    openSheet('search');
  } else closeSheet();
}

function fitHomeWindow() {
  if (!iosHome) return;
  const root = document.documentElement;
  const { innerWidth: width, innerHeight: height, screen } = window;
  if (!width || !height) return;
  const top = parseFloat(getComputedStyle(document.body).paddingTop);
  // Only compensate for the exact portrait status-bar shortfall. A keyboard
  // shrinks visualViewport, and an iPad in split view has a narrower window.
  const short = width < height && width <= 600 && Math.abs(screen.width - width) <= 1 &&
    top > 0 && Math.abs(screen.height - height - top) <= 1;
  root.classList.toggle('home-short', short);
  const visible = height + 'px';
  if (root.style.getPropertyValue('--home-visible') !== visible) root.style.setProperty('--home-visible', visible);
  const note = $('home-size');
  if (note) {
    note.hidden = !short;
    if (short) note.textContent = `当前可用高度 ${height} / ${screen.height} 点。若底部留白，可试试横屏后再转回竖屏。`;
  }
}

// A Home Screen launch can change innerHeight without firing resize. Recheck
// during the first two seconds only, including after a background restore.
let homeTimer;
function settleHomeWindow() {
  if (!iosHome) return;
  clearTimeout(homeTimer);
  let pass = 0;
  function check() {
    if (document.hidden) return;
    fitHomeWindow();
    if (sheet.open) adjustViewport();
    if (++pass <= 4) homeTimer = setTimeout(check, pass * 200);
  }
  check();
}

function adjustViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  keyboardHeight = window.innerHeight - vv.height;
  sheet.style.setProperty('--available', vv.height + 'px');
  sheet.style.setProperty('--keyboard-lift', Math.max(0, keyboardHeight - vv.offsetTop) + 'px');
  sheet.classList.toggle('typing', keyboardHeight > 120);
}

function emptyDraft() {
  return {
    type: 'expense', expr: '', merchant: '', category: 'other', payment: 'unknown', cardId: '',
    funding: '', platform: '', date: ui.date, source: 'manual', note: '', couponSaved: '',
    panel: '', isInst: false, periods: 12, currentPeriod: 1, monthly: false, feeRate: 0, autoDay: 0,
    categoryFixed: false, platformFixed: false, delivery: false, deliveryFixed: false
  };
}

function startEntry(overrides = {}) {
  draft = { ...emptyDraft(), ...overrides };
  openSheet('keypad');
}

function fromCapture(chosen) {
  const p = ui.capturePreview;
  const plan = p?.installmentPlan;
  let title = p?.merchant || ui.captureText;
  if (p?.candidates) {
    // Discard ambiguous numeric tokens from a proposed title, never commit here.
    title = title.replace(/[¥￥]?\d+(?:\.\d+)?元?/g, ' ').replace(/\s+/g, ' ').trim();
  }
  startEntry({
    ...p, merchant: title, expr: String(chosen ?? plan?.totalAmount ?? p?.amount ?? ''),
    platformFixed: !!p?.platform, deliveryFixed: !!p?.delivery, replaceAmount: true,
    isInst: !!plan, periods: plan?.periods ?? 12, currentPeriod: plan?.currentPeriod ?? 1,
    feeRate: plan?.feeRate || 0, fromCapture: true, source: 'quick'
  });
}

function editEntry(t) {
  startEntry({
    editId: t.id, replaceAmount: true, expr: String(t.amount), date: dayKey(new Date(t.date)), time: t.date,
    type: t.type, category: t.category, platform: t.platform, payment: t.payment, funding: t.funding,
    cardId: t.cardId || '', note: t.note || '', delivery: t.delivery, source: t.source,
    installmentId: t.installmentId, refundOf: t.refundOf,
    merchant: t.installmentId ? stripPeriod(t.merchant) : t.merchant, couponSaved: t.couponSaved || '',
    categoryFixed: true, platformFixed: true, deliveryFixed: true
  });
}

function refundEntry(tx) {
  startEntry({
    type: 'refund', merchant: tx.merchant, date: dayKey(), refundOf: tx.id,
    expr: String(refundable(store.state, tx.id)), category: tx.category, categoryFixed: true,
    platform: tx.platform, platformFixed: true, payment: tx.payment, funding: tx.funding,
    cardId: tx.cardId, delivery: tx.delivery, deliveryFixed: true, replaceAmount: true
  });
}

function updateAmount() {
  const v = displayAmount(draft);
  $('amount-label').textContent = v.label;
  if ($('schedule-hint')) $('schedule-hint').innerHTML = draftScheduleHint(draft);
  $('pad-amount').innerHTML = v.html;
  $('clear-amount').hidden = !draft.expr;
  const button = panel.querySelector('[data-action="submit-draft"]');
  button.textContent = v.text;
  button.disabled = !v.amount;
}

function keypress(key) {
  if (ui.modal !== 'keypad') return;
  let expr = draft.expr;
  if (draft.replaceAmount && /^[0-9.]$/.test(key)) expr = '';
  draft.replaceAmount = false;
  if (key === 'BACK') expr = expr.slice(0, -1);
  else if (key === 'CLEAR') expr = '';
  else if (key === '+' || key === '-') {
    if (!expr || expr.endsWith('.')) return;
    expr = expr.replace(/[+-]$/, '') + key;
  } else {
    const segment = expr.split(/[+-]/).pop();
    if (key === '.') {
      if (segment.includes('.')) return;
      expr += segment ? '.' : '0.';
    } else {
      if (/\.\d{2}$/.test(segment) || (!segment.includes('.') && segment.length >= 10)) return;
      expr = (segment === '0' ? expr.slice(0, -1) : expr) + key;
    }
  }
  if (expr.length > 24) return;
  soundEffect('playKey', key === 'BACK' ? 0.85 : 1);
  draft.expr = expr;
  updateAmount();
}

function changeName(name) {
  draft.merchant = name;
  if (!draft.categoryFixed && draft.type === 'expense') draft.category = purchaseCategory(name);
  if (!draft.platformFixed) draft.platform = platformOf(name);
  if (!draft.deliveryFixed) draft.delivery = isDelivery(name);
  if ($('cat-select-btn')) {
    $('cat-select-btn').querySelector('span').textContent = !draft.categoryFixed && !name ? '分类' : CATEGORIES[draft.category];
  }
  $('suggestions').innerHTML = suggestions(store.state, draft);
}

function choose(field, value) {
  switch (field) {
    case 'type':
      draft.type = value;
      draft.categoryFixed = false;
      draft.category = ['income', 'transfer'].includes(value) ? value : purchaseCategory(draft.merchant);
      if (value !== 'expense') draft.isInst = false;
      break;
    case 'category':
      draft.category = value;
      draft.categoryFixed = true;
      if (!draft.deliveryFixed) draft.delivery = value === 'delivery' || isDelivery(draft.merchant);
      draft.panel = '';
      break;
    case 'payment':
      draft.payment = value;
      draft.funding = '';
      draft.cardId = '';
      if (!['wechat', 'alipay', 'credit'].includes(value)) draft.panel = '';
      break;
    case 'mode':
      draft.monthly = value === 'monthly';
      break;
  }
  drawSheet();
}

function updateCapture(text) {
  ui.captureText = text.slice(0, 4096);
  ui.capturePreview = parseSmartInput(ui.captureText, store.state.cards);
  if ($('quick-preview')) $('quick-preview').innerHTML = preview(ui.capturePreview, ui.captureText, ui.date);
}

async function paste() {
  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) return toast('剪贴板为空');
    updateCapture(text);
    $('smart-capture-input').value = ui.captureText;
  } catch {
    $('smart-capture-input')?.focus();
    toast('请长按输入框粘贴');
  }
}

function afterSave(tx, edited, capture) {
  if (capture) updateCapture('');
  $('smart-capture-input')?.blur();
  closeSheet();
  navigate(dayKey(new Date(tx.date)));
  ui.tab = 'ledger';
  render();
  const title = tx.installmentId ? stripPeriod(tx.merchant) : tx.merchant;
  const name = title.length > 16 ? title.slice(0, 15) + '…' : title;
  const action = edited ? '已修改' : tx.type === 'refund' ? '已记退款' : '已记下';
  const plan = tx.installmentId && store.state.installments.find(p => p.id === tx.installmentId);
  toast(`${name} ${money(tx.amount, ui.mask)} · ${plan && !edited ? planStatus(installmentProgress(plan)) : action}`, true);
  soundEffect('playStamp');
}

// Backfill on first setup is an explicit decision. Once enabled, subsequent
// due dates are handled on open/resume without a monthly confirmation.
function approveSchedule(plan) {
  const today = dayKey();
  const due = dueInstallments(plan, today);
  if (!due.length) return undefined;
  const total = dueTotal(due);
  const range = due.length === 1 ? due[0].day : due[0].day + ' 至 ' + due.at(-1).day;
  return confirm(`${range} 已到还款日。按原日期记入 ${due.length} 期，共 ${money(total, ui.mask)}？只记账，不扣款。`) ? today : false;
}

async function submitDraft() {
  const { amount, plan } = draftNumbers(draft);
  if (!validMoney(amount)) return toast('请检查金额与分期设置');
  const d = draft;
  const input = {
    ...d, amount, date: onDay(d.date, d.time), installmentPlan: plan,
    couponSaved: Number(d.couponSaved || 0)
  };
  const through = plan?.autoDay ? approveSchedule(newSchedule(plan, input.date)) : undefined;
  if (through === false) return;
  const tx = d.editId
    ? await database.commit('updateTransaction', [d.editId, input, through], modalRevision)
    : await database.commit('addTransaction', [input, through], d.refundOf ? modalRevision : null);
  afterSave(tx, !!d.editId, d.fromCapture);
}

async function confirmCapture() {
  const p = ui.capturePreview;
  if (!p) return toast('请补充金额或品名');
  if (p.candidates) return toast('请点选要记的金额');
  const tx = await database.commit('addTransaction', [{ ...p, source: 'quick', date: onDay(ui.date) }], null);
  afterSave(tx, false, true);
}

function download(data, name = 'vellum-backup') {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.download = `${name}-${dayKey()}.json`;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

async function readFile(input) {
  const file = input.files?.[0];
  if (!file) return;
  input.value = '';
  if (input.id === 'json-import-input') {
    const raw = await file.text();
    ui.restore = { raw, data: parseBackup(raw) };
    openSheet('restore');
  } else {
    const bill = parseBillCSV(await file.arrayBuffer(), file.name, store.state.cards);
    ui.csv = { ...bill, ...previewImport(store.state, bill.items), chosen: new Set() };
    openSheet('csv');
  }
}

async function saveAction(operation, args, text, undo = false) {
  await database.commit(operation, args, ui.modal ? modalRevision : database.revision);
  closeSheet();
  render(true);
  if (operation === 'advanceInstallment') {
    const plan = store.state.installments.find(p => p.id === args[0]);
    text = `已记第 ${plan.paidPeriods} 期 · ${planStatus(installmentProgress(plan))}`;
  }
  toast(text, undo);
}

async function action(a) {
  const data = a.dataset;
  const name = data.action;
  if (data.key) return keypress(data.key);
  if (data.navTab) {
    ui.tab = data.navTab;
    if (ui.tab === 'ledger' && ui.filter) ui.filter = null;
    render();
    return;
  }
  const selected = () => store.state.transactions.find(t => t.id === ui.txId);
  switch (name) {
    case 'close-modal': return dismiss();
    case 'open-keypad': return startEntry();
    case 'open-installment-keypad': return startEntry({ isInst: true, panel: 'more', payment: 'credit', date: dayKey() });
    case 'open-settings': return openSheet('settings');
    case 'open-budget': return openSheet('budget');
    case 'open-add-card': return openSheet('card');
    case 'search':
      ui.query = '';
      ui.limit = 60;
      return openSheet('search');
    case 'more-results':
      ui.limit += 60;
      $('results').innerHTML = searchResults(store.state, ui);
      return;
    case 'toggle-mask':
      ui.mask = !ui.mask;
      return render(true);
    case 'calendar':
      ui.cursor = monthOf(ui);
      return openSheet('calendar');
    case 'prev-month':
    case 'next-month': {
      const offset = name === 'prev-month' ? -1 : 1;
      if (ui.modal === 'calendar') {
        ui.cursor = shiftMonth(ui.cursor, offset);
        return drawSheet();
      }
      toMonth(shiftMonth(monthOf(ui), offset));
      return render(true);
    }
    case 'apply-month':
      toMonth(data.month);
      closeSheet();
      return render();
    case 'today':
    case 'select-day':
      closeSheet();
      navigate(data.day || dayKey(), !!data.day);
      ui.tab = 'ledger';
      return render();
    case 'toggle-day':
      ui.dayOnly = !ui.dayOnly;
      return render(true);
    case 'breakdown':
      ui.breakdown = data.group;
      return render(true);
    case 'filter':
      ui.filter = { group: data.group, value: data.value, label: data.label };
      ui.dayOnly = false;
      ui.tab = 'ledger';
      return render();
    case 'reset-filter':
      ui.dayOnly = false;
      ui.filter = null;
      return render();
    case 'try-quick':
      updateCapture('8.5 罗森 饭团');
      $('smart-capture-input').value = ui.captureText;
      return;
    case 'paste-clipboard': return paste();
    case 'edit-capture': return fromCapture();
    case 'choose-amount': return fromCapture(ui.capturePreview.candidates[Number(data.index)]);
    case 'confirm-capture': return confirmCapture();
    case 'inspect-tx':
      savedSearch = ui.modal === 'search';
      ui.txId = data.txId;
      return openSheet('inspector');
    case 'edit-tx': return editEntry(selected());
    case 'refund-tx': return refundEntry(selected());
    case 'tear-tx': {
      const tx = selected();
      const plan = store.state.installments.find(p => p.id === tx?.installmentId);
      let prompt = '删除这笔记录？';
      if (plan && !store.state.transactions.some(t => t.installmentId === plan.id && t.id !== tx.id)) {
        prompt = '这是该分期仅有的记录。删除记录并移除分期计划？';
      } else if (plan?.autoDay && plan.paidPeriods === tx.installmentMeta.current) {
        prompt = '删除最新一期并暂停该计划的自动记账？';
      }
      if (confirm(prompt)) return saveAction('deleteTransaction', [ui.txId], '已删除记录', true);
      return;
    }
    case 'undo': {
      const automatic = database.undo?.automatic;
      await database.commit('undo');
      render(true);
      return toast(automatic ? '已撤销，并暂停相关分期的自动记账' : '已撤销');
    }
    case 'export-receipt-poster':
      if (await exportReceiptPoster(selected())) toast('已生成小票');
      return;
    case 'export-monthly-poster':
      if (await exportMonthlyPoster(computeMonthSummary(store.state, ui.year, ui.month), ui.year, ui.month)) toast('已生成月度手账图');
      return;
    case 'clear-amount': return keypress('CLEAR');
    case 'toggle-keyboard':
      if (sheet.classList.contains('typing')) panel.focus();
      else $('draft-merchant-input').focus();
      return;
    case 'suggest':
      changeName(data.name);
      $('draft-merchant-input').value = data.name;
      $('suggestions').replaceChildren();
      panel.focus();
      return;
    case 'choose': return choose(data.field, data.value);
    case 'panel':
      draft.panel = data.panel === draft.panel ? '' : data.panel;
      return drawSheet();
    case 'draft-today':
    case 'draft-yesterday': {
      const day = new Date();
      if (name === 'draft-yesterday') day.setDate(day.getDate() - 1);
      draft.date = dayKey(day);
      draft.panel = '';
      return drawSheet();
    }
    case 'submit-draft': return submitDraft();
    case 'credit':
      closeSheet();
      ui.tab = 'credit';
      render();
      if (data.instId) {
        const plan = $('plan-' + data.instId);
        plan?.focus({ preventScroll: true });
        plan?.scrollIntoView({ block: 'center' });
      }
      return;
    case 'advance-installment':
    case 'edit-installment':
      ui.planId = data.instId;
      return openSheet(name === 'advance-installment' ? 'advance' : 'plan');
    case 'payoff':
      if (confirm('将剩余分期合并成一笔今天的支出并结清？')) return saveAction('settleInstallment', [ui.planId, true], '已记提前还款', true);
      return;
    case 'settle-installment':
      if (confirm('结束提醒并保留现有记录？不会增加支出。')) return saveAction('settleInstallment', [ui.planId, false], '已关闭计划', true);
      return;
    case 'delete-installment':
      if (confirm('移除分期计划并保留已有流水？')) return saveAction('deleteInstallment', [ui.planId], '已移除分期', true);
      return;
    case 'delete-card':
      if (confirm('移除卡片并保留已有流水？')) return saveAction('deleteCreditCard', [data.cardId], '已移除卡片', true);
      return;
    case 'set-theme':
    case 'toggle-sound':
      if (name === 'set-theme') await database.commit('setTheme', [data.theme]);
      else await database.commit('setSoundEnabled', [!store.state.soundEnabled]);
      modalRevision = database.revision;
      render(true);
      drawSheet(true);
      soundEffect('playDetent');
      return;
    case 'copy-text': {
      const text = panel.querySelector('code').textContent;
      try { await navigator.clipboard.writeText(text); toast('链接已复制'); }
      catch { toast('请长按链接复制'); }
      return;
    }
    case 'export-json': return download(store.exportJSON());
    case 'import-json':
      await saveAction('importJSON', [ui.restore.raw, true], '已恢复，可在设置中找回原账本');
      navigate(dayKey());
      ui.tab = 'ledger';
      return render();
    case 'rollback':
      if (confirm('切换到上次替换前的账本？当前账本会作为新的副本保留。')) {
        await saveAction('rollback', [], '已找回原账本');
        navigate(dayKey());
        ui.tab = 'ledger';
        render();
      }
      return;
    case 'import-csv': {
      const { fresh, possible, chosen } = ui.csv;
      const selected = fresh.concat(possible.filter((_, i) => chosen.has(i)).map(x => x.item));
      const count = await database.commit('bulkImportTransactions', [selected], modalRevision);
      const newest = selected.reduce((a, b) => b.date > a.date ? b : a);
      navigate(dayKey(new Date(newest.date)));
      ui.tab = 'ledger';
      closeSheet();
      render();
      return toast(`导入 ${count} 笔 · 净支出 ${money(netTotal(selected), ui.mask)}`, true);
    }
    case 'clear-all':
      if (confirm('永久清空本机账单、卡片、预算、旧版数据与恢复副本？请先导出备份。')) {
        await saveAction('clearAllData', [], '已清空本机账本');
        updateCapture('');
        navigate(dayKey());
        ui.tab = 'ledger';
        render();
      }
      return;
    case 'force-refresh': return checkUpdate();
  }
}

async function submitForm(form) {
  const fields = Object.fromEntries(new FormData(form));
  switch (form.id) {
    case 'budget-form': return saveAction('setBudget', [fields.amount, ui.year, ui.month], '已更新月预算');
    case 'add-card-form': return saveAction('addCreditCard', [fields], '已添加卡片');
    case 'plan-form': {
      const current = store.state.installments.find(p => p.id === ui.planId);
      if (!current || modalRevision !== database.revision) return toast('计划已更新，请重新打开');
      const plan = revisedSchedule(current, fields);
      const through = approveSchedule(plan);
      if (through === false) return;
      const count = dueInstallments(plan, through).length;
      const label = count ? `已补记 ${count} 期` : plan.autoDay ? `每月 ${plan.autoDay} 日自动记账`
        : current.autoDay ? '已关闭自动记账' : '已更新分期';
      return saveAction('updateInstallment', [ui.planId, fields, through], label, true);
    }
    case 'advance-form': return saveAction('advanceInstallment', [ui.planId, onDay(fields.date)], '已记入分期', true);
  }
}

async function perform(task) {
  if (busy || !ready) return;
  busy = true;
  try {
    if (syncing) await syncing;
    await task();
  }
  catch (error) {
    toast(message(error), false, error.name === 'QuotaExceededError');
    if (database.db) await refresh().catch(() => {});
  } finally {
    busy = false;
    if (syncQueued) sync();
  }
}

function events() {
  document.addEventListener('click', e => {
    if (!notice.contains(e.target)) notice.hidden = true;
    if (e.target === sheet) {
      const box = panel.getBoundingClientRect();
      if ((e.clientY < box.top || e.clientX < box.left || e.clientX > box.right || e.clientY > box.bottom) && !busy) dismiss();
      return;
    }
    const el = e.target.closest('[data-action],[data-key],[data-nav-tab]');
    if (el) perform(() => action(el));
  });
  sheet.addEventListener('cancel', e => {
    e.preventDefault();
    if (!busy) dismiss();
  });
  document.addEventListener('submit', e => {
    e.preventDefault();
    perform(() => submitForm(e.target));
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.form?.id === 'plan-form' && $('schedule-hint')) {
      const current = store.state.installments.find(p => p.id === ui.planId);
      try {
        const updated = revisedSchedule(current, Object.fromEntries(new FormData(t.form)));
        $('schedule-hint').innerHTML = scheduleHint(updated, ui.mask);
      } catch { $('schedule-hint').textContent = '请核对金额和期数'; }
    }
    if (t.id === 'smart-capture-input') updateCapture(t.value);
    if (t.id === 'draft-merchant-input') changeName(t.value);
    if (t.id === 'query') {
      ui.query = t.value;
      ui.limit = 60;
      $('results').innerHTML = searchResults(store.state, ui);
    }
    if (t.dataset.draft && !['date', 'checkbox'].includes(t.type) && t.tagName === 'INPUT') {
      draft[t.dataset.draft] = t.value;
      updateAmount();
    }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.type === 'file') return perform(() => readFile(t));
    if (t.dataset.importIndex) {
      const index = Number(t.dataset.importIndex);
      if (t.checked) ui.csv.chosen.add(index); else ui.csv.chosen.delete(index);
      return drawSheet(true);
    }
    const k = t.dataset.draft;
    if (!k) return;
    if (k === 'autoDay') {
      draft.autoDay = Number(t.value);
      updateAmount();
      if (draft.autoDay) $('schedule-hint').scrollIntoView({ block: 'nearest' });
      return;
    }
    draft[k] = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'date' && t.value) draft.panel = '';
    if (k === 'funding') draft.cardId = '';
    if (k === 'platform') draft.platformFixed = true;
    if (k === 'delivery') draft.deliveryFixed = true;
    if (k === 'isInst' && draft.isInst && draft.payment === 'unknown') draft.payment = 'credit';
    if (['checkbox', 'date'].includes(t.type) || t.tagName === 'SELECT') drawSheet();
  });
  document.addEventListener('focusin', e => {
    if (e.target.id === 'draft-merchant-input') $('suggestions').innerHTML = suggestions(store.state, draft);
  });
  document.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.id === 'smart-capture-input' && e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) perform(confirmCapture);
      return;
    }
    if (ui.modal !== 'keypad') return;
    if (e.target.id === 'draft-merchant-input' && e.key === 'Enter') {
      e.preventDefault();
      e.target.blur();
      if (draftNumbers(draft).amount && !e.repeat) perform(submitDraft);
      return;
    }
    if (['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)) return;
    if (/^[0-9.+-]$/.test(e.key) || e.key === 'Backspace') {
      e.preventDefault();
      keypress(e.key === 'Backspace' ? 'BACK' : e.key);
    } else if (e.key === 'Enter' && e.target === panel) perform(submitDraft);
  });
  const resize = () => { fitHomeWindow(); adjustViewport(); };
  window.addEventListener('resize', resize);
  if (iosHome) window.addEventListener('orientationchange', settleHomeWindow);
  window.visualViewport?.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('scroll', adjustViewport);
  const resume = () => { settleHomeWindow(); sync(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
  window.addEventListener('pageshow', resume);
  window.addEventListener('focus', sync);
  window.addEventListener('hashchange', () => {
    const shortcut = readShortcut();
    if (!shortcut) return;
    if (ui.modal) toast('请完成当前操作后再打开快捷指令');
    else processShortcut(shortcut);
  });
  window.addEventListener('storage', e => {
    if (e.key?.startsWith('vellum_ledger_state_') && e.newValue) toast('旧版页面仍在写入，请导出旧账本并核对');
  });
  setInterval(() => { if (lastDay !== dayKey() && !document.hidden) sync(); }, 15000);
}

function hasDue(today) {
  return store.state.installments.some(p => {
    const day = installmentDate(p);
    return day && day <= today;
  });
}

async function recordDue(today) {
  if (!hasDue(today)) return;
  try {
    // Check again inside a single read/write transaction against the latest ledger.
    const rows = await database.commit('bookDueInstallments', [today], null);
    if (rows.length) toast(`已自动记入 ${rows.length} 笔分期 · ${money(netTotal(rows), ui.mask)}`, true);
  } catch (error) {
    toast('分期未自动记入。' + message(error), false, error.name === 'QuotaExceededError');
  }
}

async function refresh() {
  const now = dayKey();
  const changed = now !== lastDay;
  if (changed) {
    // Following "today" rolls forward. Browsing a historical day keeps its position.
    if (ui.date === lastDay) navigate(now);
    lastDay = now;
  }
  const revision = database.revision;
  await database.refresh();
  // Don't invalidate an open form. Closing it runs any deferred check.
  if (!ui.modal && !document.hidden) await recordDue(now);
  if (database.revision !== revision || changed) render(true);
}

function sync() {
  if (!ready) return;
  if (busy || syncing) { syncQueued = true; return; }
  syncQueued = false;
  syncing = refresh().catch(err => toast(message(err))).finally(() => {
    syncing = null;
    if (syncQueued && !busy) sync();
  });
}

function readShortcut() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const params = fragment.has('quick') || fragment.has('text') || fragment.has('amount') ? fragment : query;
  if (!['text','amount','quick'].some(k => params.has(k))) return null;
  history.replaceState(null, '', location.pathname);
  return { params, legacy: params === query };
}

function processShortcut(shortcut) {
  if (!shortcut) return;
  const { params, legacy } = shortcut;
  const raw = params.get('text');
  ui.tab = 'ledger';
  navigate(dayKey());
  if (raw) {
    updateCapture(raw);
    render();
    if (ui.capturePreview && !ui.capturePreview.candidates) fromCapture();
  } else {
    const amount = Number(params.get('amount'));
    const channel = params.get('channel');
    const payment = params.get('pay') || channel;
    render();
    startEntry({
      source: 'shortcut', merchant: (params.get('merchant') || '').slice(0, 120),
      expr: validMoney(amount) ? String(amount) : '', type: params.get('type') === 'income' ? 'income' : 'expense',
      payment: Object.hasOwn(PAYMENTS, payment) ? payment : 'unknown',
      platform: Object.hasOwn(PLATFORMS, channel) ? channel : ''
    });
  }
  if (legacy) toast('旧链接可能传出文字，请在设置中替换快捷指令');
}

async function checkUpdate() {
  if (!navigator.onLine) return toast('当前离线，仍可继续记账');
  const reg = await navigator.serviceWorker?.getRegistration('./');
  if (!reg) return toast('请联网重新打开，开启离线支持');
  toast('正在检查更新…');
  try {
    await reg.update();
    const next = reg.installing || reg.waiting;
    if (next && next.state !== 'activated') {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(reject, 15000);
        next.addEventListener('statechange', () => {
          if (['activated','redundant'].includes(next.state)) {
            clearTimeout(timeout);
            if (next.state === 'activated') resolve(); else reject();
          }
        });
      });
    }
    const version = await new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(reject, 3000);
      channel.port1.onmessage = e => { clearTimeout(timeout); resolve(e.data); };
      reg.active.postMessage('version', [channel.port2]);
    });
    if ('v' + version === APP_VERSION) toast('已是最新版本');
    else if (confirm('新版本已准备好，现在重新打开？')) location.reload();
  } catch { toast('更新未完成，已保留离线版本'); }
}

async function boot() {
  fitHomeWindow();
  const shortcut = readShortcut();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {
      toast('暂未启用离线支持，请检查网络');
    });
  }
  try {
    await database.open(sync);
  } catch (error) {
    let raw;
    try { raw = legacyFile(); } catch { /* Storage is disabled. */ }
    $('stage-body').innerHTML = `<section class="card recovery">
      <h2>未能打开本地账本</h2><p>${esc(message(error))}</p>
      <p>已暂停写入。请保留网站数据，检查储存权限和剩余空间后重试。</p>
      <button class="primary" id="retry">重新打开</button>
      ${raw ? '<button class="btn" id="save-legacy">导出旧版原文件</button>' : ''}</section>`;
    $('retry').onclick = () => location.reload();
    if (raw) $('save-legacy').onclick = () => download(raw, 'vellum-original');
    return;
  }
  await recordDue(dayKey());
  ready = true;
  events();
  settleHomeWindow();
  render();
  processShortcut(shortcut);
}
boot();
