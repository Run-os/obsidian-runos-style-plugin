import { levelOfTagName, numberHeadings } from "./numbering";

const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
/** 阅读视图、嵌入笔记、Canvas 卡片、悬停预览都用这个容器 */
const RENDERED_SELECTOR = ".markdown-rendered";

function setNumber(el: HTMLElement, value: string): void {
	if (el.dataset.hn !== value) el.dataset.hn = value;
}

/**
 * 给所有已渲染的正文容器编号。
 *
 * 每个 `.markdown-rendered` 各自从 0 起算，且只处理「属于本容器」的标题
 * （`closest` 命中自己），这样嵌入笔记 / Canvas 卡片的序号不会串到外层，
 * 与原来 CSS 里 `.markdown-embed .markdown-rendered { counter-reset }` 等价。
 */
export function refreshRendered(separator: string): void {
	const containers = Array.from(
		document.querySelectorAll<HTMLElement>(RENDERED_SELECTOR),
	);

	for (const container of containers) {
		const headings = Array.from(
			container.querySelectorAll<HTMLHeadingElement>(HEADING_SELECTOR),
		).filter((el) => el.closest(RENDERED_SELECTOR) === container);

		if (headings.length === 0) continue;

		const numbers = numberHeadings(
			headings.map((el) => ({ level: levelOfTagName(el.tagName) })),
			separator,
		);

		headings.forEach((el, index) => setNumber(el, numbers[index]));
	}
}

/** 关闭正文编号时调用：属性移除后 CSS 的 `::before` 自然不输出。 */
export function clearRendered(): void {
	for (const el of Array.from(
		document.querySelectorAll<HTMLElement>(`${RENDERED_SELECTOR} [data-hn]`),
	)) {
		if (el.matches(HEADING_SELECTOR)) el.removeAttribute("data-hn");
	}
}
