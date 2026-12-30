/* ==========================================================================
   VELLUM · 素笺 v3.0 — Hybrid Atelier Hero + Obsidian Precision Views
   Scheme A Hero Cards + Scheme B Non-Truncating Cards & Gantt Timeline
   Zero coupon clutter. Pure quiet-luxury clarity.
   ========================================================================== */

import {
  APP_VERSION,
  CHANNELS,
  CHANNEL_LIST,
  CATEGORIES,
  CATEGORY_LIST,
  SUB_PAY_RAILS,
  EDITIONS,
  DESIGN_STORY_CHAPTERS
} from './constants.js?v=3.2';
import {
  computeMonthSummary,
  computeCardGraceInfo,
  computeInstallmentWaterfall
} from './store.js?v=3.2';

export function escapeHTML(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatMoney(n) {
  return (Number(n) || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function splitMoney(n) {
  const [i, d] = formatMoney(n).split('.');
  return { i, d: '.' + (d || '00') };
}

function stripPeriodSuffix(title) {
  return String(title || '').replace(/\s*\(第\s*\d+\/\d+\s*期\)\s*$/, '').trim();
}

function formatDayLabel(iso) {
  const d = new Date(iso);
  const now = new Date();
  const today = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const yest = `${y.getFullYear()}-${y.getMonth()}-${y.getDate()}`;
  const cur = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const md = `${d.getMonth() + 1}月${d.getDate()}日`;
  if (cur === today) return `今天 · ${md}`;
  if (cur === yest) return `昨天 · ${md}`;
  return md;
}

function computePayoffDateLabel(remainPeriods, refDate = new Date()) {
  const dt = new Date(refDate.getFullYear(), refDate.getMonth() + remainPeriods, 1);
  return `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

/* ==========================================================================
   TAB 1: 账本 · LEDGER (Scheme A Hero Card + Scheme B Independent Cards)
   ========================================================================== */
export function renderLedgerView(state, ui) {
  const summary = computeMonthSummary(state, ui.year, ui.month);
  const { i, d } = splitMoney(summary.expense);
  const hasBudget = summary.budget > 0;
  const spentPct = hasBudget ? Math.min(100, (summary.expense / summary.budget) * 100) : 0;
  const instPct = hasBudget ? Math.min(100 - spentPct, (summary.remainingUnbookedInst / summary.budget) * 100) : 0;

  let txs = summary.txs;
  if (ui.channelFilter !== 'all') {
    txs = txs.filter((t) => t.channel === ui.channelFilter);
  }

  const groups = [];
  const map = new Map();
  for (const tx of txs) {
    const dt = new Date(tx.date);
    const key = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
    if (!map.has(key)) {
      const g = { key, date: tx.date, items: [], total: 0 };
      map.set(key, g);
      groups.push(g);
    }
    const grp = map.get(key);
    grp.items.push(tx);
    if (tx.type === 'expense') grp.total += tx.amount;
  }

  const isBrandNew = state.transactions.length === 0;
  const now = new Date();
  const elapsedDays = (ui.year === now.getFullYear() && ui.month === now.getMonth())
    ? Math.max(1, now.getDate())
    : summary.daysInMonth;
  const dailyAvg = summary.expense / elapsedDays;

  return `
    <!-- Scheme A Sculpted Hero Card -->
    <section class="hero-card">
      <div class="hero-top">
        <span>${ui.month + 1}月支出 · ${summary.txs.length} 笔</span>
        <button class="hero-pill-btn" data-action="open-budget">
          ${hasBudget ? `余 ¥${Math.round(summary.safeRemaining).toLocaleString()}` : '设置月预算'}
        </button>
      </div>

      <div class="hero-amount">
        <span class="yen">¥</span>${i}<span class="cents">${d}</span>
      </div>

      ${hasBudget ? `
        <div class="hero-progress-wrap">
          <div class="hero-track">
            <div class="hero-seg-spent" style="width:${spentPct.toFixed(1)}%"></div>
            ${instPct > 0 ? `<div class="hero-seg-inst" style="width:${instPct.toFixed(1)}%"></div>` : ''}
          </div>
          <div style="margin-top:8px;display:flex;justify-content:space-between;font-size:11.5px;color:var(--hero-muted)">
            <span>月预算 ¥${summary.budget.toLocaleString()} · 已用 ${Math.round(spentPct)}%</span>
            ${summary.remainingUnbookedInst > 0 ? `<span style="color:var(--accent)">待入账分期 ¥${Math.round(summary.remainingUnbookedInst)}</span>` : ''}
          </div>
        </div>
      ` : ''}

      ${(summary.txs.length > 0 || summary.committedInstallments > 0) ? `
        <div class="hero-meta-grid">
          <div>
            <div class="hero-meta-k">日均支出</div>
            <div class="hero-meta-v">¥${formatMoney(dailyAvg)}</div>
          </div>
          <div>
            <div class="hero-meta-k">本月收入</div>
            <div class="hero-meta-v ${summary.income > 0 ? 'sage' : ''}">${summary.income > 0 ? '+¥' + formatMoney(summary.income) : '¥0.00'}</div>
          </div>
          <div style="text-align:right">
            <div class="hero-meta-k">分期月供</div>
            <div class="hero-meta-v ${summary.committedInstallments > 0 ? 'gold' : ''}">¥${Math.round(summary.committedInstallments).toLocaleString()}</div>
          </div>
        </div>
      ` : ''}
    </section>

    <!-- Quiet One-Line Smart Capture Bar -->
    <section class="quick-bar" id="quick-bar">
      <div class="quick-bar-row">
        <input
          id="smart-capture-input"
          class="quick-input"
          type="text"
          autocomplete="off"
          value="${escapeHTML(ui.captureText)}"
          placeholder="一句话速记，如「美团 麦当劳 32 微信」"
        />
        <button class="paste-icon-btn" data-action="paste-clipboard" title="粘贴账单短信或通知自动识别">粘贴</button>
      </div>
      ${ui.capturePreview ? renderQuickPreview(ui.capturePreview) : ''}
    </section>

    <!-- Empty Welcome Guide OR Scheme B Independent Non-Truncating Ledger Cards -->
    ${isBrandNew ? `
      <section class="welcome-card">
        <div class="welcome-head">
          <h2 class="welcome-title">纸面已净，随时记下第一笔</h2>
          <p class="welcome-sub">零测试数据，所有账目仅保存在你自己的设备本地。</p>
        </div>

        <div class="guide-steps">
          <div class="guide-step">
            <span class="step-num">1</span>
            <div>
              <div class="step-title">极速记账</div>
              <div class="step-desc">点右下角 <strong>「+ 记一笔」</strong> 用键盘输入；或在上方直接写 <strong>「美团 32 微信」</strong>、<strong>「淘宝闪购 霸王茶姬 18 支付宝」</strong> 回车落账。</div>
            </div>
          </div>
          <div class="guide-step">
            <span class="step-num">2</span>
            <div>
              <div class="step-title">iPhone 轻点背面 · 无感自动记</div>
              <div class="step-desc">点右上角 <strong>设置</strong>，30 秒配置苹果快捷指令，微信、支付宝、美团、淘宝闪购付款后轻敲背面即自动识别。</div>
            </div>
          </div>
          <div class="guide-step">
            <span class="step-num">3</span>
            <div>
              <div class="step-title">信用卡分期时间轴</div>
              <div class="step-desc">记账选 <strong>「分期」</strong>（支持按总价或每期月供、自选当前第几期），自动生成未来半年甘特跨度图。</div>
            </div>
          </div>
        </div>

        <div class="welcome-cta-row">
          <button class="btn-flat accent" data-action="open-keypad">+ 记下第一笔</button>
          <button class="btn-flat" data-action="open-settings">无感接入 / 导入账单</button>
        </div>
      </section>
    ` : (summary.txs.length === 0 ? `
      <div style="text-align:center;padding:42px 16px;color:var(--ink-3)">
        <div class="serif" style="font-size:17px;color:var(--ink-2)">${ui.month + 1}月尚无记录</div>
        <p style="font-size:13px;margin:6px 0 0">点右下角「+ 记一笔」开始记录本月账目</p>
      </div>
    ` : `
      <div class="feed-toolbar">
        <span class="feed-label">本月共 ${summary.txs.length} 笔</span>
        <button class="filter-toggle-btn ${ui.showFilter || ui.channelFilter !== 'all' ? 'active' : ''}" data-action="toggle-filter">
          ${ui.channelFilter === 'all' ? '按渠道筛选' : CHANNELS[ui.channelFilter]?.short + ' ✕'}
        </button>
      </div>

      ${ui.showFilter ? `
        <div class="filter-drawer">
          <button class="filter-chip ${ui.channelFilter === 'all' ? 'active' : ''}" data-action="filter-channel" data-channel="all">全部</button>
          ${CHANNEL_LIST.map((ch) => `
            <button class="filter-chip ${ui.channelFilter === ch.id ? 'active' : ''}" data-action="filter-channel" data-channel="${ch.id}">
              <span class="ch-dot" style="background:${ch.color}"></span>
              ${ch.short}
            </button>
          `).join('')}
        </div>
      ` : ''}

      ${groups.length === 0 ? `
        <div style="text-align:center;padding:30px;color:var(--ink-3);font-size:13px">该支付方式本月暂无记录</div>
      ` : groups.map((grp) => `
        <section class="day-group">
          <div class="day-head">
            <span class="day-title">${formatDayLabel(grp.date)}</span>
            <span class="day-sum">${grp.items.length} 笔 · ¥${formatMoney(grp.total)}</span>
          </div>
          <div class="tx-cards-stack">
            ${grp.items.map((tx) => renderTxCard(tx, state.cards, ui)).join('')}
          </div>
        </section>
      `).join('')}
    `)}
  `;
}

export function renderQuickPreviewInner(p) {
  const ch = CHANNELS[p.channel] || CHANNELS.wechat;
  return `
    <span style="padding:2px 8px;border-radius:6px;background:${ch.soft};color:${ch.color};font-size:11.5px;font-weight:600">${ch.short}</span>
    <strong>${escapeHTML(p.merchant)}</strong>
    ${p.installmentPlan ? `<span class="inst-pill">第${p.installmentPlan.currentPeriod || 1}/${p.installmentPlan.periods}期</span>` : ''}
    <span class="mono" style="font-weight:600">${p.type === 'income' ? '+' : '¥'}${formatMoney(p.amount)}</span>
  `;
}

function renderQuickPreview(p) {
  return `
    <div class="quick-preview">
      <div class="preview-info">${renderQuickPreviewInner(p)}</div>
      <button class="stamp-btn-sm" data-action="confirm-capture">记下</button>
    </div>
  `;
}

function renderSegmentedMatrix(paidPeriods, totalPeriods, micro = false) {
  const cols = totalPeriods <= 12 ? totalPeriods : 12;
  const wrapCls = micro ? 'tx-micro-segs' : 'seg-matrix';
  const cellCls = micro ? 'tx-micro-cell' : 'seg-cell';
  return `
    <div class="${wrapCls}" style="grid-template-columns:repeat(${cols}, 1fr)">
      ${Array.from({ length: totalPeriods }).map((_, idx) => {
        const num = idx + 1;
        const stateCls = num < paidPeriods ? 'paid' : (num === paidPeriods ? 'current' : '');
        return `<span class="${cellCls} ${stateCls}" title="第 ${num}/${totalPeriods} 期"></span>`;
      }).join('')}
    </div>
  `;
}

/* Scheme B Golden 2-Tier Independent Card (Full Wrapping Title — NEVER Truncates!) */
function renderTxCard(tx, cards, ui) {
  const ch = CHANNELS[tx.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[tx.category] || CATEGORIES.dining;
  const card = cards.find((c) => c.id === tx.cardId);
  const sub = SUB_PAY_RAILS.find((r) => r.id === tx.subPay);
  const dt = new Date(tx.date);
  const hm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  const displayTitle = tx.installmentMeta ? stripPeriodSuffix(tx.merchant) : tx.merchant;

  return `
    <article
      class="tx-card ${ui.lastPrintedId === tx.id ? 'just-printed' : ''}"
      data-action="inspect-tx"
      data-tx-id="${tx.id}"
    >
      <div class="tx-card-top">
        <div class="tx-title">${escapeHTML(displayTitle)}</div>
        <div class="tx-amount ${tx.type === 'income' ? 'income' : ''}">
          ${tx.type === 'income' ? '+' : '-'}¥${formatMoney(tx.amount)}
        </div>
      </div>
      <div class="tx-card-bot">
        <div class="tx-tags">
          <span class="ch-dot-label" style="color:${ch.color}">
            <span class="ch-dot" style="background:${ch.color}"></span>
            ${ch.short}
          </span>
          ${tx.installmentMeta ? `<span class="inst-pill">第 ${tx.installmentMeta.current}/${tx.installmentMeta.total} 期</span>` : ''}
          ${card ? `<span>· ${escapeHTML(card.name)}</span>` : (sub ? `<span>· ${sub.label}</span>` : '')}
          <span>· ${cat.name}</span>
        </div>
        <span class="tx-time">${hm}</span>
      </div>
      ${tx.installmentMeta ? renderSegmentedMatrix(tx.installmentMeta.current, tx.installmentMeta.total, true) : ''}
    </article>
  `;
}

/* ==========================================================================
   TAB 2: 统计 · INSIGHTS
   ========================================================================== */
export function renderInsightsView(state, ui) {
  const summary = computeMonthSummary(state, ui.year, ui.month);
  if (summary.txs.length === 0) {
    return `
      <section class="card" style="text-align:center;padding:44px 20px">
        <h2 class="card-title">${ui.month + 1}月暂无统计数据</h2>
        <p class="card-sub" style="margin:8px 0 18px">记下第一笔消费后，这里会自动整理支付方式占比与消费日历。</p>
        <button class="btn-flat accent" data-action="open-keypad">+ 记一笔</button>
      </section>
    `;
  }

  const channelEntries = Object.entries(summary.byChannel).sort((a, b) => b[1] - a[1]);
  const firstDow = new Date(ui.year, ui.month, 1).getDay();
  const maxDay = Math.max(1, ...Object.values(summary.byDay));
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push({ empty: true });
  for (let d = 1; d <= summary.daysInMonth; d++) cells.push({ day: d, spend: summary.byDay[d] || 0 });

  const ds = summary.deliveryStats;
  const hasDelivery = ds.meituanCount > 0 || ds.taobaoCount > 0;
  const dayTxs = ui.journalDay ? summary.txs.filter((t) => new Date(t.date).getDate() === ui.journalDay) : [];

  return `
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div>
          <h2 class="card-title">${ui.month + 1}月支付方式占比</h2>
          <div class="card-sub">共 ${summary.txs.length} 笔 · 总支出 ¥${formatMoney(summary.expense)}</div>
        </div>
        <button class="budget-link" data-action="export-monthly-poster">保存手账图</button>
      </div>

      <div class="spectrum-bar">
        ${channelEntries.map(([id, val]) => {
          const ch = CHANNELS[id] || CHANNELS.wechat;
          const pct = summary.expense > 0 ? (val / summary.expense) * 100 : 0;
          return `<div class="spectrum-seg" style="width:${pct.toFixed(1)}%;background:${ch.color}"></div>`;
        }).join('')}
      </div>

      <div class="breakdown-list">
        ${channelEntries.map(([id, val]) => {
          const ch = CHANNELS[id] || CHANNELS.wechat;
          const pct = summary.expense > 0 ? Math.round((val / summary.expense) * 100) : 0;
          return `
            <div class="breakdown-row">
              <span class="ch-dot" style="width:9px;height:9px;border-radius:3px;background:${ch.color}"></span>
              <span>${ch.name}</span>
              <span class="mono" style="font-size:12px;color:var(--ink-3)">${pct}%</span>
              <span class="mono" style="font-weight:600">¥${formatMoney(val)}</span>
            </div>
          `;
        }).join('')}
      </div>
    </section>

    ${hasDelivery ? `
      <section class="card">
        <h3 class="card-title">外卖与闪购小计</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px">
          <div style="padding:14px;border-radius:14px;background:var(--bg-surface-2)">
            <div style="font-size:12px;color:var(--ink-2)">美团外卖 · ${ds.meituanCount} 单</div>
            <div class="mono" style="font-size:20px;font-weight:600;margin-top:6px">¥${formatMoney(ds.meituanTotal)}</div>
          </div>
          <div style="padding:14px;border-radius:14px;background:var(--bg-surface-2)">
            <div style="font-size:12px;color:var(--ink-2)">淘宝闪购 · ${ds.taobaoCount} 单</div>
            <div class="mono" style="font-size:20px;font-weight:600;margin-top:6px">¥${formatMoney(ds.taobaoTotal)}</div>
          </div>
        </div>
      </section>
    ` : ''}

    <section class="card">
      <h3 class="card-title">消费日历</h3>
      <div class="card-sub">圆点越大表示当日支出越多，点击日期可看明细</div>
      <div class="rhythm-grid">
        ${['日', '一', '二', '三', '四', '五', '六'].map((d) => `<div class="rhythm-dow">${d}</div>`).join('')}
        ${cells.map((c) => {
          if (c.empty) return `<div class="rhythm-cell empty"></div>`;
          const ratio = c.spend / maxDay;
          const size = c.spend > 0 ? Math.round(5 + ratio * 10) : 0;
          return `
            <button class="rhythm-cell ${ui.journalDay === c.day ? 'selected' : ''}" data-action="select-day" data-day="${c.day}">
              <span class="mono" style="font-size:10.5px;color:var(--ink-3)">${c.day}</span>
              ${size > 0 ? `<span class="rhythm-dot ${ratio > 0.6 ? 'hot' : ''}" style="width:${size}px;height:${size}px"></span>` : `<span style="height:5px"></span>`}
            </button>
          `;
        }).join('')}
      </div>

      ${ui.journalDay ? `
        <div style="margin-top:16px;padding-top:14px;border-top:0.5px dashed var(--line-dashed)">
          <div style="display:flex;justify-content:space-between;margin-bottom:10px;font-size:13.5px">
            <strong>${ui.month + 1}月${ui.journalDay}日</strong>
            <span class="mono">¥${formatMoney(summary.byDay[ui.journalDay] || 0)}</span>
          </div>
          ${dayTxs.length === 0
            ? `<div style="font-size:12.5px;color:var(--ink-3)">当天零支出</div>`
            : `<div class="tx-cards-stack">${dayTxs.map((tx) => renderTxCard(tx, state.cards, ui)).join('')}</div>`}
        </div>
      ` : ''}
    </section>
  `;
}

/* ==========================================================================
   TAB 3: 分期 · SCHEME A DONUT HERO + SCHEME B HORIZONTAL GANTT TIMELINE
   ========================================================================== */
export function renderCreditView(state) {
  const active = state.installments.filter((p) => !p.settled && p.paidPeriods < p.periods);
  const completed = state.installments.filter((p) => p.settled || p.paidPeriods >= p.periods);
  const monthlyTotal = Math.round(active.reduce((s, p) => s + p.monthlyAmount, 0) * 100) / 100;
  const remainTotal = Math.round(active.reduce((s, p) => s + p.monthlyAmount * (p.periods - p.paidPeriods), 0) * 100) / 100;
  const paidTotal = active.reduce((s, p) => s + p.monthlyAmount * p.paidPeriods, 0);
  const grandTotal = paidTotal + remainTotal;
  const paidPct = grandTotal > 0 ? Math.round((paidTotal / grandTotal) * 100) : 0;
  const dashOffset = Math.round(176 - (176 * paidPct) / 100);

  const waterfall = computeInstallmentWaterfall(state.installments);
  const firstDropIdx = waterfall.findIndex((w, idx) => idx > 0 && w.total < waterfall[0].total);
  const firstDrop = firstDropIdx > 0 ? waterfall[firstDropIdx] : null;
  const dropDiff = firstDrop ? Math.round(waterfall[0].total - firstDrop.total) : 0;

  const { i, d } = splitMoney(monthlyTotal);
  const graceList = state.cards.map((c) => computeCardGraceInfo(c)).sort((a, b) => b.graceDays - a.graceDays);
  const best = graceList[0];

  return `
    <!-- Scheme A Sculpted Hero Card with SVG Donut Progress Ring -->
    <section class="hero-card">
      <div class="inst-hero-flex">
        <div style="min-width:0;flex:1">
          <div style="font-size:12px;color:var(--hero-muted)">进行中分期月供 · ${active.length} 笔</div>
          <div class="hero-amount" style="margin-top:6px">
            <span class="yen">¥</span>${i}<span class="cents">${d}</span>
          </div>
          <div style="margin-top:12px;display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px">
            ${firstDrop ? `<span class="liberation-badge">${firstDrop.label}起减负 -¥${dropDiff}</span>` : ''}
            ${remainTotal > 0 ? `<span class="mono" style="color:var(--hero-muted)">后续待还 ¥${formatMoney(remainTotal)}</span>` : `<span style="color:var(--hero-muted)">暂无待还分期</span>`}
          </div>
        </div>

        ${active.length > 0 ? `
          <div class="donut-wrap" title="总体分期清偿进度 ${paidPct}%">
            <svg viewBox="0 0 68 68">
              <circle cx="34" cy="34" r="28" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="5.5"/>
              <circle cx="34" cy="34" r="28" fill="none" stroke="var(--accent)" stroke-width="5.5" stroke-dasharray="176" stroke-dashoffset="${dashOffset}" stroke-linecap="round"/>
            </svg>
            <div class="donut-label">
              <div class="donut-pct">${paidPct}%</div>
              <div class="donut-sub">已还</div>
            </div>
          </div>
        ` : `
          <button class="btn-flat accent" style="height:38px;flex-shrink:0" data-action="open-installment-keypad">+ 记分期</button>
        `}
      </div>
    </section>

    <!-- Scheme B Horizontal 6-Month Gantt Timeline -->
    ${active.length > 0 ? `
      <section class="gantt-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <h3 class="card-title">未来半年分期跨度</h3>
            <div class="card-sub">一目了然看到每笔分期几月还完</div>
          </div>
          <button class="budget-link primary" data-action="open-installment-keypad">+ 记分期</button>
        </div>

        <div class="gantt-axis">
          ${waterfall.map((w, idx) => `<span class="${idx === 0 ? 'cur' : ''}">${w.label}</span>`).join('')}
        </div>

        ${active.map((plan) => {
          const remain = plan.periods - plan.paidPeriods;
          const spanCols = Math.min(6, 1 + remain);
          const freeCols = 6 - spanCols;
          const payoffLabel = computePayoffDateLabel(remain);
          const endMonthLabel = waterfall[spanCols - 1]?.label || payoffLabel;
          return `
            <div class="gantt-item">
              <div class="gantt-item-head">
                <span class="gantt-item-name">${escapeHTML(plan.title)} <span class="mono" style="font-size:11px;color:var(--ink-3)">${plan.paidPeriods}/${plan.periods}期</span></span>
                <span class="gantt-item-amt">¥${formatMoney(plan.monthlyAmount)}</span>
              </div>
              <div class="gantt-track">
                <div class="gantt-bar ${freeCols > 0 ? 'ending' : ''}" style="grid-column:span ${spanCols}">
                  <span>${freeCols > 0 ? `剩${remain}期` : `当前第${plan.paidPeriods}期`}</span>
                  <span>${freeCols > 0 ? `${endMonthLabel}结清 ✓` : `至 ${payoffLabel} →`}</span>
                </div>
                ${freeCols > 0 ? `
                  <div class="gantt-free" style="grid-column:span ${freeCols}">
                    ${freeCols >= 2 ? `释放 +¥${Math.round(plan.monthlyAmount)}/月` : `+¥${Math.round(plan.monthlyAmount)}`}
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}

        <div class="gantt-totals">
          ${waterfall.map((w, idx) => {
            const cls = idx === 0 ? 'cur' : (idx === firstDropIdx ? 'drop' : '');
            return `<span class="${cls}">${w.total > 0 ? '¥' + Math.round(w.total) : '¥0'}</span>`;
          }).join('')}
        </div>
      </section>

      <!-- Individual Installment Control Cards with High-Contrast Segmented Cells -->
      <div style="display:flex;flex-direction:column;gap:10px">
        ${active.map((plan) => {
          const remain = plan.periods - plan.paidPeriods;
          const remainAmt = Math.round(remain * plan.monthlyAmount * 100) / 100;
          const pct = Math.round((plan.paidPeriods / plan.periods) * 100);
          const payoffLabel = computePayoffDateLabel(remain);
          const card = state.cards.find((c) => c.id === plan.cardId);

          return `
            <article class="inst-detail-card">
              <div class="tx-card-top">
                <div class="tx-title">${escapeHTML(plan.title)}</div>
                <div style="text-align:right;flex-shrink:0">
                  <div class="mono" style="font-size:16.5px;font-weight:600;color:var(--accent)">¥${formatMoney(plan.monthlyAmount)}</div>
                  <div style="font-size:10.5px;color:var(--ink-3)">每期月供</div>
                </div>
              </div>

              ${renderSegmentedMatrix(plan.paidPeriods, plan.periods, false)}

              <div class="seg-legend-row">
                <div class="seg-legend-items">
                  <span class="seg-dot-key"><span class="seg-swatch paid"></span>已还 ${plan.paidPeriods - 1}</span>
                  <span class="seg-dot-key"><span class="seg-swatch current"></span>本期第 ${plan.paidPeriods}</span>
                  <span class="seg-dot-key"><span class="seg-swatch unpaid"></span>待还 ${remain}</span>
                </div>
                <span class="mono" style="color:var(--accent);font-weight:600">${pct}%</span>
              </div>

              <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--ink-2);flex-wrap:wrap;gap:6px">
                <span>${card ? escapeHTML(card.name) + ' · ' : ''}共 ${plan.periods} 期</span>
                <span class="mono">余 ¥${formatMoney(remainAmt)} · ${payoffLabel} 还清</span>
              </div>

              <div class="inst-actions-row">
                <button class="budget-link primary" data-action="advance-installment" data-inst-id="${plan.id}">记入第 ${plan.paidPeriods + 1} 期</button>
                <div style="display:flex;gap:6px">
                  <button class="budget-link" data-action="edit-installment" data-inst-id="${plan.id}">修改</button>
                  <button class="budget-link" data-action="settle-installment" data-inst-id="${plan.id}">结清</button>
                  <button class="budget-link" style="color:var(--danger)" data-action="delete-installment" data-inst-id="${plan.id}">删除</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    ` : ''}

    ${completed.length > 0 ? `
      <section class="card" style="padding:16px 18px">
        <div style="font-size:12.5px;color:var(--ink-3);margin-bottom:10px">已结清分期（${completed.length}）</div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${completed.map((plan) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:12px;background:var(--bg-surface-2);opacity:0.78">
              <div>
                <div style="font-size:13.5px;text-decoration:line-through">${escapeHTML(plan.title)}</div>
                <div class="mono" style="font-size:11px;color:var(--positive);margin-top:2px">已还完 ${plan.periods}/${plan.periods} 期 · ¥${formatMoney(plan.monthlyAmount)}/月</div>
              </div>
              <button class="budget-link" data-action="delete-installment" data-inst-id="${plan.id}">移除</button>
            </div>
          `).join('')}
        </div>
      </section>
    ` : ''}

    <!-- Credit Card Wallet & Metallic Grace Period Radar -->
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <h3 class="card-title">我的信用卡</h3>
          <div class="card-sub">填入账单日与还款日，自动算今日免息期</div>
        </div>
        <button class="budget-link" data-action="open-add-card">+ 添加卡片</button>
      </div>

      ${best ? `
        <div class="grace-card">
          <div>
            <div style="font-size:10.5px;letter-spacing:0.1em;color:var(--accent);font-weight:600">TODAY'S BEST · 今日刷卡推荐</div>
            <div style="font-size:16px;font-weight:600;margin-top:4px">${escapeHTML(best.card.name)} <span class="mono" style="font-size:12px;opacity:0.65">${escapeHTML(best.card.last4)}</span></div>
            <div style="font-size:11.5px;color:var(--hero-muted);margin-top:3px">账单日每月 ${best.card.billingDay} 日 · 预计 ${best.dueLabel} 还款</div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            <div class="mono" style="font-size:30px;font-weight:700;color:var(--accent);line-height:1">${best.graceDays}</div>
            <div style="font-size:10.5px;color:var(--hero-muted);margin-top:3px">天免息期</div>
          </div>
        </div>
      ` : ''}

      ${graceList.length > 0 ? `
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
          ${graceList.map((info) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-radius:13px;background:var(--bg-surface-2)">
              <div>
                <div style="font-weight:600;font-size:14px">${escapeHTML(info.card.name)} <span class="mono" style="font-size:11.5px;color:var(--ink-3)">**** ${escapeHTML(info.card.last4)}</span></div>
                <div style="font-size:12px;color:var(--ink-3);margin-top:2px">账单日 ${info.card.billingDay}日 · 还款日 ${info.card.dueDay}日 · ${info.graceDays}天免息</div>
              </div>
              <button class="budget-link" data-action="delete-card" data-card-id="${info.card.id}">删除</button>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </section>
  `;
}

/* ==========================================================================
   SPACIOUS KEYPAD SHEET (Zero Coupon Clutter!)
   ========================================================================== */
export function renderKeypadSheet(state, draft) {
  const isIncome = draft.type === 'income';
  const isDelivery = !isIncome && (draft.channel === 'meituan' || draft.channel === 'taobao_flash');
  const isCredit = !isIncome && draft.channel === 'credit';
  const isInst = !isIncome && draft.channel === 'installment';
  const cat = CATEGORIES[draft.category] || CATEGORIES.dining;
  const visibleChannels = isIncome
    ? CHANNEL_LIST.filter((ch) => ['wechat', 'alipay', 'credit'].includes(ch.id))
    : CHANNEL_LIST;

  const baseAmt = draft.evaluatedAmount || 0;
  const isMonthlyInput = draft.instInputMode === 'monthly';
  const instMonthlyNum = isInst && baseAmt > 0
    ? (isMonthlyInput
      ? Math.round(baseAmt * 100) / 100
      : Math.round(((baseAmt / draft.periods) + baseAmt * (draft.feeRate / 100)) * 100) / 100)
    : 0;
  const instTotalNum = isInst && baseAmt > 0
    ? (isMonthlyInput ? Math.round(baseAmt * draft.periods * 100) / 100 : Math.round(baseAmt * 100) / 100)
    : 0;
  const instMonthly = instMonthlyNum.toFixed(2);

  return `
    <div class="pad-wrap">
      <div class="pad-display">
        <div class="pad-display-top">
          <div class="seg-switch">
            <button class="${!isIncome ? 'active' : ''}" data-action="draft-type" data-type="expense">支出</button>
            <button class="${isIncome ? 'active' : ''}" data-action="draft-type" data-type="income">收入</button>
          </div>
          <span class="pad-hint" id="pad-hint-label">${escapeHTML(draft.exprDisplay || (isInst ? (isMonthlyInput ? `填每期月供 · 第${draft.currentPeriod}/${draft.periods}期 · 总¥${formatMoney(instTotalNum)}` : `填商品总价 · 第${draft.currentPeriod}/${draft.periods}期 · 月供¥${instMonthly}`) : '支持算式如 42-10'))}</span>
        </div>

        <div class="pad-amount-row">
          <span class="pad-yen">${isIncome ? '+' : '¥'}</span>
          <span class="pad-val">${escapeHTML(draft.expr || '0')}</span>
        </div>

        <div class="pad-note-row">
          <input
            class="pad-note-input"
            id="draft-merchant-input"
            type="text"
            value="${escapeHTML(draft.merchant)}"
            placeholder="写个备注或店名（可不填）"
          />
          <button class="cat-select-btn" id="cat-select-btn" data-action="toggle-cat-picker">
            ${cat.symbol} ${cat.name} ▾
          </button>
        </div>
      </div>

      ${draft.showCatPicker ? `
        <div class="cat-picker-grid">
          ${CATEGORY_LIST.filter((c) => isIncome ? c.id === 'income' : c.id !== 'income').map((c) => `
            <button class="cat-opt ${draft.category === c.id ? 'active' : ''}" data-action="draft-category" data-category="${c.id}">
              ${c.symbol} ${c.name}
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div class="channel-grid">
        ${visibleChannels.map((ch) => `
          <button class="channel-pill ${draft.channel === ch.id ? 'active' : ''}" data-action="draft-channel" data-channel="${ch.id}">
            <span class="dot" style="background:${ch.color}"></span>
            <span>${ch.short}</span>
          </button>
        `).join('')}
      </div>

      ${isDelivery ? `
        <div class="extra-box">
          <div class="extra-row">
            <span class="extra-label">实际扣款方式</span>
            <div class="reel-group">
              ${SUB_PAY_RAILS.map((r) => `
                <button class="reel-btn ${draft.subPay === r.id ? 'active' : ''}" data-action="draft-subpay" data-subpay="${r.id}">${r.label}</button>
              `).join('')}
            </div>
          </div>
        </div>
      ` : ''}

      ${isCredit && state.cards.length > 0 ? `
        <div class="extra-box">
          <div class="extra-row">
            <span class="extra-label">刷哪张卡</span>
            <div class="reel-group">
              ${state.cards.map((c) => `
                <button class="reel-btn ${draft.cardId === c.id ? 'active' : ''}" data-action="draft-card" data-card-id="${c.id}">${escapeHTML(c.name)}</button>
              `).join('')}
            </div>
          </div>
        </div>
      ` : ''}

      ${isInst ? `
        <div class="extra-box">
          <div class="extra-row">
            <span class="extra-label">上方金额代表</span>
            <div class="reel-group">
              <button class="reel-btn ${!isMonthlyInput ? 'active' : ''}" data-action="draft-inst-mode" data-mode="total">商品总价</button>
              <button class="reel-btn ${isMonthlyInput ? 'active' : ''}" data-action="draft-inst-mode" data-mode="monthly">每期月供</button>
            </div>
          </div>
          <div class="extra-row">
            <span class="extra-label">总期数</span>
            <div class="reel-group">
              ${[3, 6, 12, 24].map((p) => `
                <button class="reel-btn ${draft.periods === p ? 'active' : ''}" data-action="draft-periods" data-periods="${p}">${p}期</button>
              `).join('')}
            </div>
          </div>
          <div class="extra-row">
            <span class="extra-label" id="cur-remain-label">当前第几期${draft.currentPeriod === draft.periods ? '（最后一期）' : `（还剩 ${draft.periods - draft.currentPeriod} 期）`}</span>
            <div class="reel-group" style="align-items:center">
              <button class="reel-btn" data-action="draft-cur-dec" aria-label="上一期" ${draft.currentPeriod <= 1 ? 'style="opacity:0.4"' : ''}>−</button>
              <span class="mono" style="font-size:12.5px;font-weight:600;display:inline-flex;align-items:center;gap:2px">
                第<input id="draft-cur-input" type="number" inputmode="numeric" min="1" max="${draft.periods}" value="${draft.currentPeriod}" style="width:36px;height:26px;text-align:center;border:0.5px solid var(--line-strong);border-radius:6px;background:var(--bg-surface);font-family:var(--font-mono);font-size:13px;font-weight:600;outline:none" />/${draft.periods}期
              </span>
              <button class="reel-btn" data-action="draft-cur-inc" aria-label="下一期" ${draft.currentPeriod >= draft.periods ? 'style="opacity:0.4"' : ''}>+</button>
            </div>
          </div>
          <div class="extra-row">
            <span class="extra-label">本期入账 <strong class="mono" style="color:var(--accent)">¥${instMonthly}/月</strong>${!isMonthlyInput ? ` · 费率 ${draft.feeRate}%` : ` · 总计 ¥${formatMoney(instTotalNum)}`}</span>
            ${!isMonthlyInput ? `
              <div class="reel-group">
                <button class="reel-btn ${draft.feeRate === 0 ? 'active' : ''}" data-action="draft-feerate" data-rate="0">免息</button>
                <button class="reel-btn ${draft.feeRate === 0.6 ? 'active' : ''}" data-action="draft-feerate" data-rate="0.6">0.6%</button>
              </div>
            ` : ''}
          </div>
        </div>
      ` : ''}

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
        <button class="b-key stamp" data-action="submit-draft">${draft.editId ? '保存修改' : '记下'}</button>
      </div>
    </div>
  `;
}

/* ==========================================================================
   RECEIPT INSPECTOR MODAL (Zero Coupon Clutter)
   ========================================================================== */
export function renderReceiptModal(tx, cards) {
  if (!tx) return '';
  const ch = CHANNELS[tx.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[tx.category] || CATEGORIES.dining;
  const card = cards.find((c) => c.id === tx.cardId);
  const sub = SUB_PAY_RAILS.find((r) => r.id === tx.subPay);
  const dt = new Date(tx.date);
  const serial = `NO. VL-${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}-${tx.id.slice(-4).toUpperCase()}`;
  const displayTitle = tx.installmentMeta ? stripPeriodSuffix(tx.merchant) : tx.merchant;

  return `
    <div class="thermal-ticket">
      <div class="ticket-head">
        <div class="ticket-serial">${serial}</div>
        <div class="ticket-merchant">${escapeHTML(displayTitle)}</div>
        <div class="ticket-amount-big">${tx.type === 'income' ? '+' : '¥'}${formatMoney(tx.amount)}</div>
        <div class="ticket-stamp">${ch.name}</div>
      </div>

      <div class="ticket-rows">
        <div class="ticket-kv"><span class="k">支付方式</span><span class="v">${ch.name}${sub ? ' · ' + sub.label : ''}${card ? ' · ' + escapeHTML(card.name) : ''}</span></div>
        <div class="ticket-kv"><span class="k">分类</span><span class="v">${cat.symbol} ${cat.name}</span></div>
        <div class="ticket-kv"><span class="k">时间</span><span class="v mono">${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}</span></div>
        ${tx.installmentMeta ? `<div class="ticket-kv"><span class="k">分期进度</span><span class="v mono">第 ${tx.installmentMeta.current}/${tx.installmentMeta.total} 期 · 总计 ¥${formatMoney(tx.installmentMeta.totalAmount)}</span></div>` : ''}
      </div>

      <div class="ticket-actions">
        <button class="btn-flat ink" data-action="export-receipt-poster" data-tx-id="${tx.id}">保存小票图</button>
        <button class="btn-flat" data-action="edit-tx" data-tx-id="${tx.id}">修改</button>
        <button class="btn-flat danger" style="grid-column:span 2" data-action="tear-tx" data-tx-id="${tx.id}">删除这条记录</button>
      </div>
    </div>
  `;
}

/* ==========================================================================
   SETTINGS DRAWER
   ========================================================================== */
export function renderSettingsModal(state) {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const shortcutUrl = `${baseUrl}?quick=1&autosave=0&text=[OCR文本]`;

  return `
    <div class="settings-group">
      <div class="settings-group-title">版本与更新</div>
      <div class="settings-card">
        <div>
          <div style="font-size:14px;font-weight:600">素笺 VELLUM <span class="mono" style="color:var(--accent)">${APP_VERSION}</span></div>
          <div style="font-size:12px;color:var(--ink-3);margin-top:2px">清除离线缓存并拉取最新代码（不会清除本地账单）</div>
        </div>
        <button class="btn-flat ink" data-action="force-refresh">立即刷新到最新版本</button>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-group-title">高定配色与手感</div>
      <div class="settings-card">
        <div class="theme-trio">
          ${EDITIONS.map((ed) => `
            <button class="theme-opt ${state.theme === ed.id ? 'active' : ''}" data-action="set-theme" data-theme="${ed.id}">
              <span class="theme-swatch" style="background:${ed.swatch}"></span>
              <span>${ed.name}</span>
            </button>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:13.5px">键盘机械微声</span>
          <button class="budget-link" data-action="toggle-sound">${state.soundEnabled ? '已开启' : '已静音'}</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:13.5px">月度预算</span>
          <button class="budget-link" data-action="open-budget">${state.monthlyBudget > 0 ? '¥' + state.monthlyBudget.toLocaleString() : '未设置'}</button>
        </div>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-group-title">iPhone / iPad 轻点背面无感记账</div>
      <div class="settings-card">
        <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.75;color:var(--ink-2)">
          <li>在 Safari 点击分享 → <strong>添加到主屏幕</strong>。</li>
          <li>打开苹果「快捷指令」新建指令：<strong>截屏</strong> → <strong>从图像提取文本</strong> → <strong>URL 编码</strong> → <strong>打开 URL</strong>（粘贴下方链接，把末尾替换为编码后的文本）。</li>
          <li>在「设置 → 辅助功能 → 触控 → 轻点背面」绑定该指令即可。</li>
        </ol>
        <div class="code-box">${escapeHTML(shortcutUrl)}</div>
        <button class="btn-flat ink" data-action="copy-text" data-copy="${escapeHTML(shortcutUrl)}">复制快捷指令链接</button>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-group-title">导入支付宝 / 微信支付账单</div>
      <div class="settings-card">
        <div style="font-size:12.5px;color:var(--ink-2);line-height:1.6">
          100% 在你的设备本地离线解析，不上传任何服务器，自动识别美团外卖、淘宝闪购并去重。
        </div>
        <label class="btn-flat" style="cursor:pointer">
          选择支付宝 / 微信 CSV 账单文件
          <input type="file" id="csv-file-input" accept=".csv,text/csv" style="display:none" />
        </label>
      </div>
    </div>

    <div class="settings-group">
      <div class="settings-group-title">本地数据备份</div>
      <div class="settings-card">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <button class="btn-flat" data-action="export-json">导出备份</button>
          <label class="btn-flat" style="cursor:pointer">
            恢复备份
            <input type="file" id="json-import-input" accept=".json,application/json" style="display:none" />
          </label>
        </div>
        <button class="btn-flat danger" data-action="clear-all">清空全部数据</button>
      </div>
    </div>

    <div class="settings-group" style="margin-bottom:4px">
      <div class="settings-group-title">关于素笺</div>
      <div class="settings-card">
        ${DESIGN_STORY_CHAPTERS.map((ch) => `
          <div>
            <div class="mono" style="font-size:10.5px;color:var(--accent);font-weight:600">${ch.num}</div>
            <div style="font-weight:600;font-size:14px;margin-top:2px">${ch.title}</div>
            <div style="font-size:12.5px;color:var(--ink-2);line-height:1.65;margin-top:3px">${ch.body}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
