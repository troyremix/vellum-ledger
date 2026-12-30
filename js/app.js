/* ==========================================================================
   VELLUM · 素笺 v2 — Clean, Responsive Controller
   Focus: Effortless recording, zero clutter, instant feedback, iOS Shortcuts
   ========================================================================== */

import { APP_VERSION, CHANNELS, CATEGORIES, EDITIONS } from './constants.js?v=3.2';
import { sound } from './sound.js?v=3.2';
import { parseSmartInput, safeEvalArithmetic, parseBillCSV, inferCategory } from './parser.js?v=3.2';
import { store, computeMonthSummary } from './store.js?v=3.2';
import { exportReceiptPoster, exportMonthlyPoster } from './poster.js?v=3.2';
import {
  renderLedgerView,
  renderInsightsView,
  renderCreditView,
  renderKeypadSheet,
  renderReceiptModal,
  renderSettingsModal,
  renderQuickPreviewInner,
  formatMoney
} from './views.js?v=3.2';

const now = new Date();

const ui = {
  tab: 'ledger', // 'ledger' | 'insights' | 'credit'
  year: now.getFullYear(),
  month: now.getMonth(),
  channelFilter: 'all',
  showFilter: false,
  journalDay: null,
  selectedTxId: null,
  editingInstId: null,
  lastPrintedId: null,
  captureText: '',
  capturePreview: null,
  activeModal: null // null | 'keypad' | 'inspector' | 'settings' | 'budget' | 'add-card' | 'edit-inst'
};

function createEmptyDraft(overrides = {}) {
  const cards = store.getState().cards;
  return {
    editId: null,
    type: 'expense',
    expr: '',
    exprDisplay: '',
    evaluatedAmount: 0,
    merchant: '',
    couponSaved: '',
    couponAuto: true,
    channel: 'wechat',
    subPay: 'wechat',
    cardId: cards[0]?.id || '',
    category: 'dining',
    showCatPicker: false,
    instInputMode: 'total', // 'total' | 'monthly'
    periods: 12,
    currentPeriod: 1,
    feeRate: 0,
    ...overrides
  };
}

let draft = createEmptyDraft();
let toastTimer = null;
let appliedThemeColor = '';

function showToast(msg) {
  const el = document.getElementById('island-toast');
  const txt = document.getElementById('island-toast-text');
  if (!el || !txt) return;
  txt.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function applyThemeAndAudio(state) {
  const theme = state.theme || 'obsidian';
  document.documentElement.setAttribute('data-theme', theme);
  const ed = EDITIONS.find((e) => e.id === theme) || EDITIONS[0];

  // Replace <meta name="theme-color"> node on first boot and every theme switch so iOS WebKit repaints status bar
  const oldMeta = document.getElementById('theme-color-meta');
  if (oldMeta && appliedThemeColor !== ed.themeColor) {
    appliedThemeColor = ed.themeColor;
    const freshMeta = document.createElement('meta');
    freshMeta.name = 'theme-color';
    freshMeta.id = 'theme-color-meta';
    freshMeta.content = ed.themeColor;
    oldMeta.replaceWith(freshMeta);
  }
  const statusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (statusMeta) {
    statusMeta.setAttribute('content', theme === 'alabaster' ? 'default' : 'black-translucent');
  }
  document.documentElement.style.backgroundColor = ed.themeColor;
  document.body.style.backgroundColor = ed.themeColor;
  sound.setEnabled(state.soundEnabled);
}

function renderAll() {
  const state = store.getState();
  applyThemeAndAudio(state);

  const monthEl = document.getElementById('header-month-label');
  if (monthEl) monthEl.textContent = `${ui.year}.${String(ui.month + 1).padStart(2, '0')}`;

  const verEl = document.getElementById('header-version-label');
  if (verEl) verEl.textContent = APP_VERSION;

  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.navTab === ui.tab);
  });

  const stage = document.getElementById('stage-body');
  if (stage) {
    if (ui.tab === 'ledger') stage.innerHTML = renderLedgerView(state, ui);
    else if (ui.tab === 'insights') stage.innerHTML = renderInsightsView(state, ui);
    else if (ui.tab === 'credit') stage.innerHTML = renderCreditView(state);
  }

  renderModal();
}

