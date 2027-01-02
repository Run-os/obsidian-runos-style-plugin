# Runos Style

给 Obsidian 的标题加多级序号：**正文（阅读视图 / 实时预览）** 和 **大纲面板** 同时显示。

编号只存在于显示层，不改动任何 `.md` 文件，关掉插件序号立刻消失。

```text
1        第一章
1.1      小节
1.1.1    更小的节
```

## 为什么从 CSS 片段改成插件

原来的 `heading-numbering.css` 用 CSS 计数器实现，有两件事做不到：

1. **大纲编号**。Obsidian 1.13 起的大纲是扁平虚拟列表：所有节点平铺在同一个滚动容器里，靠负 `margin-inline-start` 做视觉缩进，DOM 上既没有 `data-heading-level`，也没有嵌套的 `.tree-item-children`。层级只存在于插件内部的 JS 对象里，CSS 拿不到「父变子归零」的结构依据。
2. **计数器作用域**。新版 Chromium 把 `counter-reset` 的作用域收窄成元素子树，平级兄弟标题不再继承重置，只能改用 `counter-set` 绕过去。

现在序号由插件算好写进元素的 `data-hn`，`styles.css` 只负责 `content: attr(data-hn)` 显示。

## 编号规则

按大纲父子关系相对编号：父级是前面最近的、级别更浅的标题。缺失的上级不补 0。

| 情况 | 结果 |
| --- | --- |
| 正常嵌套 | `1` / `1.1` / `1.1.1` |
| 跳级（h2 后直接 h4） | `1.1`，挂到最近的已有上级 |
| 文档不以 h1 开头 | 首个标题从 `1` 起算。`###`、`##`、`###`、`##`、`###` → `1` / `2` / `2.1` / `3` / `3.1` |
| 回到更浅或同级 | 在对应父级下继续累加，新的子级从 1 起算 |

同一篇笔记里的嵌入笔记、Canvas 卡片各自从 1 起算，不串号。

## 安装

### 通过 BRAT 安装（推荐）

