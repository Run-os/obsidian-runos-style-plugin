/**
 * 编号算法（纯函数，无 Obsidian 依赖）。
 *
 * 按大纲父子关系相对编号：父级是前面最近的、级别更浅的标题。
 * 没有父级的标题在顶层从 1 递增；有父级的标题在该父级下从 1 递增。
 * 缺失的上级不补 0，跳级只挂到最近的已有上级。
 *
 * 例：### / ## / ### / ## / ### → 1 / 2 / 2.1 / 3 / 3.1
 */

export interface HeadingLike {
	/** 1 ~ 6，超出范围会被夹到边界 */
	level: number;
	text?: string;
}

function clampLevel(level: number): number {
	return Math.min(6, Math.max(1, Math.trunc(level) || 1));
}

/** 把每个标题的序号算出来（与传入数组一一对应）。 */
export function numberHeadings(
	headings: readonly HeadingLike[],
	separator = ".",
): string[] {
	const levels = headings.map((heading) => clampLevel(heading.level));
	const parents = new Array<number>(levels.length).fill(-1);
	const ancestors: number[] = [];

	for (let index = 0; index < levels.length; index += 1) {
		const level = levels[index];
		while (
			ancestors.length > 0 &&
			levels[ancestors[ancestors.length - 1]] >= level
		) {
			ancestors.pop();
		}
		parents[index] = ancestors.length > 0 ? ancestors[ancestors.length - 1] : -1;
		ancestors.push(index);
	}

	const childCounts = new Array<number>(levels.length).fill(0);
	let rootCount = 0;
	const numbers: string[] = [];

	for (let index = 0; index < levels.length; index += 1) {
		const parent = parents[index];
		if (parent < 0) {
			rootCount += 1;
			numbers.push(String(rootCount));
			continue;
		}
		childCounts[parent] += 1;
		numbers.push(`${numbers[parent]}${separator}${childCounts[parent]}`);
	}

	return numbers;
}

/** DOM 标题 / CM 标题行共用的级别解析。 */
export function levelOfTagName(tagName: string): number {
	const level = Number(tagName.slice(-1));
	return Number.isFinite(level) && level >= 1 && level <= 6 ? level : 0;
}
