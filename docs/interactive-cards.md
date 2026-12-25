# Interactive cards

用户入口 **Choose format** 保留 **Animated / Image / Video** 三种模式。选择 Animated 后，**Your card includes** 中 **Basic Animated / Interactive** 为平级选项。内部 HTML 仍为独立格式 `html`，模型选项为 `Free_HTML`。

| 模式 | 用户理解 | 消耗 |
| --- | --- | --- |
| Animated → Basic Animated | 自动播放的动画贺卡，保留现有 SVG | 1 张 |
| Animated → Interactive | 点击或长按揭开彩蛋，通过链接全屏打开 | 1 张 |
| Image | 保存、打印或发帖的静态图片 | 1 张 |
| Video | 可保存或分享的短视频 | 5 张 |

Interactive 放在 Animated 内，生成前有可试玩的样卡。HTML 是实现格式，不出现在消费者的模式名称中。接收页直接进入互动卡片，保留回复和音乐入口；编辑页可以改标题、正文、签名和彩蛋，以复制链接和分享为主要操作。不会把互动卡片冒充 PNG 下载。默认选择 Animated → Basic Animated。

## 自由设计与质量边界

新生成路径是 `mewtru-interactive-v2`：模型按具体内容编写 HTML/CSS，决定构图、视觉隐喻、字体、配色、插画与动效。`style` 是模型自定的描述，不再是六个枚举值。六张人工样卡仅提供审美参照，旧的 v1 卡片继续按原模板显示。

自由发生在视觉设计层。仍然要求五个可编辑文字/控制槽和一个互动按钮；这是渲染和编辑协议，不限定场景或样式。当前支持点击和长按两种动作。视觉对象可以自由绘制，触摸后必须有对应的 CSS 状态变化。模型不能提供任意 JavaScript、外部图片、SVG 或外链。

1. **生成校验与重试**：验证必需槽、单一真实互动、插画的揭晓状态、字体与资源范围、文本长度、原文完整性，以及主配色至少 4.5:1 的对比度。无害的选择器补作用域、内联样式转换成规则；文字由原文槽统一插入。已识别的文字槽标签规范化为协议要求的标签，顶层装饰归入已有互动按钮；不会补造缺失槽或动作。中文换行替代标点时，从发送者原文恢复标点。HTML 主模型最多 180 秒，回退最多 90 秒；校验失败时回退模型同时接收原始设计和具体问题，保留内容与插画进行修正。仍失败则记录完整错误链并进入现有退款逻辑，不静默套回六个模板。
2. **实际视口保护**：可信浏览器脚本在初始化、字体加载、窗口变化、揭晓与重播后运行。为文字提供可测量的实色底，必要时修正前景色，保持字号和触摸区域下限。检测块间重叠和越界后恢复为自然流排列，保留模型绘制的对象；长文自然滚动。保护报告在 iframe 的 `window.__cardQualityReport` 中可供 QA 检查。
3. **真实结果回归**：浏览器测试实际点击/长按、取消、键盘、重播、减少动态效果、可见文字边界、对比度和插画变化。额外用故意低对比度、重叠和小字的卡片验证修正路径。

交互完整性和可读性有程序约束；审美、情绪准确性与插画辨识度仍需抽样看图评审，不能用通过 DOM 检查冒充“每张都达到样卡水平”。当前生产环境没有无头浏览器服务，因此生成接口做静态校验，浏览器保护发生在卡片实际打开时；完整多尺寸测试是本地回归，不声称每次生成都已通过服务器截图评审。原始模型排版发生修正时可能改变部分留白或构图。这是自由设计与稳定可读之间的明确取舍。

## 存储和安全

设计 JSON 保存于现有 `ApiLog.responseContent` / `EditedCard.editedContent`，新模型版本标记为 `html-v2:<provider-model>`（兼容旧 `html-v1:`）。现有 `r2Url` 保存 `/api/interactive-cards/<id>`，不需要新增数据库字段或存储绑定。编辑保存仍经过同一 schema。扣额和退款直接复用 `reserveGeneration` / `updateGeneration`，旧统计 credits 与 SVG 相同为 2。

渲染接口重新解析、验证并序列化模型 HTML/CSS，文本经过转义；运行时脚本始终由应用提供。预览与接收页使用无同源权限的 sandbox iframe，接口额外发送 CSP sandbox 和固定脚本哈希，禁止任意脚本与网络请求；仅允许 Google Fonts，加载失败时使用字体回退。实现参考 [MDN iframe sandbox](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox) 和 [CSP script-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)。

私密卡片沿用现有收卡链接语义：不进公开图库，但持有不可猜测链接的人可以阅读。卡片响应不缓存、不索引。

## 开发与验证

旧卡片参考 HTML 在 `prototypes/html-cards/references/`；自由设计校验在 `src/lib/interactive-card/design.ts`，视口保护在 `quality.js`，交互在 `runtime.js`。`pnpm interactive:assets` 生成可用于 Workers 和浏览器的静态资源模块，`pnpm build` 前自动执行；部署不读取本地文件，也不依赖 Playwright。

```sh
pnpm test:interactive-card
pnpm test:generation-billing
pnpm test:kie-svg
pnpm typecheck
pnpm build
```

真实供应商验证（会调用模型；已有结果默认复用）：

```sh
pnpm study:interactive-cards
python3 -m http.server 8765 --bind 127.0.0.1 --directory output/html-prototype
node prototypes/html-cards/check-production.mjs --free
```

2026-10-13 已验收 7 个真实模型结果：车票、拉面、星空、滑板、拼布、书店与长文；另有 10 个旧模板、新运行时、中文与故意损坏的 fixture。检查 320×568、360×540、360×640、390×844 四种视口。真实模型原始响应、设计 JSON、HTML、截图和 `checks.json` 保存于 `output/html-prototype/free-design-study/`，以该目录中的实际结果为准。中文茶杯的真实模型请求遇到供应商超时及结构不合格，本轮未通过端到端验收，未作为成功样例展示；中文原文、标点、字号与排版通过了独立测试。这类失败仍然拒收并退款。之前六模板路径的 56 组验证保留于 `production-study/`。

路由测试使用隔离的存储和供应商适配器；扣额退款测试使用本地 PostgreSQL 模拟环境。没有向线上账户写入测试卡片。2026-10-13 已发布到生产环境，发布版本、线上验收和一周复盘口径见 [发布记录](releases/interactive-2026-10-13.md)。

收件页通过沙盒消息记录交互就绪、揭晓、重播，以及运行时对比度/布局修复。父页面只接受当前 iframe 的消息，使用原始卡片 ID 写入现有 `UserAction`，按卡片、动作和浏览器会话去重；编辑器、画廊和样卡预览不记录这些动作。`recipient_view` 继续沿用已有收件页埋点。统计脚本按原始卡片去重，不能解释为独立收件人数。
