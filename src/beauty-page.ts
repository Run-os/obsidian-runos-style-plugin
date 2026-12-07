import { Setting, SettingPage, setIcon } from "obsidian";

import {
	HEADING_LEVELS,
	type HeadingBlockStyle,
	type HeadingLevel,
	defaultBlockStyle,
	resolveBlockBackground,
	toHex6,
	withPreservedAlpha,
} from "./block-style";
import type RunosStylePlugin from "./main";

type Theme = "light" | "dark";

const THEME_LABEL: Record<Theme, string> = { light: "浅色", dark: "深色" };

/**
 * 「美化」二级页面。
 *
 * 取色控件照 Style Settings 的 `variable-themed-color` 做：一行 = 名称 + 两行默认值，
 * 右侧是「浅色」「深色」两格，每格一个色块加一枚复位按钮。分组默认折叠。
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
						this.display();
					}),
			);

		for (const level of HEADING_LEVELS) {
			this.renderLevel(containerEl, level);
		}
	}

	private renderLevel(parent: HTMLElement, level: HeadingLevel): void {
		const key = String(level);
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
		header.createSpan({ cls: "runos-section-title", text: `标题 ${level}` });
		const preview = header.createSpan({ cls: "runos-section-preview" });
		preview.style.backgroundColor = resolveBlockBackground(
			this.plugin.settings.blockStyles[key][this.activeTheme()],
		);

		const body = section.createDiv({ cls: "runos-section-body is-hidden" });
		header.addEventListener("click", () => {
			const hidden = body.hasClass("is-hidden");
			body.toggleClass("is-hidden", !hidden);
			setIcon(arrow, hidden ? "chevron-down" : "chevron-right");
			section.toggleClass("is-open", hidden);
		});

		const defaults = defaultBlockStyle(level);
		const setting = new Setting(body)
			.setName(`标题 ${level} 颜色`)
			.setDesc(this.defaultsDesc(defaults));
		setting.settingEl.addClass("runos-color-setting");
		setting.controlEl.addClass("runos-color-group");

		this.renderColorBox(setting.controlEl, level, "light", preview);
		this.renderColorBox(setting.controlEl, level, "dark", preview);
	}

	/** 两行默认值，形态同 Style Settings 的描述区 */
	private defaultsDesc(defaults: HeadingBlockStyle): DocumentFragment {
		const frag = document.createDocumentFragment();
		frag.append(`默认（浅色）: ${defaults.light}`);
		frag.append(document.createElement("br"));
		frag.append(`默认（深色）: ${defaults.dark}`);
		return frag;
	}

	private renderColorBox(
		parent: HTMLElement,
		level: HeadingLevel,
		theme: Theme,
		preview: HTMLElement,
	): void {
		const key = String(level);
		const box = parent.createDiv({ cls: `runos-color-box is-${theme}` });

		const swatch = box.createEl("input", {
			cls: "runos-color-swatch",
			attr: {
				type: "color",
				"aria-label": `标题 ${level} ${THEME_LABEL[theme]}底色`,
			},
		});
		swatch.value = toHex6(this.plugin.settings.blockStyles[key][theme]);

		const reset = box.createDiv({
			cls: "clickable-icon runos-color-reset",
			attr: { "aria-label": `恢复默认（${THEME_LABEL[theme]}）` },
		});
		setIcon(reset, "rotate-ccw");

		const sync = (persist: boolean) => {
			if (theme === this.activeTheme()) {
				preview.style.backgroundColor = resolveBlockBackground(
					this.plugin.settings.blockStyles[key][theme],
				);
			}
			this.plugin.applyBeauty();
			if (persist) this.plugin.persistSoon();
		};

		swatch.addEventListener("input", () => {
			const previous = this.plugin.settings.blockStyles[key][theme];
			this.plugin.settings.blockStyles[key][theme] = withPreservedAlpha(
				swatch.value,
				previous,
			);
			sync(true);
		});

		reset.addEventListener("click", () => {
			const fallback = defaultBlockStyle(level)[theme];
			this.plugin.settings.blockStyles[key][theme] = fallback;
			swatch.value = toHex6(fallback);
			sync(true);
		});
	}

	private activeTheme(): Theme {
		return document.body.hasClass("theme-dark") ? "dark" : "light";
	}
}
