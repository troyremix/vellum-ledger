"""Run with python tests/browser.py [chromium|webkit]. Only synthetic, temporary ledgers."""
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote, unquote
import json
import os
import sys

from playwright.sync_api import sync_playwright, expect


ROOT = Path(__file__).resolve().parents[1]
REQUESTS = []
ERRORS = []
NOW = datetime.fromisoformat("2026-12-27T19:23:00+08:00")
LEGACY = {
    "version": 3, "soundEnabled": False, "theme": "alabaster", "monthlyBudget": 0,
    "cards": [], "installments": [],
    "transactions": [{"id": "tx-old", "merchant": "罗森 饭团", "type": "expense",
                      "category": "dining", "amount": 8.5, "channel": "wechat",
                      "date": "2026-12-27T00:30:00.000Z"}],
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        REQUESTS.append(unquote(self.path))


def context(browser, size=(390, 844), *, screen=None):
    ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, screen=screen, locale="zh-CN",
                              timezone_id="Asia/Shanghai", has_touch=True, is_mobile=True,
                              reduced_motion="reduce")
    ctx.set_default_timeout(5000)
    ctx.on("page", lambda tab: tab.on("pageerror", lambda error: ERRORS.append(str(error))))
    return ctx


def page(ctx, link="", legacy=None, success=True, origin=None):
    p = ctx.new_page()
    p.clock.set_fixed_time(NOW)
    if legacy is not None:
        p.add_init_script("localStorage.setItem('vellum_ledger_state_v2'," + json.dumps(legacy) + ")")
    p.goto((origin or url) + link)
    if success:
        p.wait_for_selector("#smart-capture-input")
    else:
        p.wait_for_selector("#retry")
    return p


def act(p, action):
    p.locator(f'[data-action="{action}"]:visible').first.click()


def close(p):
    act(p, "close-modal")
    expect(p.locator("#sheet")).not_to_be_visible()


def tap(p, keys):
    for k in keys:
        p.locator(f'[data-key="{k}"]').tap()


def totals(p, today, month=None):
    expect(p.locator(".hero-total")).to_have_text(f"¥{today:,.2f}")
    expect(p.locator(".hero-month strong")).to_have_text(f"¥{today if month is None else month:,.2f}")


def quick(p, value):
    p.fill("#smart-capture-input", value)
    act(p, "confirm-capture")
    expect(p.locator("#smart-capture-input")).to_have_value("")


def choose(p, field, value):
    p.locator(f'[data-field="{field}"][data-value="{value}"]:visible').first.click()


def state(p):
    return p.evaluate("async () => (await import('./js/store.js?v=4.3.1')).store.getState()")


def test_record(browser):
    c = context(browser)
    p = page(c)
    totals(p, 0)
    act(p, "open-keypad")
    tap(p, "8.5")
    p.fill("#draft-merchant-input", "罗森 饭团")
    expect(p.locator("#cat-select-btn")).to_have_text("餐饮")
    expect(p.locator("[data-action=submit-draft]")).to_have_text("记下 ¥8.50")
    act(p, "submit-draft")
    totals(p, 8.5)
    assert state(p)["transactions"][0]["payment"] == "unknown"
    quick(p, "25 麦当劳 午餐")
    quick(p, "9.9 全家 冰美式")
    quick(p, "28.6 淘宝闪购 晚餐")
    totals(p, 72)
    act(p, "undo")
    totals(p, 43.4)
    act(p, "open-keypad")
    tap(p, "42-10")
    p.fill("#draft-merchant-input", "罗森")
    act(p, "suggest")
    expect(p.locator("#draft-merchant-input")).to_have_value("罗森 饭团")
    act(p, "submit-draft")
    totals(p, 75.4)
    p.locator(".tx-card").filter(has_text="32.00").first.click()
    act(p, "refund-tx")
    tap(p, "10")
    act(p, "submit-draft")
    totals(p, 65.4)
    p.locator(".tx-card").filter(has_text="32.00").first.click()
    act(p, "refund-tx")
    tap(p, "30")
    act(p, "submit-draft")
    expect(p.locator("#island-toast")).to_contain_text("超过")
    close(p)
    totals(p, 65.4)
    p.locator(".tx-card").filter(has_text="冰美式").first.click()
    act(p, "edit-tx")
    p.click('[data-panel="date"]')
    act(p, "draft-yesterday")
    act(p, "submit-draft")
    expect(p.locator(".hero-date")).to_contain_text("26 日")
    totals(p, 9.9, 65.4)
    act(p, "today")
    totals(p, 55.5, 65.4)
    p.fill("#smart-capture-input", "麦当劳 1+1 13.9")
    act(p, "edit-capture")
    expect(p.locator("#draft-merchant-input")).to_have_value("麦当劳 1+1")
    act(p, "submit-draft")
    totals(p, 69.4, 79.3)
    p.fill("#smart-capture-input", "午饭 28 30")
    p.locator("#smart-capture-input").press("Enter")
    totals(p, 69.4, 79.3)
    act(p, "choose-amount")
    act(p, "submit-draft")
    totals(p, 97.4, 107.3)
    p.fill("#smart-capture-input", "工资 8000")
    p.locator("#smart-capture-input").press("Enter")
    expect(p.locator("#smart-capture-input")).to_have_value("")
    totals(p, 97.4, 107.3)
    act(p, "toggle-mask")
    expect(p.locator(".hero-total")).to_have_text("••••")
    act(p, "toggle-mask")
    act(p, "search")
    p.fill("#query", "冰美式")
    expect(p.locator("#results .tx-card")).to_have_count(1)
    close(p)
    p.reload()
    totals(p, 97.4, 107.3)
    c.close()


