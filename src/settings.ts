import { App, PluginSettingTab, type SettingDefinitionItem } from "obsidian";

import type RunosStylePlugin from "./main";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export const HEADING_LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4, 5, 6];

/** 单级标题的整行底色 */
export interface HeadingBlockStyle {
	/** hex 颜色，允许 #rgb / #rrggbb / #rrggbbaa */
	color: string;
	/** 0~100；颜色自带 alpha 时以颜色为准 */
	opacity: number;
}

export interface RunosStyleSettings {
	/** 正文（阅读视图 + 实时预览）编号 */
	enableBody: boolean;
	/** 大纲面板编号 */
	enableOutline: boolean;
	/** 序号分隔符 */
	separator: string;
	/** 序号用弱化颜色显示 */
	weakColor: boolean;
	/** 隐藏编辑视图标题行里的 H1~H6 标签（Blue Topaz 的 clutter-free-headings 等） */
	hideHeadingLabels: boolean;
	/** 标题整行背景块总开关 */
	enableBlockBackground: boolean;
	/** 各级标题的底色，键是 "1"~"6" */
	blockStyles: Record<string, HeadingBlockStyle>;
}

/** 默认底色：同一色相，级别越深越淡，接近主题那种「比正文重一点」的分量 */
const DEFAULT_BLOCK_STYLES: Record<string, HeadingBlockStyle> = {
	"1": { color: "#2d4f76", opacity: 22 },
	"2": { color: "#2d4f76", opacity: 18 },
	"3": { color: "#2d4f76", opacity: 15 },
	"4": { color: "#2d4f76", opacity: 12 },
	"5": { color: "#2d4f76", opacity: 10 },
	"6": { color: "#2d4f76", opacity: 8 },
};

export const DEFAULT_SETTINGS: RunosStyleSettings = {
	enableBody: true,
	enableOutline: true,
	separator: ".",
	weakColor: false,
	hideHeadingLabels: true,
	enableBlockBackground: false,
	blockStyles: DEFAULT_BLOCK_STYLES,
};

export function defaultBlockStyle(level: HeadingLevel): HeadingBlockStyle {
	return { ...DEFAULT_BLOCK_STYLES[String(level)] };
}

/**
 * 补齐/迁移 `blockStyles`：缺级用默认值兜，1.1.0 的单一
 * `blockBackgroundColor` / `blockBackgroundOpacity` 迁移到全部级别。
 */
export function ensureBlockStyles(
	raw: Partial<RunosStyleSettings> & Record<string, unknown>,
): Record<string, HeadingBlockStyle> {
	const legacyColor =
		typeof raw.blockBackgroundColor === "string"
			? raw.blockBackgroundColor
			: null;
	const legacyOpacity =
		typeof raw.blockBackgroundOpacity === "number"
			? raw.blockBackgroundOpacity
			: null;
	const stored = (raw.blockStyles ?? {}) as Record<
		string,
		Partial<HeadingBlockStyle>
	>;

	const out: Record<string, HeadingBlockStyle> = {};
	for (const level of HEADING_LEVELS) {
		const key = String(level);
		const fallback = defaultBlockStyle(level);
		const current = stored[key] ?? {};
		out[key] = {
			color:
				typeof current.color === "string" && current.color.trim()
					? current.color
					: (legacyColor ?? fallback.color),
			opacity:
				typeof current.opacity === "number"
					? current.opacity
					: (legacyOpacity ?? fallback.opacity),
		};
	}
	return out;
}

/** 空分隔符会让序号粘连成 "112"，统一回落到默认值 */
export function normalizeSeparator(value: string): string {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : DEFAULT_SETTINGS.separator;
}

/**
 * 把「颜色 + 不透明度」拼成可用的 CSS 颜色。
 *
 * 宿主声明式设置里的 `color` 控件只给 `#rrggbb`（没有透明度滑块），所以透明度
 * 单独用一个 slider（参考 Style Settings 的 `variable-themed-color` 那种「取色 +
 * 不透明度」形态）。颜色本身带 alpha（#rrggbbaa）时以颜色为准。
 */
export function resolveBlockBackground(style: HeadingBlockStyle): string {
	const match = /^#?([0-9a-f]{3,8})$/i.exec(style.color.trim());
	if (!match) return "transparent";

	const raw = match[1];
	const full =
		raw.length === 3
			? raw
					.split("")
					.map((ch) => ch + ch)
					.join("")
			: raw.slice(0, 8);

	const r = Number.parseInt(full.slice(0, 2), 16);
	const g = Number.parseInt(full.slice(2, 4), 16);
	const b = Number.parseInt(full.slice(4, 6), 16);

	const alphaFromHex =
		full.length === 8 ? Number.parseInt(full.slice(6, 8), 16) / 255 : null;
	const alpha =
		alphaFromHex ?? Math.min(100, Math.max(0, style.opacity)) / 100;

	return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
}

