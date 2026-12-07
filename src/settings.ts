import { App, PluginSettingTab, Setting } from "obsidian";

import type RunosStylePlugin from "./main";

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
}

export const DEFAULT_SETTINGS: RunosStyleSettings = {
	enableBody: true,
	enableOutline: true,
	separator: ".",
	weakColor: false,
	hideHeadingLabels: true,
};

/** 空分隔符会让序号粘连成 "112"，统一回落到默认值 */
export function normalizeSeparator(value: string): string {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : DEFAULT_SETTINGS.separator;
}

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

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("正文编号")
			.setDesc("阅读视图与实时预览中，给 h1~h6 标题加序号。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableBody)
					.onChange(async (value) => {
						this.plugin.settings.enableBody = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("大纲编号")
			.setDesc("右侧大纲面板（核心插件 Outline）中的标题同步显示序号。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableOutline)
					.onChange(async (value) => {
						this.plugin.settings.enableOutline = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("序号分隔符")
			.setDesc("默认英文句点。留空则回落到「.」。")
			.addText((text) =>
				text
					.setPlaceholder(".")
					.setValue(this.plugin.settings.separator)
					.onChange(async (value) => {
						this.plugin.settings.separator = normalizeSeparator(value);
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("序号弱化")
			.setDesc("序号用更淡的颜色显示，标题文字保持原样。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.weakColor)
					.onChange(async (value) => {
						this.plugin.settings.weakColor = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("隐藏 H1~H6 标签")
			.setDesc(
				"清掉实时预览标题行里的「H1」类小标记（Blue Topaz 等主题会画），避免与序号叠在一起。",
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.hideHeadingLabels)
					.onChange(async (value) => {
						this.plugin.settings.hideHeadingLabels = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("编号规则")
			.setDesc(
				"按 h1~h6 的级别嵌套：父级出现时其所有子级归零。跳级补 0（1.2.0.1）；文档不以 h1 开头时首段带前导 0（0.0.1）。",
			);
	}
}