def test_frequent_items(browser):
    c = context(browser, (320, 568))
    p = page(c)
    quick(p, "全家 冰美式 10 微信")
    quick(p, "淘宝闪购 鲜牛奶 19.8 支付宝")
    quick(p, "京东 耳机 1200 分12期 第3期")
    act(p, "open-keypad")
    expect(p.locator("#suggestions")).not_to_be_visible()
    close(p)
    quick(p, "全家冰美式 9")
    quick(p, "淘宝闪购 鲜牛奶 17")
    act(p, "open-keypad")
    expect(p.locator("#suggestions")).to_contain_text("常记")
    expect(p.locator("#suggestions button")).to_have_count(2)
    expect(p.locator("#suggestions")).not_to_contain_text("耳机")
    p.locator("#suggestions button").filter(has_text="鲜牛奶").tap()
    expect(p.locator("#draft-merchant-input")).to_have_value("淘宝闪购 鲜牛奶")
    expect(p.locator("[data-action=submit-draft]")).to_be_disabled()
    expect(p.locator("#cat-select-btn")).to_have_text("日用生鲜")
    tap(p, "16.9")
    act(p, "submit-draft")
    totals(p, 172.7)
    tx = state(p)["transactions"][0]
    assert (tx["platform"], tx["delivery"], tx["amount"], tx["payment"]) == ("taobao_flash", True, 16.9, "unknown"), tx
    act(p, "undo")
    totals(p, 155.8)
    quick(p, "罗森 冰美式 12")
    quick(p, "罗森 冰美式 13")
    act(p, "open-keypad")
    tap(p, "8")
    p.click("[data-panel=category]")
    choose(p, "category", "other")
    expect(p.locator("#suggestions")).to_contain_text("罗森")
    expect(p.locator("#suggestions")).to_contain_text("全家")
    p.locator("#suggestions button").filter(has_text="罗森").tap()
    expect(p.locator("#cat-select-btn")).to_have_text("其他")
    expect(p.locator("[data-action=submit-draft]")).to_have_text("记下 ¥8.00")
    act(p, "submit-draft")
    totals(p, 188.8)
    c.close()


def test_daily_chart(browser):
    c = context(browser, (375, 667))
    p = page(c)
    quick(p, "全家 冰美式 10")
    p.clock.set_fixed_time(datetime.fromisoformat("2027-01-02T10:15:00+08:00"))
    p.reload()
    quick(p, "退款 鲜牛奶 3.5")
    quick(p, "工资 5000")
    p.click("[data-nav-tab=insights]")
    expect(p.locator(".stat-total")).to_have_text("−¥3.50")
    expect(p.locator(".week-stats")).to_contain_text("¥6.50")
    expect(p.locator(".week-day")).to_have_count(7)
    expect(p.locator(".week-day.negative")).to_have_attribute("data-day", "2027-01-02")
    act(p, "toggle-mask")
    expect(p.locator(".week-chart")).to_have_count(0)
    expect(p.locator(".stats-grid")).not_to_contain_text("¥")
    act(p, "toggle-mask")
    p.click('.week-day[data-day="2026-12-27"]')
    expect(p.locator(".filter-caption")).to_contain_text("¥10.00")
    expect(p.locator(".tx-card")).to_have_count(1)
    expect(p.locator(".tx-card")).to_contain_text("冰美式")
    p.click("[data-nav-tab=insights]")
    expect(p.locator(".week-day").last).to_have_attribute("data-day", "2026-12-31")
    expect(p.locator(".week-stats")).to_contain_text("月末 7 天")
    c.close()


def test_dates(browser):
    c = context(browser)
    p = page(c)
    act(p, "calendar")
    p.click("#sheet [data-action=prev-month]")
    p.click('#sheet [data-day="2026-11-07"]')
    act(p, "open-keypad")
    tap(p, "24")
    act(p, "submit-draft")
    totals(p, 24)
    quick(p, "美团 打车 27 微信")
    totals(p, 51)
    act(p, "today")
    totals(p, 0)
    quick(p, "13.5 饭团")
    p.clock.set_fixed_time(datetime.fromisoformat("2027-01-01T00:01:00+08:00"))
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    totals(p, 0)
    expect(p.locator(".hero-date")).to_contain_text("1 月 1 日")
    c.close()


