# rpi UI 演示

在安装之前，先在浏览器里 1:1 体验 rpi 的三个官方界面。纯静态网页，没有后端，不调用模型，不发送任何数据 —— 所有对话都是按脚本播放的占位内容。

**在线地址：** https://davidhinton-xcpc.github.io/rpi-ui-demo/

## 三个界面

| 页面 | 复刻对象 | 版本 | 还原依据 |
| --- | --- | --- | --- |
| [`tui/`](tui/) | 终端 TUI（`packages/rpi-tui`） | v0.24.4 | `brand.rs` 字标、`ui/welcome.rs` 头部、`tool_panel.rs` / `tool_execution.rs` / `bash_execution.rs` 面板、`footer.rs` 两行状态栏、`theme.rs` ANSI-256 配色 |
| [`web/`](web/) | rpi Web（`packages/rpi-web/frontend`） | v0.2.5-preview | `styles.css` 设计 token、`App.tsx` / `ProjectSidebar.tsx` / `ToolDisclosure.tsx` 结构、`login.css`、767px 手机断点 |
| [`workrpi/`](workrpi/) | WorkrPi 桌面端 + 移动端 | v0.1.71 | `apps/work-desktop` 的 `layout/` 几何常量（42px rail · 275px 导航 · 720px 阅读列）、`theme_contract.rs` 五套主题、`apps/work-mobile` 的 `work_theme.dart` 与 `workspace.dart` |

桌面和手机布局都做了：rpi Web 按视口自动切换；WorkrPi 在页内一键切换桌面版 / 移动版。

## 能玩什么

- **演示脚本**：每个界面内置 3–4 条真实场景（排查登录失败、审阅变更、重构、调技能），点「播放」或在输入框里直接打字，会按真实节奏逐步出现：你的消息 → 思考 → 工具调用 / 命令输出 → 最终回复。可随时停止。
- **斜杠命令**：输入 `/` 弹出命令菜单（`/model` `/thinking` `/tools` `/compact` `/help` …），和真实产品的命令表一致。
- **主题**：TUI 三套（dark / light / monochrome），rpi Web 浅 / 深色，WorkrPi 五套（Codex 黑白 / 纸与苔绿 / 海湾蓝 / 石墨紫 / Reddit 橙）× 明暗。
- **其它可点的**：侧栏折叠、会话切换、工具行展开、模型 / 思考深度切换、设置弹窗、WorkrPi 的「变更 / 文件」审查面板。

## 运行

直接用任意静态文件服务器托管根目录即可（GitHub Pages / `python3 -m http.server` / `npx serve`）。没有构建步骤，没有依赖。

```
index.html          入口合集
assets/             品牌 logo、lucide 图标字体
tui/                终端 TUI 复刻
web/                rpi Web 复刻（响应式：桌面 + 手机）
workrpi/            WorkrPi 复刻（桌面 + 移动版切换）
```

## 说明

- 页面里出现的项目名、路径、提交号、用量数字都是示例数据。
- 这是独立的演示项目，不属于 rpi 上游仓库；界面版权归 rpi / pi-rust / WorkrPi 各自的作者。
