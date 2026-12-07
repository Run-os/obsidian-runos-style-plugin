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
 * 存储值统一成小写 8 位：`#rrggbbaa`。
 * 没写 alpha 的补 `ff`，让人一眼看出「末两位是透明度」。
 */
function formatHexA(value: string): string {
	return `${toHex6(value)}${alphaByte(value)}`;
}

/**
 * 「美化 → 标题 N」三级页面。
 *
 * 每行：HEX 输入框 + 原生取色器 + 不透明度 + 复位。
 *
 * 为什么要有 HEX 输入框：`<input type="color">` 点开的系统面板显示 RGB/HSL，
 * 那是操作系统的 UI，插件改不了。所以把 HEX 直接摊在行里 —— 默认就是十六
 * 进制，既能看也能直接改，不必打开面板。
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
			.setDesc(
				`默认: ${fallback}${"　"}(8 位 hex，末两位是透明度)`,
			);
		setting.controlEl.addClass("runos-color-group");

		const current = () => this.plugin.settings.blockStyles[key][theme];
		const commit = (value: string) => {
			this.plugin.settings.blockStyles[key][theme] = value;
			this.plugin.applyBeauty();
			this.plugin.persistSoon();
		};

		// 1) HEX 输入框：先建，让它排在控件区最左边
		const hexInput = setting.controlEl.createEl("input", {
			cls: "runos-hex-input",
			attr: {
				type: "text",
				spellcheck: "false",
				"aria-label": `${THEME_LABEL[theme]}主题颜色（HEX）`,
			},
		});
		hexInput.value = formatHexA(current());

		// 2) 原生取色器（系统色板 / 吸管）
		let picker: ColorComponent | null = null;
		setting.addColorPicker((component) => {
			picker = component;
			component.setValue(toHex6(current())).onChange((value) => {
				commit(`${toHex6(value)}${alphaByte(current())}`);
				hexInput.value = formatHexA(current());
			});
		});

		// 3) 不透明度百分比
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

		// 4) 复位
		const reset = setting.controlEl.createDiv({
			cls: "clickable-icon runos-color-reset",
			attr: { "aria-label": `恢复默认（${THEME_LABEL[theme]}）` },
		});
		setIcon(reset, "rotate-ccw");

		/** 外部改动（HEX 输入 / 百分比 / 复位）后统一回写三个控件 */
		const syncControls = () => {
			hexInput.value = formatHexA(current());
			alphaInput.value = String(alphaPercent(current()));
			// 程序赋值不会触发 input 事件，不会和 onChange 打回环
			picker?.setValue(toHex6(current()));
		};

		hexInput.addEventListener("input", () => {
			const raw = hexInput.value.trim();
			if (!parseHexColor(raw)) return;

			const digits = raw.replace(/^#/, "").toLowerCase();
			if (digits.length === 3 || digits.length === 6) {
				// 只给了 RGB，透明度沿用当前值，别让用户随手改个色就变不透明
				commit(`${toHex6(raw)}${alphaByte(current())}`);
			} else if (digits.length === 8) {
				// 自己带了 alpha，以输入的为准
				commit(`${toHex6(raw)}${digits.slice(6)}`);
			} else {
				return;
			}

			alphaInput.value = String(alphaPercent(current()));
			picker?.setValue(toHex6(current()));
		});
		hexInput.addEventListener("blur", () => {
			hexInput.value = formatHexA(current());
		});

		alphaInput.addEventListener("input", () => {
			if (alphaInput.value.trim() === "") return;
			const percent = Number(alphaInput.value);
			if (!Number.isFinite(percent)) return;
			commit(`${toHex6(current())}${percentToAlphaByte(percent)}`);
			hexInput.value = formatHexA(current());
		});
		alphaInput.addEventListener("blur", () => {
			alphaInput.value = String(alphaPercent(current()));
		});

		reset.addEventListener("click", () => {
			commit(fallback);
			syncControls();
		});
	}
}