function renderModal() {
  const backdrop = document.getElementById('sheet-backdrop');
  const titleEl = document.getElementById('sheet-title');
  const bodyEl = document.getElementById('sheet-body');
  if (!backdrop || !titleEl || !bodyEl) return;

  if (!ui.activeModal) {
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    return;
  }

  const state = store.getState();
  backdrop.classList.add('open');
  backdrop.setAttribute('aria-hidden', 'false');

  if (ui.activeModal === 'keypad') {
    titleEl.textContent = draft.editId ? '修改记录' : '记一笔';
    bodyEl.innerHTML = renderKeypadSheet(state, draft);
  } else if (ui.activeModal === 'inspector') {
    titleEl.textContent = '消费小票';
    const tx = state.transactions.find((t) => t.id === ui.selectedTxId);
    bodyEl.innerHTML = renderReceiptModal(tx, state.cards);
  } else if (ui.activeModal === 'settings') {
    titleEl.textContent = '设置与无感记账';
    bodyEl.innerHTML = renderSettingsModal(state);
    bindFileInputs();
  } else if (ui.activeModal === 'budget') {
    titleEl.textContent = '设置月度预算';
    bodyEl.innerHTML = `
      <form id="budget-form">
        <div class="field-group">
          <label class="field-label">每月预算金额（元，填 0 表示不限制）</label>
          <input class="field-input mono" id="budget-input" type="number" min="0" step="100" value="${state.monthlyBudget || ''}" placeholder="如：5000" autofocus />
        </div>
        <button type="submit" class="btn-flat accent" style="width:100%">保存</button>
      </form>
    `;
  } else if (ui.activeModal === 'add-card') {
    titleEl.textContent = '添加信用卡';
    bodyEl.innerHTML = `
      <form id="add-card-form">
        <div class="field-group">
          <label class="field-label">卡片名称</label>
          <input class="field-input" name="name" placeholder="如：招行信用卡" required />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
          <div class="field-group">
            <label class="field-label">尾号</label>
            <input class="field-input mono" name="last4" maxlength="4" placeholder="8821" required />
          </div>
          <div class="field-group">
            <label class="field-label">账单日</label>
            <input class="field-input mono" name="billingDay" type="number" min="1" max="28" value="10" required />
          </div>
          <div class="field-group">
            <label class="field-label">还款日</label>
            <input class="field-input mono" name="dueDay" type="number" min="1" max="28" value="28" required />
          </div>
        </div>
        <button type="submit" class="btn-flat accent" style="width:100%">添加</button>
      </form>
    `;
  } else if (ui.activeModal === 'edit-inst') {
    const plan = state.installments.find((p) => p.id === ui.editingInstId);
    if (!plan) {
      ui.activeModal = null;
      return renderModal();
    }
    titleEl.textContent = '修改分期计划';
    bodyEl.innerHTML = `
      <form id="edit-inst-form">
        <div class="field-group">
          <label class="field-label">分期名称</label>
          <input class="field-input" name="title" value="${plan.title.replace(/"/g, '&quot;')}" required />
        </div>
        <div class="field-group">
          <label class="field-label">每期月供金额（元）</label>
          <input class="field-input mono" name="monthlyAmount" type="number" step="0.01" min="0.01" value="${plan.monthlyAmount}" required />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="field-group">
            <label class="field-label">当前已还到第几期</label>
            <input class="field-input mono" name="paidPeriods" type="number" min="1" max="36" value="${plan.paidPeriods}" required />
          </div>
          <div class="field-group">
            <label class="field-label">总期数</label>
            <input class="field-input mono" name="periods" type="number" min="2" max="36" value="${plan.periods}" required />
          </div>
        </div>
        <button type="submit" class="btn-flat accent" style="width:100%">保存修改</button>
      </form>
    `;
  }
}

