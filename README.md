# DeepSeek Harness Playwright

为 DeepSeek Harness 提供安全可控的本地浏览器自动化能力。插件直接复用本机已安装的 Google Chrome 或 Microsoft Edge，不下载额外的 Playwright 浏览器二进制，支持**独立隔离模式**与 **CDP 附着模式（复用日常已登录浏览器）**。

## 安装到 DSH

需要已安装 `dsh` CLI 和 `pnpm`，推荐直接通过 GitHub 安装：

```sh
dsh plugin --profile web add github:civilization-os/dsh-playwright
dsh web
```

更新与卸载：

```sh
dsh plugin --profile web update @civilization/deepseek-harness-playwright
dsh plugin --profile web remove @civilization/deepseek-harness-playwright
```

只需要命令行 Agent 时可以安装到 `headless` profile：

```sh
dsh plugin --profile headless add github:civilization-os/dsh-playwright
dsh --profile headless "打开 https://example.com 并告诉我页面标题"
```

> 安装、更新或卸载插件后需要重启对应的 DSH profile，并刷新已打开的 Web 页面以加载新客户端与工具定义。

## 核心能力

- **双连接模式**：支持独立数据目录启动（不污染个人 Profile），也支持 **CDP 附着模式** 与设置页「一键启动调试浏览器」，断开时绝不关闭用户正在使用的浏览器
- **内嵌实时画面与侧边人工接管**：同时支持设置页「实时画面」Tab 与 DSH 对话右侧工作台栏「浏览器」Tab（可与左侧对话并排观看），基于 CDP `Page.startScreencast` + SSE 实时推流（未打开时零开销，跨站跳转自动恢复推流），支持多标签切换、地址栏导航及鼠标/滚轮/键盘双向接管；`browser_act` 全动作同步支持目标元素边框高亮与动作标签
- **低 Token 语义交互**：`browser_snapshot` 默认走 Playwright 原生 `aria` YAML 快照（短 ref `e2`/`f1e3`）、动作后自动返回精简 ARIA `delta`、单次最多 30 步的 `browser_act_batch` 批量操作、浏览器下载自动落盘返回路径，以及 SPA 重渲染/页面刷新后的引用自愈（Rebind）
- **复杂表单与 iframe 推断**：`mode: "form"` 结合 `aria-label`、`fieldset/legend`、表格行列、邻近文本推断字段含义与置信度；支持按层展开同源/跨域 iframe
- **前端控制台与网络调试**：捕获页面 `console` / `pageerror`、最近 200 条网络请求（自动脱敏认证头与查询参数）、`browser_request` 复用上下文 Cookie/鉴权发包、以及 `browser_route` 请求拦截与 Mock
- **多模态视觉定位（VLM）**：支持坐标动作、坐标网格/Set-of-Marks (SoM) 标注截图、脉冲高亮反馈、VLM 直连定位与本地 DOM 包围盒兜底
- **可复用操作手册（Runbooks）**：用户显式要求时保存脱敏后的站点操作流程，支持版本历史、启停管理与成功率排序
- **内置 `browser-operation` Skill 与 21 个模型工具**

## 模型工具（共 21 个）

