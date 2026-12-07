import { Setting, SettingPage, setIcon } from "obsidian";

import {
	HEADING_LEVELS,
	type HeadingLevel,
	defaultBlockStyle,
	parseHexColor,
	resolveBlockBackground,
	toHex6,
} from "./block-style";
import type RunosStylePlugin from "./main";

/**
 * 「美化」二级页面。
 *
 * 声明式设置给不了两样东西，所以这里手写 `SettingPage`：
 * 1. Style Settings 那种「色块 + hex + 不透明度」一体控件（宿主的 color 控件
 *    只出一个 `#rrggbb`，没有透明度）；
 * 2. 可折叠分组 —— 六组 h1~h6 默认收起，点标题展开，避免一屏全是取色器。
 */
export class BeautySettingPage extends SettingPage {
	title = "美化";

	constructor(private readonly plugin: RunosStylePlugin) {
		super();
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.addClass("runos-beauty");

		new Setting(containerEl)
			.setName("块背景")
			.setDesc(
				"给标题整行铺一层底色。与主题自带的「hN 背景」不同：主题只给文字那一截上色，这里是整行（含行内留白与圆角）。",
			)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableBlockBackground)
					.onChange(async (value) => {
						this.plugin.settings.enableBlockBackground = value;
						await this.plugin.saveSettings();
						// 各级分组的灰显状态跟着开关走
						this.display();
					}),
			);

		for (const level of HEADING_LEVELS) {
			this.renderLevel(containerEl, level);
		}
	}

	private renderLevel(parent: HTMLElement, level: HeadingLevel): void {
		const key = String(level);
		const style = () =>
			this.plugin.settings.blockStyles[key] ?? defaultBlockStyle(level);

		if (!this.plugin.settings.blockStyles[key]) {
			this.plugin.settings.blockStyles[key] = defaultBlockStyle(level);
		}

		const section = parent.createDiv({ cls: "runos-section" });
		if (!this.plugin.settings.enableBlockBackground) {
			section.addClass("is-off");
		}

		const header = section.createDiv({ cls: "runos-section-header" });
		const arrow = header.createDiv({ cls: "runos-section-arrow" });
		setIcon(arrow, "chevron-right");
		header.createSpan({
			cls: "runos-section-title",
			text: `标题 ${level}`,
		});
		const preview = header.createSpan({ cls: "runos-section-preview" });
		preview.style.backgroundColor = resolveBlockBackground(style());

		const body = section.createDiv({ cls: "runos-section-body" });
		// 默认收起：六组同时展开会把页面撑得很长
		body.addClass("is-hidden");

		header.addEventListener("click", () => {
			const hidden = body.hasClass("is-hidden");
			body.toggleClass("is-hidden", !hidden);
			setIcon(arrow, hidden ? "chevron-down" : "chevron-right");
			section.toggleClass("is-open", hidden);
		});

		this.renderColorRow(body, level, preview);
	}

	private renderColorRow(
		parent: HTMLElement,
		level: HeadingLevel,
		preview: HTMLElement,
	): void {
		const key = String(level);
		const row = parent.createDiv({ cls: "runos-color-row" });

		const swatch = row.createEl("input", {
			cls: "runos-color-swatch",
			attr: { type: "color", "aria-label": `标题 ${level} 背景颜色` },
		});
		swatch.value = toHex6(this.currentColor(key));

		const hex = row.createEl("input", {
			cls: "runos-color-hex",
			attr: { type: "text", spellcheck: "false" },
		});
		hex.value = this.currentColor(key);

		const alphaWrap = row.createDiv({ cls: "runos-color-alpha" });
		const alpha = alphaWrap.createEl("input", {
			cls: "runos-color-alpha-slider",
			attr: {
				type: "range",
				min: "0",
				max: "100",
				step: "1",
				"aria-label": `标题 ${level} 不透明度`,
			},
		});
		alpha.value = String(this.currentOpacity(key));
		const alphaText = alphaWrap.createSpan({
			cls: "runos-color-alpha-value",
			text: `${this.currentOpacity(key)}%`,
		});

		const reset = row.createDiv({
			cls: "clickable-icon runos-color-reset",
			attr: { "aria-label": "恢复默认" },
		});
		setIcon(reset, "rotate-ccw");

		const sync = (persist: boolean) => {
			const current = this.plugin.settings.blockStyles[key];
			preview.style.backgroundColor = resolveBlockBackground(current);
			this.plugin.applyBeauty();
			if (persist) this.plugin.persistSoon();
		};

		swatch.addEventListener("input", () => {
			this.plugin.settings.blockStyles[key].color = swatch.value;
			hex.value = swatch.value;
			sync(true);
		});

		hex.addEventListener("change", () => {
			const value = hex.value.trim();
			if (!parseHexColor(value)) {
				hex.value = this.currentColor(key);
				return;
			}
			this.plugin.settings.blockStyles[key].color = value;
			swatch.value = toHex6(value);
			sync(true);
		});

		alpha.addEventListener("input", () => {
			const value = Number(alpha.value);
			this.plugin.settings.blockStyles[key].opacity = value;
			alphaText.setText(`${value}%`);
			sync(false);
		});
		alpha.addEventListener("change", () => this.plugin.persistSoon());

		reset.addEventListener("click", () => {
			const fallback = defaultBlockStyle(level);
			this.plugin.settings.blockStyles[key] = { ...fallback };
			swatch.value = toHex6(fallback.color);
			hex.value = fallback.color;
			alpha.value = String(fallback.opacity);
			alphaText.setText(`${fallback.opacity}%`);
			sync(true);
		});
	}

	private currentColor(key: string): string {
		return (
			this.plugin.settings.blockStyles[key]?.color ??
			defaultBlockStyle(Number(key) as HeadingLevel).color
		);
	}

	private currentOpacity(key: string): number {
		return (
			this.plugin.settings.blockStyles[key]?.opacity ??
			defaultBlockStyle(Number(key) as HeadingLevel).opacity
		);
	}
}