/* Surgically update live NLP preview without losing IME focus or canceling clicks */
function updateQuickPreviewOnly() {
  const bar = document.getElementById('quick-bar');
  if (!bar) return;
  const existing = bar.querySelector('.quick-preview');
  const parsed = parseSmartInput(ui.captureText, store.getState().cards);
  ui.capturePreview = parsed;

  if (!parsed) {
    if (existing) existing.remove();
    return;
  }

  const inner = renderQuickPreviewInner(parsed);
  if (existing) {
    const info = existing.querySelector('.preview-info');
    if (info) info.innerHTML = inner;
  } else {
    bar.insertAdjacentHTML('beforeend', `
      <div class="quick-preview">
        <div class="preview-info">${inner}</div>
        <button class="stamp-btn-sm" data-action="confirm-capture">记下</button>
      </div>
    `);
  }
}

/* ==========================================================================
   Keypad Logic
   ========================================================================== */
function handleKey(key) {
  sound.playKey(key === 'BACK' ? 0.85 : 1);

  if (key === 'BACK') {
    draft.expr = draft.expr.slice(0, -1);
  } else if (key === '+' || key === '-') {
    if (!draft.expr) return;
    draft.expr = /[+\-]$/.test(draft.expr) ? draft.expr.slice(0, -1) + key : draft.expr + key;
  } else if (key === '.') {
    const seg = draft.expr.split(/[+\-]/).pop() || '';
    if (seg.includes('.')) return;
    draft.expr += seg === '' ? '0.' : '.';
  } else {
    const seg = draft.expr.split(/[+\-]/).pop() || '';
    if (seg.includes('.') && seg.split('.')[1].length >= 2) return;
    if (draft.expr.length >= 14) return;
    draft.expr = draft.expr === '0' ? key : draft.expr + key;
  }

  const val = safeEvalArithmetic(draft.expr);
  draft.evaluatedAmount = val || 0;
  draft.exprDisplay = (/[+\-]/.test(draft.expr) && val !== null) ? `= ¥${formatMoney(val)}` : '';

  if (ui.activeModal === 'keypad') {
    const bodyEl = document.getElementById('sheet-body');
    if (bodyEl) bodyEl.innerHTML = renderKeypadSheet(store.getState(), draft);
  }
}

function submitDraft() {
  const val = safeEvalArithmetic(draft.expr);
  if (!val || val <= 0) {
    sound.playDetent();
    showToast('请先输入金额');
    return;
  }

  const isInst = draft.type === 'expense' && draft.channel === 'installment';
  const couponVal = parseFloat(draft.couponSaved) || 0;
  const merchant = draft.merchant.trim() || CHANNELS[draft.channel]?.name || '日常消费';

  let installmentPlan = null;
  let finalAmount = val;
  if (isInst) {
    const isMonthly = draft.instInputMode === 'monthly';
    const monthly = isMonthly
      ? Math.round(val * 100) / 100
      : Math.round(((val / draft.periods) + val * (draft.feeRate / 100)) * 100) / 100;
    const totalAmt = isMonthly
      ? Math.round(monthly * draft.periods * 100) / 100
      : Math.round(val * 100) / 100;
    installmentPlan = {
      totalAmount: totalAmt,
      periods: draft.periods,
      currentPeriod: Math.min(draft.periods, Math.max(1, draft.currentPeriod || 1)),
      feeRate: isMonthly ? 0 : draft.feeRate,
      monthlyAmount: monthly
    };
    finalAmount = monthly;
  }

  if (draft.editId) {
    store.updateTransaction(draft.editId, {
      type: draft.type,
      amount: finalAmount,
      couponSaved: couponVal,
      channel: draft.channel,
      subPay: (!isInst && (draft.channel === 'meituan' || draft.channel === 'taobao_flash')) ? draft.subPay : '',
      cardId: (draft.channel === 'credit' || isInst) ? draft.cardId : '',
      category: draft.type === 'income' ? 'income' : draft.category,
      merchant,
      installmentPlan
    });
    sound.playStamp();
    draft = createEmptyDraft();
    ui.activeModal = null;
    showToast('已更新');
    renderAll();
    return;
  }

  const tx = store.addTransaction({
    type: draft.type,
    amount: finalAmount,
    couponSaved: couponVal,
    channel: draft.channel,
    subPay: (draft.channel === 'meituan' || draft.channel === 'taobao_flash') ? draft.subPay : '',
    cardId: (draft.channel === 'credit' || draft.channel === 'installment') ? draft.cardId : '',
    category: draft.type === 'income' ? 'income' : draft.category,
    merchant,
    installmentPlan
  });

  sound.playStamp();
  ui.lastPrintedId = tx.id;
  ui.year = new Date().getFullYear();
  ui.month = new Date().getMonth();
  ui.tab = 'ledger';
  draft = createEmptyDraft({ channel: draft.channel });
  ui.activeModal = null;
  showToast(isInst ? `已记第 ${installmentPlan.currentPeriod}/${installmentPlan.periods} 期 · 每月 ¥${formatMoney(finalAmount)}` : `已记下 ¥${formatMoney(tx.amount)}`);
  renderAll();
  setTimeout(() => { ui.lastPrintedId = null; }, 800);
}

