import { levelOfTagName, numberHeadings } from "./numbering";

const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
/** 阅读视图、嵌入笔记、Canvas 卡片、悬停预览都用这个容器 */
const RENDERED_SELECTOR = ".markdown-rendered";

const NUMBER_CLASS = "runos-hn";

function setNumber(el: HTMLElement, value: string): void {
	if (el.dataset.hn !== value) el.dataset.hn = value;
	placeRenderedNumber(el, value);
}

/** 序号放到折叠三角后面，三角就不会盖住序号。三角不在时序号仍排在标题文字前。 */
function placeRenderedNumber(el: HTMLElement, value: string): void {
	const indicator = el.querySelector(":scope > .heading-collapse-indicator");
	let mark = el.querySelector<HTMLElement>(`:scope > .${NUMBER_CLASS}`);
	if (!mark) {
		mark = el.ownerDocument.createElement("span");
		mark.className = NUMBER_CLASS;
	}
	const anchor = indicator ?? null;
	if (anchor) {
		if (mark.previousElementSibling !== anchor) anchor.after(mark);
	} else if (el.firstElementChild !== mark) {
		el.prepend(mark);
	}
	const text = `${value} `;
	if (mark.textContent !== text) mark.textContent = text;
}

/** 实时预览的折叠控件在标题文字前面。序号改画在文字上，就会排到三角后面。 */
export function syncLivePreviewHeadingNumbers(root: ParentNode = document): void {
	for (const line of Array.from(
		root.querySelectorAll<HTMLElement>(
			".markdown-source-view.mod-cm6.is-live-preview .cm-line[data-hn]",
		),
	)) {
		const header = line.querySelector<HTMLElement>(".cm-header");
		const number = line.dataset.hn ?? "";
		if (header && header.dataset.hn !== number) header.dataset.hn = number;
	}
	for (const header of Array.from(
		root.querySelectorAll<HTMLElement>(
			".markdown-source-view.mod-cm6.is-live-preview .cm-header[data-hn]",
		),
	)) {
		const line = header.closest<HTMLElement>(".cm-line");
		if (!line?.dataset.hn) header.removeAttribute("data-hn");
	}
}

export function clearLivePreviewHeadingNumbers(root: ParentNode = document): void {
	for (const header of Array.from(
		root.querySelectorAll<HTMLElement>(
			".markdown-source-view.mod-cm6 .cm-header[data-hn]",
		),
	)) {
		header.removeAttribute("data-hn");
	}
}

/**
 * 给所有已渲染的正文容器编号。
 *
 * 每个 `.markdown-rendered` 各自从 1 起算，且只处理「属于本容器」的标题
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
		if (!el.matches(HEADING_SELECTOR)) continue;
		el.removeAttribute("data-hn");
		el.querySelector(`:scope > .${NUMBER_CLASS}`)?.remove();
	}
}
