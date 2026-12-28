import { numberHeadings } from "./numbering";

const HEADING = ".style-settings-heading";
const MARK = "runos-ss-hn";

/**
 * Style Settings 面板里的分组标题编号。
 *
 * 每个总标题（data-level="0"，通常是一个插件或主题）下面单独从 1 起算，
 * 一级到六级对应 YAML 里的 level 1~6，算法与正文编号相同。序号插在折叠
 * 三角后面、标题文字前面，这样 Style Settings 自己的点击折叠不受影响。
 *
 * 标题在面板打开、分组展开、搜索过滤时都会重建，所以由 main.ts 的
 * DOM 观察统一触发重算；序号没变就不写 DOM。
 */
export function refreshStyleSettingsHeadings(
	separator: string,
	roots: readonly ParentNode[],
): void {
	for (const scope of roots) {
		for (const root of Array.from(scope.querySelectorAll<HTMLElement>(HEADING))) {
			if (root.dataset.level !== "0") continue;
			const container = root.nextElementSibling;
			if (!(container instanceof HTMLElement)) continue;

			const headings = Array.from(
				container.querySelectorAll<HTMLElement>(HEADING),
			).filter((el) => levelOf(el) >= 1);
			const numbers = numberHeadings(
				headings.map((el) => ({ level: levelOf(el) })),
				separator,
			);

			headings.forEach((heading, index) => setMark(heading, numbers[index]));
		}
	}
}

export function clearStyleSettingsHeadings(roots: readonly ParentNode[]): void {
	for (const scope of roots) {
		for (const mark of Array.from(scope.querySelectorAll(`.${MARK}`))) {
			mark.remove();
		}
		for (const heading of Array.from(
			scope.querySelectorAll<HTMLElement>(`${HEADING}[data-ss-hn]`),
		)) {
			delete heading.dataset.ssHn;
		}
	}
}

function levelOf(heading: HTMLElement): number {
	const level = Number(heading.dataset.level);
	return Number.isInteger(level) ? level : 0;
}

function setMark(heading: HTMLElement, value: string): void {
	const name = heading.querySelector<HTMLElement>(":scope > .setting-item-info > .setting-item-name");
	if (!name) return;

	let mark = name.querySelector<HTMLElement>(`:scope > .${MARK}`);
	if (!mark) {
		mark = name.ownerDocument.createElement("span");
		mark.className = MARK;
		const indicator = name.querySelector(":scope > .style-settings-collapse-indicator");
		if (indicator) indicator.after(mark);
		else name.prepend(mark);
	}

	const text = `${value} `;
	if (mark.textContent !== text) mark.textContent = text;
	if (heading.dataset.ssHn !== value) heading.dataset.ssHn = value;
}