function confirmQuickCapture() {
  const parsed = ui.capturePreview || parseSmartInput(ui.captureText, store.getState().cards);
  if (!parsed) {
    showToast('试试输入：美团 麦当劳 32 微信');
    return;
  }
  const tx = store.addTransaction({ ...parsed, source: 'nlp' });
  sound.playStamp();
  ui.captureText = '';
  ui.capturePreview = null;
  ui.lastPrintedId = tx.id;
  ui.year = new Date().getFullYear();
  ui.month = new Date().getMonth();
  showToast(`已记下 · ${tx.merchant} ¥${formatMoney(tx.amount)}`);
  renderAll();
  setTimeout(() => { ui.lastPrintedId = null; }, 800);
}

async function handleClipboardPaste() {
  sound.playDetent();
  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) return showToast('剪贴板为空');
    ui.captureText = text;
    ui.capturePreview = parseSmartInput(text, store.getState().cards);
    sound.playCapture();
    renderAll();
    if (!ui.capturePreview) showToast('已粘贴，请补充金额后点记下');
  } catch {
    const input = document.getElementById('smart-capture-input');
    if (input) input.focus();
    showToast('请长按输入框直接粘贴');
  }
}

/* iOS Shortcut URL Scheme Auto-Capture */
function processURLShortcut() {
  const params = new URLSearchParams(window.location.search);
  // Clean cache-busting refresh parameter (?r=...) without touching anything else
  if (params.has('r') && !params.get('quick') && !params.get('text') && !params.get('amount')) {
    window.history.replaceState({}, document.title, `${window.location.origin}${window.location.pathname}${window.location.hash}`);
    setTimeout(() => showToast(`已更新至最新版 ${APP_VERSION}`), 250);
    return;
  }
  if (!params.get('quick') && !params.get('text') && !params.get('amount')) return;

  const autosave = params.get('autosave') === '1';
  const rawText = params.get('text');
  let parsed = null;

  if (rawText) {
    parsed = parseSmartInput(rawText, store.getState().cards);
  } else if (params.get('amount')) {
    const amt = parseFloat(params.get('amount'));
    if (Number.isFinite(amt) && amt > 0) {
      parsed = {
        type: params.get('type') === 'income' ? 'income' : 'expense',
        amount: amt,
        couponSaved: parseFloat(params.get('saved') || '0') || 0,
        channel: CHANNELS[params.get('channel')] ? params.get('channel') : 'wechat',
        subPay: params.get('pay') || '',
        category: params.get('category') || 'delivery',
        merchant: params.get('merchant') || '快捷指令记账'
      };
    }
  }

  window.history.replaceState({}, document.title, `${window.location.origin}${window.location.pathname}${window.location.hash}`);
  if (!parsed) return;

  if (autosave) {
    const tx = store.addTransaction({ ...parsed, source: 'shortcut' });
    ui.lastPrintedId = tx.id;
    setTimeout(() => showToast(`已自动记下 · ${tx.merchant} ¥${formatMoney(tx.amount)}`), 300);
  } else {
    ui.captureText = rawText || `${parsed.merchant} ${parsed.amount}`;
    ui.capturePreview = parsed;
    setTimeout(() => showToast('已识别快捷指令 · 点「记下」确认'), 300);
  }
}

