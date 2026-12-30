/* ==========================================================================
   VELLUM · 素笺 — Main Application Controller
   Coordinates iPhone/iPad adaptive workbench, Braun keypad, Dynamic Capture,
   iOS Shortcut URL ingestion, CSV import, acoustic engine & tactile animations
   ========================================================================== */

import {
  CHANNELS,
  CATEGORIES,
  EDITIONS,
  SIMULATOR_PRESETS,
  getContextualQuickChips
} from './constants.js';
import { sound } from './sound.js';
import {
  parseSmartInput,
  safeEvalArithmetic,
  parseBillCSV,
  SAMPLE_BILL_CSV
} from './parser.js';
import { store, computeMonthSummary } from './store.js';
import { exportReceiptPoster, exportMonthlyPoster } from './poster.js';
import {
  renderLedgerView,
  renderJournalView,
  renderCreditView,
  renderAutoView,
  renderKeypadPanel,
  renderReceiptInspector,
  renderDesignStoryHTML,
  escapeHTML,
  formatMoney
} from './views.js';

const now = new Date();

const ui = {
  tab: 'ledger', // 'ledger' | 'journal' | 'credit' | 'auto'
  year: now.getFullYear(),
  month: now.getMonth(),
  channelFilter: 'all',
  searchQuery: '',
  journalDay: null,
  selectedTxId: null,
  lastPrintedId: null,
  workbenchMode: 'keypad', // 'keypad' | 'inspector'
  captureText: '',
  capturePreview: null,
  justCaptured: false,
  listening: false,
  activeModal: null // null | 'keypad' | 'inspector' | 'story' | 'budget' | 'add-card'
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
    channel: 'wechat',
    subPay: 'wechat',
    cardId: cards[0]?.id || '',
    category: 'dining',
    periods: 12,
    feeRate: 0,
    note: '',
    ...overrides
  };
}

let draft = createEmptyDraft();
let toastTimer = null;

function isWideWorkbench() {
  return window.matchMedia('(min-width: 1140px)').matches;
}

/* ==========================================================================
   Toast Feedback (Dynamic Island Pill)
   ========================================================================== */
function showToast(message) {
  const el = document.getElementById('island-toast');
  const txt = document.getElementById('island-toast-text');
  if (!el || !txt) return;
  txt.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 2600);
}

/* ==========================================================================
   Theme & Audio Synchronization
   ========================================================================== */
function applyThemeAndAudio(state) {
  document.documentElement.setAttribute('data-theme', state.theme || 'washi');
  const ed = EDITIONS.find((e) => e.id === state.theme) || EDITIONS[0];
  const meta = document.getElementById('theme-color-meta');
  if (meta) meta.setAttribute('content', ed.themeColor);
  sound.setEnabled(state.soundEnabled);

  document.querySelectorAll('[data-sound-indicator]').forEach((btn) => {
    btn.classList.toggle('active', state.soundEnabled);
    btn.setAttribute('title', state.soundEnabled ? '声学手感：开' : '声学手感：静音');
  });
}

/* ==========================================================================
   Rendering Orchestrator (Surgical + Full Sync)
   ========================================================================== */
function renderAll() {
  const state = store.getState();
  applyThemeAndAudio(state);

  // 1. Update Navigation Tabs (both iPhone Dock & iPad Rail)
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.navTab === ui.tab);
  });

  // 2. Render Main Stage View
  const stageBody = document.getElementById('stage-body');
  if (stageBody) {
    if (ui.tab === 'ledger') stageBody.innerHTML = renderLedgerView(state, ui);
    else if (ui.tab === 'journal') stageBody.innerHTML = renderJournalView(state, ui);
    else if (ui.tab === 'credit') stageBody.innerHTML = renderCreditView(state);
    else if (ui.tab === 'auto') stageBody.innerHTML = renderAutoView(state);
  }

  // 3. Render iPad Persistent Right Workbench
  renderWorkbench();

  // 4. Render Modal / Bottom Sheet if open
  renderModal();

  // Re-bind non-delegated file inputs (CSV / JSON)
  bindFileInputs();
}

