# ds-hentai

[English](README.md) | 简体中文

**ExHentai.org 皮肤** for DeepSeek Harness。深炭底、浅灰文字、灰色边框；会话列表像画廊索引，原生输入框也套上同一套画廊皮肤——只有一个输入框。

**[在线演示](https://dshentai-demo.arkady14.site)** —— 静态预览（假宿主，不跑 harness）。

![Front Page](docs/preview.png)

![对话页](docs/preview-session.png)

![右侧边栏](docs/preview-sidebar.png)

![设置](docs/preview-settings.png)

## 安装

```sh
# 从 npm（预构建）
npx @deepseek-ai/dsh plugin --profile web add ds-hentai
# 或直接从 GitHub
npx @deepseek-ai/dsh plugin --profile web add github:<owner>/ds-hentai
```

重启 `dsh web` 后刷新页面。之后更新皮肤，刷新即可。

## 功能

- **顶部导航** —— Front Page、New Session、Popular、Workspaces、Favorites、Settings。
- **Front Page** —— 全宽画廊：按类别筛选、搜索会话、分页浏览（每页 25 条）、保持在画廊内部滚动，并可在表格和缩略图之间切换。Compact / Extended 行带 Rename / Fork / Archive，心形切换收藏。在画廊或设置页且有当前会话时，顶栏会出现返回会话的控件，点击回会话且不丢画廊的搜索/页码状态。从会话页点 Front Page 会恢复上次的画廊筛选、工作区选择、搜索、页码与滚动；已在画廊或 Settings 再点 Front Page 则回到全部会话，清空这些筛选并重置页码/滚动（分类 chips 保持不变）。
- **Workspaces** —— 顶栏 Workspaces 进入画廊的工作区筛选，在本地按工作区收窄列表（不会打开宿主 Workspaces 面板）。New Session / Fork / Open 优先走宿主工作区导航；归档会话会把它从画廊列表移除但保留列表。
- **会话页** —— 对话内容和输入框仍保持原生。原生输入框是唯一输入：皮肤只给它的 seat、卡片和编辑器换肤，不再叠加第二个输入框；旧的皮肤搜索坞连同发送 / 附件 / 引用桥一起移除。原生左侧栏默认仍显示并套皮肤，显式「隐藏」偏好会保留；隐藏左栏不会影响原生右侧边栏及其轨道。原生右侧边栏继续套皮肤（引导面板、dockkit 标签栏、文件树、终端框）。
- **收藏** —— 列表里点心形，Favorites 只显示已收藏的会话。
- **外部导航与主题** —— 宿主在画廊之外导航时（例如从原生侧栏切到别的会话，或打开 Plugins 等宿主主面板），画廊会收起回会话视图并把宿主面板让出来，不再盖住它；进入画廊会作废待处理的宿主导航（例如较慢的 New Session）但不会取消正在运行的工作，迟到的行打开结果也不会把你从当前页面拉走。在皮肤之外主动切换主题会被尊重：皮肤随之关闭且不会抢回主题（可在 Settings 重新启用）；宿主无关的设置刷新不会关闭皮肤。

## 设置

在 **Settings → General**，或顶部导航 **Settings** 里改。文案跟随宿主界面语言（`zh` / `en`）：

- **DsHentai 深色画廊皮肤 —— 启用皮肤 / 系统外观** —— 总开关。关掉即回到切换前的 DSH 外观。
- **分类彩色标签** —— 保留或关闭画廊里的分类彩条/胶囊。
- **原生侧边栏** —— 会话页要不要显示左侧会话栏（默认显示）。显式选择「隐藏」会被记住；隐藏后从画廊和顶栏选会话。隐藏左栏不会连带隐藏原生右侧边栏。
- **原生右侧边栏** —— 默认显示。关掉后隐藏侧边栏的入口，空的「开始」面板就不会自己冒出来。
- **Front Page 显示模式** —— 会话列表怎么排。Front Page 底栏下拉也可以改。

旧的「对话输入框」设置已随皮肤搜索坞一起删除。浏览器里残留的 `ds-hentai:composer` 值会被忽略：所有宿主都使用原生输入框。既有的原生侧栏、右侧栏和显示模式偏好继续生效。
在皮肤之外主动切换主题时，皮肤会随之关闭（总开关同步），不会把主题抢回来；宿主无关的设置刷新不会关闭皮肤。可在这里重新启用。

| 模式 | 看到什么 |
| ---- | -------- |
| **Minimal** | 表格，不显示 tags |
| **Minimal+** | 表格，显示 tags |
| **Compact** | 表格，tags + Rename / Fork / Archive（默认） |
| **Extended** | 同 Compact |
| **Thumbnail** | 卡片网格 |

恢复内建外观：把总开关切到 **系统外观**。若设置打不开：

```sh
dsh plugin --profile web remove ds-hentai
dsh web
```

## 开发

```sh
npm install
npm run build      # src/client.js + src/skin.css → lib/client.js
npm run check      # 校验 bundle 信封/占位符/无 ESM import/大小预算
npm run build:demo # 静态演示 → demo/（源码在 demo-src/，假宿主，不跑 harness）
npm run preview    # build:demo 后本地 http://127.0.0.1:4173/
npm run capture    # 截 Front Page / 对话页 / 右侧边栏 / 设置到 docs/preview*.png
npm test           # build + check + L1 + demo
npm run test:compat  # L2：扫描已发布 DSH 包（pin + latest）
npm run test:compat:all  # 对每个已发布 @deepseek-ai/dsh 版本跑 L1+L2，写入 docs/COMPATIBILITY.md
npm run test:e2e     # L3：隔离 DSH_HOME + Chromium/Playwright，对 0.3.0-rc.5（需 Node ^24.22.3 / >=26.13.1 + pnpm；已验证 14/14）
npm run test:e2e:latest  # L3：对 npm latest
npm pack --dry-run # 发布视图关门
```

静态演示复用 `src/client.js` 和 `src/skin.css`。`demo-src/` 只提供假 DSH 宿主、夹具数据、带原生输入钩子（`data-composer-seat` / `data-composer-card` / `data-composer-input`）的替身会话区，以及一个假右侧边栏（引导面板、文件树、终端），好让侧边栏皮肤也能预览；`npm run build:demo` 把静态站写到 `demo/`（Vercel 输出目录）。搜索、设置、画廊导航和会话壳都在浏览器里完成，不会调用 DeepSeek Harness、Agent 或模型接口。在线副本：[dshentai-demo.arkady14.site](https://dshentai-demo.arkady14.site)。

## 目录

- `src/client.js` —— 插件主体（`THEME`、`apply` 状态机、设置行、`shell.overlay` 画廊壳和 Workspaces 筛选；不含输入坞或发送桥）
- `src/skin.css` —— 作用域装饰 + 布局重建（画廊、原生输入框和侧边栏）
- `demo-src/` —— 静态演示宿主（夹具 + 假 `ctx`）；不打进 npm 包
- `scripts/build-client.mjs` —— 组装 `window.__ModuleLoader__.load(...)` 信封到 `lib/client.js`
- `scripts/build-demo.mjs` —— 把插件 bundle 嵌进 `demo/`
- `scripts/capture-preview.mjs` —— 从本地 demo 截 Front Page / 对话页 / 右侧边栏 / 设置到 `docs/preview*.png`
- `screenshots.json` —— 插件市场截图顺序（路径相对本文件）
- `docs/ARCHITECTURE.md` —— 运行时数据流与边界
- `docs/COMPATIBILITY.md` —— 基线、分层稳定性、恢复方式
- `test/compat/catalog.json` —— L1/L2/L3 可执行探测目录

## 说明

纯浏览器端插件，不改 DSH 文件。会话、回复、设置、工作区导航和原生输入框仍走 DeepSeek Harness；皮肤只换壳。偏好存在本机浏览器里；旧的 `ds-hentai:composer` 偏好会被忽略。安装下限是 DSH `0.0.1-rc.5`（第一个带 `shell.overlay` 的版本）；之后的 harness（含当前 `0.3.x-rc`）都放行。

验证历史：历史版本 `0.7.5` 已验证到 DSH `0.3.0-rc.3`（L2：7/7 CSS 适配器，L3：6/6，Node 24.22.3），其已发布矩阵继续保留在 [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)。`0.8.0` 工作树（2026-12-19）已在发布前通过验收：完整 `npm test` 通过，L1 49/49；L2 0 失败（`0.3.0-rc.4` 与 `latest` 均 7/7 CSS 适配器，旧 `0.1.x` 宿主有六条 best-effort 警告）；隔离 Chromium 上的 DSH `0.3.0-rc.4` L3 14/14，全程未发出真实模型请求；另在临时副本对打包 tarball 复验，build/check、L1、L2 结果复现，且 `lib`/`src`/`demo` 哈希与已验证树一致。`test/compat/catalog.json` 发布时记录 `verifiedThrough: 0.3.0-rc.4`。2026-12-26 的发布后复验（不升版本，详见 [docs/COMPATIBILITY-2026-12-26.md](docs/COMPATIBILITY-2026-12-26.md)）验证了 DSH `0.3.0-rc.5` 与 `0.4.0-alpha.1`：两者的 L2 均为 0 失败、7/7 CSS 适配器；L1 共享 mock 套件 49/49（新增一条声明测试后当前 50/50）；隔离 Chromium L3 各 14/14；Cordis peer 范围现已明确纳入 `4.2.2-alpha.*`，目录记录 `verifiedThrough: 0.3.0-rc.5` 并列出两个宿主，L3 默认 pin 与 workflow 目标为 `0.3.0-rc.5`（`0.4.0-alpha.1` 显式测试），已发布矩阵仍保留 `0.7.5` 扫描结果、未做全量重扫。（`npm run test:e2e:latest` 测 npm `latest`；历史上的 L3 默认钉在 `0.2.2-rc.5`。）详见 [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)。

## License

[MIT](LICENSE)
