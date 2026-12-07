import { App, PluginSettingTab, type SettingDefinitionItem } from "obsidian";

import { LevelColorPage } from "./beauty-page";
import {
	DEFAULT_BLOCK_STYLES,
	HEADING_LEVELS,
	type HeadingBlockStyle,
	defaultBlockStyle,
} from "./block-style";
import type RunosStylePlugin from "./main";

const GAP_MIN = 0;
const GAP_MAX = 40;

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
	/** 块与块之间的垂直间隔（px）。做成透明上下边框，不参与排版计算 */
	blockGap: number;
	/** 各级标题的底色，键是 "1"~"6" */
	blockStyles: Record<string, HeadingBlockStyle>;
	/**
	 * 一次性迁移标记：1.9.3 起把配色统一回默认值。
	 * 缺失即为老数据，启动时重置一次并置 true，之后不再覆盖用户的自定义色。
	 */
	colorReset?: boolean;
}

export const DEFAULT_SETTINGS: RunosStyleSettings = {
	enableBody: true,
	enableOutline: true,
	separator: ".",
	weakColor: false,
	hideHeadingLabels: true,
	enableBlockBackground: false,
	blockGap: 12,
	blockStyles: DEFAULT_BLOCK_STYLES,
};

/** 空分隔符会让序号粘连成 "112"，统一回落到默认值 */
export function normalizeSeparator(value: string): string {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : DEFAULT_SETTINGS.separator;
}

/**
 * 设置界面：一级放两个入口（标题编号 / 美化）。
 *
 * 「标题编号」用 1.13 起的声明式定义 —— 都是开关/文本框，宿主渲染足够。
 * 「美化」是自定义 `SettingPage`：需要 Style Settings 那种「色块 + hex +
 * 不透明度」一体控件和可折叠分组，声明式那套给不了。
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
						heading: "块设置",
						items: [
							{
								name: "块间距",
								desc: "相邻两个标题块之间的垂直间隙，单位 px（0~40）。",
								render: (setting) => {
									setting.addText((text) => {
										text.inputEl.type = "number";
										text.inputEl.min = String(GAP_MIN);
										text.inputEl.max = String(GAP_MAX);
										text.inputEl.step = "1";
										text.inputEl.addClass("runos-gap-input");
										text.setValue(String(this.clampGap()));

										text.onChange((value) => {
											const trimmed = value.trim();
											if (trimmed === "") return;
											const parsed = Number(trimmed);
											if (!Number.isFinite(parsed)) return;
											this.plugin.settings.blockGap = Math.min(
												GAP_MAX,
												Math.max(GAP_MIN, Math.round(parsed)),
											);
											this.plugin.applyBeauty();
											this.plugin.persistSoon();
										});

										// 失焦时把非法/越界输入回填成当前生效值
										text.inputEl.addEventListener("blur", () => {
											text.setValue(String(this.clampGap()));
										});
									});
								},
							},
							{
								name: "块背景",
								desc: "给标题整行铺一层底色。与主题自带的「hN 背景」不同：主题只给文字那一截上色，这里是整行（含行内留白与圆角）。",
								control: {
									type: "toggle",
									key: "enableBlockBackground",
									defaultValue: false,
								},
							},
							...HEADING_LEVELS.map((level) => {
								const defaults = defaultBlockStyle(level);
								return {
									type: "page" as const,
									name: `标题 ${level}`,
									desc: `默认（浅色）: ${defaults.light}　默认（深色）: ${defaults.dark}`,
									visible: () =>
										this.plugin.settings.enableBlockBackground,
									page: () => new LevelColorPage(this.plugin, level),
								};
							}),
						],
					},
				],
			},
		];
	}

	/** 块间距：夹到 0~40，坏数据也不会让标题散架 */
	private clampGap(): number {
		const raw = Number(this.plugin.settings.blockGap);
		if (!Number.isFinite(raw)) return 12;
		return Math.min(GAP_MAX, Math.max(GAP_MIN, Math.round(raw)));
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

		let target: Record<string, unknown> = this.plugin
			.settings as unknown as Record<string, unknown>;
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