function renderWorkbench() {
  const state = store.getState();
  const wbBody = document.getElementById('workbench-body');
  if (!wbBody) return;

  document.querySelectorAll('[data-wb-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.wbMode === ui.workbenchMode);
  });

  if (ui.workbenchMode === 'inspector') {
    const tx = state.transactions.find((t) => t.id === ui.selectedTxId) || state.transactions[0] || null;
    wbBody.innerHTML = renderReceiptInspector(tx, state.cards);
  } else {
    wbBody.innerHTML = renderKeypadPanel(state, draft);
  }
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
    titleEl.textContent = draft.editId ? '编辑小票' : '印刻一笔 · Braun 键盘';
    bodyEl.innerHTML = renderKeypadPanel(state, draft);
  } else if (ui.activeModal === 'inspector') {
    titleEl.textContent = '热敏小票检视';
    const tx = state.transactions.find((t) => t.id === ui.selectedTxId);
    bodyEl.innerHTML = renderReceiptInspector(tx, state.cards);
  } else if (ui.activeModal === 'story') {
    titleEl.textContent = '设计志 · Design Story';
    bodyEl.innerHTML = renderDesignStoryHTML();
  } else if (ui.activeModal === 'budget') {
    titleEl.textContent = '月度呼吸预算';
    bodyEl.innerHTML = `
      <form id="budget-form">
        <div class="field-group">
          <label class="field-label">每月计划可支配支出总额 (元)</label>
          <input class="field-input mono" id="budget-input" type="number" min="100" step="100" value="${state.monthlyBudget}" required />
          <span style="font-size:11.5px;color:var(--ink-3)">素笺会自动扣除待出账信用卡分期，为你换算出每日安心可花额度。</span>
        </div>
        <button type="submit" class="pill-action accent" style="width:100%;justify-content:center;height:42px">保存预算</button>
      </form>
    `;
  } else if (ui.activeModal === 'add-card') {
    titleEl.textContent = '添加信用卡 (自动算免息期)';
    bodyEl.innerHTML = `
      <form id="add-card-form">
        <div class="field-group">
          <label class="field-label">银行名称</label>
          <input class="field-input" name="bank" placeholder="如：招商银行 / 建设银行" required />
        </div>
        <div class="field-group">
          <label class="field-label">卡片昵称</label>
          <input class="field-input" name="name" placeholder="如：招行鸟白 / 建行大山白" required />
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
          <div class="field-group">
            <label class="field-label">尾号 4 位</label>
            <input class="field-input mono" name="last4" maxlength="4" placeholder="8888" required />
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
        <div class="field-group">
          <label class="field-label">授信额度 (元)</label>
          <input class="field-input mono" name="limit" type="number" step="1000" value="50000" />
        </div>
        <button type="submit" class="pill-action accent" style="width:100%;justify-content:center;height:42px">保存至卡包</button>
      </form>
    `;
  }
}

