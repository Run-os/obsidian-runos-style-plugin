/**
 * 编号算法（纯函数，无 Obsidian 依赖）。
 *
 * 规则与原来的 CSS 片段一致：严格按 h1~h6 的级别累加，出现 hN 时把比它更深的
 * 计数器清零。跳级会补 0（h2 后直接 h4 → 1.2.0.1）；文档不以 h1 开头时首段带
 * 前导 0（首个标题是 h3 → 0.0.1）。
 */

export interface HeadingLike {
	/** 1 ~ 6，超出范围会被夹到边界 */
	level: number;
	text?: string;
}

/** 把每个标题的序号算出来（与传入数组一一对应）。 */
export function numberHeadings(
	headings: readonly HeadingLike[],
	separator = ".",
): string[] {
	const counters = [0, 0, 0, 0, 0, 0];
	const out: string[] = [];

	for (const heading of headings) {
		const level = Math.min(6, Math.max(1, Math.trunc(heading.level) || 1));
		counters[level - 1] += 1;
		// 比当前级别更深的计数归零：这是「父级出现时子级重新计数」的唯一来源
		for (let deeper = level; deeper < 6; deeper += 1) counters[deeper] = 0;
		out.push(counters.slice(0, level).join(separator));
	}

	return out;
}

/** DOM 标题 / CM 标题行共用的级别解析。 */
export function levelOfTagName(tagName: string): number {
	const level = Number(tagName.slice(-1));
	return Number.isFinite(level) && level >= 1 && level <= 6 ? level : 0;
}
