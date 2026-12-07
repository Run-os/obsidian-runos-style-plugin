import { type ColorComponent, Setting, SettingPage, setIcon } from "obsidian";

import {
	type HeadingLevel,
	alphaByte,
	defaultBlockStyle,
	parseHexColor,
	toHex6,
} from "./block-style";
import type RunosStylePlugin from "./main";

type Theme = "light" | "dark";

const THEME_LABEL: Record<Theme, string> = { light: "浅色", dark: "深色" };

/** `#rrggbbaa` 里的 alpha 字节 → 0~100 的百分比 */
function alphaPercent(hex: string): number {
	const parsed = parseHexColor(hex);
	return Math.round((parsed?.a ?? 1) * 100);
}

/** 0~100 的百分比 → 两位十六进制的 alpha */
function percentToAlphaByte(percent: number): string {
	const clamped = Math.min(100, Math.max(0, Math.round(percent)));
	return Math.round((clamped / 100) * 255)
		.toString(16)
		.padStart(2, "0");
}

/**
 * 「美化 → 标题 N」三级页面。
 *
 * 两级各一行：浅色主题 / 深色主题。右侧用 Obsidian **原生**的
 * `addColorPicker`（即 `<input type="color">`，弹系统色板）+ 一个不透明度
 * 输入框 + 复位。原生取色器只给 `#rrggbb`，透明度单独存，最终拼成
 * 8 位 hex `#rrggbbaa`，和主题那边的写法一致。
 */
export class LevelColorPage extends SettingPage {
	title: string;

	constructor(
		private readonly plugin: RunosStylePlugin,
		private readonly level: HeadingLevel,
	) {
		super();
		this.title = `标题 ${level}`;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.addClass("runos-beauty");

		this.renderThemeRow(containerEl, "light");
		this.renderThemeRow(containerEl, "dark");
	}

	private renderThemeRow(parent: HTMLElement, theme: Theme): void {
		const key = String(this.level);
		const fallback = defaultBlockStyle(this.level)[theme];
		if (!this.plugin.settings.blockStyles[key]) {
			this.plugin.settings.blockStyles[key] = defaultBlockStyle(this.level);
		}

		const setting = new Setting(parent)
			.setName(`${THEME_LABEL[theme]}主题`)
			.setDesc(`默认: ${fallback}`);
		setting.controlEl.addClass("runos-color-group");

		const current = () => this.plugin.settings.blockStyles[key][theme];
		const commit = (value: string) => {
			this.plugin.settings.blockStyles[key][theme] = value;
			this.plugin.applyBeauty();
			this.plugin.persistSoon();
		};

		// 颜色：宿主原生的取色组件（系统色板 / 吸管）
		let picker: ColorComponent | null = null;
		setting.addColorPicker((component) => {
			picker = component;
			component.setValue(toHex6(current())).onChange((value) => {
				commit(`${toHex6(value)}${alphaByte(current())}`);
			});
		});

		// 不透明度：原生取色器不带 alpha，单独一个百分比输入
		const alphaWrap = setting.controlEl.createDiv({ cls: "runos-alpha" });
		const alphaInput = alphaWrap.createEl("input", {
			cls: "runos-alpha-input",
			attr: {
				type: "number",
				min: "0",
				max: "100",
				step: "1",
				"aria-label": `${THEME_LABEL[theme]}主题不透明度`,
			},
		});
		alphaInput.value = String(alphaPercent(current()));
		alphaWrap.createSpan({ cls: "runos-alpha-unit", text: "%" });

		alphaInput.addEventListener("input", () => {
			if (alphaInput.value.trim() === "") return;
			const percent = Number(alphaInput.value);
			if (!Number.isFinite(percent)) return;
			commit(`${toHex6(current())}${percentToAlphaByte(percent)}`);
		});
		alphaInput.addEventListener("blur", () => {
			alphaInput.value = String(alphaPercent(current()));
		});

		// 复位
		const reset = setting.controlEl.createDiv({
			cls: "clickable-icon runos-color-reset",
			attr: { "aria-label": `恢复默认（${THEME_LABEL[theme]}）` },
		});
		setIcon(reset, "rotate-ccw");
		reset.addEventListener("click", () => {
			commit(fallback);
			picker?.setValue(toHex6(fallback));
			alphaInput.value = String(alphaPercent(fallback));
		});
	}
}