/* Surgically update only the Dynamic Capture Pill preview without disturbing IME focus or button clicks */
function updateCapturePreviewOnly() {
  const pill = document.getElementById('capture-pill');
  if (!pill) return;
  const existing = pill.querySelector('.capture-preview');
  const state = store.getState();
  const parsed = parseSmartInput(ui.captureText, state.cards);
  ui.capturePreview = parsed;

  if (!parsed) {
    if (existing) existing.remove();
    return;
  }

  const ch = CHANNELS[parsed.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[parsed.category] || CATEGORIES.dining;
  const card = state.cards.find((c) => c.id === parsed.cardId);
  const metaHtml = `
    <span class="micro-tag" style="background:${ch.soft};color:${ch.color};font-weight:600">${ch.name}</span>
    <span><strong>${escapeHTML(parsed.merchant)}</strong></span>
    <span class="micro-tag">${cat.symbol} ${cat.name}</span>
    ${parsed.couponSaved > 0 ? `<span class="micro-tag coupon">省 ¥${parsed.couponSaved}</span>` : ''}
    ${parsed.installmentPlan ? `<span class="micro-tag inst">${parsed.installmentPlan.periods}期 × ¥${parsed.installmentPlan.monthlyAmount}/月</span>` : ''}
    ${card ? `<span class="micro-tag">${escapeHTML(card.name)}</span>` : ''}
    <span class="preview-amount">${parsed.type === 'income' ? '+' : '¥'}${formatMoney(parsed.amount)}</span>
  `;

  if (existing) {
    const metaEl = existing.querySelector('.preview-meta');
    if (metaEl) metaEl.innerHTML = metaHtml;
  } else {
    pill.insertAdjacentHTML('beforeend', `
      <div class="capture-preview">
        <div class="preview-meta">${metaHtml}</div>
        <button class="stamp-inline-btn" data-action="confirm-capture">印刻</button>
      </div>
    `);
  }
}

/* Surgically refresh keypad surfaces (Workbench and/or Modal) */
function refreshKeypadSurfaces() {
  if (ui.activeModal === 'keypad') {
    const bodyEl = document.getElementById('sheet-body');
    if (bodyEl) bodyEl.innerHTML = renderKeypadPanel(store.getState(), draft);
  }
  if (isWideWorkbench() && ui.workbenchMode === 'keypad') {
    renderWorkbench();
  }
}

/* ==========================================================================
   Braun Keypad Logic (Supports live arithmetic like 42.5 - 10!)
   ========================================================================== */
function handleKeypadKey(key) {
  sound.playKey(key === 'BACK' ? 0.85 : 1);

  if (key === 'BACK') {
    draft.expr = draft.expr.slice(0, -1);
  } else if (key === '+' || key === '-') {
    if (!draft.expr) return;
    if (/[+\-]$/.test(draft.expr)) {
      draft.expr = draft.expr.slice(0, -1) + key;
    } else {
      draft.expr += key;
    }
  } else if (key === '.') {
    const lastSeg = draft.expr.split(/[+\-]/).pop() || '';
    if (lastSeg.includes('.')) return;
    draft.expr += lastSeg === '' ? '0.' : '.';
  } else {
    // Digit 0-9
    const lastSeg = draft.expr.split(/[+\-]/).pop() || '';
    if (lastSeg.includes('.') && lastSeg.split('.')[1].length >= 2) return;
    if (draft.expr.length >= 14) return;
    draft.expr = draft.expr === '0' ? key : draft.expr + key;
  }

  const val = safeEvalArithmetic(draft.expr);
  draft.evaluatedAmount = val || 0;

  if (/[+\-]/.test(draft.expr) && val !== null) {
    draft.exprDisplay = `= ¥${formatMoney(val)}`;
    // Clever touch: if user typed "42.5-10" for a delivery coupon, hint coupon auto-fill!
    const subMatch = draft.expr.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
    if (subMatch && !draft.couponSaved) {
      draft.couponSaved = subMatch[2];
    }
  } else {
    draft.exprDisplay = '';
  }

  refreshKeypadSurfaces();
}

function submitDraft() {
  const val = safeEvalArithmetic(draft.expr);
  if (!val || val <= 0) {
    sound.playDetent();
    showToast('请先输入金额');
    return;
  }

  const state = store.getState();
  const isInst = draft.channel === 'installment';
  const couponVal = parseFloat(draft.couponSaved) || 0;

  if (draft.editId) {
    store.updateTransaction(draft.editId, {
      type: draft.type,
      amount: val,
      couponSaved: couponVal,
      channel: draft.channel,
      subPay: (draft.channel === 'meituan' || draft.channel === 'taobao_flash') ? draft.subPay : '',
      cardId: (draft.channel === 'credit' || draft.channel === 'installment') ? draft.cardId : '',
      category: draft.type === 'income' ? 'income' : draft.category,
      merchant: draft.merchant.trim() || CHANNELS[draft.channel]?.name || '日常消费'
    });
    sound.playStamp();
    showToast('小票已更新');
    draft = createEmptyDraft();
    ui.activeModal = null;
    renderAll();
    return;
  }

  let installmentPlan = null;
  let finalAmount = val;
  if (isInst) {
    const monthly = Math.round(((val / draft.periods) + val * (draft.feeRate / 100)) * 100) / 100;
    installmentPlan = {
      totalAmount: val,
      periods: draft.periods,
      feeRate: draft.feeRate,
      monthlyAmount: monthly
    };
    finalAmount = monthly;
  }

  const tx = store.addTransaction({
    type: draft.type,
    amount: finalAmount,
    couponSaved: couponVal,
    channel: draft.channel,
    subPay: (draft.channel === 'meituan' || draft.channel === 'taobao_flash') ? draft.subPay : '',
    cardId: (draft.channel === 'credit' || draft.channel === 'installment') ? (draft.cardId || state.cards[0]?.id || '') : '',
    category: draft.type === 'income' ? 'income' : draft.category,
    merchant: draft.merchant.trim() || CHANNELS[draft.channel]?.name || '日常消费',
    note: draft.note || (couponVal > 0 ? `抵扣省下 ¥${couponVal}` : ''),
    installmentPlan,
    source: 'manual'
  });

  sound.playStamp();
  ui.lastPrintedId = tx.id;
  ui.selectedTxId = tx.id;
  ui.year = new Date().getFullYear();
  ui.month = new Date().getMonth();
  draft = createEmptyDraft({ channel: draft.channel, cardId: draft.cardId });
  ui.activeModal = null;

  showToast(
    isInst
      ? `已建立 ${installmentPlan.periods} 期分期 · 每月 ¥${formatMoney(finalAmount)}`
      : `已印刻小票 · ${tx.merchant} ¥${formatMoney(tx.amount)}`
  );

  renderAll();
  setTimeout(() => { ui.lastPrintedId = null; }, 900);
}

/* ==========================================================================
   Dynamic Capture Pill Actions (NLP, Clipboard, Voice, Simulator, URL)
   ========================================================================== */
function confirmDynamicCapture() {
  const parsed = ui.capturePreview || parseSmartInput(ui.captureText, store.getState().cards);
  if (!parsed) {
    showToast('未能识别金额，试试输入如「美团外卖 麦当劳 32 微信」');
    return;
  }

  const tx = store.addTransaction({
    ...parsed,
    source: 'nlp'
  });

  sound.playStamp();
  ui.captureText = '';
  ui.capturePreview = null;
  ui.lastPrintedId = tx.id;
  ui.selectedTxId = tx.id;
  ui.year = new Date().getFullYear();
  ui.month = new Date().getMonth();

  showToast(`已无感印刻 · ${tx.merchant} ¥${formatMoney(tx.amount)}`);
  renderAll();
  setTimeout(() => { ui.lastPrintedId = null; }, 900);
}

async function handleClipboardCapture() {
  sound.playDetent();
  try {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      throw new Error('no-clipboard');
    }
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) {
      showToast('剪贴板为空，请先复制账单通知或银行短信');
      return;
    }
    triggerDynamicFeed(text);
  } catch {
    const input = document.getElementById('smart-capture-input');
    if (input) {
      input.focus();
      showToast('请长按输入框直接粘贴账单文本即可秒识别');
    }
  }
}

