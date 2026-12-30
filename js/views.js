/* ==========================================================================
   VELLUM · 素笺 — Modular Pure View Renderers
   Covers: Ledger Feed, Insights Journal, Credit & Installments, Automation Hub,
           Braun Tactile Keypad, Perforated Receipt Inspector & Design Story
   ========================================================================== */

import {
  CHANNELS,
  CHANNEL_LIST,
  CATEGORIES,
  CATEGORY_LIST,
  SUB_PAY_RAILS,
  EDITIONS,
  DESIGN_STORY_CHAPTERS,
  SIMULATOR_PRESETS,
  getContextualQuickChips
} from './constants.js';
import {
  computeMonthSummary,
  computeCardGraceInfo,
  computeInstallmentWaterfall
} from './store.js';

export function escapeHTML(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatMoney(n) {
  const num = Number(n) || 0;
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function splitMoneyParts(n) {
  const [intPart, decPart] = formatMoney(n).split('.');
  return { intPart, decPart: '.' + (decPart || '00') };
}

function getThermalAgeClass(isoDate) {
  const now = new Date();
  const d = new Date(isoDate);
  const diffDays = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (diffDays <= 0) return 'age-fresh';
  if (diffDays <= 4) return 'age-recent';
  return 'age-archival';
}

function formatDayHeading(isoDate) {
  const d = new Date(isoDate);
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const yestStr = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const curStr = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  let label = `${d.getMonth() + 1}月${d.getDate()}日`;
  if (curStr === todayStr) label = `今日 · ${label}`;
  else if (curStr === yestStr) label = `昨日 · ${label}`;

  return { label, weekday: weekdays[d.getDay()] };
}

function formatTimeHM(isoDate) {
  const d = new Date(isoDate);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ==========================================================================
   TAB 1: 手账 · LEDGER VIEW
   ========================================================================== */
export function renderLedgerView(state, ui) {
  const summary = computeMonthSummary(state, ui.year, ui.month);
  const edition = EDITIONS.find((e) => e.id === state.theme) || EDITIONS[0];
  const { intPart, decPart } = splitMoneyParts(summary.expense);
  const spentPct = Math.min(100, (summary.expense / Math.max(1, summary.budget)) * 100);
  const unbookedInstPct = Math.min(100 - spentPct, (summary.remainingUnbookedInst / Math.max(1, summary.budget)) * 100);
  const quickChips = getContextualQuickChips();

  // Filter transactions by active channel & optional selected day from journal
  let filtered = summary.txs;
  if (ui.channelFilter !== 'all') {
    filtered = filtered.filter((t) => t.channel === ui.channelFilter);
  }
  if (ui.searchQuery) {
    const q = ui.searchQuery.toLowerCase();
    filtered = filtered.filter((t) =>
      t.merchant.toLowerCase().includes(q) ||
      (t.note || '').toLowerCase().includes(q) ||
      (CHANNELS[t.channel]?.name || '').includes(q)
    );
  }

  // Group by YYYY-MM-DD
  const groups = [];
  const map = new Map();
  for (const tx of filtered) {
    const d = new Date(tx.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!map.has(key)) {
      const g = { key, date: tx.date, items: [], expenseTotal: 0 };
      map.set(key, g);
      groups.push(g);
    }
    const grp = map.get(key);
    grp.items.push(tx);
    if (tx.type === 'expense') grp.expenseTotal += tx.amount;
  }

  const demoStrip = state.isDemo && !state.demoDismissed ? `
    <div class="demo-strip">
      <span>当前展示 <strong>体验手账</strong> · 感受热敏油墨与分期透视</span>
      <div class="demo-strip-actions">
        <button class="text-link-btn" data-action="start-fresh">清空开始记账</button>
        <button class="mini-pill-btn" data-action="dismiss-demo" aria-label="关闭提示">稍后</button>
      </div>
    </div>
  ` : '';

  return `
    ${demoStrip}

    <!-- Act I: Liquid Glass Dynamic Capture Pill -->
    <section class="capture-pill ${ui.justCaptured ? 'capturing' : ''}" id="capture-pill">
      <div class="capture-row">
        <span class="capture-led" aria-hidden="true"></span>
        <input
          id="smart-capture-input"
          class="capture-input"
          type="text"
          autocomplete="off"
          value="${escapeHTML(ui.captureText)}"
          placeholder="一句话或粘贴账单：如「美团外卖 麦当劳 42 减10 微信」"
        />
        <div class="capture-tools">
          <button class="mini-pill-btn" data-action="paste-clipboard" title="读取剪贴板账单或短信">
            粘贴识别
          </button>
          <button class="mini-pill-btn ${ui.listening ? 'listening' : ''}" data-action="voice-capture" title="语音一句话记账">
            ${ui.listening ? '聆听中…' : '语音'}
          </button>
        </div>
      </div>
      ${ui.capturePreview ? renderCapturePreview(ui.capturePreview, state.cards) : ''}
    </section>

    <!-- Zero-Think Time-of-Day Context Chips -->
    <div class="quick-chips-row" aria-label="时段快捷预填">
      ${quickChips.map((chip, idx) => {
        const ch = CHANNELS[chip.channel];
        return `
          <button class="context-chip" data-action="quick-chip" data-chip-idx="${idx}">
            <span class="ch-dot" style="background:${ch.color}"></span>
            <span>${escapeHTML(chip.label)}</span>
            ${chip.hintAmount ? `<span class="mono" style="opacity:0.55">¥${chip.hintAmount}</span>` : ''}
          </button>
        `;
      }).join('')}
    </div>

    <!-- Act III: Swiss Safe-to-Spend Horizon -->
    <section class="horizon-card">
      <div class="horizon-top">
        <div class="month-stepper">
          <button data-action="prev-month" aria-label="上个月">‹</button>
          <span class="mono">${ui.year}.${String(ui.month + 1).padStart(2, '0')}</span>
          <button data-action="next-month" aria-label="下个月">›</button>
        </div>
        <button class="edition-tag" data-action="open-budget-modal" title="调整月度预算">
          ${edition.en} · 预算 ¥${summary.budget.toLocaleString()}
        </button>
      </div>

      <div class="horizon-hero">
        <div>
          <div class="horizon-label">
            <span>${ui.month + 1}月实付流动</span>
            ${summary.income > 0 ? `<span class="mono" style="color:var(--positive)">+${formatMoney(summary.income)}</span>` : ''}
          </div>
          <div class="horizon-amount">
            <span class="yen">¥</span>${intPart}<span class="cents">${decPart}</span>
          </div>
        </div>
        <div class="horizon-daily-box">
          <div class="horizon-daily-val">¥${Math.round(summary.dailySafeToSpend)}<span style="font-size:11px;font-weight:400;color:var(--ink-3)">/日</span></div>
          <div class="horizon-daily-sub">今日呼吸余量 · 余 ${summary.remainingDays} 天</div>
        </div>
      </div>

      <div class="meter-wrap">
        <div class="meter-track" title="实付支出 + 待出账分期 vs 月度预算">
          <div class="meter-seg-spent" style="width:${spentPct.toFixed(1)}%"></div>
          <div class="meter-seg-inst" style="width:${unbookedInstPct.toFixed(1)}%"></div>
          <div class="meter-today-marker" style="left:${summary.monthProgressPct.toFixed(1)}%" title="本月时间进度"></div>
        </div>
        <div class="meter-legend">
          <div style="display:flex;gap:12px;flex-wrap:wrap">
            <span class="legend-item"><span class="legend-swatch" style="background:var(--ink-1)"></span>已支出 ${Math.round(spentPct)}%</span>
            ${summary.remainingUnbookedInst > 0 ? `<span class="legend-item"><span class="legend-swatch" style="background:var(--accent)"></span>待出账分期 ¥${Math.round(summary.remainingUnbookedInst)}</span>` : ''}
          </div>
          <span class="mono">余量 ¥${Math.round(summary.safeRemaining).toLocaleString()}</span>
        </div>
      </div>

      <div class="horizon-metrics-grid">
        <div class="h-metric">
          <span class="h-metric-k">小票笔数</span>
          <span class="h-metric-v">${summary.txs.length} 枚</span>
        </div>
        <div class="h-metric">
          <span class="h-metric-k">神券/闪购已省</span>
          <span class="h-metric-v saved">¥${formatMoney(summary.couponSaved)}</span>
        </div>
        <div class="h-metric">
          <span class="h-metric-k">本月分期固定项</span>
          <span class="h-metric-v">¥${Math.round(summary.committedInstallments).toLocaleString()}</span>
        </div>
      </div>
    </section>

    <!-- Channel Filter Strip -->
    <div class="filter-strip" role="tablist" aria-label="按支付方式筛选">
      <button class="filter-pill ${ui.channelFilter === 'all' ? 'active' : ''}" data-action="filter-channel" data-channel="all">
        全部渠道 <span class="count-badge">${summary.txs.length}</span>
      </button>
      ${CHANNEL_LIST.map((ch) => {
        const cnt = summary.txs.filter((t) => t.channel === ch.id).length;
        return `
          <button class="filter-pill ${ui.channelFilter === ch.id ? 'active' : ''}" data-action="filter-channel" data-channel="${ch.id}">
            <span style="width:7px;height:7px;border-radius:50%;background:${ch.color}"></span>
            ${ch.short}
            ${cnt > 0 ? `<span class="count-badge">${cnt}</span>` : ''}
          </button>
        `;
      }).join('')}
    </div>

    <!-- Archival Receipt Stream -->
    ${groups.length === 0 ? `
      <div class="empty-state">
        <div class="serif">纸面尚白，静候第一笔生活温度</div>
        <p style="font-size:12.5px;margin:8px 0 16px">点击下方橙色印刻键，或在顶部直接输入「美团外卖 32 微信」</p>
        <button class="pill-action accent" data-action="open-keypad">+ 印刻第一枚小票</button>
      </div>
    ` : groups.map((grp) => {
      const heading = formatDayHeading(grp.date);
      return `
        <section class="day-group">
          <div class="day-header">
            <div class="day-title">
              <span class="day-date-serif">${heading.label}</span>
              <span class="day-weekday">${heading.weekday}</span>
            </div>
            <span class="day-total">¥${formatMoney(grp.expenseTotal)}</span>
          </div>
          <div class="receipt-stack">
            ${grp.items.map((tx) => renderTransactionRow(tx, state.cards, ui)).join('')}
          </div>
        </section>
      `;
    }).join('')}
  `;
}

function renderCapturePreview(p, cards) {
  const ch = CHANNELS[p.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[p.category] || CATEGORIES.dining;
  const card = cards.find((c) => c.id === p.cardId);
  return `
    <div class="capture-preview">
      <div class="preview-meta">
        <span class="micro-tag" style="background:${ch.soft};color:${ch.color};font-weight:600">${ch.name}</span>
        <span><strong>${escapeHTML(p.merchant)}</strong></span>
        <span class="micro-tag">${cat.symbol} ${cat.name}</span>
        ${p.couponSaved > 0 ? `<span class="micro-tag coupon">省 ¥${p.couponSaved}</span>` : ''}
        ${p.installmentPlan ? `<span class="micro-tag inst">${p.installmentPlan.periods}期 × ¥${p.installmentPlan.monthlyAmount}/月</span>` : ''}
        ${card ? `<span class="micro-tag">${escapeHTML(card.name)}</span>` : ''}
        <span class="preview-amount">${p.type === 'income' ? '+' : '¥'}${formatMoney(p.amount)}</span>
      </div>
      <button class="stamp-inline-btn" data-action="confirm-capture">印刻</button>
    </div>
  `;
}

function renderTransactionRow(tx, cards, ui) {
  const ch = CHANNELS[tx.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[tx.category] || CATEGORIES.dining;
  const card = cards.find((c) => c.id === tx.cardId);
  const subRail = SUB_PAY_RAILS.find((r) => r.id === tx.subPay);
  const ageClass = getThermalAgeClass(tx.date);
  const isJustPrinted = ui.lastPrintedId === tx.id;
  const isSelected = ui.selectedTxId === tx.id;

  return `
    <article
      class="tx-row ${ageClass} ${isJustPrinted ? 'just-printed' : ''} ${isSelected ? 'selected' : ''}"
      data-action="inspect-tx"
      data-tx-id="${tx.id}"
    >
      <div class="ch-sigil" style="background:${ch.soft};color:${ch.color}">
        ${ch.svg}
      </div>
      <div class="tx-info">
        <div class="tx-title-line">
          <span class="tx-merchant">${escapeHTML(tx.merchant)}</span>
        </div>
        <div class="tx-sub-line">
          <span>${ch.short}${subRail ? ' · ' + subRail.label.replace('扣款', '') : ''}${card ? ' · ' + escapeHTML(card.name) : ''}</span>
          <span class="micro-tag">${cat.symbol} ${cat.name}</span>
          ${tx.couponSaved > 0 ? `<span class="micro-tag coupon">省¥${tx.couponSaved}</span>` : ''}
          ${tx.installmentMeta ? `<span class="micro-tag inst">${String(tx.installmentMeta.current).padStart(2, '0')}/${String(tx.installmentMeta.total).padStart(2, '0')}期</span>` : ''}
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount ${tx.type === 'income' ? 'income' : ''}">${tx.type === 'income' ? '+' : '-'}¥${formatMoney(tx.amount)}</span>
        <span class="tx-time">${formatTimeHM(tx.date)}</span>
      </div>
    </article>
  `;
}

/* ==========================================================================
   TAB 2: 洞察 · EDITORIAL JOURNAL & RHYTHM MATRIX
   ========================================================================== */
export function renderJournalView(state, ui) {
  const summary = computeMonthSummary(state, ui.year, ui.month);
  const channelEntries = Object.entries(summary.byChannel).sort((a, b) => b[1] - a[1]);
  const catEntries = Object.entries(summary.byCategory).sort((a, b) => b[1] - a[1]);
  const topChannel = channelEntries[0] ? CHANNELS[channelEntries[0][0]] : null;
  const topCat = catEntries[0] ? CATEGORIES[catEntries[0][0]] : null;

  // Rhythm calendar grid
  const firstDow = new Date(ui.year, ui.month, 1).getDay();
  const maxDaySpend = Math.max(1, ...Object.values(summary.byDay));
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push({ empty: true });
  for (let d = 1; d <= summary.daysInMonth; d++) {
    cells.push({ day: d, spend: summary.byDay[d] || 0 });
  }

  const selectedDayTxs = ui.journalDay
    ? summary.txs.filter((t) => new Date(t.date).getDate() === ui.journalDay)
    : [];

  const ds = summary.deliveryStats;
  const totalDeliverySaved = ds.meituanSaved + ds.taobaoSaved;
  const coffeeEquiv = Math.floor(totalDeliverySaved / 16);

  return `
    <!-- Editorial Magazine Spread -->
    <section class="editorial-card">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
        <div>
          <div class="card-kicker">ISSUE ${ui.year}.${String(ui.month + 1).padStart(2, '0')} · MONTHLY EDITORIAL</div>
          <h2 class="card-heading">${ui.month + 1}月消费手账志</h2>
        </div>
        <button class="pill-action ink" data-action="export-monthly-poster">生成月度海报</button>
      </div>
      <p class="journal-prose">
        本月共印刻 <strong>${summary.txs.length} 枚生活小票</strong>，实付总计 <strong class="mono">¥${formatMoney(summary.expense)}</strong>。
        ${topChannel ? `你最常通过 <strong>${topChannel.name}</strong> 完成流动，` : ''}
        ${topCat ? `其中 <strong>${topCat.name}</strong> 是这个月最温柔的重心。` : ''}
        ${summary.couponSaved > 0 ? `神券与闪购补贴为你悄然留住了 <strong class="mono" style="color:var(--positive)">¥${formatMoney(summary.couponSaved)}</strong>。` : ''}
      </p>
    </section>

    <!-- Braun Dot-Matrix Rhythm Calendar -->
    <section class="editorial-card">
      <div style="display:flex;align-items:center;justify-content:space-between">
        <div>
          <div class="card-kicker">SPENDING RHYTHM MATRIX</div>
          <h3 class="card-heading" style="font-size:17px">时间热力织锦</h3>
        </div>
        <span class="mono" style="font-size:11px;color:var(--ink-3)">轻点日期翻看当日小票</span>
      </div>
      <div class="rhythm-grid">
        ${['日', '一', '二', '三', '四', '五', '六'].map((d) => `<div class="rhythm-dow">${d}</div>`).join('')}
        ${cells.map((c) => {
          if (c.empty) return `<div class="rhythm-cell empty"></div>`;
          const ratio = c.spend / maxDaySpend;
          const dotSize = c.spend > 0 ? Math.round(5 + ratio * 11) : 0;
          const isHot = ratio > 0.6;
          return `
            <button
              class="rhythm-cell ${ui.journalDay === c.day ? 'selected' : ''}"
              data-action="select-journal-day"
              data-day="${c.day}"
              title="${ui.month + 1}月${c.day}日：¥${formatMoney(c.spend)}"
            >
              <span class="rhythm-day-num">${c.day}</span>
              ${dotSize > 0 ? `<span class="rhythm-dot ${isHot ? 'hot' : ''}" style="width:${dotSize}px;height:${dotSize}px"></span>` : `<span style="height:6px"></span>`}
            </button>
          `;
        }).join('')}
      </div>

      ${ui.journalDay ? `
        <div style="margin-top:14px;padding-top:12px;border-top:0.5px dashed var(--line-dashed)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <span class="serif" style="font-weight:600">${ui.month + 1}月${ui.journalDay}日明细</span>
            <span class="mono" style="font-size:12px;color:var(--ink-2)">¥${formatMoney(summary.byDay[ui.journalDay] || 0)}</span>
          </div>
          ${selectedDayTxs.length === 0
            ? `<div style="font-size:12.5px;color:var(--ink-3)">这一天零消费，留白很好。</div>`
            : `<div class="receipt-stack">${selectedDayTxs.map((tx) => renderTransactionRow(tx, state.cards, ui)).join('')}</div>`}
        </div>
      ` : ''}
    </section>

    <!-- Delivery & Flash Commerce Dedicated Insight -->
    <section class="editorial-card">
      <div class="card-kicker">INSTANT DELIVERY INSIGHT · 外卖与即时零售</div>
      <h3 class="card-heading" style="font-size:17px">美团外卖 × 淘宝闪购观察</h3>
      <div class="delivery-duo">
        <div class="delivery-box">
          <div class="delivery-box-title">
            <span style="width:8px;height:8px;border-radius:50%;background:var(--ch-meituan)"></span>
            美团外卖
          </div>
          <div class="delivery-box-amt">¥${formatMoney(ds.meituanTotal)}</div>
          <div class="delivery-box-sub">
            ${ds.meituanCount} 单 · 均单 ¥${ds.meituanCount ? (ds.meituanTotal / ds.meituanCount).toFixed(1) : '0.0'}
            ${ds.meituanSaved > 0 ? `<br><span style="color:var(--positive)">神券省 ¥${ds.meituanSaved.toFixed(1)}</span>` : ''}
          </div>
        </div>
        <div class="delivery-box">
          <div class="delivery-box-title">
            <span style="width:8px;height:8px;border-radius:50%;background:var(--ch-taobao)"></span>
            淘宝闪购
          </div>
          <div class="delivery-box-amt">¥${formatMoney(ds.taobaoTotal)}</div>
          <div class="delivery-box-sub">
            ${ds.taobaoCount} 单 · 均单 ¥${ds.taobaoCount ? (ds.taobaoTotal / ds.taobaoCount).toFixed(1) : '0.0'}
            ${ds.taobaoSaved > 0 ? `<br><span style="color:var(--positive)">补贴省 ¥${ds.taobaoSaved.toFixed(1)}</span>` : ''}
          </div>
        </div>
      </div>
      ${totalDeliverySaved > 0 ? `
        <p style="margin:12px 0 0;font-size:12.5px;color:var(--ink-2)">
          本月靠神券与闪购红包累计省下 <strong class="mono" style="color:var(--positive)">¥${formatMoney(totalDeliverySaved)}</strong>${coffeeEquiv > 0 ? `，相当于多喝了 <strong>${coffeeEquiv} 杯</strong> 瑞幸生椰拿铁。` : '。'}
        </p>
      ` : ''}
    </section>

    <!-- Swiss Payment Channel Spectrum -->
    <section class="editorial-card">
      <div class="card-kicker">PAYMENT CHANNEL SPECTRUM</div>
      <h3 class="card-heading" style="font-size:17px">支付方式流谱</h3>
      <div class="spectrum-bar">
        ${channelEntries.map(([chId, val]) => {
          const ch = CHANNELS[chId] || CHANNELS.wechat;
          const pct = summary.expense > 0 ? (val / summary.expense) * 100 : 0;
          return `<div class="spectrum-seg" style="width:${pct.toFixed(1)}%;background:${ch.color}" title="${ch.name} ¥${formatMoney(val)}"></div>`;
        }).join('')}
      </div>
      <div class="channel-breakdown-list">
        ${channelEntries.length === 0 ? `<div style="font-size:12.5px;color:var(--ink-3)">本月暂无支出记录</div>` : channelEntries.map(([chId, val]) => {
          const ch = CHANNELS[chId] || CHANNELS.wechat;
          const pct = summary.expense > 0 ? Math.round((val / summary.expense) * 100) : 0;
          return `
            <div class="cb-row">
              <span class="cb-dot" style="background:${ch.color}"></span>
              <span>${ch.name}</span>
              <span class="cb-pct">${pct}%</span>
              <span class="cb-amt">¥${formatMoney(val)}</span>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

/* ==========================================================================
   TAB 3: 分期与卡包 · CREDIT RADAR & INSTALLMENT TAPE REELS
   ========================================================================== */
export function renderCreditView(state) {
  const graceList = state.cards
    .map((c) => computeCardGraceInfo(c))
    .sort((a, b) => b.graceDays - a.graceDays);
  const bestCard = graceList[0];

  const waterfall = computeInstallmentWaterfall(state.installments);
  const maxWf = Math.max(1, ...waterfall.map((w) => w.total));

  const activeInsts = state.installments.filter((p) => p.paidPeriods < p.periods);
  const settledInsts = state.installments.filter((p) => p.paidPeriods >= p.periods);
  const totalRemainingDebt = activeInsts.reduce((s, p) => s + p.monthlyAmount * (p.periods - p.paidPeriods), 0);

  // Find when monthly burden drops
  const firstDrop = waterfall.find((w, idx) => idx > 0 && w.total < waterfall[0].total);

  return `
    <!-- Credit Card Grace Period Radar -->
    ${bestCard ? `
      <section class="grace-banner">
        <div>
          <div style="font-family:var(--font-mono);font-size:10px;letter-spacing:0.16em;opacity:0.65">TODAY'S OPTIMAL CARD · 免息期雷达</div>
          <div class="serif" style="font-size:19px;font-weight:600;margin-top:4px">今日刷 ${escapeHTML(bestCard.card.name)}</div>
          <div style="font-size:12px;opacity:0.75;margin-top:4px">
            账单日每月 ${bestCard.card.billingDay} 日 · 本笔预计 ${bestCard.dueLabel} 还款
          </div>
        </div>
        <div style="text-align:right;position:relative;z-index:1">
          <div class="grace-days">${bestCard.graceDays}</div>
          <div style="font-size:11px;opacity:0.75">天超长免息期</div>
        </div>
      </section>
    ` : ''}

    <!-- 6-Month Future Installment Cashflow Waterfall -->
    <section class="editorial-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div>
          <div class="card-kicker">FUTURE CASHFLOW HORIZON · 未来 6 个月分期穿透</div>
          <h3 class="card-heading" style="font-size:17px">待还分期总额 <span class="mono">¥${formatMoney(totalRemainingDebt)}</span></h3>
        </div>
        <button class="pill-action accent" data-action="open-installment-keypad">+ 记一笔分期</button>
      </div>

      <div class="waterfall-chart">
        ${waterfall.map((w) => {
          const hPct = maxWf > 0 ? Math.max(6, (w.total / maxWf) * 100) : 6;
          return `
            <div class="wf-col" title="${w.fullLabel}：¥${formatMoney(w.total)}">
              <span class="wf-val">${w.total > 0 ? '¥' + Math.round(w.total) : '0'}</span>
              <div class="wf-bar-wrap">
                <div class="wf-bar" style="height:${w.total > 0 ? hPct : 3}%"></div>
              </div>
              <span class="wf-month">${w.label}</span>
            </div>
          `;
        }).join('')}
      </div>

      ${firstDrop ? `
        <p style="margin:12px 0 0;font-size:12px;color:var(--ink-2)">
          ✦ <strong>${firstDrop.fullLabel}</strong> 起分期压力将回落，每月释放 <strong class="mono" style="color:var(--positive)">¥${formatMoney(waterfall[0].total - firstDrop.total)}</strong> 自由现金流。
        </p>
      ` : ''}
    </section>

    <!-- Active Installment Tape Reels -->
    <section style="display:flex;flex-direction:column;gap:10px">
      <div class="section-micro-label" style="padding:0 4px">
        <span>INSTALLMENT TAPE REELS · 进行中的分期 (${activeInsts.length})</span>
      </div>
      ${activeInsts.length === 0 ? `
        <div class="editorial-card" style="text-align:center;color:var(--ink-3);font-size:13px">
          当前无进行中的信用卡分期，现金流非常轻盈。
        </div>
      ` : activeInsts.map((plan) => {
        const card = state.cards.find((c) => c.id === plan.cardId);
        const remainPeriods = plan.periods - plan.paidPeriods;
        const remainAmt = remainPeriods * plan.monthlyAmount;
        const cols = Math.min(plan.periods, 12);
        return `
          <div class="inst-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div>
                <div style="font-size:15px;font-weight:600">${escapeHTML(plan.title)}</div>
                <div style="font-size:11.5px;color:var(--ink-3);margin-top:3px">
                  ${card ? escapeHTML(card.name) + ' · ' : ''}总价 ¥${formatMoney(plan.totalAmount)} · ${plan.feeRate > 0 ? `月费率 ${plan.feeRate}%` : '0% 免息'}
                </div>
              </div>
              <div style="text-align:right">
                <div class="mono" style="font-size:16px;font-weight:600;color:var(--accent)">¥${formatMoney(plan.monthlyAmount)}<span style="font-size:11px;color:var(--ink-3)">/月</span></div>
                <div class="mono" style="font-size:11px;color:var(--ink-3)">已还 ${plan.paidPeriods}/${plan.periods} 期</div>
              </div>
            </div>

            <div class="inst-ticks" style="grid-template-columns:repeat(${cols}, 1fr)">
              ${Array.from({ length: plan.periods }).map((_, i) => {
                const cls = i < plan.paidPeriods - 1 ? 'paid' : (i === plan.paidPeriods - 1 ? 'current' : '');
                return `<span class="inst-tick ${cls}"></span>`;
              }).join('')}
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-size:11.5px;color:var(--ink-2)">剩余 <strong>${remainPeriods} 期</strong> · 约 <span class="mono">¥${formatMoney(remainAmt)}</span></span>
              <div class="btn-row">
                <button class="mini-pill-btn" data-action="advance-installment" data-inst-id="${plan.id}">记入下一期</button>
                <button class="mini-pill-btn" data-action="settle-installment" data-inst-id="${plan.id}">提前结清</button>
              </div>
            </div>
          </div>
        `;
      }).join('')}

      ${settledInsts.length > 0 ? `
        <div class="section-micro-label" style="padding:6px 4px 0"><span>已结清分期 (${settledInsts.length})</span></div>
        ${settledInsts.map((plan) => `
          <div class="inst-card" style="opacity:0.65">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <div style="font-size:14px;font-weight:500;text-decoration:line-through">${escapeHTML(plan.title)}</div>
                <div class="mono" style="font-size:11px;color:var(--positive)">✓ 已全部结清 (${plan.periods}/${plan.periods}期)</div>
              </div>
              <button class="mini-pill-btn" data-action="delete-installment" data-inst-id="${plan.id}">移除</button>
            </div>
          </div>
        `).join('')}
      ` : ''}
    </section>

    <!-- Credit Cards Wallet -->
    <section>
      <div class="section-micro-label" style="padding:0 4px">
        <span>CREDIT CARDS · 我的信用卡 (${state.cards.length})</span>
        <button class="text-link-btn" data-action="open-add-card">+ 添加卡片</button>
      </div>
      <div class="credit-cards-grid">
        ${graceList.map((info, idx) => `
          <div class="cc-card ${idx === 0 ? 'best' : ''}">
            <div class="cc-head">
              <div>
                <div style="font-weight:600;font-size:14.5px">${escapeHTML(info.card.name)}</div>
                <div class="mono" style="font-size:11px;color:var(--ink-3)">${escapeHTML(info.card.bank)} · **** ${escapeHTML(info.card.last4)}</div>
              </div>
              <span class="cc-badge">${info.graceDays}天免息</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-2)">
              <span>账单日：每月 ${info.card.billingDay} 日</span>
              <span>还款日：每月 ${info.card.dueDay} 日</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:0.5px dashed var(--line-dashed)">
              <span class="mono" style="font-size:11px;color:var(--ink-3)">额度 ¥${(info.card.limit || 0).toLocaleString()}</span>
              ${state.cards.length > 1 ? `<button class="mini-pill-btn" data-action="delete-card" data-card-id="${info.card.id}">删除</button>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

/* ==========================================================================
   TAB 4: 无感 · ZERO-FRICTION AUTOMATION HUB & SETTINGS
   ========================================================================== */
export function renderAutoView(state) {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const shortcutUrlTemplate = `${baseUrl}?quick=1&autosave=0&text=[OCR或剪贴板文本]`;
  const directAutoTemplate = `${baseUrl}?quick=1&autosave=1&amount=32.5&merchant=美团外卖&channel=meituan&pay=wechat`;

  return `
    <!-- Live Frictionless Simulator -->
    <section class="editorial-card">
      <div class="card-kicker">LIVE EXPERIENCE · 实时无感捕获演示</div>
      <h3 class="card-heading" style="font-size:18px">体验“付款即印刻”的 0.5 秒流</h3>
      <p style="font-size:12.5px;color:var(--ink-2);margin:6px 0 0;line-height:1.6">
        点击下方任意常见中国支付场景，模拟 iPhone「轻点背面 / 快捷指令」把识别到的内容秒传给素笺：
      </p>
      <div class="sim-grid">
        ${SIMULATOR_PRESETS.map((preset, idx) => {
          const ch = CHANNELS[preset.channel];
          return `
            <button class="sim-btn" data-action="run-simulator" data-sim-idx="${idx}">
              <div style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600">
                <span style="width:7px;height:7px;border-radius:50%;background:${ch.color}"></span>
                ${preset.label}
              </div>
              <div style="font-size:11px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                ${escapeHTML(preset.text)}
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </section>

    <!-- iOS Shortcuts Back-Tap & Payment Automation Recipe -->
    <section class="editorial-card">
      <div class="card-kicker">IOS SHORTCUTS BRIDGE · 轻点背面无感记账</div>
      <h3 class="card-heading" style="font-size:17px">iPhone / iPad 快捷指令接入协议</h3>
      <ol style="margin:10px 0 0;padding-left:18px;font-size:12.5px;line-height:1.75;color:var(--ink-2)">
        <li>先在 Safari 点击底部分享按钮 → <strong>添加到主屏幕</strong>，把「素笺 VELLUM」变成桌面原生 App。</li>
        <li>在苹果自带「快捷指令」新建指令：<strong>截屏</strong> → <strong>从图像提取文本 (Apple Vision OCR)</strong> → <strong>URL 编码</strong> → <strong>打开 URL</strong>（填入下方协议地址）。</li>
        <li>在「设置 → 辅助功能 → 触控 → 轻点背面 → 轻点两下」绑定该指令；或在「自动化」设为打开支付宝/微信/美团/淘宝闪购后弹出提示。</li>
      </ol>

      <div class="code-plate" id="shortcut-url-code">${escapeHTML(shortcutUrlTemplate)}</div>
      <div class="btn-row" style="margin-top:10px">
        <button class="pill-action ink" data-action="copy-text" data-copy="${escapeHTML(shortcutUrlTemplate)}">复制 OCR 接入协议</button>
        <button class="pill-action" data-action="copy-text" data-copy="${escapeHTML(directAutoTemplate)}">复制静默直记示例</button>
      </div>
    </section>

    <!-- Local Alipay / WeChat CSV Bill Importer -->
    <section class="editorial-card">
      <div class="card-kicker">ZERO-CLOUD CSV IMPORTER · 历史账单本地导入</div>
      <h3 class="card-heading" style="font-size:17px">导入支付宝 / 微信支付 CSV 账单</h3>
      <p style="font-size:12.5px;color:var(--ink-2);margin:6px 0 0;line-height:1.6">
        自动识别 GBK/UTF-8 编码，自动将账单中的<strong>美团外卖</strong>、<strong>淘宝闪购/饿了么</strong>、<strong>信用卡扣款</strong>归类到对应渠道并去重。全程 100% 离线在你的设备内解析，零数据上传。
      </p>
      <label class="dropzone" id="csv-dropzone">
        <input type="file" id="csv-file-input" accept=".csv,text/csv" style="display:none" />
        <div style="font-size:14px;font-weight:600;color:var(--ink-1)">选择或拖入支付宝 / 微信支付账单 (.csv)</div>
        <div style="font-size:11.5px;color:var(--ink-3);margin-top:4px">支持支付宝「账单导出」及微信「账单下载」标准 CSV</div>
      </label>
      <div class="btn-row" style="margin-top:10px">
        <button class="pill-action" data-action="import-sample-csv">试玩导入 4 笔示例账单</button>
      </div>
    </section>

    <!-- Studio Aesthetic Edition & Acoustic Controls -->
    <section class="editorial-card">
      <div class="card-kicker">STUDIO EDITIONS · 质感版本与声学手感</div>
      <h3 class="card-heading" style="font-size:17px">切换材质主题与本地数据管理</h3>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px">
        ${EDITIONS.map((ed) => `
          <button
            class="sim-btn"
            style="${state.theme === ed.id ? 'border-color:var(--accent);background:var(--accent-soft)' : ''}"
            data-action="set-theme"
            data-theme="${ed.id}"
          >
            <div style="display:flex;align-items:center;justify-content:space-between">
              <strong style="font-size:13.5px">${ed.name}</strong>
              <span style="width:12px;height:12px;border-radius:50%;background:${ed.themeColor};border:1px solid var(--line-strong)"></span>
            </div>
            <span class="mono" style="font-size:9.5px;color:var(--ink-3)">${ed.en}</span>
          </button>
        `).join('')}
      </div>

      <div class="btn-row" style="margin-top:14px">
        <button class="pill-action" data-action="toggle-sound">
          声学机械手感：<strong>${state.soundEnabled ? '已开启' : '静音'}</strong>
        </button>
        <button class="pill-action" data-action="open-budget-modal">调整月度预算</button>
        <button class="pill-action" data-action="export-json">导出 JSON 备份</button>
        <label class="pill-action" style="cursor:pointer">
          恢复 JSON 备份
          <input type="file" id="json-import-input" accept=".json,application/json" style="display:none" />
        </label>
      </div>

      <div class="btn-row" style="margin-top:10px;padding-top:10px;border-top:0.5px dashed var(--line-dashed)">
        <button class="pill-action" data-action="restore-demo">恢复体验示例数据</button>
        <button class="pill-action" style="color:var(--danger)" data-action="start-fresh">清空全部账单</button>
      </div>
    </section>
  `;
}

/* ==========================================================================
   BRAUN ET66 TACTILE KEYPAD WORKBENCH (Used in iPhone Sheet & iPad Side Pane)
   ========================================================================== */
export function renderKeypadPanel(state, draft) {
  const isDelivery = draft.channel === 'meituan' || draft.channel === 'taobao_flash';
  const isCredit = draft.channel === 'credit';
  const isInst = draft.channel === 'installment';

  const baseAmt = draft.evaluatedAmount || 0;
  const instMonthly = isInst && baseAmt > 0
    ? ((baseAmt / draft.periods) + baseAmt * (draft.feeRate / 100)).toFixed(2)
    : '0.00';

  return `
    <div class="instrument-panel">
      <!-- Matte LCD Display -->
      <div class="lcd-screen">
        <div class="lcd-top">
          <div class="type-switch">
            <button class="${draft.type === 'expense' ? 'active' : ''}" data-action="draft-type" data-type="expense">支出</button>
            <button class="${draft.type === 'income' ? 'active' : ''}" data-action="draft-type" data-type="income">收入</button>
          </div>
          <div class="lcd-expr">${escapeHTML(draft.exprDisplay || (isInst ? `${draft.periods}期 · 每月 ¥${instMonthly}` : '支持算式如 42-10'))}</div>
        </div>

        <div class="lcd-readout">
          <span class="lcd-currency">${draft.type === 'income' ? '+' : '¥'}</span>
          <span class="lcd-value">${escapeHTML(draft.expr || '0')}</span>
        </div>

        <div class="lcd-meta-inputs">
          <input
            class="lcd-input"
            id="draft-merchant-input"
            type="text"
            value="${escapeHTML(draft.merchant)}"
            placeholder="商户 / 备忘（如：瑞幸、麦当劳）"
          />
          <label class="coupon-mini-wrap" title="神券或满减省下的金额">
            <span>省¥</span>
            <input
              class="coupon-mini-input"
              id="draft-coupon-input"
              type="number"
              inputmode="decimal"
              step="0.1"
              min="0"
              value="${draft.couponSaved || ''}"
              placeholder="0"
            />
          </label>
        </div>
      </div>

      <!-- 6 Primary Payment Channels -->
      <div>
        <div class="section-micro-label">
          <span>PAYMENT RAIL · 支付方式</span>
          <span>${CHANNELS[draft.channel]?.name || ''}</span>
        </div>
        <div class="channel-grid">
          ${CHANNEL_LIST.map((ch) => `
            <button class="channel-chip ${draft.channel === ch.id ? 'active' : ''}" data-action="draft-channel" data-channel="${ch.id}">
              <span class="dot" style="background:${ch.color}"></span>
              <span>${ch.short}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Contextual Sub-Instrument (Delivery Rail / Credit Card / Installment Reel) -->
      ${isDelivery ? `
        <div class="sub-instrument">
          <div class="section-micro-label" style="margin:0"><span>实际扣款方式 (可选)</span></div>
          <div class="reel-pills">
            ${SUB_PAY_RAILS.map((r) => `
              <button class="reel-pill ${draft.subPay === r.id ? 'active' : ''}" data-action="draft-subpay" data-subpay="${r.id}">${r.label}</button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${(isCredit || isInst) && state.cards.length > 0 ? `
        <div class="sub-instrument">
          <div class="section-micro-label" style="margin:0">
            <span>选择信用卡</span>
            ${isInst ? `<span>总价 ¥${formatMoney(baseAmt)}</span>` : ''}
          </div>
          <div class="reel-pills">
            ${state.cards.map((c) => `
              <button class="reel-pill ${draft.cardId === c.id ? 'active' : ''}" data-action="draft-card" data-card-id="${c.id}">
                ${escapeHTML(c.name)} (${c.last4})
              </button>
            `).join('')}
          </div>
          ${isInst ? `
            <div class="section-micro-label" style="margin:4px 0 0"><span>分期期数 · REEL</span><span>费率 ${draft.feeRate}%</span></div>
            <div class="reel-pills">
              ${[3, 6, 9, 12, 24].map((p) => `
                <button class="reel-pill ${draft.periods === p ? 'active' : ''}" data-action="draft-periods" data-periods="${p}">${p}期</button>
              `).join('')}
              <button class="reel-pill ${draft.feeRate === 0 ? 'active' : ''}" data-action="draft-feerate" data-rate="0">免息</button>
              <button class="reel-pill ${draft.feeRate === 0.6 ? 'active' : ''}" data-action="draft-feerate" data-rate="0.6">0.6%</button>
            </div>
            <div class="inst-preview-line">
              <span>首期入账 · 自动投影未来 ${draft.periods} 个月</span>
              <strong class="mono" style="color:var(--accent)">¥${instMonthly}/月</strong>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- Category Strip -->
      <div class="category-strip">
        ${CATEGORY_LIST.filter((c) => draft.type === 'income' ? c.id === 'income' : c.id !== 'income').map((cat) => `
          <button class="cat-chip ${draft.category === cat.id ? 'active' : ''}" data-action="draft-category" data-category="${cat.id}">
            <span>${cat.symbol}</span>
            <span>${cat.name}</span>
          </button>
        `).join('')}
      </div>

      <!-- Braun ET66 Sculpted Keycap Matrix -->
      <div class="braun-keypad">
        <button class="b-key" data-key="7">7</button>
        <button class="b-key" data-key="8">8</button>
        <button class="b-key" data-key="9">9</button>
        <button class="b-key op" data-key="BACK">⌫</button>

        <button class="b-key" data-key="4">4</button>
        <button class="b-key" data-key="5">5</button>
        <button class="b-key" data-key="6">6</button>
        <button class="b-key op" data-key="-">−</button>

        <button class="b-key" data-key="1">1</button>
        <button class="b-key" data-key="2">2</button>
        <button class="b-key" data-key="3">3</button>
        <button class="b-key op" data-key="+">+</button>

        <button class="b-key" data-key=".">.</button>
        <button class="b-key" data-key="0">0</button>
        <button class="b-key stamp" data-action="submit-draft">
          ${draft.editId ? '更新小票' : '印刻 STAMP'}
        </button>
      </div>
    </div>
  `;
}

/* ==========================================================================
   THERMAL RECEIPT INSPECTOR (Physical Perforated Slip)
   ========================================================================== */
export function renderReceiptInspector(tx, cards) {
  if (!tx) {
    return `
      <div class="empty-state" style="padding:48px 16px">
        <div class="serif">点选左侧任意一笔记录</div>
        <p style="font-size:12px;margin-top:6px">即可展开物理锯齿热敏小票、生成海报或编辑撕毁</p>
      </div>
    `;
  }

  const ch = CHANNELS[tx.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[tx.category] || CATEGORIES.dining;
  const card = cards.find((c) => c.id === tx.cardId);
  const subRail = SUB_PAY_RAILS.find((r) => r.id === tx.subPay);
  const dt = new Date(tx.date);
  const serial = `NO. VL-${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}-${tx.id.slice(-4).toUpperCase()}`;

  return `
    <div class="thermal-ticket-wrap">
      <div class="thermal-ticket">
        <div class="ticket-head">
          <div class="ticket-serial">${serial}</div>
          <div class="ticket-merchant">${escapeHTML(tx.merchant)}</div>
          <div class="ticket-amount-big">${tx.type === 'income' ? '+' : '¥'}${formatMoney(tx.amount)}</div>
          <div class="ticket-stamp">
            ${tx.installmentMeta
              ? `INST ${String(tx.installmentMeta.current).padStart(2, '0')}/${String(tx.installmentMeta.total).padStart(2, '0')} · ${ch.short}`
              : `STAMPED · ${ch.name}`}
          </div>
        </div>

        <div class="ticket-rows">
          <div class="ticket-kv">
            <span class="k">支付渠道</span>
            <span class="v" style="color:${ch.color};font-weight:600">${ch.name}${subRail ? ' · ' + subRail.label : ''}</span>
          </div>
          ${card ? `
            <div class="ticket-kv">
              <span class="k">关联信用卡</span>
              <span class="v">${escapeHTML(card.name)} (**** ${escapeHTML(card.last4)})</span>
            </div>
          ` : ''}
          <div class="ticket-kv">
            <span class="k">生活分类</span>
            <span class="v">${cat.symbol} ${cat.name}</span>
          </div>
          <div class="ticket-kv">
            <span class="k">落墨时间</span>
            <span class="v mono">${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${formatTimeHM(tx.date)}</span>
          </div>
          ${tx.couponSaved > 0 ? `
            <div class="ticket-kv">
              <span class="k">神券/补贴抵扣</span>
              <span class="v mono" style="color:var(--positive)">-¥${formatMoney(tx.couponSaved)}</span>
            </div>
          ` : ''}
          ${tx.installmentMeta ? `
            <div class="ticket-kv">
              <span class="k">分期原总价</span>
              <span class="v mono">¥${formatMoney(tx.installmentMeta.totalAmount)} (${tx.installmentMeta.total}期)</span>
            </div>
          ` : ''}
          ${tx.note ? `
            <div class="ticket-kv">
              <span class="k">手账备注</span>
              <span class="v">${escapeHTML(tx.note)}</span>
            </div>
          ` : ''}
        </div>

        <div class="ticket-barcode">
          <div class="barcode-bars"></div>
          <span class="mono" style="font-size:9.5px;letter-spacing:0.16em;color:var(--ink-3)">VELLUM ARCHIVAL SLIP</span>
        </div>

        <div class="ticket-actions">
          <button class="ticket-btn primary" data-action="export-receipt-poster" data-tx-id="${tx.id}">
            保存小票海报
          </button>
          <button class="ticket-btn" data-action="edit-tx" data-tx-id="${tx.id}">
            编辑内容
          </button>
          <button class="ticket-btn danger" style="grid-column:span 2" data-action="tear-tx" data-tx-id="${tx.id}">
            撕毁这张小票 (删除)
          </button>
        </div>
      </div>
    </div>
  `;
}

/* ==========================================================================
   DESIGN STORY DOSSIER MODAL (The Unifying SOTA Narrative)
   ========================================================================== */
export function renderDesignStoryHTML() {
  return `
    <div style="margin-bottom:14px">
      <div class="card-kicker">SOTA DESIGN STUDIO DOSSIER</div>
      <div class="serif" style="font-size:22px;font-weight:600;margin-top:4px">素笺 VELLUM · 设计志</div>
      <p style="font-size:12.5px;color:var(--ink-2);margin:6px 0 0;line-height:1.65">
        如何把日本和纸美学、瑞士网格、博朗工业触感、苹果灵动玻璃与中国移动支付生态，融成一件让人每天愿意打开的器物。
      </p>
    </div>
    ${DESIGN_STORY_CHAPTERS.map((ch) => `
      <div class="story-chapter">
        <div class="story-num">${ch.num}</div>
        <div style="font-family:var(--font-mono);font-size:10.5px;color:var(--ink-3);margin-top:2px">${ch.style}</div>
        <div class="story-ch-title">${ch.title}</div>
        <div class="story-ch-body">${ch.body}</div>
      </div>
    `).join('')}
  `;
}