def test_storage(browser):
    c = context(browser)
    p = page(c, legacy=json.dumps(LEGACY))
    totals(p, 8.5)
    other = page(c)
    quick(p, "咖啡 18")
    quick(other, "午餐 32")
    totals(other, 58.5)
    p.reload()
    totals(p, 58.5)
    p.evaluate("""() => {
      window.priorPut=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(){throw new DOMException('full','QuotaExceededError')};
    }""")
    act(p, "open-keypad")
    tap(p, "6")
    p.fill("#draft-merchant-input", "地铁")
    act(p, "submit-draft")
    expect(p.locator("#island-toast")).to_contain_text("空间不足")
    expect(p.locator("#draft-merchant-input")).to_have_value("地铁")
    p.evaluate("void (IDBObjectStore.prototype.put=window.priorPut)")
    act(p, "submit-draft")
    totals(p, 64.5)
    p.reload()
    totals(p, 64.5)
    act(p, "open-settings")
    p.set_input_files("#json-import-input", {"name": "bad.json", "mimeType": "application/json",
                                             "buffer": b'{"transactions":[]}'})
    expect(p.locator("#island-toast")).to_contain_text("备份不完整")
    p.set_input_files("#json-import-input", {"name": "good.json", "mimeType": "application/json",
                                             "buffer": json.dumps(LEGACY).encode()})
    expect(p.locator("#sheet-title")).to_have_text("确认恢复")
    assert len(state(p)["transactions"]) == 4
    act(p, "import-json")
    totals(p, 8.5)
    p.reload()
    act(p, "open-settings")
    p.once("dialog", lambda d: d.accept())
    act(p, "rollback")
    totals(p, 64.5)
    c.close()
    c = context(browser)
    p = page(c, legacy="invalid", success=False)
    assert p.evaluate("localStorage.getItem('vellum_ledger_state_v2')") == "invalid"
    expect(p.locator("#save-legacy")).to_be_visible()
    c.close()


def test_bills(browser):
    c = context(browser)
    p = page(c)
    csv = """交易时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,交易状态,交易订单号
2026-12-27 12:31:12,购物,京东,电池,支出,12.30,支付宝余额,交易成功,101
2026-12-27 12:31:16,购物,京东,电池,支出,12.30,支付宝余额,交易成功,102
2026-12-27 12:31:16,购物,京东,电池,支出,12.30,支付宝余额,交易成功,102
2026-12-27 12:31:55,购物,京东,电池,支出,12.30,支付宝余额,交易关闭,103
2026-02-29 12:31:55,购物,京东,电池,支出,12.30,支付宝余额,交易成功,104
"""
    f = {"name": "支付宝.csv", "mimeType": "text/csv", "buffer": csv.encode("gb18030")}
    act(p, "open-settings")
    p.set_input_files("#csv-file-input", f)
    expect(p.locator("#sheet-panel")).to_contain_text("新增 2 笔 · 重复 1 笔 · 已跳过 1 笔")
    expect(p.locator("#sheet-panel")).to_contain_text("待核对 1 笔")
    assert not state(p)["transactions"]
    act(p, "import-csv")
    totals(p, 24.6)
    act(p, "undo")
    totals(p, 0)
    quick(p, "12.3 京东 电池")
    act(p, "open-settings")
    p.set_input_files("#csv-file-input", f)
    expect(p.locator("#sheet-panel")).to_contain_text("可能重复 · 2 笔")
    expect(p.locator("[data-action=import-csv]")).to_be_disabled()
    p.locator("[data-import-index]").last.check()
    act(p, "import-csv")
    totals(p, 24.6)
    c.close()


def test_insights(browser):
    c = context(browser, (375, 667))
    p = page(c)
    quick(p, "27 美团 打车 微信")
    quick(p, "9.9 全家 冰美式")
    quick(p, "8.5 罗森 饭团")
    quick(p, "美团外卖 午餐 32 招行卡")
    p.click("[data-nav-tab=insights]")
    expect(p.locator("[data-group=convenience]")).to_contain_text("18.40")
    expect(p.locator("[data-group=delivery]")).to_contain_text("1 笔")
    p.click("[data-group=funding]")
    expect(p.locator(".rank[data-value=credit]")).to_contain_text("32.00")
    p.click("[data-group=payment]")
    p.click(".rank[data-value=wechat]")
    expect(p.locator(".filter-caption")).to_contain_text("27.00")
    totals(p, 77.4)
    act(p, "reset-filter")
    act(p, "open-settings")
    act(p, "open-budget")
    p.fill('[name=amount]', '60')
    p.click("#budget-form button")
    expect(p.locator(".notice")).to_contain_text("超支 ¥17.40")
    expect(p.locator(".notice")).to_contain_text("129%")
    act(p, "open-settings")
    p.click('[data-theme=obsidian]:not(html)')
    close(p)
    p.reload()
    expect(p.locator("html")).to_have_attribute("data-theme", "obsidian")
    c.close()


