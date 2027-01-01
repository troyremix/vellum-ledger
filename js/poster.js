/* ==========================================================================
   VELLUM · 素笺 — High-DPI Aesthetic Thermal Receipt & Journal PNG Generator
   Produces Xiaohongshu / iOS Share Sheet ready archival receipt posters
   ========================================================================== */

import { CATEGORIES, PAYMENTS, PLATFORMS, TYPES } from './constants.js?v=4.3.1';
import { dayKey, pad } from './finance.js?v=4.3.1';
import { installmentItem } from './views.js?v=4.3.1';

const pigments = { credit: '#8273b9', wechat: '#38765d', alipay: '#517eaa', debit: '#c06951',
  huabei: '#ae7c3f', cash: '#85934f', other: '#61504e', unknown: '#88877f' };

function drawPerforatedTicket(ctx, x, y, w, h, toothR = 7) {
  ctx.save();
  ctx.fillStyle = '#FFFEFB';
  ctx.shadowColor = 'rgba(24, 23, 21, 0.14)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  // Cut circular notches along top & bottom using canvas backdrop color
  ctx.save();
  ctx.fillStyle = '#EFECE3';
  const step = toothR * 2.5;
  for (let cx = x + step / 2; cx < x + w - 4; cx += step) {
    ctx.beginPath();
    ctx.arc(cx, y, toothR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, y + h, toothR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDashedRule(ctx, x1, x2, y) {
  ctx.save();
  ctx.strokeStyle = 'rgba(24, 23, 21, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

async function shareOrDownloadCanvas(canvas, filename, title) {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return resolve(false);
      try {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title, files: [file] });
          return resolve(true);
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return resolve(false);
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve(true);
    }, 'image/png');
  });
}