[BRAT](https://github.com/TfTHacker/obsidian42-brat) 可以安装未上架社区市场的插件，并自动检查更新。

1. 在「设置 → 第三方插件 → 浏览」里搜索 **BRAT**（Obsidian42 - BRAT），安装并启用；
2. 命令面板执行 **BRAT: Add a beta plugin for testing**（或在 BRAT 设置页点「Add beta plugin」）；
3. 仓库地址填 `Run-os/obsidian-runos-style-plugin`，版本选 **Latest version**，确认；
4. 在「设置 → 第三方插件」里启用 **Runos Style**。

之后 BRAT 会按 GitHub Release 的版本号检查更新；也可以手动执行 **BRAT: Check for updates to all beta plugins and UPDATE**。想锁定某个版本，在第 3 步选具体版本号即可（frozen）。

### 手动安装

把 Release 里的三个文件放到插件目录：

```text
<库>/.obsidian/plugins/runos-style/
  main.js
  manifest.json
  styles.css
```

然后在「设置 → 第三方插件」里启用 **Runos Style**，并启用核心插件 **大纲（Outline）** 才能看到大纲编号。

调整选项还需要安装 [Style Settings](https://github.com/community-archive/obsidian-style-settings) 插件。

## 设置

从 1.10.0 起，所有选项都在 **Style Settings → Runos Style** 里，写法参考 [QuartzFlow](https://github.com/huangcancan-xbc/QuartzFlow) 主题：`styles.css` 头部的 `/* @settings */` 注释里是 YAML 定义，Style Settings 读出来渲染成设置页。开关是挂在 `body` 上的类，数值和颜色是 CSS 变量。插件自己不再有设置页（1.10.1 起从设置窗左栏移除）。

没装 Style Settings 时按默认值显示：正文与大纲编号开启、分隔符为句点、块背景和加粗样式关闭。

Style Settings 里的分组标题带底色，作用于全部分组。总标题不铺底色；一级标题用一级标题块的底色，二级用二级，更深的级别依次对应，超过六级的沿用六级底色。改「标题块背景 → 各级底色」时这里会跟着变。

缩进和标题序号同样作用于 Style Settings 里的全部分组。Style Settings 默认把总标题下的内容缩进 34px，这里取消，一级标题与总标题齐平；从二级开始，每一级内容再缩进 1.25em。序号由插件写进标题，每个总标题（一个插件或主题）下面单独从 1 起算，规则、分隔符和「开启正文编号」开关都与正文编号相同。「序号弱化」打开时这里的序号同样变淡。

QuartzFlow 和 Blue Topaz 的做法不同，但都只是 CSS：Style Settings 给每个分组标题加上 `data-id` 和 `data-level`，主题据此上色。QuartzFlow 给一级标题加主题强调色的淡底（`--quartzflow-gold` 10%）和左侧色条；Blue Topaz 不改背景，而是把一至四级标题的文字分别设成 `--h2-color` 到 `--h5-color`。

**标题编号**

| 项 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| 开启正文编号 | 开关 | 开 | 阅读视图与实时预览的 h1~h6 序号。可在命令面板切换 |
| 开启大纲编号 | 开关 | 开 | 大纲面板条目的序号 |
| 序号分隔符 | 文本 | `.` | 留空回落到 `.` |
| 序号弱化 | 开关 | 关 | 序号用 `--text-faint` 显示 |
| 隐藏 H1~H6 标签 | 开关 | 开 | 清掉 Blue Topaz 等主题在标题行里画的「H3」小标记 |

正文编号开启时，阅读视图和实时预览里标题前的折叠三角固定排在序号前面，避免和序号叠在一起。这项始终生效，没有单独开关。

**标题块背景**

| 项 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| 开启块背景 | 开关 | 关 | 给标题**整行**铺底色（阅读视图与实时预览一致）。可在命令面板切换 |
| 块间距 | 滑块 | 12px | 0~40，相邻两个标题块之间的垂直间隙 |
| 块圆角 | 滑块 | 3px | 0~16，调到 0 变为直角 |
| 标题 1~6 底色 | 浅色 / 深色取色器 | 见下 | 带不透明度，输出 8 位 hex |

默认六级底色（浅色深色相同、不透明）：`#301928` / `#342621` / `#242c25` / `#1b1f2f` / `#1f1a2e` / `#23222a`。

取色与 QuartzFlow 一致，用 `variable-themed-color` + `format: hex`：每项一对浅色 / 深色取色器，Style Settings 分别写进 `body.theme-light` 与 `body.theme-dark`，切换主题不需要 JS 参与。Style Settings 只输出用户改过的值，所以默认值同时写在 `styles.css` 的 `body { … }` 里兜底，改默认色时 YAML 和这里要一起改。

块间距用的是**透明上下边框**（`border-block` + `background-clip: padding-box`），不是 `margin`：实时预览的 `.cm-line` 上 `margin` 不进 CodeMirror 的行高测量，会把光标和滚动位置算错。同时把标题自身的 `margin-block` 清零，否则阅读视图会叠加主题的 13px、而 h6 是 0，各级不等。

块圆角的写法参考 QuartzFlow 的「界面圆角」：Style Settings 输出 `--runos-hn-block-radius`，`styles.css` 里再定义 `--runos-hn-block-radius-base: var(--runos-hn-block-radius, 3px)`，规则只引用后者，没改过时也有默认值。因为透明边框只在上下，`border-radius` 用斜杠语法分开写：水平半径就是设定值，垂直半径加上 `gap/2`，这样露出来的底色四角是正圆，不会随块间距变成横向的椭圆。

主题自带的「hN 背景」（Style Settings → 2.2.3 文内标题）在实时预览里只作用在行内 `span` 上，底色只包住文字；这里的块背景铺满整行，并带行内留白与圆角。

**加粗样式**

把 Markdown 的 `**加粗**` 换成高饱和主色 + 超粗字重 + 外发光，样式参考 Typora 的 phycat 主题：

| 项 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| 开启加粗文本样式 | 开关 | 关 | 总开关。可在命令面板切换 |
| 加粗文字颜色 | 浅色 / 深色取色器 | `#ff5555` | |
| 文字光晕 | 开关 | 开 | 文字外圈的柔光 |
| 光晕半径 | 滑块 | 8px | 0~24，越大越外扩 |

- 字重固定 900，不开放调整；
- 光晕色（主色 60%）和选中背景（主色 30%）用 `color-mix()` 从主色推出，不单独设取色器，避免两处颜色对不上；
- 阅读视图命中 `.markdown-rendered strong/b`，实时预览命中 CodeMirror 的 `.cm-strong`（`**` 标记本身是 `.cm-formatting-strong`，不在选择器里，不会被染色）；
- 参考稿里 hover 时的 `padding: 0 2px` 没有照搬：实时预览里它会让文字在鼠标移过时轻微位移，观感比原版更差。

**从旧版本升级**

1.10.0 之前的选项存在插件自己的 `data.json` 里。首次在装了 Style Settings 的库里加载时，插件会把和默认值不同的旧选项一次性搬进 Style Settings，之后 `data.json` 只留一个迁移标记。Style Settings 里已经有 Runos Style 的值时不会覆盖。

**JS 怎么拿到设置**

块背景和加粗样式是纯 CSS，不经过 JS。编号要由 JS 计算，所以插件从 `body` 读取：

- 开关：`runos-hn-body` / `runos-hn-outline` 两个类，默认开启。Style Settings 会按 `default: true` 挂上这些类；没装它时由插件自己补上。Style Settings 在广播 `css-change` **之后**才增删类，所以插件用 `MutationObserver` 盯着 `body` 的 `class` 属性；
- 分隔符：`getComputedStyle(body)` 读 `--runos-hn-separator`（`quotes: true`，读出后去掉引号），在 `css-change` 事件里刷新；
- 按 Style Settings 的约定，插件加载后调用 `app.workspace.trigger("parse-style-settings")`，让它重新扫描插件的 CSS。

## 开发

```bash
npm install
npm run dev        # watch，产出 main.js 到仓库根目录
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + 生产构建（压缩、无 sourcemap）
```

`main.js` 是构建产物，不入库（见 `.gitignore`）。

## 目录

```text
src/main.ts            插件入口：事件、生命周期、刷新调度
src/numbering.ts       编号算法（纯函数，无 Obsidian 依赖）
src/rendered.ts        阅读视图 / 嵌入 / Canvas 的编号
src/editor.ts          实时预览：CodeMirror 行装饰写 data-hn
src/outline.ts         大纲面板编号（文本匹配 metadataCache 的 headings）
src/style-settings.ts  从 body 读编号配置；旧 data.json 迁移到 Style Settings
src/style-settings-view.ts  Style Settings 面板里分组标题的编号
styles.css             显示层样式 + Style Settings 的 @settings 定义
```

## 发布

`manifest.json` 的 `version` 同时写进 `versions.json`（`{版本: minAppVersion}`）。推送到 `main`：

1. CNB 仓库经 `.cnb.yml` 流水线镜像到 GitHub。GitHub 上的提交信息和作者与 CNB 一致；一次推送里有多个提交时，按顺序逐个重放；
2. GitHub Actions 跑 `npm ci && npm run build`，按 `manifest.version` 建同名 Release，附 `main.js`、`manifest.json`、`styles.css`，更新说明取上一个 tag 以来的提交信息。

BRAT 和 Obsidian 都只认版本号，所以：

- **同一版本只发一次**。该版本的 Release 已存在时工作流直接跳过，不覆盖；改了代码要让用户收到，就要改版本号（`manifest.json`、`package.json`、`versions.json` 三处）；
- **预发布**：版本号写成 `1.10.1-beta.1` 这类带后缀的形式，会发成 GitHub pre-release，不抢占 Latest。只有在 BRAT 里开启预发布的用户会装到。正式版要比 beta 至少高一个补丁号（如 `1.10.2`），否则 Obsidian 自带的更新检查认不出来；
- tag、Release 名、`manifest.json` 里的 `version` 保持一致，不带 `v`。

## License

MIT