function triggerDynamicFeed(rawText) {
  ui.tab = 'ledger';
  ui.captureText = rawText;
  ui.capturePreview = parseSmartInput(rawText, store.getState().cards);
  ui.justCaptured = true;
  sound.playCapture();
  renderAll();
  setTimeout(() => {
    ui.justCaptured = false;
    const pill = document.getElementById('capture-pill');
    if (pill) pill.classList.remove('capturing');
  }, 600);
  if (ui.capturePreview) {
    showToast(`已识别 ${CHANNELS[ui.capturePreview.channel]?.name} · 轻点「印刻」落账`);
  }
}

function handleVoiceCapture() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    showToast('当前浏览器不支持网页语音，请使用 iOS 键盘听写麦克风');
    const input = document.getElementById('smart-capture-input');
    if (input) input.focus();
    return;
  }

  sound.playDetent();
  const recog = new SR();
  recog.lang = 'zh-CN';
  recog.interimResults = false;
  recog.maxAlternatives = 1;

  ui.listening = true;
  renderAll();

  recog.onresult = (e) => {
    const transcript = e.results?.[0]?.[0]?.transcript || '';
    ui.listening = false;
    if (transcript) {
      triggerDynamicFeed(transcript);
    } else {
      renderAll();
    }
  };
  recog.onerror = () => {
    ui.listening = false;
    renderAll();
    showToast('未听清语音，请重试或直接输入');
  };
  recog.onend = () => {
    if (ui.listening) {
      ui.listening = false;
      renderAll();
    }
  };
  recog.start();
}