def test_installments(browser):
    c = context(browser, (375, 667))
    p = page(c)
    expect(p.locator(".plan-notice")).to_have_count(0)
    p.fill("#smart-capture-input", "耳机 1200 分12期 第3期")
    expect(p.locator("#quick-preview")).to_contain_text("记后还剩 9 期")
    act(p, "confirm-capture")
    totals(p, 100)
    expect(p.locator(".plan-notice")).to_contain_text("还剩 9 期")
    expect(p.locator(".plan-notice")).to_contain_text("2027 年 1 月")
    expect(p.locator(".tx-plan .tx-copy b")).to_have_text("耳机")
    expect(p.locator(".tx-plan .period-tag")).to_have_text("分期 · 第 3/12 期")
    expect(p.locator(".tx-plan .period-track .done")).to_have_count(3)
    expect(p.locator(".tx-plan .period-track i:not(.done)")).to_have_count(9)
    act(p, "inspect-tx")
    expect(p.locator(".receipt-plan")).to_contain_text("本笔第 3 期")
    expect(p.locator(".receipt-plan")).to_contain_text("还剩 9 期")
    act(p, "edit-tx")
    p.fill("#draft-merchant-input", "耳机 黑色")
    act(p, "submit-draft")
    p.click("[data-nav-tab=insights]")
    act(p, "credit")
    expect(p.locator(".plan")).to_contain_text("剩余 ¥900.00")
    expect(p.locator(".plan")).to_contain_text("预计 2027 年 9 月还清")
    expect(p.locator(".plan-left")).to_have_text("还剩 9 期")
    act(p, "advance-installment")
    expect(p.locator("#advance-form")).to_contain_text("记后还剩 8 期 · ¥800.00")
    expect(p.locator("#advance-form")).to_contain_text("2027 年 1 月")
    p.click("#advance-form button")
    expect(p.locator(".plan")).to_contain_text("已记至第 4 期 · 共 12 期")
    expect(p.locator(".plan-left")).to_have_text("还剩 8 期")
    expect(p.locator(".plan")).to_contain_text("剩余 ¥800.00")
    p.click("[data-nav-tab=ledger]")
    totals(p, 200)
    act(p, "search")
    p.fill("#query", "分期")
    old = p.locator("#results .tx-plan").filter(has_text="第 3/12 期")
    expect(old).to_contain_text("现在还剩 8 期")
    old.click()
    expect(p.locator(".receipt-plan")).to_contain_text("本笔第 3 期")
    expect(p.locator(".receipt-plan")).to_contain_text("已记至第 4 期")
    p.click(".receipt-plan [data-action=credit]")
    expect(p.locator(".plan")).to_be_focused()
    act(p, "edit-installment")
    p.once("dialog", lambda d: d.accept())
    act(p, "payoff")
    expect(p.locator(".plan")).to_contain_text("已结清")
    p.click("[data-nav-tab=ledger]")
    totals(p, 1000)
    expect(p.locator(".plan-notice")).to_have_count(0)
    payoff = p.locator(".tx-plan").filter(has_text="提前结清")
    expect(payoff).to_contain_text("已结清")
    expect(payoff.locator(".tx-copy b")).to_have_text("耳机")
    act(p, "open-keypad")
    tap(p, "100")
    p.click("[data-panel=more]")
    p.check("[data-draft=isInst]")
    p.fill("[data-draft=periods]", "3")
    expect(p.locator("[data-action=submit-draft]")).to_have_text("记下 ¥33.33")
    expect(p.locator("#amount-label")).to_contain_text("记后还剩 2 期")
    act(p, "submit-draft")
    totals(p, 1033.33)
    c.close()


def test_installment_status(browser):
    c = context(browser, (320, 568))
    p = page(c)
    quick(p, "京东 耳机 1200 分12期 第3期")
    quick(p, "淘宝 显示器 100 分3期 第2期")
    expect(p.locator(".plan-notice")).to_contain_text("还剩 9 期")
    expect(p.locator(".plan-notice")).to_contain_text("还剩 1 期")
    expect(p.locator(".plan-notice")).to_contain_text("¥133.34")
    act(p, "toggle-mask")
    expect(p.locator(".plan-notice")).not_to_contain_text("¥")
    p.click(".plan-notice")
    expect(p.locator(".credit")).not_to_contain_text("¥")
    act(p, "toggle-mask")
    expect(p.locator(".credit-summary")).to_contain_text("¥933.34")
    expect(p.locator(".credit-summary")).to_contain_text("¥0.00")
    last = p.locator(".plan").filter(has_text="显示器")
    expect(last.locator(".next-payment b")).to_have_text("¥33.34")
    last.locator("[data-action=advance-installment]").click()
    expect(p.locator("#advance-form")).to_contain_text("记完即结清")
    p.click("#advance-form button")
    expect(last).to_contain_text("已结清")
    act(p, "undo")
    expect(last).to_contain_text("还剩 1 期")
    last.locator("[data-action=edit-installment]").click()
    p.once("dialog", lambda d: d.accept())
    act(p, "settle-installment")
    expect(last).to_contain_text("已关闭")
    expect(last).not_to_contain_text("已结清")
    expect(last.locator(".plan-next")).to_have_count(0)
    p.click("[data-nav-tab=ledger]")
    totals(p, 133.33)
    expect(p.locator(".plan-notice")).not_to_contain_text("显示器")
    p.clock.set_fixed_time(datetime.fromisoformat("2027-01-15T09:30:00+08:00"))
    p.reload()
    totals(p, 0)
    expect(p.locator(".plan-notice")).to_contain_text("本月待记 ¥100.00")
    expect(p.locator(".plan-notice")).to_contain_text("还剩 9 期")
    p.click("[data-nav-tab=credit]")
    expect(p.locator(".credit-summary")).to_contain_text("¥100.00")
    p.click(".timeline summary")
    expect(p.locator(".timeline .row")).to_have_count(6)
    p.clock.set_fixed_time(datetime.fromisoformat("2027-10-15T09:30:00+08:00"))
    p.reload()
    totals(p, 0)
    expect(p.locator(".plan-notice")).to_contain_text("1 月待核对")
    p.click("[data-nav-tab=credit]")
    expect(p.locator(".plan-left")).to_have_text("还剩 9 期")
    expect(p.locator(".plan-forecast")).to_contain_text("原定 2027 年 9 月还清")
    act(p, "open-installment-keypad")
    p.fill("[data-draft=periods]", "6")
    p.fill("[data-draft=currentPeriod]", "7")
    expect(p.locator("#amount-label")).to_contain_text("本次请选择第 1 至 6 期")
    expect(p.locator("[data-action=submit-draft]")).to_be_disabled()
    p.fill("[data-draft=currentPeriod]", "5")
    expect(p.locator("#amount-label")).to_contain_text("记后还剩 1 期")
    p.locator(".return-keys").tap()
    tap(p, "600")
    expect(p.locator("[data-action=submit-draft]")).to_have_text("记下 ¥100.00")
    c.close()


