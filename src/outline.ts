import type { App, TFile, HeadingCache } from "obsidian";

import { numberHeadings } from "./numbering";

/**
 * 大纲面板编号。
 *
 * 核心大纲（view type = "outline"）在 1.13 起是扁平虚拟列表：节点平铺在同一个
 * 滚动容器里，缩进靠负 `margin-inline-start` 做视觉位移，DOM 上既没有
 * `data-heading-level` 也没有嵌套的 `.tree-item-children` —— 层级只存在于插件
 * 内部的 JS 对象里，CSS 拿不到。所以只能由插件侧把序号算好写进 `data-hn`。
 *
 * 序号来源是 metadataCache 的 headings（与正文编号同一套算法），DOM 侧用
 * 标题文本做顺序匹配。文本比较要宽容：大纲显示的是清洗过的纯文本，元数据里
 * 可能带 `**`、多余空白。
 */
const OUTLINE_ITEM_SELECTOR = ".tree-item-inner";

function normalize(text: string): string {
	return text
		.replace(/[*_`~[\]()#>]/g, "")
		.replace(/\s+/g, "")
		.toLowerCase();
}

/** 从 `from` 开始找匹配项；先精确匹配，再退化成前缀匹配（大纲可能截断长标题）。 */
function findIndex(keys: readonly string[], key: string, from: number): number {
	if (key.length === 0) return -1;

	for (let i = from; i < keys.length; i += 1) {
		if (keys[i] === key) return i;
	}

	for (let i = from; i < keys.length; i += 1) {
		const candidate = keys[i];
		if (candidate.startsWith(key) || key.startsWith(candidate)) return i;
	}

	return -1;
}

function headingsOf(app: App, file: TFile | null): HeadingCache[] {
	if (!file) return [];
	return app.metadataCache.getFileCache(file)?.headings ?? [];
}

export function refreshOutlines(app: App, separator: string): void {
	for (const leaf of app.workspace.getLeavesOfType("outline")) {
		const view = leaf.view as unknown as { file?: TFile | null };
		const items = Array.from(
			leaf.view.containerEl.querySelectorAll<HTMLElement>(
				OUTLINE_ITEM_SELECTOR,
			),
		);
		if (items.length === 0) continue;

		const headings = headingsOf(app, view.file ?? app.workspace.getActiveFile());
		if (headings.length === 0) {
			items.forEach((el) => el.removeAttribute("data-hn"));
			continue;
		}

		const numbers = numberHeadings(headings, separator);
		const keys = headings.map((heading) => normalize(heading.heading));

		let cursor = 0;
		for (const item of items) {
			const key = normalize(item.textContent ?? "");
			// 虚拟列表只渲染可见区，滚动后顺序可能从中间开始，所以失配时允许从头再找一次
			let index = findIndex(keys, key, cursor);
			if (index < 0) index = findIndex(keys, key, 0);

			if (index < 0) {
				item.removeAttribute("data-hn");
				continue;
			}

			cursor = index + 1;
			if (item.dataset.hn !== numbers[index]) {
				item.dataset.hn = numbers[index];
			}
		}
	}
}

export function clearOutlines(app: App): void {
	for (const leaf of app.workspace.getLeavesOfType("outline")) {
		for (const el of Array.from(
			leaf.view.containerEl.querySelectorAll<HTMLElement>("[data-hn]"),
		)) {
			el.removeAttribute("data-hn");
		}
	}
}
