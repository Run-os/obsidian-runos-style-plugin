import { RangeSetBuilder, StateEffect } from "@codemirror/state";
import type { EditorState } from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	type EditorView,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";

import { numberHeadings } from "./numbering";

/** 设置变化后强制重算（改分隔符时不需要动文档） */
export const forceRenumber = StateEffect.define<null>();

export interface NumberingOptions {
	enabled: boolean;
	separator: string;
}

interface HeadingLine {
	from: number;
	level: number;
}

/**
 * 标题行扫描（不依赖语法树）。
 *
 * Obsidian 1.15 的编辑器用的是自己的 Markdown 解析器，`syntaxTree` 里没有
 * `ATXHeading1` 这类 @codemirror/lang-markdown 的节点名，靠节点名识别标题会
 * 静默失效（实测：阅读视图有编号、实时预览没有）。所以这里直接扫文本，
 * 只跳过围栏代码块与文首 frontmatter——那两处是唯一会误判的地方。
 */
const ATX_HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const FRONTMATTER_DELIMITER = /^(?:---|\.\.\.)[ \t]*$/;
const SETEXT_H1 = /^ {0,3}=+[ \t]*$/;
const SETEXT_H2 = /^ {0,3}-+[ \t]*$/;
/** 列表项 / 引用行本身不可能是 Setext 标题的正文行 */
const NON_SETEXT_START = /^ {0,3}(?:[-*+][ \t]|\d+[.)][ \t]|>|#{1,6}[ \t])/;

export function collectHeadingLines(state: EditorState): HeadingLine[] {
	const doc = state.doc;
	const lines: HeadingLine[] = [];

	let fence: string | null = null;
	let inFrontmatter = false;

	for (let n = 1; n <= doc.lines; n += 1) {
		const line = doc.line(n);
		const text = line.text;

		if (
			n === 1 &&
			text.startsWith("---") &&
			FRONTMATTER_DELIMITER.test(text)
		) {
			inFrontmatter = true;
			continue;
		}
		if (inFrontmatter) {
			if (FRONTMATTER_DELIMITER.test(text)) inFrontmatter = false;
			continue;
		}

		const fenceMatch = FENCE.exec(text);
		if (fence !== null) {
			// 只有同字符、长度不短于开围栏的闭合行才算结束
			if (
				fenceMatch &&
				fenceMatch[1][0] === fence[0] &&
				fenceMatch[1].length >= fence.length
			) {
				fence = null;
			}
			continue;
		}
		if (fenceMatch) {
			fence = fenceMatch[1];
			continue;
		}

		const atx = ATX_HEADING.exec(text);
		if (atx) {
			lines.push({ from: line.from, level: atx[1].length });
			continue;
		}

		// Setext 标题：正文行的下一行是 === 或 ---
		if (
			n < doc.lines &&
			text.trim().length > 0 &&
			!NON_SETEXT_START.test(text)
		) {
			const underline = doc.line(n + 1).text;
			if (SETEXT_H1.test(underline)) {
				lines.push({ from: line.from, level: 1 });
				continue;
			}
			if (SETEXT_H2.test(underline)) {
				lines.push({ from: line.from, level: 2 });
			}
		}
	}

	return lines;
}

function buildDecorations(
	view: EditorView,
	options: NumberingOptions,
): DecorationSet {
	const lines = collectHeadingLines(view.state);
	if (lines.length === 0) return Decoration.none;

	// 编号关了也要挂 `data-hn-level`：块背景是按这个属性找标题行的。
	// 不能依赖 CodeMirror 的 `.HyperMD-header-N` 类 —— 光标进入标题行后
	// 那行的类名会变（实时预览要露出 `##` 源码），背景色就跟着丢了。
	const numbers = options.enabled
		? numberHeadings(lines, options.separator)
		: null;
	const builder = new RangeSetBuilder<Decoration>();

	lines.forEach((line, index) => {
		const attributes: Record<string, string> = {
			"data-hn-level": String(line.level),
		};
		const number = numbers?.[index];
		if (number) attributes["data-hn"] = number;
		builder.add(line.from, line.from, Decoration.line({ attributes }));
	});

	return builder.finish();
}

/**
 * 实时预览编号：用行装饰把序号写进 `.cm-line` 的 `data-hn`，
 * 由 styles.css 的 `::before` 显示。CodeMirror 自己负责虚拟化与重绘，
 * 比分头去 patch DOM 稳。
 */
export function headingNumberingExtension(getOptions: () => NumberingOptions) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: EditorView) {
				this.decorations = buildDecorations(view, getOptions());
			}

			update(update: ViewUpdate) {
				const forced = update.transactions.some((tr) =>
					tr.effects.some((effect) => effect.is(forceRenumber)),
				);
				if (update.docChanged || update.viewportChanged || forced) {
					this.decorations = buildDecorations(update.view, getOptions());
				}
			}
		},
		{ decorations: (value) => value.decorations },
	);
}