def on_date(p, day, reload=False):
    p.clock.set_fixed_time(datetime.fromisoformat(day + "T09:30:00+08:00"))
    if reload:
        p.reload()
    else:
        p.evaluate("window.dispatchEvent(new Event('focus'))")


def set_schedule(p, day):
    act(p, "edit-installment")
    p.select_option("#plan-form select[name=autoDay]", str(day))
    p.click("#plan-form button")
    expect(p.locator("#sheet")).not_to_be_visible()


def test_scheduled_installments(browser):
    c = context(browser, (320, 568))
    p = page(c)
    p.click("[data-nav-tab=credit]")
    act(p, "open-installment-keypad")
    expect(p.locator("[data-draft=autoDay]")).to_have_value("0")
    p.locator(".return-keys").tap()
    tap(p, "100")
    p.fill("#draft-merchant-input", "显示器")
    p.click("[data-panel=more]")
    p.fill("[data-draft=periods]", "3")
    p.select_option("[data-draft=autoDay]", "31")
    expect(p.locator("#schedule-hint")).to_contain_text("2027年1月31日 · 第 2 期 · ¥33.33")
    expect(p.locator("#schedule-hint")).to_contain_text("月末")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    act(p, "submit-draft")
    totals(p, 33.33)
    expect(p.locator(".plan-notice")).to_contain_text("2027年1月31日自动记")
    on_date(p, "2027-01-30", reload=True)
    totals(p, 0)
    on_date(p, "2027-01-31")
    totals(p, 33.33)
    expect(p.locator(".tx-plan")).to_contain_text("自动记账")
    act(p, "inspect-tx")
    expect(p.locator("#sheet")).to_contain_text("2027-01-31　自动记账")
    close(p)
    p.reload()
    totals(p, 33.33)
    p.click(".plan-notice")
    expect(p.locator(".auto-badge")).to_contain_text("每月 31 日")
    expect(p.locator(".next-payment")).to_contain_text("2月28日自动记")
    expect(p.locator(".next-payment b")).to_have_text("¥33.34")
    act(p, "advance-installment")
    expect(p.locator("#advance-form")).to_contain_text("不会重复")
    p.click("#advance-form button")
    expect(p.locator(".plan")).to_contain_text("已结清")
    on_date(p, "2027-02-28", reload=True)
    totals(p, 0)
    assert len(state(p)["transactions"]) == 3
    c.close()


def test_midnight_installments(browser):
    c = context(browser)
    p = c.new_page()
    # Start close to midnight and trigger the app's foreground rollover timer.
    p.clock.install(time=datetime.fromisoformat("2026-12-31T23:55:00+08:00"))
    p.goto(url)
    quick(p, "相机 900 分3期")
    p.click(".plan-notice")
    set_schedule(p, 1)
    p.click("[data-nav-tab=ledger]")
    totals(p, 300)
    p.clock.fast_forward("06:00")
    expect(p.locator(".tx-plan")).to_contain_text("自动记账")
    totals(p, 300)
    expect(p.locator(".plan-notice")).to_contain_text("还剩 1 期")
    act(p, "open-keypad")
    tap(p, "12")
    p.fill("#draft-merchant-input", "咖啡")
    # A foreground check must not discard, redate or interrupt an open draft.
    on_date(p, "2027-02-01")
    expect(p.locator("#draft-merchant-input")).to_have_value("咖啡")
    assert len(state(p)["transactions"]) == 2
    close(p)
    expect(p.locator(".plan-notice")).to_have_count(0)
    totals(p, 300)
    assert len(state(p)["transactions"]) == 3
    c.close()


def test_auto_catchup(browser):
    c = context(browser)
    p = page(c)
    quick(p, "京东 耳机 1200 分12期 第3期")
    p.click(".plan-notice")
    set_schedule(p, 15)
    expect(p.locator(".plan")).to_contain_text("2027年1月15日自动记")
    on_date(p, "2027-03-16", reload=True)
    totals(p, 0, 100)
    expect(p.locator(".plan-notice")).to_contain_text("还剩 6 期")
    expect(p.locator("#island-toast")).to_contain_text("已自动记入 3 笔分期 · ¥300.00")
    rows = [r for r in state(p)["transactions"] if r["source"] == "installment-auto"]
    local = sorted(datetime.fromisoformat(r["date"].replace("Z", "+00:00")).astimezone(NOW.tzinfo)
                   .date().isoformat() for r in rows)
    assert local == ["2027-01-15", "2027-02-15", "2027-03-15"]
    act(p, "undo")
    totals(p, 0)
    p.reload()
    totals(p, 0)
    p.click(".plan-notice")
    act(p, "edit-installment")
    expect(p.locator("#plan-form select")).to_have_value("0")
    p.select_option("#plan-form select", "15")
    expect(p.locator("#schedule-hint")).to_contain_text("补记 3 期 · ¥300.00")
    prompts = []
    p.once("dialog", lambda d: (prompts.append(d.message), d.dismiss()))
    p.click("#plan-form button")
    assert "2027-01-15 至 2027-03-15" in prompts[0] and "¥300.00" in prompts[0]
    assert len(state(p)["transactions"]) == 1
    p.once("dialog", lambda d: d.accept())
    p.click("#plan-form button")
    expect(p.locator("#sheet")).not_to_be_visible()
    expect(p.locator(".plan-left")).to_have_text("还剩 6 期")
    set_schedule(p, 0)
    on_date(p, "2027-04-15", reload=True)
    totals(p, 0)
    act(p, "search")
    p.fill("#query", "自动记账")
    expect(p.locator("#results .tx-plan")).to_have_count(3)
    c.close()