function bindFileInputs() {
  const csv = document.getElementById('csv-file-input');
  if (csv && !csv.dataset.bound) {
    csv.dataset.bound = '1';
    csv.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const { items } = parseBillCSV(buf, file.name);
        const added = store.bulkImportTransactions(items);
        sound.playStamp();
        ui.activeModal = null;
        ui.tab = 'ledger';
        showToast(`已成功导入 ${added} 笔账单`);
        renderAll();
      } catch (err) {
        showToast(err.message || 'CSV 账单解析失败');
      }
      csv.value = '';
    });
  }

  const json = document.getElementById('json-import-input');
  if (json && !json.dataset.bound) {
    json.dataset.bound = '1';
    json.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        store.importJSON(await file.text());
        sound.playStamp();
        ui.activeModal = null;
        showToast('备份已恢复');
        renderAll();
      } catch (err) {
        showToast(err.message || '恢复失败');
      }
      json.value = '';
    });
  }
}

async function forceRefreshApp() {
  sound.playDetent();
  const btn = document.getElementById('refresh-app-btn');
  if (btn) btn.classList.add('spinning');
  showToast('正在强制拉取最新版本…');
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    // Force iOS Safari HTTP disk cache to revalidate origin files (bypasses GitHub Pages max-age=600)
    await Promise.allSettled([
      './index.html',
      './manifest.webmanifest',
      './sw.js'
    ].map((u) => fetch(u, { cache: 'reload' })));
  } catch {
    // Proceed to reload even if cache API is unavailable
  }
  const cleanBase = `${window.location.origin}${window.location.pathname}`;
  window.location.replace(`${cleanBase}?r=${Date.now()}`);
}

