import Pickr from "@simonwep/pickr";
import { Setting, SettingPage, setIcon } from "obsidian";

import {
	HEADING_LEVELS,
	type HeadingBlockStyle,
	type HeadingLevel,
	defaultBlockStyle,
	resolveBlockBackground,
} from "./block-style";
import type RunosStylePlugin from "./main";

type Theme = "light" | "dark";

const THEME_LABEL: Record<Theme, string> = { light: "浅色", dark: "深色" };

/** Pickr 的 `on()` 回调声明成 `Function`，这里只取用到的部分 */
type PickerColor = { toHEXA(): { toString(): string } };

/**
 * 取色浮层的中文文案。Pickr 默认是 Save / Cancel，这里对齐 Style Settings
 * 那套汉化后的样子。
 */
const PICKR_I18N: Record<string, string> = {
	"btn:save": "保存",
	"btn:cancel": "取消",
	"aria:btn:save": "保存并关闭",
	"aria:btn:cancel": "取消并关闭",
	"aria:input": "颜色值",
};

/** 统一成小写 `#rrggbb` / `#rrggbbaa`，和默认值格式一致 */
function normalizeHex(value: string): string {
	const trimmed = value.trim().toLowerCase();
	if (!trimmed.startsWith("#")) return `#${trimmed}`;
	return trimmed;
}

/**
 * 「美化」二级页面。
 *
 * 布局照 Style Settings 的 `variable-themed-color`：一行 = 名称 + 两行默认值，
 * 右侧「浅色」「深色」两格，每格一个色块加一枚复位按钮，分组默认折叠。
 *
 * 点色块弹的是 Pickr —— Style Settings 内部打包的也是它（`pcr-` 那套类名），
 * 所以饱和度面板、色相条、透明度条、HEXA/RGBA/HSLA 切换、保存/取消都一致。
 */
export class BeautySettingPage extends SettingPage {
	title = "美化";

	private pickers: Pickr[] = [];

	constructor(private readonly plugin: RunosStylePlugin) {
		super();
	}

	display(): void {
		const { containerEl } = this;
		this.destroyPickers();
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

		// 关掉总开关时，下面的间距与六组配色都收起来，免得占一屏
		if (!this.plugin.settings.enableBlockBackground) return;

		new Setting(containerEl)
			.setName("块间距")
			.setDesc(
				"相邻两个标题块之间的垂直间隙。实现上是透明上下边框，不参与 CodeMirror 的行高计算。",
			)
			.addSlider((slider) =>
				slider
					.setLimits(0, 40, 1)
					.setValue(this.blockGap())
					.setDynamicTooltip()
					.onChange((value) => {
						this.plugin.settings.blockGap = value;
						this.plugin.applyBeauty();
						this.plugin.persistSoon();
					}),
			);

		for (const level of HEADING_LEVELS) {
			this.renderLevel(containerEl, level);
		}
	}

	private blockGap(): number {
		const raw = Number(this.plugin.settings.blockGap);
		if (!Number.isFinite(raw)) return 12;
		return Math.min(40, Math.max(0, Math.round(raw)));
	}

	/** 页面被收起/设置窗关闭时，Pickr 的浮层挂在 body 上，得手动销毁 */
	hide(): void {
		this.destroyPickers();
		super.hide();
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

		const swatch = box.createDiv({
			cls: "runos-color-swatch",
			attr: {
				role: "button",
				"aria-label": `标题 ${level} ${THEME_LABEL[theme]}底色`,
			},
		});

		const sync = (value: string, persist: boolean) => {
			this.plugin.settings.blockStyles[key][theme] = value;
			if (theme === this.activeTheme()) {
				preview.style.backgroundColor = resolveBlockBackground(value);
			}
			this.plugin.applyBeauty();
			if (persist) this.plugin.persistSoon();
		};

		// Pickr 创建前先手工铺个色，让用户没点开也知道当前值
		swatch.style.setProperty(
			"--pcr-color",
			resolveBlockBackground(this.plugin.settings.blockStyles[key][theme]),
		);

		// 懒创建：只有真的点过色块才实例化，避免六个分组各挂两个浮层
		let picker: Pickr | null = null;
		let before = "";

		swatch.addEventListener("click", () => {
			if (picker) return;
			before = this.plugin.settings.blockStyles[key][theme];
			picker = this.createPicker(swatch, before);
			this.pickers.push(picker);

			picker.on("show", () => {
				before = this.plugin.settings.blockStyles[key][theme];
			});
			picker.on("change", (color: PickerColor | null) => {
				if (!color) return;
				sync(normalizeHex(color.toHEXA().toString()), false);
			});
			picker.on("save", (color: PickerColor | null, instance: Pickr) => {
				const value = color
					? normalizeHex(color.toHEXA().toString())
					: this.plugin.settings.blockStyles[key][theme];
				sync(value, false);
				this.plugin.persistNow();
				instance.hide();
			});
			picker.on("cancel", (_color: PickerColor | null, instance: Pickr) => {
				sync(before, false);
				instance.setColor(before, true);
				instance.hide();
			});

			// Pickr 的 DOM 是在下一帧才挂到 body 上，so 首次打开等 init 再说；
			// 同一次 click 里后注册的监听也不会再触发，只能自己开
			picker.on("init", (instance: Pickr) => instance.show());
		});

		const reset = box.createDiv({
			cls: "clickable-icon runos-color-reset",
			attr: { "aria-label": `恢复默认（${THEME_LABEL[theme]}）` },
		});
		setIcon(reset, "rotate-ccw");

		reset.addEventListener("click", () => {
			const fallback = defaultBlockStyle(level)[theme];
			sync(fallback, true);
			picker?.setColor(fallback, true);
			swatch.style.setProperty("--pcr-color", resolveBlockBackground(fallback));
		});
	}

	private createPicker(el: HTMLElement, initial: string): Pickr {
		return Pickr.create({
			el,
			theme: "nano",
			// styles.css 里的 Pickr 主题都限定在这个类下，不碰 Style Settings 的浮层
			appClass: "runos-picker",
			useAsButton: true,
			default: initial,
			defaultRepresentation: "HEXA",
			comparison: false,
			swatches: [],
			components: {
				preview: true,
				opacity: true,
				hue: true,
				interaction: {
					hex: true,
					rgba: true,
					hsla: true,
					hsva: false,
					// cmyk: false,
					input: true,
					save: true,
					cancel: true,
					clear: false,
				},
			},
			i18n: PICKR_I18N,
		});
	}

	private destroyPickers(): void {
		for (const picker of this.pickers) {
			try {
				picker.destroyAndRemove();
			} catch {
				// 宿主已经把那块 DOM 拆掉了，忽略
			}
		}
		this.pickers = [];
	}

	private activeTheme(): Theme {
		return document.body.hasClass("theme-dark") ? "dark" : "light";
	}
}