def test_auto_concurrent_and_failure(browser):
    c = context(browser)
    p = page(c)
    quick(p, "京东 耳机 1200 分12期")
    p.click(".plan-notice")
    set_schedule(p, 1)
    p.click("[data-nav-tab=ledger]")
    # An interrupted batch must not save either partial progress or individual rows.
    p.evaluate("""() => {
      const put = IDBObjectStore.prototype.put;
      let n = 0;
      IDBObjectStore.prototype.put = function(row, ...args) {
        if (row.source === 'installment-auto' && ++n >= 2) throw new DOMException('full', 'QuotaExceededError');
        return put.call(this, row, ...args);
      };
    }""")
    on_date(p, "2027-02-01")
    expect(p.locator("#island-toast")).to_contain_text("分期未自动记入")
    totals(p, 0)
    assert state(p)["installments"][0]["paidPeriods"] == 1
    # Both tabs have a stale copy when they try to book the same missing months.
    other = page(c)
    totals(other, 100)
    assert len(state(other)["transactions"]) == 1
    p.reload()
    totals(p, 100)
    p.clock.set_fixed_time(datetime.fromisoformat("2027-02-01T10:00:00+08:00"))
    for tab in (p, other):
        tab.evaluate("window.dispatchEvent(new Event('focus'))")
    for tab in (other, p):
        totals(tab, 100)
        expect(tab.locator(".plan-notice")).to_contain_text("还剩 9 期")
        assert len(state(tab)["transactions"]) == 3
    other.reload()
    totals(other, 100)
    act(other, "inspect-tx")
    other.once("dialog", lambda d: d.accept())
    act(other, "tear-tx")
    totals(other, 0)
    other.reload()
    totals(other, 0)
    assert state(other)["installments"][0]["autoDay"] == 0
    c.close()


def test_shortcuts(browser):
    c = context(browser)
    token = "¥32.00 微信支付 交易时间 2026-12-27 12:18:45"
    p = page(c, "#quick=1&autosave=1&text=" + quote(token))
    expect(p.locator("#sheet-title")).to_have_text("记一笔")
    assert p.url == url and not state(p)["transactions"]
    expect(p.locator("[data-action=submit-draft]")).to_have_text("记下 ¥32.00")
    act(p, "submit-draft")
    totals(p, 32)
    assert not state(p)["transactions"][0]["note"]
    assert not any("交易时间" in r for r in REQUESTS)
    act(p, "open-settings")
    expect(p.locator("code")).to_contain_text("#quick=1&text=")
    c.close()



def test_exports(browser):
    c = context(browser)
    p = page(c)
    act(p, "open-keypad")
    tap(p, "19")
    p.fill("#draft-merchant-input", "罗森 午餐")
    p.click("[data-panel=more]")
    p.fill("[data-draft=note]", "不应出现在小票图中的私人备注")
    act(p, "submit-draft")
    totals(p, 19)
    # Verify the image text as well as the actual PNG download.
    p.evaluate("""() => {
      window.drawn = [];
      const pen = CanvasRenderingContext2D.prototype;
      const write = pen.fillText;
      pen.fillText = function (...args) { window.drawn.push(args[0]); return write.apply(this,args); };
    }""")
    act(p, "inspect-tx")
    # PNG encoding can consume the full five-second timeout in headless
    # Chromium. Keep the shorter timeout for UI actions and JSON downloads.
    png_timeout = 10000
    with p.expect_download(timeout=png_timeout) as receipt:
        act(p, "export-receipt-poster")
    assert receipt.value.path().read_bytes().startswith(b"\x89PNG")
    assert "不应出现在" not in " ".join(p.evaluate("window.drawn"))
    close(p)
    p.click("[data-nav-tab=insights]")
    with p.expect_download(timeout=png_timeout) as report:
        act(p, "export-monthly-poster")
    assert report.value.path().read_bytes().startswith(b"\x89PNG")
    act(p, "open-settings")
    with p.expect_download() as backup:
        act(p, "export-json")
    data = json.loads(backup.value.path().read_text())
    assert data["transactions"][0]["note"] == "不应出现在小票图中的私人备注"
    assert data["version"] == 4
    close(p)
    p.click("[data-nav-tab=ledger]")
    quick(p, "京东 耳机 1200 分12期 支付宝 花呗")
    p.click(".plan-notice")
    set_schedule(p, 15)
    p.click("[data-nav-tab=ledger]")
    on_date(p, "2027-01-16")
    totals(p, 0, 100)
    act(p, "inspect-tx")
    expect(p.locator(".ticket")).to_contain_text("计划账户")
    expect(p.locator(".ticket")).not_to_contain_text("实际扣款")
    p.evaluate("window.drawn.length = 0")
    with p.expect_download(timeout=png_timeout) as automatic:
        act(p, "export-receipt-poster")
    assert automatic.value.path().read_bytes().startswith(b"\x89PNG")
    labels = p.evaluate("window.drawn")
    assert "耳机" in labels and "分期 · 第 2/12 期" in labels
    drawn = " ".join(labels)
    assert "2027.01.15 · 自动记账" in drawn and "00:00" not in drawn and "扣款账户" not in drawn
    c.close()