function setupEvents() {
  document.addEventListener('mousedown', (e) => {
    if (e.target.closest('[data-action="confirm-capture"]')) e.preventDefault();
  });

  document.addEventListener('click', async (e) => {
    const keyBtn = e.target.closest('[data-key]');
    if (keyBtn) return handleKey(keyBtn.dataset.key);

    const navBtn = e.target.closest('[data-nav-tab]');
    if (navBtn) {
      sound.playDetent();
      ui.tab = navBtn.dataset.navTab;
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (e.target.id === 'sheet-backdrop') {
      ui.activeModal = null;
      renderModal();
      return;
    }

    const actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    const action = actEl.dataset.action;

    switch (action) {
      case 'close-modal':
        sound.playDetent();
        ui.activeModal = null;
        renderModal();
        break;
      case 'open-keypad':
        sound.playDetent();
        draft = createEmptyDraft();
        ui.activeModal = 'keypad';
        renderModal();
        break;
      case 'open-installment-keypad':
        sound.playDetent();
        draft = createEmptyDraft({ channel: 'installment', category: 'shopping', periods: 12, feeRate: 0 });
        ui.activeModal = 'keypad';
        renderModal();
        break;
      case 'open-settings':
        sound.playDetent();
        ui.activeModal = 'settings';
        renderModal();
        break;
      case 'force-refresh':
        await forceRefreshApp();
        break;
      case 'open-budget':
        sound.playDetent();
        ui.activeModal = 'budget';
        renderModal();
        break;
      case 'open-add-card':
        sound.playDetent();
        ui.activeModal = 'add-card';
        renderModal();
        break;
      case 'prev-month':
        sound.playDetent();
        if (ui.month === 0) { ui.year--; ui.month = 11; } else ui.month--;
        ui.journalDay = null;
        renderAll();
        break;
      case 'next-month':
        sound.playDetent();
        if (ui.month === 11) { ui.year++; ui.month = 0; } else ui.month++;
        ui.journalDay = null;
        renderAll();
        break;
      case 'toggle-filter':
        sound.playDetent();
        if (ui.channelFilter !== 'all') {
          ui.channelFilter = 'all';
          ui.showFilter = false;
        } else {
          ui.showFilter = !ui.showFilter;
        }
        renderAll();
        break;
      case 'filter-channel':
        sound.playDetent();
        ui.channelFilter = actEl.dataset.channel;
        renderAll();
        break;
      case 'paste-clipboard':
        await handleClipboardPaste();
        break;
      case 'confirm-capture':
        confirmQuickCapture();
        break;
      case 'inspect-tx':
        sound.playDetent();
        ui.selectedTxId = actEl.dataset.txId;
        ui.activeModal = 'inspector';
        renderModal();
        break;
      case 'edit-tx': {
        sound.playDetent();
        const state = store.getState();
        const tx = state.transactions.find((t) => t.id === actEl.dataset.txId);
        if (!tx) break;
        const linkedPlan = tx.installmentId
          ? state.installments.find((p) => p.id === tx.installmentId)
          : null;
        const cleanMerchant = linkedPlan
          ? tx.merchant.replace(/\s*\(第\s*\d+\/\d+\s*期\)\s*$/, '').trim()
          : tx.merchant;
        draft = createEmptyDraft({
          editId: tx.id,
          type: tx.type,
          expr: String(tx.amount),
          evaluatedAmount: tx.amount,
          merchant: cleanMerchant,
          couponSaved: tx.couponSaved || '',
          couponAuto: false,
          channel: tx.channel,
          subPay: tx.subPay || 'wechat',
          cardId: tx.cardId || '',
          category: tx.category,
          instInputMode: linkedPlan ? 'monthly' : 'total',
          periods: linkedPlan ? linkedPlan.periods : (tx.installmentMeta?.total || 12),
          currentPeriod: tx.installmentMeta?.current || linkedPlan?.paidPeriods || 1,
          feeRate: linkedPlan?.feeRate || 0
        });
        ui.activeModal = 'keypad';
        renderModal();
        break;
      }
      case 'tear-tx': {
        const id = actEl.dataset.txId;
        sound.playTear();
        ui.activeModal = null;
        renderModal();
        const row = document.querySelector(`.tx-card[data-tx-id="${id}"]`);
        if (row) {
          row.classList.add('tearing');
          setTimeout(() => {
            store.deleteTransaction(id);
            showToast('已删除');
            renderAll();
          }, 320);
        } else {
          store.deleteTransaction(id);
          showToast('已删除');
          renderAll();
        }
        break;
      }
      case 'export-receipt-poster': {
        const tx = store.getState().transactions.find((t) => t.id === actEl.dataset.txId);
        if (!tx) break;
        sound.playDetent();
        await exportReceiptPoster(tx, store.getState().cards);
        showToast('小票图片已生成');
        break;
      }
      case 'export-monthly-poster': {
        sound.playDetent();
        const sum = computeMonthSummary(store.getState(), ui.year, ui.month);
        await exportMonthlyPoster(sum, ui.year, ui.month);
        showToast('月度手账图已生成');
        break;
      }
      case 'select-day':
        sound.playDetent();
        ui.journalDay = ui.journalDay === Number(actEl.dataset.day) ? null : Number(actEl.dataset.day);
        renderAll();
        break;

      /* Keypad Draft Actions */
      case 'draft-type':
        sound.playDetent();
        draft.type = actEl.dataset.type;
        if (draft.type === 'income') {
          draft.category = 'income';
          if (!['wechat', 'alipay', 'credit'].includes(draft.channel)) draft.channel = 'wechat';
        } else {
          draft.category = 'dining';
        }
        renderModal();
        break;
      case 'draft-channel':
        sound.playDetent();
        draft.channel = actEl.dataset.channel;
        if (draft.channel === 'meituan' || draft.channel === 'taobao_flash') draft.category = 'delivery';
        renderModal();
        break;
      case 'draft-subpay':
        sound.playDetent();
        draft.subPay = actEl.dataset.subpay;
        renderModal();
        break;
      case 'draft-card':
        sound.playDetent();
        draft.cardId = actEl.dataset.cardId;
        renderModal();
        break;
      case 'draft-inst-mode':
        sound.playDetent();
        draft.instInputMode = actEl.dataset.mode;
        renderModal();
        break;
      case 'draft-periods':
        sound.playDetent();
        draft.periods = Number(actEl.dataset.periods);
        if (draft.currentPeriod > draft.periods) draft.currentPeriod = draft.periods;
        renderModal();
        break;
      case 'draft-cur-dec':
        sound.playDetent();
        draft.currentPeriod = Math.max(1, (draft.currentPeriod || 1) - 1);
        renderModal();
        break;
      case 'draft-cur-inc':
        sound.playDetent();
        draft.currentPeriod = Math.min(draft.periods, (draft.currentPeriod || 1) + 1);
        renderModal();
        break;
      case 'draft-feerate':
        sound.playDetent();
        draft.feeRate = Number(actEl.dataset.rate);
        renderModal();
        break;
      case 'toggle-cat-picker':
        sound.playDetent();
        draft.showCatPicker = !draft.showCatPicker;
        renderModal();
        break;
      case 'draft-category':
        sound.playDetent();
        draft.category = actEl.dataset.category;
        draft.showCatPicker = false;
        renderModal();
        break;
      case 'submit-draft':
        submitDraft();
        break;

      /* Credit & Installment Actions */
      case 'advance-installment': {
        const tx = store.advanceInstallment(actEl.dataset.instId);
        if (tx) {
          sound.playStamp();
          showToast(`已入账：${tx.merchant}`);
          renderAll();
        }
        break;
      }
      case 'edit-installment':
        sound.playDetent();
        ui.editingInstId = actEl.dataset.instId;
        ui.activeModal = 'edit-inst';
        renderModal();
        break;
      case 'settle-installment':
        sound.playStamp();
        store.settleInstallment(actEl.dataset.instId);
        showToast('已标记结清');
        renderAll();
        break;
      case 'delete-installment':
        if (confirm('确定移除这条分期计划吗？')) {
          sound.playTear();
          store.deleteInstallment(actEl.dataset.instId);
          showToast('分期已移除');
          renderAll();
        }
        break;
      case 'delete-card':
        sound.playTear();
        store.deleteCreditCard(actEl.dataset.cardId);
        showToast('卡片已移除');
        renderAll();
        break;

      /* Settings Actions */
      case 'set-theme':
        sound.playDetent();
        store.setTheme(actEl.dataset.theme);
        renderAll();
        break;
      case 'toggle-sound': {
        const next = !store.getState().soundEnabled;
        store.setSoundEnabled(next);
        if (next) sound.playDetent();
        renderAll();
        break;
      }
      case 'copy-text':
        sound.playDetent();
        try {
          await navigator.clipboard.writeText(actEl.dataset.copy);
          showToast('链接已复制');
        } catch {
          showToast('请长按上方链接框手动复制');
        }
        break;
      case 'export-json': {
        const blob = new Blob([store.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vellum-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('备份已导出');
        break;
      }
      case 'clear-all':
        if (confirm('确定清空全部账单、分期和卡片数据吗？此操作无法撤销。')) {
          sound.playTear();
          store.clearAllData();
          ui.activeModal = null;
          showToast('已清空');
          renderAll();
        }
        break;
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'smart-capture-input') {
      ui.captureText = e.target.value;
      updateQuickPreviewOnly();
    } else if (e.target.id === 'draft-merchant-input') {
      draft.merchant = e.target.value;
      if (draft.type === 'expense' && draft.merchant.trim().length >= 2) {
        draft.category = inferCategory(draft.merchant, draft.category);
        const catBtn = document.getElementById('cat-select-btn');
        const cat = CATEGORIES[draft.category];
        if (catBtn && cat) catBtn.textContent = `${cat.symbol} ${cat.name} ▾`;
      }
    } else if (e.target.id === 'draft-coupon-input') {
      draft.couponSaved = e.target.value;
      draft.couponAuto = false;
    } else if (e.target.id === 'draft-cur-input') {
      const n = parseInt(e.target.value, 10);
      if (Number.isFinite(n)) {
        draft.currentPeriod = Math.min(draft.periods, Math.max(1, n));
        const remEl = document.getElementById('cur-remain-label');
        if (remEl) {
          remEl.textContent = `当前第几期${draft.currentPeriod === draft.periods ? '（最后一期）' : `（还剩 ${draft.periods - draft.currentPeriod} 期）`}`;
        }
        const hintEl = document.getElementById('pad-hint-label');
        if (hintEl && !draft.exprDisplay) {
          const base = draft.evaluatedAmount || 0;
          const isM = draft.instInputMode === 'monthly';
          const mVal = base > 0 ? (isM ? base : (base / draft.periods) + base * (draft.feeRate / 100)) : 0;
          const tVal = base > 0 ? (isM ? base * draft.periods : base) : 0;
          hintEl.textContent = isM
            ? `填每期月供 · 第${draft.currentPeriod}/${draft.periods}期 · 总¥${formatMoney(tVal)}`
            : `填商品总价 · 第${draft.currentPeriod}/${draft.periods}期 · 月供¥${mVal.toFixed(2)}`;
        }
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.id === 'smart-capture-input' && e.key === 'Enter') {
      e.preventDefault();
      confirmQuickCapture();
      return;
    }
    if (e.key === 'Escape' && ui.activeModal) {
      ui.activeModal = null;
      renderModal();
      return;
    }
    const inField = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!inField && ui.activeModal === 'keypad') {
      if (/^[0-9.+\-]$/.test(e.key)) handleKey(e.key);
      else if (e.key === 'Backspace') handleKey('BACK');
      else if (e.key === 'Enter' && draft.expr) submitDraft();
    }
  });

  document.addEventListener('submit', (e) => {
    if (e.target.id === 'budget-form') {
      e.preventDefault();
      const val = document.getElementById('budget-input')?.value;
      store.setBudget(val);
      sound.playStamp();
      ui.activeModal = null;
      showToast(Number(val) > 0 ? `月预算已设为 ¥${Number(val).toLocaleString()}` : '已关闭预算限制');
      renderAll();
    } else if (e.target.id === 'add-card-form') {
      e.preventDefault();
      const fd = new FormData(e.target);
      store.addCreditCard({
        bank: fd.get('name'),
        name: fd.get('name'),
        last4: fd.get('last4'),
        billingDay: fd.get('billingDay'),
        dueDay: fd.get('dueDay')
      });
      sound.playStamp();
      ui.activeModal = null;
      showToast('信用卡已添加');
      renderAll();
    } else if (e.target.id === 'edit-inst-form') {
      e.preventDefault();
      const fd = new FormData(e.target);
      store.updateInstallment(ui.editingInstId, {
        title: fd.get('title'),
        monthlyAmount: fd.get('monthlyAmount'),
        paidPeriods: fd.get('paidPeriods'),
        periods: fd.get('periods')
      });
      sound.playStamp();
      ui.activeModal = null;
      showToast('分期计划已更新');
      renderAll();
    }
  });
}

function registerSW() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

processURLShortcut();
setupEvents();
renderAll();
registerSW();
