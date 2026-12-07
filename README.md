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

按 **h1 ~ h6 的级别**编号，不按实际嵌套关系：

| 情况 | 结果 |
| --- | --- |
| 正常嵌套 | `1` / `1.1` / `1.1.1` |
| 跳级（h2 后直接 h4） | `1.2.0.1` |
| 文档不以 h1 开头 | 首段带前导 0，如 `0.0.1` |
| 父级再次出现 | 其所有子级归零 |

同一篇笔记里的嵌入笔记、Canvas 卡片各自从 0 起算，不串号。

## 安装

手动安装（Release 里的三个文件放到插件目录）：

```text
<库>/.obsidian/plugins/runos-style/
  main.js
  manifest.json
  styles.css
```

然后在「设置 → 第三方插件」里启用 **Runos Style**，并启用核心插件 **大纲（Outline）** 才能看到大纲编号。

## 设置

设置界面分两个一级入口，各自进去是二级页面。

**标题编号**

| 项 | 默认 | 说明 |
| --- | --- | --- |
| 正文编号 | 开 | 阅读视图与实时预览的 h1~h6 序号 |
| 大纲编号 | 开 | 大纲面板条目的序号 |
| 序号分隔符 | `.` | 留空回落到 `.` |
| 序号弱化 | 关 | 序号用 `--text-faint` 显示 |
| 隐藏 H1~H6 标签 | 开 | 清掉 Blue Topaz 等主题在标题行里画的「H3」小标记 |

**美化**

分组「块设置」下是一张卡片（Obsidian 原生 group），行样式与分隔线都由宿主渲染：

| 行 | 形式 | 说明 |
| --- | --- | --- |
| 块间距 | 数字输入框 | 0~40，相邻两个标题块之间的垂直间隙 |
| 块背景 | 开关 | 给标题**整行**铺底色（阅读视图与实时预览一致）。关闭时下面六行隐藏 |
| 标题 1~6 | 导航条目 | 点进去是独立页面，浅色 / 深色各一行：原生取色器 + 不透明度 + 复位 |

「标题 N」是 `type: "page"` 条目，子页面是自定义的 `SettingPage`（`LevelColorPage`）。**自定义 `SettingPage` 没有公开的导航 API**，所以「卡片里的可点击行」只能由声明式定义产生。

默认六级底色（不透明）：`#301928` / `#342621` / `#242c25` / `#1b1f2f` / `#1f1a2e` / `#23222a`。改默认值后要把 `src/main.ts` 里的 `COLOR_VERSION` 加一，老配置才会自动跟上，否则用户手里仍是旧的。

取色用的是 Obsidian **原生**的 `Setting.addColorPicker`（即 `<input type="color">`，弹系统色板 / 吸管）。但那个系统面板显示的是 RGB/HSL，是操作系统的 UI、插件改不了——所以行里另放一个 **HEX 输入框**，默认以十六进制展示当前值，也能直接键入：

```
浅色主题      #2d4f76   [■]   [ 25 %]   [↺]
```

- HEX 只收 **6 位**（`#abc` 会展开成 `#aabbcc`）；透明度不在 hex 里重复，交给右边的百分比；
- 原生取色器的值只有 `#rrggbb`、不带 alpha；存储时拼成 8 位 `#rrggbbaa`，写进 `body` 上的 CSS 变量。深色/浅色两行分别作用于 `body.theme-dark` 与 `body.theme-light`；
- HEX、百分比、色块三者联动。

块间距用的是**透明上下边框**（`border-block` + `background-clip: padding-box`），不是 `margin`：实时预览的 `.cm-line` 上 `margin` 不进 CodeMirror 的行高测量，会把光标和滚动位置算错。同时把标题自身的 `margin-block` 清零，否则阅读视图会叠加主题的 13px、而 h6 是 0，各级不等。

主题自带的「hN 背景」（Style Settings → 2.2.3 文内标题）在实时预览里只作用在行内 `span` 上，底色只包住文字；这里的块背景铺满整行，并带行内留白与圆角。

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
src/main.ts       插件入口：事件、生命周期、刷新调度
src/numbering.ts  编号算法（纯函数，无 Obsidian 依赖）
src/rendered.ts   阅读视图 / 嵌入 / Canvas 的编号
src/editor.ts     实时预览：CodeMirror 行装饰写 data-hn
src/outline.ts    大纲面板编号（文本匹配 metadataCache 的 headings）
src/settings.ts   设置项
styles.css        显示层样式
```

## 发布

`manifest.json` 的 `version` 同时写进 `versions.json`（`{版本: minAppVersion}`）。推送到 `main`：

1. CNB 仓库经 `.cnb.yml` 流水线镜像到 GitHub；
2. GitHub Actions 跑 `npm ci && npm run build`，按 `manifest.version` 建同名 Release，附 `main.js`、`manifest.json`、`styles.css`。

## License

MIT
