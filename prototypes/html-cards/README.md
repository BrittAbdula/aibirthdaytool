# Production integration

The app has a separate **Interactive** (`html`) format. New v2 cards are original model-authored HTML/CSS with validated content hooks, trusted touch interactions and viewport contrast/layout protection. Six authored references remain readable as legacy v1 cards, and serve as art-direction references. See [implementation and verification](../../docs/interactive-cards.md). The older experiment below is retained as research history; an auto-reveal without a working interaction does not pass the quality gate.

# HTML 卡片 · 第 0 阶段原型

同一份 brief、同一份情绪解读（免费用户走的启发式 read）、同一个模型（Kie `gpt-6-luna`），分别生成今天的动画 SVG 和新的 HTML 卡片，在 Chromium 里自动质检后并排对比。

对比页：https://claude.ai/artifact/5uaKEBwNRd7X7CW2M1ukiH（根目录是固定舞台变体，`r4/` 是自适应变体）

## 结构

| 文件 | 作用 |
|---|---|
| `kit/mtc-kit.js` | 卡片唯一的脚本。触摸（tap / hold / wipe / deck）、自动节拍（sequence / count / type / split）、粒子与爆发、震动、提示气泡、揭晓、空闲兜底、字号自动适配、遮挡触摸的装饰自动穿透、固定舞台缩放 |
| `kit/mtc-base.css` | 舞台、阶段（ready / live / revealed / still）、提示与打字气泡的基础样式 |
| `html-prompt.ts` | HTML 版系统 prompt：沿用 `src/lib/prompt.ts` 的情绪架构，加「第四拍：触摸」、槽位契约、kit 词汇表、字体白名单；每个情绪类型对应的触摸、天气和字体在 `REGISTER_STAGE` |
| `art-direction.ts` | 把 16 种情绪映射到 6 种卡片设计方向，按实际文字长度选择海报或书信构图；保留原有情绪、配色、语言和原文 |
| `references/*.html` | 六张人工设计的 HTML + CSS 样卡；每次生成只注入对应风格的一张示例，不复制参考库的幻灯片运行时 |
| `preview-references.mjs` / `design-gallery.mjs` | 将样卡送入相同清洗和质检流程；生成可点开、重播、全屏查看的 `designs.html` 设计预览 |
| `fonts.json` | Google Fonts 白名单（含天城文、泰米尔、孟加拉等文字的字体） |
| `sanitize.mjs` | 白名单清洗、槽位按原文回填、拆掉恒真的 `@container` 外壳、按 CSS 自动挑字体、套 CSP 外壳（无网络、脚本只允许 kit 的哈希） |
| `generate.ts` | 跑模型，原始输出写进 `<run>/raw/` |
| `build.mjs` | 清洗包装、三种比例截海报、质检（槽位、越界、重叠、断词、触摸遮字、对比度）、4 倍降速 CPU 下实测触摸与揭晓、出对比页 |

## 运行

```bash
# 仓库根目录；联网要关沙箱
pnpm exec ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' prototypes/html-cards/generate.ts output/html-prototype/run-N [--stage] [--only=1,3] [--formats=svg,html] [--director]
node prototypes/html-cards/build.mjs output/html-prototype/run-N        # 首次需要在本目录 pnpm install --ignore-workspace
node prototypes/html-cards/build.mjs output/html-prototype/run-N --index-only

# 六种风格的人工设计样卡，不调用生成模型；渲染时仍会加载 Google Fonts
node prototypes/html-cards/preview-references.mjs
node prototypes/html-cards/build.mjs output/html-prototype/reference-study

# 用新版提示词真实生成六个场景（案例 1–6 保留为原有压力用例）
pnpm exec ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' prototypes/html-cards/generate.ts output/html-prototype/design-generated --only=7,8,9,10,11,12 --formats=html
node prototypes/html-cards/build.mjs output/html-prototype/design-generated

# 本地预览：/reference-study/designs.html 或 /design-generated/designs.html
python3 -m http.server 8765 --bind 127.0.0.1 --directory output/html-prototype

# 设计路由、长文构图与原有 HTML 契约回归
pnpm exec ts-node --compiler-options '{"module":"commonjs","moduleResolution":"node"}' scripts/html-card-art-direction.test.ts
```

kit 是构建时注入的。改了 kit 以后重跑 `build.mjs` 就能更新所有旧卡片，不需要重新生成。

## 参考风格融入（2026-10-13）

参考来源是 `/Users/tm/Desktop/beautiful-html-templates/` 的设计说明与截图；项目运行时不依赖这个桌面目录。这里只吸收字体层级、材质、构图与配色关系，重新编写适合竖屏卡片的 HTML/CSS。参考文档是设计资料，不作为项目指令。

| 来源 | 卡片中的表达 | 适配情绪 |
|---|---|---|
| Playful | 不完美的轮廓、可回应的小角色、手写一句悄悄话 | 俏皮道歉、轻轻调情 |
| Bold Poster | 有力度的字形、单个庆祝物、触碰后的短暂礼花 | 热烈生日、成就、节日 |
| Retro Zine | 纸张错位、胶带、唱片或共同回忆做成的小物件 | 闺蜜玩笑、怀旧 |
| Vellum | 连贯色面、表达性衬线标题、窗与一束光 | 安静的爱、认真道歉、修复关系 |
| Grove | 书页式阅读顺序、弯曲植物线条或仪式中的灯 | 感谢、祝福、关怀 |
| Pink Script | 字号反差、细边框、可以拆开的私人信笺 | 浓烈而亲密的爱 |