/**
 * 设置界面：一级放两个入口（标题编号 / 美化），具体开关都在二级页面里。
 *
 * 用 1.13 起的声明式定义（`getSettingDefinitions`）而不是手写 `display()`：
 * 宿主负责渲染、搜索、以及每行的取值/存值，我们只声明控件和 key。
 * key 支持点号路径（`blockStyles.3.color`），由本类的 get/setControlValue 解析。
 */
export class RunosStyleSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: RunosStylePlugin,
	) {
		super(app, plugin);
		// 设置窗左栏的页签图标（lucide 裸 id，宿主自己补前缀）。
		// 宿主对第三方插件整栏隐藏图标元素，styles.css 只放开我们这一行。
		this.icon = "list-ordered";
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const blockVisible = () => this.plugin.settings.enableBlockBackground;

		const levelGroups = HEADING_LEVELS.map(
			(level): SettingDefinitionItem => ({
				type: "group" as const,
				heading: `标题 ${level}`,
				items: [
					{
						name: "背景颜色",
						desc: "这一级标题的整行底色。",
						visible: blockVisible,
						control: {
							type: "color",
							key: `blockStyles.${level}.color`,
							defaultValue: defaultBlockStyle(level).color,
						},
					},
					{
						name: "不透明度",
						desc: "0 完全透明，100 完全不透明。",
						visible: blockVisible,
						control: {
							type: "slider",
							key: `blockStyles.${level}.opacity`,
							min: 0,
							max: 100,
							step: 1,
							defaultValue: defaultBlockStyle(level).opacity,
						},
					},
				],
			}),
		);

		return [
			{
				type: "page",
				name: "标题编号",
				desc: "正文与大纲面板的序号显示",
				items: [
					{
						type: "group",
						heading: "显示范围",
						items: [
							{
								name: "正文编号",
								desc: "阅读视图与实时预览中，给 h1~h6 标题加序号。",
								control: {
									type: "toggle",
									key: "enableBody",
									defaultValue: true,
								},
							},
							{
								name: "大纲编号",
								desc: "核心插件「大纲」面板里的标题同步显示序号。",
								control: {
									type: "toggle",
									key: "enableOutline",
									defaultValue: true,
								},
							},
						],
					},
					{
						type: "group",
						heading: "外观",
						items: [
							{
								name: "序号分隔符",
								desc: "默认英文句点，例如换成「-」得到 1-2-3。",
								control: {
									type: "text",
									key: "separator",
									defaultValue: ".",
									placeholder: ".",
									validate: (value) =>
										value.trim().length > 0
											? undefined
											: "分隔符不能为空",
								},
							},
							{
								name: "序号弱化",
								desc: "序号用更淡的颜色显示，标题文字保持原样。",
								control: {
									type: "toggle",
									key: "weakColor",
									defaultValue: false,
								},
							},
							{
								name: "隐藏 H1~H6 标签",
								desc: "清掉实时预览标题行里的「H1」类小标记（Blue Topaz 等主题会画），避免与序号叠在一起。",
								control: {
									type: "toggle",
									key: "hideHeadingLabels",
									defaultValue: true,
								},
							},
						],
					},
					{
						type: "group",
						heading: "编号规则",
						items: [
							{
								name: "按 h1~h6 级别嵌套",
								desc: "父级出现时其所有子级归零；跳级补 0（1.2.0.1）；文档不以 h1 开头时首段带前导 0（0.0.1）。",
							},
						],
					},
				],
			},
			{
				type: "page",
				name: "美化",
				desc: "标题整行背景块，h1~h6 分别配色",
				items: [
					{
						type: "group",
						heading: "标题块背景",
						items: [
							{
								name: "块背景",
								desc: "给标题整行铺一层底色。与主题自带的「hN 背景」不同：主题只给文字那一截上色，这里是整行（含行内留白与圆角）。",
								control: {
									type: "toggle",
									key: "enableBlockBackground",
									defaultValue: false,
								},
							},
						],
					},
					...levelGroups,
				],
			},
		];
	}

	getControlValue(key: string): unknown {
		return key
			.split(".")
			.reduce<unknown>(
				(current, part) =>
					current === null || current === undefined
						? undefined
						: (current as Record<string, unknown>)[part],
				this.plugin.settings,
			);
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const parts = key.split(".");
		const last = parts.pop();
		if (!last) return;

		let target: Record<string, unknown> = this.plugin.settings as unknown as Record<
			string,
			unknown
		>;
		for (const part of parts) {
			const next = target[part];
			if (typeof next !== "object" || next === null) return;
			target = next as Record<string, unknown>;
		}
		target[last] = value;

		await this.plugin.saveSettings();
		// 让 `visible: () => …` 依赖当前设置的控件跟着开关切换
		this.update();
	}
}
