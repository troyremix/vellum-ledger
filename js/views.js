/* ==========================================================================
   VELLUM · 素笺 v2 — Minimalist, High-Clarity View Renderers
   Zero clutter, zero fake data, clear guidance, progressive disclosure.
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
  return (Number(n) || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function splitMoney(n) {
  const [i, d] = formatMoney(n).split('.');
  return { i, d: '.' + (d || '00') };
}

function getAgeClass(iso) {
  const now = new Date();
  const d = new Date(iso);
  const diff = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (diff <= 0) return 'age-fresh';
  if (diff <= 4) return 'age-recent';
  return 'age-archival';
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

/* ==========================================================================
   TAB 1: 账本 · LEDGER (Serene, Unmistakable Home)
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

  // Group by calendar date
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

  return `
    <!-- 1. Calm Monthly Summary Card -->
    <section class="summary-card">
      <div class="summary-label-row">
        <span>${ui.month + 1}月支出${summary.income > 0 ? ` · 收入 +¥${formatMoney(summary.income)}` : ''}</span>
        <button class="budget-link" data-action="open-budget">
          ${hasBudget ? `余 ¥${Math.round(summary.safeRemaining).toLocaleString()}` : '设置月预算'}
        </button>
      </div>

      <div class="summary-amount">
        <span class="yen">¥</span>${i}<span class="cents">${d}</span>
      </div>

      ${hasBudget ? `
        <div class="horizon-line-wrap">
          <div class="horizon-track">
            <div class="horizon-spent" style="width:${spentPct.toFixed(1)}%"></div>
            ${instPct > 0 ? `<div class="horizon-inst" style="width:${instPct.toFixed(1)}%"></div>` : ''}
          </div>
          <div class="summary-footnote">
            <span>预算 ¥${summary.budget.toLocaleString()} · 已用 ${Math.round(spentPct)}%</span>
            ${summary.couponSaved > 0 ? `<span class="saved">优惠省 ¥${formatMoney(summary.couponSaved)}</span>` : ''}
          </div>
        </div>
      ` : (summary.couponSaved > 0 || summary.committedInstallments > 0 ? `
        <div class="summary-footnote" style="margin-top:14px">
          ${summary.couponSaved > 0 ? `<span class="saved">本月神券/补贴省 ¥${formatMoney(summary.couponSaved)}</span>` : '<span></span>'}
          ${summary.committedInstallments > 0 ? `<span class="mono">待还分期 ¥${Math.round(summary.committedInstallments)}/月</span>` : ''}
        </div>
      ` : '')}
    </section>

    <!-- 2. Quiet One-Line Smart Capture Bar -->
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

    <!-- 3. Either Clear 3-Step Start Guide (When Empty) OR Clean Paper Ledger -->
    ${isBrandNew ? `
      <section class="welcome-card">
        <div class="welcome-head">
          <h2 class="welcome-title">纸面已净，随时记下第一笔</h2>
          <p class="welcome-sub">没有测试数据，所有账目仅保存在你自己的设备本地。</p>
        </div>

        <div class="guide-steps">
          <div class="guide-step">
            <span class="step-num">1</span>
            <div>
              <div class="step-title">两种最快记账方式</div>
              <div class="step-desc">点右下角橙色 <strong>「+ 记一笔」</strong> 用大键盘输入；或在上方输入框直接写 <strong>「美团 32 微信」</strong>、<strong>「淘宝闪购 霸王茶姬 18 支付宝」</strong> 回车落账。</div>
            </div>
          </div>
          <div class="guide-step">
            <span class="step-num">2</span>
            <div>
              <div class="step-title">iPhone 轻点背面 · 无感自动记</div>
              <div class="step-desc">点右上角 <strong>设置</strong>，30 秒配置苹果自带快捷指令，微信、支付宝、美团、淘宝闪购付款后轻敲手机背面即自动识别记账。</div>
            </div>
          </div>
          <div class="guide-step">
            <span class="step-num">3</span>
            <div>
              <div class="step-title">信用卡分期 & 历史账单导入</div>
              <div class="step-desc">记账选 <strong>「分期」</strong> 自动拆分未来月供；也可以在 <strong>设置</strong> 里直接导入微信或支付宝导出的 CSV 账单。</div>
            </div>
          </div>
        </div>

        <div class="welcome-cta-row">
          <button class="btn-flat accent" data-action="open-keypad">+ 记下第一笔</button>
          <button class="btn-flat" data-action="open-settings">配置无感记账 / 导入账单</button>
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
              <span style="width:7px;height:7px;border-radius:50%;background:${ch.color}"></span>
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
            <span class="day-sum">¥${formatMoney(grp.total)}</span>
          </div>
          <div class="receipt-list">
            ${grp.items.map((tx) => renderTxRow(tx, ui)).join('')}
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
    ${p.couponSaved > 0 ? `<span class="tag-saved" style="font-size:12px">省¥${p.couponSaved}</span>` : ''}
    ${p.installmentPlan ? `<span class="tag-inst" style="font-size:12px">第${p.installmentPlan.currentPeriod || 1}/${p.installmentPlan.periods}期</span>` : ''}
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

function renderTxRow(tx, ui) {
  const ch = CHANNELS[tx.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[tx.category] || CATEGORIES.dining;
  const dt = new Date(tx.date);
  const hm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  return `
    <article
      class="tx-row ${getAgeClass(tx.date)} ${ui.lastPrintedId === tx.id ? 'just-printed' : ''}"
      data-action="inspect-tx"
      data-tx-id="${tx.id}"
    >
      <div class="ch-badge" style="background:${ch.soft};color:${ch.color}">${ch.svg}</div>
      <div class="tx-mid">
        <div class="tx-name">${escapeHTML(tx.merchant)}</div>
        <div class="tx-meta">
          <span>${ch.short} · ${cat.name}</span>
          ${tx.couponSaved > 0 ? `<span class="tag-saved">省¥${tx.couponSaved}</span>` : ''}
          ${tx.installmentMeta ? `<span class="tag-inst">${tx.installmentMeta.current}/${tx.installmentMeta.total}期</span>` : ''}
          <span class="mono">${hm}</span>
        </div>
      </div>
      <div class="tx-amt ${tx.type === 'income' ? 'income' : ''}">
        ${tx.type === 'income' ? '+' : '-'}¥${formatMoney(tx.amount)}
      </div>
    </article>
  `;
}

/* ==========================================================================
   TAB 2: 统计 · INSIGHTS (Clean & Effortless to Read)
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
    <!-- Payment Channel Breakdown -->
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
              <span style="width:9px;height:9px;border-radius:3px;background:${ch.color}"></span>
              <span>${ch.name}</span>
              <span class="mono" style="font-size:12px;color:var(--ink-3)">${pct}%</span>
              <span class="mono" style="font-weight:600">¥${formatMoney(val)}</span>
            </div>
          `;
        }).join('')}
      </div>
    </section>

    <!-- Delivery & Flash Commerce (Shown ONLY if you actually have orders) -->
    ${hasDelivery ? `
      <section class="card">
        <h3 class="card-title">外卖与闪购小计</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px">
          <div style="padding:14px;border-radius:14px;background:var(--bg-canvas)">
            <div style="font-size:12.5px;color:var(--ink-2)">美团外卖 (${ds.meituanCount}单)</div>
            <div class="mono" style="font-size:20px;font-weight:600;margin-top:6px">¥${formatMoney(ds.meituanTotal)}</div>
            ${ds.meituanSaved > 0 ? `<div style="font-size:11.5px;color:var(--positive);margin-top:3px">神券省 ¥${ds.meituanSaved.toFixed(1)}</div>` : ''}
          </div>
          <div style="padding:14px;border-radius:14px;background:var(--bg-canvas)">
            <div style="font-size:12.5px;color:var(--ink-2)">淘宝闪购 (${ds.taobaoCount}单)</div>
            <div class="mono" style="font-size:20px;font-weight:600;margin-top:6px">¥${formatMoney(ds.taobaoTotal)}</div>
            ${ds.taobaoSaved > 0 ? `<div style="font-size:11.5px;color:var(--positive);margin-top:3px">红包省 ¥${ds.taobaoSaved.toFixed(1)}</div>` : ''}
          </div>
        </div>
      </section>
    ` : ''}

    <!-- Spending Calendar Dot Matrix -->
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
        <div style="margin-top:14px;padding-top:12px;border-top:0.5px dashed var(--line-dashed)">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:13.5px">
            <strong>${ui.month + 1}月${ui.journalDay}日</strong>
            <span class="mono">¥${formatMoney(summary.byDay[ui.journalDay] || 0)}</span>
          </div>
          ${dayTxs.length === 0
            ? `<div style="font-size:12.5px;color:var(--ink-3)">当天零支出</div>`
            : `<div class="receipt-list">${dayTxs.map((tx) => renderTxRow(tx, ui)).join('')}</div>`}
        </div>
      ` : ''}
    </section>
  `;
}

/* ==========================================================================
   TAB 3: 分期 · INSTALLMENTS & CREDIT CARDS
   ========================================================================== */