| 工具 | 用途 |
|---|---|
| `browser_tabs` | 创建、列出、关闭和刷新（`reload`）受管页面 |
| `browser_open` | 打开 HTTP(S) URL |
| `browser_viewport` | 运行时获取或热调整视窗尺寸（100–10000 px），无需重启浏览器 |
| `browser_snapshot` | 读取页面/iframe 快照，默认 `aria`（低 Token），支持 `form`、`interactive` 模式及 `snapshotId` 过滤分页 |
| `browser_act` | 基于 ref 执行 `click`/`fill`/`select`/`press`/`check`/`uncheck`/`upload`，默认返回 ARIA `delta` 且支持引用自愈 |
| `browser_act_batch` | 单次往返顺序执行多步 `browser_act`（最多 30 步），默认遇错/弹窗/跳转即停并返回一次最终 `delta` |
| `browser_console` | 查看或清空页面捕获的 `console` 日志与未捕获 `pageerror` 异常 |
| `browser_wait` | 等待可见文本、URL 变化、网络空闲（`networkIdle`）或特定接口响应（`networkUrl`） |
| `browser_screenshot` | 截取当前视口普通截图 |
| `browser_visual_act` | 按坐标 `(x, y)` 执行点击、双击、右键、悬停、拖拽、输入、按键或滚轮，支持多坐标系与长页自动滚动 |
| `browser_visual_screenshot` | 面向 VLM 的截图，支持叠加坐标网格（Grid）、Set-of-Marks（SoM）编号标签与直接返回 Base64 |
| `browser_visual_click` | 端到端视觉定位与点击，支持自然语言描述、VLM API、SoM `markId` 或本地 DOM 视觉矩形兜底 |
| `browser_query` | 只读查询唯一 CSS 范围内的文本、数量、选中态、非密码值或安全属性 |
| `browser_network` | 列出、筛选、查看请求详情（含脱敏头与 `postData`）或响应体，支持 `downloadPath` 落盘 |
| `browser_request` | 复用浏览器上下文 Cookie 与捕获请求模板发起 HTTP/上传/下载请求 |
| `browser_route` | 配置上下文级 Mock 响应或阻断图片/媒体/字体等静态资源 |
| `browser_cookies` | 查看（默认脱敏）、注入或清空浏览器 Cookie |
| `browser_runbook_list` | 按当前页面或站点与任务语义检索已启用的操作手册 |
| `browser_runbook_get` | 读取指定 ID 的已启用操作手册 |
| `browser_runbook_save` | 在用户明确要求后保存或修订操作手册草稿（不含凭据与临时 ref） |
| `browser_runbook_report` | 上报操作手册执行成败，持续优化后续匹配排序 |

## 关键机制说明

### 1. 快照与引用稳定性
- **推荐优先使用 `mode: "aria"`**：直接输出 Playwright AI 紧凑 ARIA YAML（带 `[ref=e2]` / `[ref=f1e3]`）与直属 iframe 摘要；跨 tab 引用隔离，单页最多缓存 500 个 DOM 句柄并支持 30 分钟滑动续期。
- **引用自愈**：ARIA ref 在组件重渲染替换 DOM 时会自动按当前 frame 内唯一的 `(role, name)` 重绑定；`interactive`/`form` 的 `r*` ref 在页面刷新后会自动按结构路径与语义指纹重绑定；若同生命周期内节点语义被篡改或移除则会明确报错提示刷新快照。
- **自动落盘与防膨胀**：快照 JSON 与截图自动落盘以便通过 `snapshotId` 二次查询，并自动清理超出 80 份的历史缓存文件。

### 2. CDP 附着模式与一键启动
- 在设置页切换为「连接已有浏览器 (CDP)」后，可直接点击 **「一键启动调试浏览器」** 自动以独立调试目录拉起本机 Chrome/Edge 并完成端点绑定；
- 连接探测与上下文建立统一走 `127.0.0.1` / `[::1]` / `localhost` 回退解析与 `webSocketDebuggerUrl` 直连，并把详细诊断信息直接显示在设置页中；
- DSH 退出或切换模式时仅断开 CDP 会话，绝不关闭外部浏览器进程。

### 3. 受信任环境与隐私边界
- 所有返回给模型的 HTTP(S) URL 均自动剥离查询参数与 Fragment（仅保留 `origin + pathname`），防止 URL 中的 Token 泄漏到模型上下文；
- `ignoreHTTPSErrors`（信任自签名证书）与 `exposeAuthFields`（暴露 `Authorization`/`Cookie` 等敏感头）默认关闭，开启时可配合 `trustedOrigins` 白名单限定仅对指定内网/本地源生效；
- Web 路由限制单次请求体最大 2 MiB，不开放通配符跨域访问。

## 兼容版本

- **DeepSeek Harness**：`>=0.3.0-0 <0.5.0-0`（已在 `dsh 0.4.x` 上实测验证）
- **Cordis**：`>=4.0.0 <5.0.0-0`
- **Node.js**：`>=22.19.0`

## 本地开发

```sh
pnpm install
pnpm test
pnpm build
pnpm run web
```

本地调试预览地址默认为 `http://127.0.0.1:3082`。将当前工作目录直接安装到本机 `web` profile：

```sh
dsh plugin --profile web add .
dsh web
```
