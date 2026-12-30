# 素笺 · VELLUM
> **把无感的数字流动，印刻成有温度的生活小票**  
> 专为 iPhone 与 iPad 打造的极简无感理财记账 PWA · 零构建直接部署 GitHub Pages

---

## 设计叙事 · The Design Story

当移动支付浓缩到 0.3 秒——刷脸、碰一碰、25 分钟送达的美团外卖与淘宝闪购、悄无声息滑入未来 12 个月的信用卡分期——钱失去了物理重量，人们也在冰冷焦虑的红绿数字和广告弹窗中一次次放弃记账。

**素笺 VELLUM** 将五种顶尖设计语言统一在一件“住在玻璃里的手工纸质器物”之中：

1. **和纸手账美学 (Japanese Washi Stationery)**：3.8% 细微纤维肌理、三种可切换质感版本（**和纸 Washi · 墨钛 Obsidian · 工坊 Braun**），以及随时间自然泛柔的**热敏油墨时光褪色**。
2. **瑞士国际主义网格 (Swiss Typography)**：严谨的等宽数字（Tabular Numerals）、极细分隔线与呼吸感留白，把“剩余预算”转化为每日安心可花的**呼吸余量**。
3. **博朗工业仪器触觉 (Dieter Rams Braun ET66 × Teenage Engineering)**：带按压反馈与 **Web Audio 实时合成声学手感**（木质机械键帽轻响、表冠微顿、热敏出纸声、撕票声）的实体风计算键盘，支持原地算式（如 `42.5 - 10` 自动识别神券抵扣）。
4. **苹果灵动玻璃与无感捕获 (Apple Liquid Glass × Shortcuts)**：一句话自然语言解析、剪贴板自动识别、语音输入，以及原生 **iOS 快捷指令「轻点背面两下」URL 接入协议**。
5. **物理热敏小票与手账志 (Tactile Thermal Receipts)**：锯齿撕边小票检视、一键生成小红书质感高清 PNG 小票/月度手账海报，并深度支持中国移动支付生态：
   - **微信支付 / 支付宝 / 信用卡 / 美团外卖 / 淘宝闪购 / 信用卡分期**
   - **信用卡免息期雷达**：实时算出今天刷哪张卡免息期最长
   - **分期磁带进度轨 & 未来 6 个月分期现金流瀑布**
   - **美团外卖 × 淘宝闪购对比与神券省钱洞察**
   - **支付宝 / 微信支付 CSV 账单 100% 本地离线导入**（自动处理 GB18030/UTF-8 编码）

---

## 60 秒部署到 GitHub Pages

本项目为**零构建（Zero-Build）纯静态 ES Modules PWA**，无需配置 Node 打包即可直接托管：

1. 在 GitHub 新建一个仓库（例如 `vellum-ledger`），将本项目全部文件推送到 `main` 分支：
   ```bash
   git init
   git add .
   git commit -m "feat: launch VELLUM tactile personal ledger"
   git branch -M main
   git remote add origin https://github.com/troyremix/vellum-ledger.git
   git push -u origin main
   ```
2. 进入仓库 **Settings → Pages**：
   - **方式 A（最简单）**：Source 选择 **Deploy from a branch** → Branch 选择 `main` / `/ (root)` → Save。
   - **方式 B（GitHub Actions）**：Source 选择 **GitHub Actions**，仓库内置的 `.github/workflows/deploy.yml` 将自动部署。
3. 等待约 30 秒，即可访问 https://troyremix.github.io/vellum-ledger/ ！

---

## 在 iPhone 与 iPad 上像原生 App 一样使用

1. 用 **Safari** 打开你的 GitHub Pages 网址。
2. 点击底部（iPad 为顶部）的 **分享按钮** → 选择 **「添加到主屏幕」**。
3. 桌面将出现「素笺 VELLUM」专属图标，支持全屏无地址栏运行、安全区灵动岛适配、离线缓存，并在 **iPad 横屏** 下自动展开**三栏分屏印刻工作台**。

### 开启「轻点背面两下」无感记账（iOS 快捷指令）

1. 在 App 内切换至 **「无感」** 标签页，点击 **「复制 OCR 接入协议」**。
2. 打开 iPhone 自带的 **「快捷指令」** App，新建快捷指令：
   - 操作 1：`截屏`
   - 操作 2：`从图像提取文本`（系统原生 Vision OCR）
   - 操作 3：`URL 编码`（编码上一步提取的文本）
   - 操作 4：`打开 URL`，将复制的协议末尾替换为编码后的文本
3. 前往 **设置 → 辅助功能 → 触控 → 轻点背面 → 轻点两下**，绑定该快捷指令。以后每次在微信、支付宝、美团外卖、淘宝闪购付完款，轻敲手机背面两下即可 1 秒落账！

---

## 隐私声明

所有记账记录、信用卡账单日、分期计划与 CSV 解析过程 **100% 仅运行与存储于你的设备本地（LocalStorage）**，不向任何第三方服务器发送数据。你可以随时在「无感」页导出或恢复 JSON 备份。
