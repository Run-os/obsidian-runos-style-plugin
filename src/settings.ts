import { App, PluginSettingTab, type SettingDefinitionItem } from "obsidian";

import type RunosStylePlugin from "./main";
import { isStyleSettingsEnabled, openStyleSettings } from "./style-settings";

/**
 * 所有选项都在 Style Settings 里（见 styles.css 头部的 `@settings`），
 * 这里只留一个跳转入口，免得用户在插件列表里找不到设置。
 */
export class RunosStyleSettingTab extends PluginSettingTab {
	constructor(app: App, plugin: RunosStylePlugin) {
		super(app, plugin);
		// 设置窗左栏的页签图标（lucide 裸 id，宿主自己补前缀）。
		// 宿主对第三方插件整栏隐藏图标元素，styles.css 只放开我们这一行。
		this.icon = "list-ordered";
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: "group",
				heading: "设置位置",
				items: [
					{
						name: "打开 Style Settings",
						desc: "标题编号、标题块背景、加粗样式的全部选项都在「Style Settings → Runos Style」里。",
						action: () => openStyleSettings(this.app),
						visible: () => isStyleSettingsEnabled(this.app),
					},
					{
						name: "需要 Style Settings 插件",
						desc: "在「第三方插件 → 浏览」里搜索 Style Settings，安装并启用后即可调整选项。未安装时按默认值显示：正文与大纲编号开启，分隔符为句点。",
						visible: () => !isStyleSettingsEnabled(this.app),
					},
				],
			},
		];
	}
}