def test_concurrent_edits(browser):
    c = context(browser)
    p = page(c)
    quick(p, "8.5 罗森 饭团")
    other = page(c)
    for tab in (p, other):
        act(tab, "inspect-tx")
        act(tab, "edit-tx")
    tap(p, "10")
    tap(other, "20")
    act(p, "submit-draft")
    totals(p, 10)
    act(other, "submit-draft")
    expect(other.locator("#island-toast")).to_contain_text("其他页面已更新")
    expect(other.locator("#pad-amount")).to_contain_text("20")
    close(other)
    other.reload()
    totals(other, 10)
    c.close()


def test_offline(browser):
    # WebKit's Playwright offline emulation aborts before dispatching a fetch to
    # the worker. Stop a dedicated HTTP server instead, on both browser engines.
    temp = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    origin = f"http://127.0.0.1:{temp.server_port}/"
    Thread(target=temp.serve_forever, daemon=True).start()
    c = context(browser)
    try:
        p = page(c, origin=origin)
        p.evaluate("navigator.serviceWorker.ready.then(() => true)")
        p.reload()
        p.wait_for_function("navigator.serviceWorker.controller !== null")
        assert p.evaluate("caches.keys().then(keys=>keys.includes('vellum-ledger-v4.3.1'))")
    finally:
        temp.shutdown()
        temp.server_close()
    try:
        if browser.browser_type.name == "chromium":
            c.set_offline(True)
        p.reload()
        quick(p, "12 奶茶")
        act(p, "open-settings")
        act(p, "force-refresh")
        expect(p.locator("#island-toast")).to_contain_text("离线")
        p.reload()
        totals(p, 12)
        quick(p, "相机 900 分3期")
        p.click(".plan-notice")
        set_schedule(p, 1)
        on_date(p, "2027-02-01", reload=True)
        totals(p, 300)
        expect(p.locator(".tx-plan")).to_contain_text("已结清")
        assert len(state(p)["transactions"]) == 4
    finally:
        c.close()


def test_ios_home_dock(browser):
    # Linux WebKit has no iOS status bar. Simulate the Home Screen signal
    # and substitute only the raw insets, leaving layout to the browser.
    c = context(browser, (440, 956))
    c.add_init_script("Object.defineProperty(navigator, 'standalone', {value:true})")
    sample = LEGACY["transactions"][0]
    previous = [dict(sample, id=f"row-{day}", date=f"2026-11-{day:02d}T04:30:00.000Z")
                for day in range(1, 25)]
    p = page(c, legacy=json.dumps(dict(LEGACY, transactions=[sample, *previous])))

    def check_bar(top, inset, expected):
        p.wait_for_function("parseInt(document.documentElement.style.getPropertyValue('--home-visible')) === innerHeight")
        boxes = p.evaluate("""([top, bottom]) => {
          const root = document.documentElement;
          root.style.setProperty('--top', top + 'px');
          root.style.setProperty('--inset-bottom', bottom + 'px');
          const box = s => document.querySelector(s).getBoundingClientRect();
          return [box('.app-shell').top, box('.app-shell').bottom - box('#dock').top,
                  innerHeight - box('#dock').bottom, innerHeight - box('.dock-fab').bottom,
                  root.scrollHeight - innerHeight];
        }""", [top, inset])
        assert all(abs(a - b) <= 1 for a, b in zip(boxes, [top, 0, 0, expected, 0])), (top, inset, boxes)

    for top, bottom, gap in [(62, 96, 34), (62, 34, 34), (59, 21, 21), (0, 0, 12), (62, 96, 34)]:
        check_bar(top, bottom, gap)
    act(p, "open-keypad")
    expect(p.locator("#sheet-panel")).to_have_css("padding-bottom", "34px")
    p.evaluate("""() => {
      Object.defineProperties(visualViewport, {
        height: {configurable:true, value:innerHeight-320},
        offsetTop: {configurable:true, value:0}
      });
      visualViewport.dispatchEvent(new Event('resize'));
    }""")
    expect(p.locator("#sheet")).to_have_class("typing")
    assert p.locator("#sheet").evaluate("s => Math.abs(s.getBoundingClientRect().bottom - visualViewport.height) <= 1")
    p.evaluate("""() => {
      delete visualViewport.height;
      delete visualViewport.offsetTop;
      visualViewport.dispatchEvent(new Event('resize'));
    }""")
    expect(p.locator("#sheet")).not_to_have_class("typing")
    close(p)
    p.evaluate("window.dispatchEvent(new Event('pageshow'))")
    check_bar(62, 96, 34)
    for w, h, top, inset in [(375, 812, 44, 34), (956, 440, 0, 21)]:
        p.set_viewport_size({"width": w, "height": h})
        check_bar(top, inset, inset)
        act(p, "open-keypad")
        tap(p, "1200")
        p.click("[data-panel=more]")
        p.check("[data-draft=isInst]")
        p.select_option("[data-draft=autoDay]", "31")
        for selector in (".pad-head", "#schedule-hint", "[data-action=submit-draft]"):
            box = p.locator(selector).bounding_box()
            assert box["y"] >= top and box["y"] + box["height"] <= h - inset + 1, (selector, box)
        close(p)
    p.set_viewport_size({"width": 440, "height": 956})
    check_bar(62, 34, 34)
    act(p, "calendar")
    act(p, "prev-month")
    act(p, "apply-month")
    expect(p.locator(".tx-card")).to_have_count(24)
    p.eval_on_selector(".app-shell", "s => s.scrollTop = s.scrollHeight")
    last = p.locator(".tx-card").last
    assert last.evaluate("e => e.getBoundingClientRect().bottom <= document.querySelector('#dock').getBoundingClientRect().top")
    check_bar(62, 96, 34)
    last.click()
    expect(p.locator(".ticket")).to_be_visible()
    close(p)
    p.click("[data-nav-tab=insights]")
    assert p.eval_on_selector(".app-shell", "s => s.scrollTop") == 0
    check_bar(62, 34, 34)
    p.click("[data-nav-tab=credit]")
    check_bar(62, 96, 34)
    c.close()