export function renderCreditView(state) {
  const active = state.installments.filter((p) => !p.settled && p.paidPeriods < p.periods);
  const completed = state.installments.filter((p) => p.settled || p.paidPeriods >= p.periods);
  const monthlyTotal = Math.round(active.reduce((s, p) => s + p.monthlyAmount, 0) * 100) / 100;
  const remainTotal = Math.round(active.reduce((s, p) => s + p.monthlyAmount * (p.periods - p.paidPeriods), 0) * 100) / 100;
  const waterfall = computeInstallmentWaterfall(state.installments);
  const maxWf = Math.max(1, ...waterfall.map((w) => w.total));

  const graceList = state.cards.map((c) => computeCardGraceInfo(c)).sort((a, b) => b.graceDays - a.graceDays);
  const best = graceList[0];

  return `
    <!-- Installment Overview -->
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
        <div>
          <div style="font-size:12.5px;color:var(--ink-3)">进行中的分期月供（${active.length} 笔）</div>
          <div class="mono" style="font-size:32px;font-weight:600;margin-top:4px">¥${formatMoney(monthlyTotal)}<span style="font-size:13px;color:var(--ink-3);font-weight:400">/月</span></div>
          ${remainTotal > 0 ? `<div class="card-sub">后续剩余待还总计 ¥${formatMoney(remainTotal)}</div>` : ''}
        </div>
        <button class="btn-flat accent" style="height:38px" data-action="open-installment-keypad">+ 记分期</button>
      </div>

      ${active.length > 0 ? `
        <div class="waterfall-chart">
          ${waterfall.map((w) => {
            const h = w.total > 0 ? Math.max(8, (w.total / maxWf) * 100) : 3;
            return `
              <div class="wf-col">
                <span class="mono" style="font-size:10px;color:var(--ink-2)">${w.total > 0 ? '¥' + Math.round(w.total) : '0'}</span>
                <div class="wf-bar-wrap"><div class="wf-bar" style="height:${h}%"></div></div>
                <span class="mono" style="font-size:11px;color:var(--ink-3)">${w.label}</span>
              </div>
            `;
          }).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:18px">
          ${active.map((plan) => {
            const remain = plan.periods - plan.paidPeriods;
            const remainAmt = Math.round(remain * plan.monthlyAmount * 100) / 100;
            const cols = Math.min(plan.periods, 12);
            return `
              <div class="inst-item">
                <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
                  <div>
                    <strong style="font-size:14.5px">${escapeHTML(plan.title)}</strong>
                    <div style="font-size:11.5px;color:var(--ink-3);margin-top:2px">总计 ¥${formatMoney(plan.totalAmount)} · 剩余约 ¥${formatMoney(remainAmt)}</div>
                  </div>
                  <span class="mono" style="font-weight:600;color:var(--accent);flex-shrink:0">¥${formatMoney(plan.monthlyAmount)}/月</span>
                </div>
                <div class="inst-ticks" style="grid-template-columns:repeat(${cols},1fr)">
                  ${Array.from({ length: plan.periods }).map((_, idx) => {
                    const cls = idx < plan.paidPeriods - 1 ? 'paid' : (idx === plan.paidPeriods - 1 ? 'current' : '');
                    return `<span class="inst-tick ${cls}"></span>`;
                  }).join('')}
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--ink-2);flex-wrap:wrap;gap:6px">
                  <span>当前第 ${plan.paidPeriods}/${plan.periods} 期 · 剩 ${remain} 期</span>
                  <div style="display:flex;gap:6px">
                    <button class="budget-link" data-action="advance-installment" data-inst-id="${plan.id}">记下期</button>
                    <button class="budget-link" data-action="edit-installment" data-inst-id="${plan.id}">修改</button>
                    <button class="budget-link" data-action="settle-installment" data-inst-id="${plan.id}">结清</button>
                    <button class="budget-link" style="color:var(--danger)" data-action="delete-installment" data-inst-id="${plan.id}">删除</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <p class="card-sub" style="margin-top:14px">目前没有进行中的信用卡分期。记账时选择「分期」，即可自动拆月并预览未来 6 个月账单。</p>
      `}

      ${completed.length > 0 ? `
        <div style="margin-top:16px;padding-top:12px;border-top:0.5px dashed var(--line-dashed);display:flex;flex-direction:column;gap:8px">
          <div style="font-size:12px;color:var(--ink-3)">已结清分期（${completed.length}）</div>
          ${completed.map((plan) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:11px;background:var(--bg-canvas);opacity:0.75">
              <div>
                <div style="font-size:13.5px;text-decoration:line-through">${escapeHTML(plan.title)}</div>
                <div class="mono" style="font-size:11px;color:var(--positive)">已还完 ${plan.periods}/${plan.periods} 期 · ¥${formatMoney(plan.monthlyAmount)}/月</div>
              </div>
              <button class="budget-link" data-action="delete-installment" data-inst-id="${plan.id}">移除</button>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </section>

    <!-- Credit Card Wallet & Grace Period -->
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <h3 class="card-title">我的信用卡</h3>
          <div class="card-sub">填入账单日与还款日，自动算免息期</div>
        </div>
        <button class="budget-link" data-action="open-add-card">+ 添加卡片</button>
      </div>

      ${best ? `
        <div class="grace-pill-card" style="margin-top:14px">
          <div>
            <div style="font-size:11.5px;opacity:0.7">今日刷这张免息期最长</div>
            <div class="serif" style="font-size:17px;font-weight:600;margin-top:3px">${escapeHTML(best.card.name)}</div>
            <div style="font-size:11.5px;opacity:0.7;margin-top:2px">账单日 ${best.card.billingDay} 日 · 预计 ${best.dueLabel} 还款</div>
          </div>
          <div style="text-align:right">
            <div class="mono" style="font-size:30px;font-weight:700;color:var(--accent);line-height:1">${best.graceDays}</div>
            <div style="font-size:11px;opacity:0.7">天免息</div>
          </div>
        </div>
      ` : ''}

      ${graceList.length > 0 ? `
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
          ${graceList.map((info) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-radius:12px;background:var(--bg-canvas)">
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
   SPACIOUS BRAUN KEYPAD SHEET (Progressive Disclosure — Zero Clutter!)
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
      <!-- Clean LCD Display -->
      <div class="pad-display">
        <div class="pad-display-top">
          <div class="seg-switch">
            <button class="${draft.type === 'expense' ? 'active' : ''}" data-action="draft-type" data-type="expense">支出</button>
            <button class="${draft.type === 'income' ? 'active' : ''}" data-action="draft-type" data-type="income">收入</button>
          </div>
          <span class="pad-hint" id="pad-hint-label">${escapeHTML(draft.exprDisplay || (isInst ? (isMonthlyInput ? `填每期月供 · 第${draft.currentPeriod}/${draft.periods}期 · 总¥${formatMoney(instTotalNum)}` : `填商品总价 · 第${draft.currentPeriod}/${draft.periods}期 · 月供¥${instMonthly}`) : '支持算式如 42-10'))}</span>
        </div>

        <div class="pad-amount-row">
          <span class="pad-yen">${draft.type === 'income' ? '+' : '¥'}</span>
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

      <!-- Category Picker (Only opens when user taps the category chip) -->
      ${draft.showCatPicker ? `
        <div class="cat-picker-grid">
          ${CATEGORY_LIST.filter((c) => draft.type === 'income' ? c.id === 'income' : c.id !== 'income').map((c) => `
            <button class="cat-opt ${draft.category === c.id ? 'active' : ''}" data-action="draft-category" data-category="${c.id}">
              ${c.symbol} ${c.name}
            </button>
          `).join('')}
        </div>
      ` : ''}

      <!-- Payment Channels (Income hides delivery & installment rails) -->
      <div class="channel-grid">
        ${visibleChannels.map((ch) => `
          <button class="channel-pill ${draft.channel === ch.id ? 'active' : ''}" data-action="draft-channel" data-channel="${ch.id}">
            <span class="dot" style="background:${ch.color}"></span>
            <span>${ch.short}</span>
          </button>
        `).join('')}
      </div>

      <!-- Progressive Disclosure: Only appears when relevant! -->
      ${isDelivery ? `
        <div class="extra-box">
          <div class="extra-row">
            <span class="extra-label">实际扣款</span>
            <div class="reel-group">
              ${SUB_PAY_RAILS.map((r) => `
                <button class="reel-btn ${draft.subPay === r.id ? 'active' : ''}" data-action="draft-subpay" data-subpay="${r.id}">${r.label}</button>
              `).join('')}
            </div>
          </div>
          <div class="extra-row">
            <span class="extra-label">神券 / 红包省了（元）</span>
            <input class="coupon-inline" id="draft-coupon-input" type="number" inputmode="decimal" min="0" step="0.1" value="${draft.couponSaved || ''}" placeholder="0" />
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

      <!-- Spacious Braun Keypad -->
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
   THERMAL RECEIPT INSPECTOR MODAL
   ========================================================================== */
export function renderReceiptModal(tx, cards) {
  if (!tx) return '';
  const ch = CHANNELS[tx.channel] || CHANNELS.wechat;
  const cat = CATEGORIES[tx.category] || CATEGORIES.dining;
  const card = cards.find((c) => c.id === tx.cardId);
  const sub = SUB_PAY_RAILS.find((r) => r.id === tx.subPay);
  const dt = new Date(tx.date);
  const serial = `NO. VL-${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}-${tx.id.slice(-4).toUpperCase()}`;

  return `
    <div class="thermal-ticket">
      <div class="ticket-head">
        <div class="ticket-serial">${serial}</div>
        <div class="ticket-merchant">${escapeHTML(tx.merchant)}</div>
        <div class="ticket-amount-big">${tx.type === 'income' ? '+' : '¥'}${formatMoney(tx.amount)}</div>
        <div class="ticket-stamp">${ch.name}</div>
      </div>

      <div class="ticket-rows">
        <div class="ticket-kv"><span class="k">支付方式</span><span class="v">${ch.name}${sub ? ' · ' + sub.label : ''}${card ? ' · ' + escapeHTML(card.name) : ''}</span></div>
        <div class="ticket-kv"><span class="k">分类</span><span class="v">${cat.symbol} ${cat.name}</span></div>
        <div class="ticket-kv"><span class="k">时间</span><span class="v mono">${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}</span></div>
        ${tx.couponSaved > 0 ? `<div class="ticket-kv"><span class="k">优惠省下</span><span class="v mono" style="color:var(--positive)">-¥${formatMoney(tx.couponSaved)}</span></div>` : ''}
        ${tx.installmentMeta ? `<div class="ticket-kv"><span class="k">分期进度</span><span class="v mono">第 ${tx.installmentMeta.current}/${tx.installmentMeta.total} 期 (总价 ¥${formatMoney(tx.installmentMeta.totalAmount)})</span></div>` : ''}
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
   SETTINGS DRAWER (All Secondary Features Cleanly Tucked Away)
   ========================================================================== */
export function renderSettingsModal(state) {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const shortcutUrl = `${baseUrl}?quick=1&autosave=0&text=[OCR文本]`;

  return `
    <!-- 0. Version & Instant PWA Refresh -->
    <div class="settings-group">
      <div class="settings-group-title">版本与更新</div>
      <div class="settings-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
          <div>
            <div style="font-size:14px;font-weight:600">素笺 VELLUM <span class="mono" style="color:var(--accent)">${APP_VERSION}</span></div>
            <div style="font-size:12px;color:var(--ink-3);margin-top:2px">清除离线缓存并拉取最新代码（不会清除本地账单）</div>
          </div>
        </div>
        <button class="btn-flat ink" data-action="force-refresh">立即刷新到最新版本</button>
      </div>
    </div>

    <!-- 1. iPhone Shortcuts Frictionless Setup -->
    <div class="settings-group">
      <div class="settings-group-title">iPhone / iPad 轻点背面无感记账</div>
      <div class="settings-card">
        <ol style="margin:0;padding-left:18px;font-size:13px;line-height:1.75;color:var(--ink-2)">
          <li>在 Safari 点击分享 → <strong>添加到主屏幕</strong>。</li>
          <li>打开苹果「快捷指令」新建指令：<strong>截屏</strong> → <strong>从图像提取文本</strong> → <strong>URL 编码</strong> → <strong>打开 URL</strong>（粘贴下方链接，把末尾替换为编码后的文本）。</li>
          <li>在「设置 → 辅助功能 → 触控 → 轻点背面」绑定该指令，以后付完款敲两下手机背面即可记账。</li>
        </ol>
        <div class="code-box">${escapeHTML(shortcutUrl)}</div>
        <button class="btn-flat ink" data-action="copy-text" data-copy="${escapeHTML(shortcutUrl)}">复制快捷指令链接</button>
      </div>
    </div>

    <!-- 2. Local Alipay / WeChat CSV Import -->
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

    <!-- 3. Appearance & Tactile Sound -->
    <div class="settings-group">
      <div class="settings-group-title">材质主题与手感</div>
      <div class="settings-card">
        <div class="theme-trio">
          ${EDITIONS.map((ed) => `
            <button class="theme-opt ${state.theme === ed.id ? 'active' : ''}" data-action="set-theme" data-theme="${ed.id}">${ed.name}</button>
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

    <!-- 4. Local Backup & Reset -->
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

    <!-- 5. Design Story -->
    <div class="settings-group" style="margin-bottom:4px">
      <div class="settings-group-title">关于素笺 · 设计理念</div>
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