/* iOS Shortcut URL Scheme Auto-Capture on Load */
function processURLShortcut() {
  const params = new URLSearchParams(window.location.search);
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
        merchant: params.get('merchant') || '快捷指令自动记账',
        note: params.get('note') || '来自 iOS 快捷指令',
        source: 'shortcut'
      };
    }
  }

  // Clean URL immediately so refresh does not duplicate
  const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.hash}`;
  window.history.replaceState({}, document.title, cleanUrl);

  if (!parsed) return;

  if (autosave) {
    const tx = store.addTransaction({ ...parsed, source: 'shortcut' });
    ui.lastPrintedId = tx.id;
    ui.selectedTxId = tx.id;
    setTimeout(() => {
      showToast(`快捷指令已自动印刻 · ${tx.merchant} ¥${formatMoney(tx.amount)}`);
    }, 350);
  } else {
    ui.captureText = rawText || `${parsed.merchant} ${parsed.amount}`;
    ui.capturePreview = parsed;
    ui.justCaptured = true;
    setTimeout(() => {
      showToast(`已捕获 iOS 快捷指令 · 点「印刻」确认`);
    }, 350);
  }
}

/* ==========================================================================
   File Input Bindings (Alipay/WeChat CSV & JSON Backup)
   ========================================================================== */
function bindFileInputs() {
  const csvInput = document.getElementById('csv-file-input');
  if (csvInput && !csvInput.dataset.bound) {
    csvInput.dataset.bound = '1';
    csvInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const { sourceKind, items } = parseBillCSV(buf, file.name);
        if (items.length === 0) {
          showToast('文件中未解析到有效收支记录');
          return;
        }
        const added = store.bulkImportTransactions(items);
        sound.playStamp();
        ui.tab = 'ledger';
        showToast(`已从${sourceKind === 'wechat' ? '微信' : '支付宝'}账单导入 ${added} 笔新记录`);
        renderAll();
      } catch (err) {
        showToast(err.message || 'CSV 解析失败');
      }
      csvInput.value = '';
    });
  }

  const dropzone = document.getElementById('csv-dropzone');
  if (dropzone && !dropzone.dataset.bound) {
    dropzone.dataset.bound = '1';
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const { sourceKind, items } = parseBillCSV(buf, file.name);
        const added = store.bulkImportTransactions(items);
        sound.playStamp();
        ui.tab = 'ledger';
        showToast(`已导入 ${added} 笔${sourceKind === 'wechat' ? '微信' : '支付宝'}记录`);
        renderAll();
      } catch (err) {
        showToast(err.message || '拖拽解析失败');
      }
    });
  }

  const jsonInput = document.getElementById('json-import-input');
  if (jsonInput && !jsonInput.dataset.bound) {
    jsonInput.dataset.bound = '1';
    jsonInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        store.importJSON(text);
        sound.playStamp();
        showToast('备份已成功恢复');
        renderAll();
      } catch (err) {
        showToast(err.message || '恢复备份失败');
      }
      jsonInput.value = '';
    });
  }
}

/* ==========================================================================
   Global Event Delegation
   ========================================================================== */
function setupEventListeners() {
  // Prevent input blur layout jitter when tapping inline Stamp button
  document.addEventListener('mousedown', (e) => {
    if (e.target.closest('[data-action="confirm-capture"]')) {
      e.preventDefault();
    }
  });

  // Click delegation
  document.addEventListener('click', async (e) => {
    // 1. Keypad numeric / operator buttons
    const keyBtn = e.target.closest('[data-key]');
    if (keyBtn) {
      handleKeypadKey(keyBtn.dataset.key);
      return;
    }

    // 2. Navigation tabs (iPhone Dock & iPad Rail)
    const navBtn = e.target.closest('[data-nav-tab]');
    if (navBtn) {
      sound.playDetent();
      ui.tab = navBtn.dataset.navTab;
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 3. iPad Workbench mode switcher
    const wbBtn = e.target.closest('[data-wb-mode]');
    if (wbBtn) {
      sound.playDetent();
      ui.workbenchMode = wbBtn.dataset.wbMode;
      renderWorkbench();
      return;
    }

    // 4. Close backdrop on outside click
    if (e.target.id === 'sheet-backdrop') {
      ui.activeModal = null;
      renderModal();
      return;
    }

    // 5. Data-action dispatch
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
        if (isWideWorkbench()) {
          ui.workbenchMode = 'keypad';
          renderWorkbench();
          showToast('右侧博朗印刻台已就绪');
        } else {
          ui.activeModal = 'keypad';
          renderModal();
        }
        break;

      case 'open-installment-keypad':
        sound.playDetent();
        draft = createEmptyDraft({ channel: 'installment', category: 'shopping', periods: 12, feeRate: 0 });
        if (isWideWorkbench()) {
          ui.workbenchMode = 'keypad';
          renderWorkbench();
        } else {
          ui.activeModal = 'keypad';
          renderModal();
        }
        break;

      case 'open-story':
        sound.playDetent();
        ui.activeModal = 'story';
        renderModal();
        break;

      case 'open-budget-modal':
        sound.playDetent();
        ui.activeModal = 'budget';
        renderModal();
        break;

      case 'open-add-card':
        sound.playDetent();
        ui.activeModal = 'add-card';
        renderModal();
        break;

      case 'cycle-theme': {
        sound.playDetent();
        const cur = store.getState().theme;
        const idx = EDITIONS.findIndex((x) => x.id === cur);
        const next = EDITIONS[(idx + 1) % EDITIONS.length];
        store.setTheme(next.id);
        showToast(`已切换材质：${next.name} · ${next.en}`);
        renderAll();
        break;
      }

      case 'set-theme': {
        sound.playDetent();
        const next = EDITIONS.find((x) => x.id === actEl.dataset.theme);
        if (next) {
          store.setTheme(next.id);
          showToast(`已切换材质：${next.name}`);
          renderAll();
        }
        break;
      }

      case 'toggle-sound': {
        const next = !store.getState().soundEnabled;
        store.setSoundEnabled(next);
        if (next) sound.playDetent();
        showToast(next ? '已开启博朗机械声学手感' : '已切换为静默模式');
        renderAll();
        break;
      }

      case 'prev-month':
        sound.playDetent();
        if (ui.month === 0) { ui.year -= 1; ui.month = 11; }
        else ui.month -= 1;
        ui.journalDay = null;
        renderAll();
        break;

      case 'next-month':
        sound.playDetent();
        if (ui.month === 11) { ui.year += 1; ui.month = 0; }
        else ui.month += 1;
        ui.journalDay = null;
        renderAll();
        break;

      case 'filter-channel':
        sound.playDetent();
        ui.channelFilter = actEl.dataset.channel;
        renderAll();
        break;

      case 'quick-chip': {
        sound.playDetent();
        const chips = getContextualQuickChips();
        const chip = chips[Number(actEl.dataset.chipIdx)];
        if (!chip) break;
        draft = createEmptyDraft({
          channel: chip.channel,
          category: chip.category,
          merchant: chip.merchant,
          expr: chip.hintAmount || '',
          evaluatedAmount: parseFloat(chip.hintAmount) || 0
        });
        if (isWideWorkbench()) {
          ui.workbenchMode = 'keypad';
          renderWorkbench();
          showToast(`已预填「${chip.label}」，直接印刻或微调金额`);
        } else {
          ui.activeModal = 'keypad';
          renderModal();
        }
        break;
      }

      case 'paste-clipboard':
        await handleClipboardCapture();
        break;

      case 'voice-capture':
        handleVoiceCapture();
        break;

      case 'confirm-capture':
        confirmDynamicCapture();
        break;

      case 'inspect-tx': {
        sound.playDetent();
        const id = actEl.dataset.txId;
        ui.selectedTxId = id;
        if (isWideWorkbench()) {
          ui.workbenchMode = 'inspector';
          renderAll();
        } else {
          ui.activeModal = 'inspector';
          renderModal();
        }
        break;
      }

      case 'edit-tx': {
        sound.playDetent();
        const tx = store.getState().transactions.find((t) => t.id === actEl.dataset.txId);
        if (!tx) break;
        draft = createEmptyDraft({
          editId: tx.id,
          type: tx.type,
          expr: String(tx.amount),
          evaluatedAmount: tx.amount,
          merchant: tx.merchant,
          couponSaved: tx.couponSaved || '',
          channel: tx.channel,
          subPay: tx.subPay || 'wechat',
          cardId: tx.cardId || store.getState().cards[0]?.id || '',
          category: tx.category
        });
        if (isWideWorkbench()) {
          ui.workbenchMode = 'keypad';
          renderWorkbench();
        } else {
          ui.activeModal = 'keypad';
          renderModal();
        }
        break;
      }

      case 'tear-tx': {
        const id = actEl.dataset.txId;
        sound.playTear();
        ui.activeModal = null;
        renderModal();
        const rowEl = document.querySelector(`.tx-row[data-tx-id="${id}"]`);
        if (rowEl) {
          rowEl.classList.add('tearing');
          setTimeout(() => {
            store.deleteTransaction(id);
            if (ui.selectedTxId === id) ui.selectedTxId = null;
            showToast('小票已撕毁移除');
            renderAll();
          }, 360);
        } else {
          store.deleteTransaction(id);
          if (ui.selectedTxId === id) ui.selectedTxId = null;
          showToast('小票已撕毁移除');
          renderAll();
        }
        break;
      }

      case 'export-receipt-poster': {
        sound.playDetent();
        const tx = store.getState().transactions.find((t) => t.id === actEl.dataset.txId);
        if (!tx) break;
        showToast('正在生成高清热敏小票海报…');
        const ok = await exportReceiptPoster(tx, store.getState().cards);
        if (ok) showToast('小票海报已就绪');
        break;
      }

      case 'export-monthly-poster': {
        sound.playDetent();
        const summary = computeMonthSummary(store.getState(), ui.year, ui.month);
        showToast('正在排版月度手账志海报…');
        const ok = await exportMonthlyPoster(summary, ui.year, ui.month);
        if (ok) showToast('月度手账志已保存');
        break;
      }

      case 'select-journal-day': {
        sound.playDetent();
        const d = Number(actEl.dataset.day);
        ui.journalDay = ui.journalDay === d ? null : d;
        renderAll();
        break;
      }

      /* Draft controls */
      case 'draft-type':
        sound.playDetent();
        draft.type = actEl.dataset.type;
        if (draft.type === 'income') draft.category = 'income';
        else if (draft.category === 'income') draft.category = 'dining';
        refreshKeypadSurfaces();
        break;

      case 'draft-channel':
        sound.playDetent();
        draft.channel = actEl.dataset.channel;
        if (draft.channel === 'meituan' || draft.channel === 'taobao_flash') {
          draft.category = 'delivery';
        }
        refreshKeypadSurfaces();
        break;

      case 'draft-subpay':
        sound.playDetent();
        draft.subPay = actEl.dataset.subpay;
        refreshKeypadSurfaces();
        break;

      case 'draft-card':
        sound.playDetent();
        draft.cardId = actEl.dataset.cardId;
        refreshKeypadSurfaces();
        break;

      case 'draft-periods':
        sound.playDetent();
        draft.periods = Number(actEl.dataset.periods);
        refreshKeypadSurfaces();
        break;

      case 'draft-feerate':
        sound.playDetent();
        draft.feeRate = Number(actEl.dataset.rate);
        refreshKeypadSurfaces();
        break;

      case 'draft-category':
        sound.playDetent();
        draft.category = actEl.dataset.category;
        refreshKeypadSurfaces();
        break;

      case 'submit-draft':
        submitDraft();
        break;

      /* Installment & Card Actions */
      case 'advance-installment': {
        const tx = store.advanceInstallment(actEl.dataset.instId);
        if (tx) {
          sound.playStamp();
          showToast(`已入账：${tx.merchant}`);
          renderAll();
        }
        break;
      }

      case 'settle-installment':
        sound.playStamp();
        store.settleInstallment(actEl.dataset.instId);
        showToast('已标记为提前结清');
        renderAll();
        break;

      case 'delete-installment':
        sound.playTear();
        store.deleteInstallment(actEl.dataset.instId);
        showToast('分期记录已移除');
        renderAll();
        break;

      case 'delete-card':
        sound.playTear();
        store.deleteCreditCard(actEl.dataset.cardId);
        showToast('信用卡已从卡包移除');
        renderAll();
        break;

      /* Automation Hub Actions */
      case 'run-simulator': {
        const preset = SIMULATOR_PRESETS[Number(actEl.dataset.simIdx)];
        if (preset) triggerDynamicFeed(preset.text);
        break;
      }

      case 'copy-text': {
        sound.playDetent();
        const text = actEl.dataset.copy;
        try {
          await navigator.clipboard.writeText(text);
          showToast('协议地址已复制，去「快捷指令」粘贴即可');
        } catch {
          showToast('请长按上方代码框手动复制');
        }
        break;
      }

      case 'import-sample-csv': {
        const encoder = new TextEncoder();
        const buf = encoder.encode(SAMPLE_BILL_CSV).buffer;
        const { items } = parseBillCSV(buf, 'alipay_sample.csv');
        const added = store.bulkImportTransactions(items);
        sound.playStamp();
        ui.tab = 'ledger';
        showToast(added > 0 ? `已体验导入 ${added} 笔支付宝示例账单` : '示例账单已导入过（已自动去重）');
        renderAll();
        break;
      }

      case 'export-json': {
        sound.playDetent();
        const blob = new Blob([store.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vellum-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('本地账本 JSON 备份已导出');
        break;
      }

      case 'dismiss-demo':
        sound.playDetent();
        store.dismissDemoBanner();
        renderAll();
        break;

      case 'start-fresh':
        if (confirm('确定清空体验数据并开始你的专属空白手账吗？')) {
          sound.playTear();
          store.clearDemoAndStartFresh();
          ui.selectedTxId = null;
          showToast('纸面已清空，欢迎开启你的真实手账');
          renderAll();
        }
        break;

      case 'restore-demo':
        sound.playStamp();
        store.restoreDemoData();
        ui.tab = 'ledger';
        showToast('已恢复体验示例手账');
        renderAll();
        break;
    }
  });

  // Live Input listeners (Surgical — zero focus loss!)
  document.addEventListener('input', (e) => {
    if (e.target.id === 'smart-capture-input') {
      ui.captureText = e.target.value;
      updateCapturePreviewOnly();
    } else if (e.target.id === 'draft-merchant-input') {
      draft.merchant = e.target.value;
    } else if (e.target.id === 'draft-coupon-input') {
      draft.couponSaved = e.target.value;
    }
  });

  // Enter key inside Smart Capture Pill immediately stamps!
  document.addEventListener('keydown', (e) => {
    if (e.target.id === 'smart-capture-input' && e.key === 'Enter') {
      e.preventDefault();
      confirmDynamicCapture();
      return;
    }
    if (e.key === 'Escape' && ui.activeModal) {
      ui.activeModal = null;
      renderModal();
      return;
    }
    // Physical keyboard support for iPad Magic Keyboard & Desktop
    const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (!inField) {
      if (e.key.toLowerCase() === 'n' && !ui.activeModal) {
        e.preventDefault();
        draft = createEmptyDraft();
        if (isWideWorkbench()) {
          ui.workbenchMode = 'keypad';
          renderWorkbench();
        } else {
          ui.activeModal = 'keypad';
          renderModal();
        }
      } else if (ui.activeModal === 'keypad' || (isWideWorkbench() && ui.workbenchMode === 'keypad')) {
        if (/^[0-9.+\-]$/.test(e.key)) {
          handleKeypadKey(e.key);
        } else if (e.key === 'Backspace') {
          handleKeypadKey('BACK');
        } else if (e.key === 'Enter' && draft.expr) {
          submitDraft();
        }
      }
    }
  });

  // Form submissions (Budget & Add Card)
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'budget-form') {
      e.preventDefault();
      const val = document.getElementById('budget-input')?.value;
      store.setBudget(val);
      sound.playStamp();
      ui.activeModal = null;
      showToast(`月度预算已更新为 ¥${Number(val).toLocaleString()}`);
      renderAll();
    } else if (e.target.id === 'add-card-form') {
      e.preventDefault();
      const fd = new FormData(e.target);
      store.addCreditCard({
        bank: fd.get('bank'),
        name: fd.get('name'),
        last4: fd.get('last4'),
        billingDay: fd.get('billingDay'),
        dueDay: fd.get('dueDay'),
        limit: fd.get('limit')
      });
      sound.playStamp();
      ui.activeModal = null;
      showToast('新信用卡已加入卡包并计算免息期');
      renderAll();
    }
  });

  // Responsive breakpoint listener (syncs iPad rotation)
  window.matchMedia('(min-width: 1140px)').addEventListener('change', () => {
    if (isWideWorkbench() && (ui.activeModal === 'keypad' || ui.activeModal === 'inspector')) {
      ui.activeModal = null;
    }
    renderAll();
  });
}

/* ==========================================================================
   Service Worker Registration (Offline-First GitHub Pages PWA)
   ========================================================================== */
function registerSW() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

/* ==========================================================================
   Boot
   ========================================================================== */
function init() {
  processURLShortcut();
  setupEventListeners();
  renderAll();
  registerSW();
}

init();