export async function exportReceiptPoster(tx) {
  const scale = 2;
  const W = 420;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // Warm Washi Studio Backdrop
  ctx.fillStyle = '#EFECE3';
  ctx.fillRect(0, 0, W, H);

  // Subtle corner brand mark
  ctx.fillStyle = '#8C867A';
  ctx.font = '600 10px ui-monospace, Menlo, monospace';
  ctx.fillText('VELLUM · 素笺 ARCHIVAL RECEIPT', 36, 36);

  const txX = 36;
  const txY = 56;
  const txW = W - 72;
  const txH = H - 112;
  drawPerforatedTicket(ctx, txX, txY, txW, txH, 6.5);

  const method = PAYMENTS[tx.funding || tx.payment] || PAYMENTS.unknown;
  const cat = CATEGORIES[tx.category] || CATEGORIES.other;
  const dt = new Date(tx.date);
  const serial = `NO. VL-${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}-${tx.id.slice(-4).toUpperCase()}`;

  // Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C867A';
  ctx.font = '500 10.5px ui-monospace, Menlo, monospace';
  ctx.fillText(serial, W / 2, txY + 42);

  ctx.fillStyle = '#181715';
  ctx.font = '600 22px "Songti SC", "Noto Serif SC", Georgia, serif';
  // Keep the period in the stamp so even a long name cannot cut it off.
  const item = tx.installmentMeta && installmentItem(tx);
  const title = Array.from(item?.name ?? tx.merchant);
  const titleText = title.length > 14 ? title.slice(0, 14).join('') + '…' : title.join('');
  ctx.fillText(titleText, W / 2, txY + 78, txW - 46);

  ctx.font = '700 38px ui-monospace, Menlo, monospace';
  const prefix = ['income', 'refund'].includes(tx.type) ? '+¥' : '¥';
  ctx.fillText(`${prefix}${tx.amount.toFixed(2)}`, W / 2, txY + 130, txW - 46);

  // Angled Rubber Stamp
  ctx.save();
  ctx.translate(W / 2, txY + 162);
  ctx.rotate(-0.045);
  const meta = tx.installmentMeta;
  const stampText = item?.payoff ? '分期 · 提前结清'
    : meta ? `分期 · 第 ${meta.current}/${meta.total} 期` : `${TYPES[tx.type]} · ${method}`;
  ctx.font = '700 11px ui-monospace, Menlo, monospace';
  const tw = ctx.measureText(stampText).width + 20;
  ctx.strokeStyle = '#E54D1A';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-tw / 2, -13, tw, 24);
  ctx.fillStyle = '#E54D1A';
  ctx.fillText(stampText, 0, 3);
  ctx.restore();

  drawDashedRule(ctx, txX + 22, txX + txW - 22, txY + 198);

  // A scheduled ledger entry has a due date, not a verified payment time.
  const automatic = tx.source === 'installment-auto';
  const recordedDate = dayKey(dt).replaceAll('-', '.');
  const rows = [
    [automatic ? '计划账户' : '扣款账户', method],
    ['生活分类', cat],
    automatic ? ['入账日期', recordedDate + ' · 自动记账']
      : ['记录时刻', `${recordedDate} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`]
  ];
  if (tx.installmentMeta) {
    rows.push(['分期总价', `¥${tx.installmentMeta.totalAmount.toFixed(2)} (${tx.installmentMeta.total}期)`]);
  }
  // Never include notes, OCR, order numbers or card identifiers in a shared image.
  if (tx.platform) rows.push(['下单平台', PLATFORMS[tx.platform]]);
  let curY = txY + 232;
  for (const [k, v] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8C867A';
    ctx.font = '400 12.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(k, txX + 24, curY);

    ctx.textAlign = 'right';
    ctx.fillStyle = k.includes('省下') ? '#15803D' : '#181715';
    ctx.font = '500 12.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(v, txX + txW - 24, curY);
    curY += 32;
  }

  drawDashedRule(ctx, txX + 22, txX + txW - 22, txY + txH - 104);

  // Decorative Barcode
  let bx = txX + 46;
  const barY = txY + txH - 82;
  const pattern = [2, 2, 1, 3, 2, 1, 4, 1, 2, 2, 3, 1, 2, 3, 1, 2, 2, 1, 3, 2, 2, 1, 4, 1, 2, 2, 1, 3, 2, 1, 2];
  ctx.fillStyle = 'rgba(24, 23, 21, 0.72)';
  pattern.forEach((w, idx) => {
    if (idx % 2 === 0 && bx + w * 2.4 < txX + txW - 44) {
      ctx.fillRect(bx, barY, w * 2.4, 30);
    }
    bx += w * 2.8;
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C867A';
  ctx.font = '500 10px ui-monospace, Menlo, monospace';
  ctx.fillText('“每一次支付，都是生活落下的温度”', W / 2, txY + txH - 28);

  return shareOrDownloadCanvas(canvas, `vellum-receipt-${tx.id.slice(-4)}.png`, `素笺小票 · ${tx.merchant}`);
}

export async function exportMonthlyPoster(summary, year, month) {
  const scale = 2;
  const W = 440;
  const H = 660;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // Warm Paper Sheet
  ctx.fillStyle = '#F4F1EA';
  ctx.fillRect(0, 0, W, H);

  // Top Swiss Rule & Masthead
  ctx.fillStyle = '#181715';
  ctx.fillRect(32, 32, W - 64, 2);

  ctx.textAlign = 'left';
  ctx.font = '700 10px ui-monospace, Menlo, monospace';
  ctx.fillStyle = '#8C867A';
  ctx.fillText(`VELLUM MONTHLY JOURNAL · ISSUE ${year}.${String(month + 1).padStart(2, '0')}`, 32, 54);

  // Orange Signal Dot
  ctx.fillStyle = '#E54D1A';
  ctx.beginPath();
  ctx.arc(W - 38, 50, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#181715';
  ctx.font = '600 28px "Songti SC", "Noto Serif SC", Georgia, serif';
  ctx.fillText(`${month + 1}月生活手账志`, 32, 98);

  ctx.font = '400 13px -apple-system, "PingFang SC", sans-serif';
  ctx.fillStyle = '#5E5A52';
  ctx.fillText(`本月共落笔 ${summary.txs.length} 枚小票 · 温和掌控每一刻流动`, 32, 124);

  // Primary Total Box
  ctx.fillStyle = '#FCFBF8';
  ctx.fillRect(32, 148, W - 64, 122);
  ctx.strokeStyle = 'rgba(24, 23, 21, 0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(32, 148, W - 64, 122);

  ctx.fillStyle = '#8C867A';
  ctx.font = '500 11px ui-monospace, Menlo, monospace';
  ctx.fillText('TOTAL OUTFLOW / 本月净支出', 50, 178);

  ctx.fillStyle = '#181715';
  ctx.font = '700 38px ui-monospace, Menlo, monospace';
  ctx.fillText(`¥${summary.expense.toFixed(2)}`, 50, 224);

  ctx.fillStyle = '#8C867A';
  ctx.font = '500 12.5px -apple-system, "PingFang SC", sans-serif';
  const budgetNote = summary.budget > 0
    ? `${summary.remaining < 0 ? '超支' : '剩余预算'} ¥${Math.abs(summary.remaining).toFixed(2)}`
    : (summary.income > 0 ? `本月收入 +¥${summary.income.toFixed(2)}` : `共记录 ${summary.txs.length} 笔流动`);
  ctx.fillText(budgetNote, 50, 252);

  // Channel Spectrum
  ctx.fillStyle = '#8C867A';
  ctx.font = '600 10.5px ui-monospace, Menlo, monospace';
  ctx.fillText('PAYMENT SPECTRUM / 扣款账户', 32, 306);

  const entries = Object.entries(summary.byChannel).sort((a, b) => b[1] - a[1]);
  const comparable = summary.expense > 0 && entries.every(([, value]) => value >= 0);
  let barX = 32;
  const barW = W - 64;
  const positive = entries.reduce((n, [, v]) => n + Math.max(0, v), 0);
  entries.filter(([, v]) => comparable && v > 0).forEach(([chId, val]) => {
    const color = pigments[chId] || pigments.unknown;
    const w = val / positive * barW;
    ctx.fillStyle = color;
    ctx.fillRect(barX, 318, Math.max(0, w - 2), 12);
    barX += w;
  });

  let ly = 352;
  entries.slice(0, 8).forEach(([chId, val]) => {
    const color = pigments[chId] || pigments.unknown;
    const pct = comparable ? Math.round((val / summary.expense) * 100) : null;
    ctx.fillStyle = color;
    ctx.fillRect(32, ly - 9, 9, 9);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#181715';
    ctx.font = '500 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(PAYMENTS[chId], 50, ly);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#8C867A';
    ctx.font = '400 12px ui-monospace, Menlo, monospace';
    ctx.fillText(pct === null ? '' : `${pct}%`, W - 122, ly);

    ctx.fillStyle = '#181715';
    ctx.font = '600 13px ui-monospace, Menlo, monospace';
    ctx.fillText(`¥${val.toFixed(2)}`, W - 32, ly);
    ly += 25;
  });

  // Delivery & Flash Spotlight
  drawDashedRule(ctx, 32, W - 32, 552);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5E5A52';
  ctx.font = '500 12px -apple-system, "PingFang SC", sans-serif';
  const ds = summary.deliveryStats;
  ctx.fillText(
    `美团外卖 ${ds.meituanCount} 单 (¥${ds.meituanTotal.toFixed(2)})  ·  淘宝闪购 ${ds.taobaoCount} 单 (¥${ds.taobaoTotal.toFixed(2)})`,
    32,
    584
  );

  ctx.fillStyle = '#181715';
  ctx.fillRect(32, H - 52, W - 64, 1);
  ctx.fillStyle = '#8C867A';
  ctx.font = '500 10.5px ui-monospace, Menlo, monospace';
  ctx.fillText('VELLUM · 素笺  |  TACTILE PERSONAL LEDGER', 32, H - 28);

  return shareOrDownloadCanvas(canvas, `vellum-journal-${year}-${month + 1}.png`, `素笺 ${month + 1}月手账志`);
}