def test_ios_short_window(browser):
    # A real 956pt screen can start with just 894pt of web content. The
    # 34pt bottom inset itself is normal. Keep screen and window distinct.
    c = context(browser, (440, 894), screen={"width": 440, "height": 956})
    c.add_init_script("""Object.defineProperty(navigator, 'standalone', {value:true});
      document.addEventListener('readystatechange', () => {
        if (document.readyState !== 'interactive') return;
        const root = document.documentElement;
        window.homeBeforeModules = root.classList.contains('ios-home');
        root.style.setProperty('--top','62px');
        root.style.setProperty('--inset-bottom','34px');
      });""")
    p = page(c)
    assert p.evaluate("window.homeBeforeModules")
    p.wait_for_function("document.documentElement.classList.contains('home-short')")

    def check_layout(height, gap):
        dims = p.evaluate("""() => {
          const rect = s => document.querySelector(s).getBoundingClientRect();
          const btn = rect('.dock-fab');
          return [screen.height, innerHeight, rect('html').height, rect('body').height,
                  rect('.app-shell').top, rect('.app-shell').bottom, rect('#dock').bottom,
                  innerHeight - btn.bottom, scrollY];
        }""")
        expected = [956, height, 956, 956, 62, height - 63 - gap, height, gap, 0]
        assert all(abs(a - b) <= 1 for a, b in zip(dims, expected)), dims

    check_layout(894, 12)
    p.locator(".dock-fab").tap()
    tap(p, "8.5")
    act(p, "submit-draft")
    totals(p, 8.5)
    act(p, "open-settings")
    expect(p.locator("#home-size")).to_contain_text("894 / 956")
    close(p)
    check_layout(894, 12)

    # The OS owns this transition. Simulate the space becoming available;
    # resizing the document alone must never move a button outside the window.
    p.evaluate("window.dispatchEvent(new Event('pageshow'))")
    p.set_viewport_size({"width": 440, "height": 956})
    p.wait_for_function("!document.documentElement.classList.contains('home-short')")
    check_layout(956, 34)
    totals(p, 8.5)
    act(p, "open-settings")
    expect(p.locator("#home-size")).to_be_hidden()
    close(p)
    p.locator(".dock-fab").tap()
    expect(p.locator("#sheet")).to_be_visible()
    close(p)
    check_layout(956, 34)
    c.close()

    # A regular Safari tab has browser controls. Never stretch it to screen height.
    c = context(browser, (440, 894), screen={"width": 440, "height": 956})
    p = page(c)
    assert not p.evaluate("document.documentElement.classList.contains('ios-home')")
    expect(p.locator("#dock")).to_have_css("position", "fixed")
    c.close()


def test_responsive(browser):
    for size in [(320, 568), (375, 667), (390, 844), (430, 932), (820, 1180), (1180, 820), (844, 390)]:
        c = context(browser, size)
        p = page(c)
        quick(p, "8.5 罗森 饭团")
        totals(p, 8.5)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), size
        act(p, "open-keypad")
        tap(p, "1200")
        p.click("[data-panel=more]")
        p.check("[data-draft=isInst]")
        p.select_option("[data-draft=autoDay]", "31")
        btn = p.locator("[data-action=submit-draft]")
        box = btn.bounding_box()
        assert box["y"] >= 0 and box["y"] + box["height"] <= size[1] + 1, (size, box)
        assert p.evaluate("document.querySelector('#sheet-panel').scrollWidth <= innerWidth"), size
        act(p, "submit-draft")
        totals(p, 108.5)
        expect(p.locator(".plan-notice")).to_contain_text("还剩 11 期")
        p.click("[data-nav-tab=credit]")
        expect(p.locator(".plan-left")).to_have_text("还剩 11 期")
        expect(p.locator(".auto-badge")).to_contain_text("每月 31 日")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), size
        c.close()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    url = f"http://127.0.0.1:{server.server_port}/"
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            engine = sys.argv[1] if len(sys.argv) > 1 else "chromium"
            kwargs = {}
            if engine == "chromium" and os.getenv("CHROMIUM_PATH"):
                kwargs["executable_path"] = os.environ["CHROMIUM_PATH"]
            browser = getattr(pw, engine).launch(**kwargs)
            print(engine, browser.version)
            for case in [test_record, test_frequent_items, test_dates, test_storage, test_bills, test_insights,
                         test_daily_chart, test_installments,
                         test_installment_status, test_scheduled_installments, test_midnight_installments, test_auto_catchup,
                         test_auto_concurrent_and_failure, test_shortcuts, test_offline, test_exports,
                         test_concurrent_edits, test_ios_home_dock, test_ios_short_window, test_responsive]:
                case(browser)
                assert not ERRORS, ERRORS
                print("PASS", case.__name__, flush=True)
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
