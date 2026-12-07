import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder, StateEffect } from "@codemirror/state";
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

/** 只认 ATX / Setext 标题节点，代码块里的 `# 注释` 不会被算进来 */
const HEADING_NODE = /^(?:ATX|Setext)Heading([1-6])$/;

export interface NumberingOptions {
	enabled: boolean;
	separator: string;
}

interface HeadingLine {
	from: number;
	level: number;
}

function collectHeadingLines(view: EditorView): HeadingLine[] {
	const doc = view.state.doc;
	const lines: HeadingLine[] = [];

	syntaxTree(view.state).iterate({
		enter: (node) => {
			const match = HEADING_NODE.exec(node.name);
			if (!match) return;
			lines.push({
				from: doc.lineAt(node.from).from,
				level: Number(match[1]),
			});
			// 标题节点内部不再有标题，省掉遍历子树
			return false;
		},
	});

	return lines;
}

function buildDecorations(
	view: EditorView,
	options: NumberingOptions,
): DecorationSet {
	if (!options.enabled) return Decoration.none;

	const lines = collectHeadingLines(view);
	if (lines.length === 0) return Decoration.none;

	const numbers = numberHeadings(lines, options.separator);
	const builder = new RangeSetBuilder<Decoration>();

	lines.forEach((line, index) => {
		builder.add(
			line.from,
			line.from,
			Decoration.line({ attributes: { "data-hn": numbers[index] } }),
		);
	});

	return builder.finish();
}

/**
 * 实时预览编号：用行装饰把序号写进 `.cm-line` 的 `data-hn`，
 * 由 styles.css 的 `::before` 显示。CodeMirror 自己负责虚拟化与重绘，
 * 比分头去 patch DOM 稳。
 */
export function headingNumberingExtension(
	getOptions: () => NumberingOptions,
) {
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