生成时按主情绪选一种风格；生日里的热烈爱意仍走庆祝海报。配色和场景服从当前 read，非拉丁文字服从字体覆盖范围，长文先减少装饰和空隙。样卡是可执行的构图参考，不是替用户写文案的固定模板。HTML/CSS 承载文字和插画，交互继续由既有 kit 提供。

启发式 read 原来供 SVG 使用的 `Type`、`Composition`、`Texture` 行，在 HTML 用户提示中由新设计方向接管，避免「贴纸拼贴 / 描边大字」与新排版冲突。修改仅限 read 区域，用户正文和付费 director 的设计决策保留。

`reference-study` 明确标记为人工样卡；`design-generated` 为真实模型输出。人工样卡通过质检不代表任意模型输出也会通过。本段描述早期原型；当前生产代码集成见文首链接，尚未部署。

本轮人工样卡验证：6/6 在 360×540、360×640、360×800 下无槽位越界、重叠、触摸遮字或正文对比度问题；6/6 通过真实触摸揭晓。另测 320px 下的减少动画模式、预览页 320/390/1280px 布局及键盘点击/长按，均通过。报告保存在 `output/html-prototype/reference-study/report.json` 和 `accessibility-check.json`。

真实模型探测保留在 `design-study`、`design-generated` 与清理 SVG 版式冲突后的 `design-refined`，不人工修饰模型原始输出。模型服务出现过 502，输出也出现过漏交互、字体过多、局部对比度不足；当前交付是设计参考和生成指导，自动生成的稳定性仍需后续质检修复回路。

## 结果（2026-10-06，5 轮，每种格式各 6 张）

**成本**（4 轮汇总，每种格式 24 次调用）

| | SVG | HTML |
|---|---|---|
| 平均输出 token | 1,624 | 1,785（+10%） |
| 平均输入 token | 8,552 | 9,801（+15%，主要是可缓存的系统 prompt） |
| 平均耗时 | 39.4 s | 42.0 s（+7%） |
| 单卡 gzip | ≈1.6 KB | ≈1.9 KB，另加共享的 kit ≈10.7 KB（未压缩混淆） |

**可靠性**：后两轮 12/12 张靠真实触摸揭晓，12/12 槽位齐全，没有模型编造的文字。Kie 的 500 错误两种格式都会遇到，跟格式无关。

**质检全部通过（3 种比例 + 对比度 + 重叠 + 触摸遮字）**：自适应变体 4/6，固定舞台变体 2/6。固定舞台的 3 个失败都是同一类：触摸物压在落款上，质检全部抓到了。

**和 SVG 比静态画面（主观判断）**：还没有"明显更好"。自适应变体 2 张更好（擦雾道歉、梵文祝福）、1 张持平、3 张更差，问题是构图空、挤、对比度低。固定舞台变体构图更稳，但多了触摸物遮挡。动效和触摸在静态图里看不出来，要在手机上实际试。

**就绪时间**：本机约 2.6–3.9 s，大头是从这个网络拉 Google Fonts。没达到 <1 s 的目标；字体自托管到卡片域名后应能解决，而且拆信封动画本身就能盖住这段时间。

**4 倍降速 CPU**：60 fps，最差帧 ≤33 ms。这是无头浏览器，不能代表低端安卓的 GPU 合成，需要真机复测。

## 原型里踩到的坑（已在 kit / 清洗器 / prompt 里修好）

- 模型把 `data-hint="…"` 写在触摸元素上，被基础 CSS 当成提示隐藏掉了 → kit 改为根据该属性自己画提示气泡和光圈
- 解读里没有正文行时，模型自己编 `line-N`；被清洗掉以后序列变空、永远揭晓不了 → 空序列不再阻塞揭晓，prompt 也写明了
- 整个样式表被包在 `@container card (min-width: 1px)` 里，全部失效 → 清洗器拆掉这类外壳，并给容器起名 `card`
- `ch` 宽度的容器跟着字号一起缩，自动适配越缩越小 → 设下限；缩了没用就恢复原字号
- 触摸元素本身 0×0，可见的图形在绝对定位的子元素里 → 按子元素并集计算触摸区域
- 字体样式表阻塞内联脚本，网络慢时整张卡卡住 → `media="print"` 先下载，kit 等最多 2.5 s
- 空闲 12 s 就自动替收卡人完成触摸，读长道歉时会被抢走这个时刻 → 改成 30 s

## 建议的下一步（第 0.5 阶段）

1. **质检 → 修复回路**：把质检问题清单（落款被遮、对比度、重叠）和截图交给模型修一轮，只对没通过的卡触发
2. **字体自托管**，加子集化和预加载
3. **20 条以上 brief、两个变体**的盲评，再加一台低端安卓真机测试
