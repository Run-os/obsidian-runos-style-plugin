import Pickr from "@simonwep/pickr";
import { Setting, SettingPage, setIcon } from "obsidian";

import {
	type HeadingLevel,
	defaultBlockStyle,
	resolveBlockBackground,
} from "./block-style";
import type RunosStylePlugin from "./main";

type Theme = "light" | "dark";

const THEME_LABEL: Record<Theme, string> = { light: "浅色", dark: "深色" };

/** Pickr 的 `on()` 回调声明成 `Function`，这里只取用到的部分 */
type PickerColor = { toHEXA(): { toString(): string } };

/** 取色浮层的中文文案，对齐 Style Settings 那套汉化 */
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
 * 「美化 → 标题 N」三级页面。
 *
 * 两级各一行：浅色主题 / 深色主题，右侧一个色块加一枚复位按钮。
 * 点色块弹的是 Pickr —— Style Settings 内部打包的也是它（`pcr-` 那套类名），
 * 所以饱和度面板、色相条、透明度条、HEXA/RGBA/HSLA 切换、保存/取消都一致。
 */
export class LevelColorPage extends SettingPage {
	title: string;

	private pickers: Pickr[] = [];

	constructor(
		private readonly plugin: RunosStylePlugin,
		private readonly level: HeadingLevel,
	) {
		super();
		this.title = `标题 ${level}`;
	}

	display(): void {
		const { containerEl } = this;
		this.destroyPickers();
		containerEl.empty();
		containerEl.addClass("runos-beauty");

		this.renderThemeRow(containerEl, "light");
		this.renderThemeRow(containerEl, "dark");
	}

	/** 页面被收起/设置窗关闭时，Pickr 的浮层挂在 body 上，得手动销毁 */
	hide(): void {
		this.destroyPickers();
		super.hide();
	}

	private renderThemeRow(parent: HTMLElement, theme: Theme): void {
		const key = String(this.level);
		if (!this.plugin.settings.blockStyles[key]) {
			this.plugin.settings.blockStyles[key] = defaultBlockStyle(this.level);
		}

		const setting = new Setting(parent)
			.setName(`${THEME_LABEL[theme]}主题`)
			.setDesc(`默认: ${defaultBlockStyle(this.level)[theme]}`);
		setting.controlEl.addClass("runos-color-group");

		const box = setting.controlEl.createDiv({
			cls: `runos-color-box is-${theme}`,
		});

		const swatch = box.createDiv({
			cls: "runos-color-swatch",
			attr: {
				role: "button",
				"aria-label": `标题 ${this.level} ${THEME_LABEL[theme]}底色`,
			},
		});

		const sync = (value: string, persist: boolean) => {
			this.plugin.settings.blockStyles[key][theme] = value;
			this.plugin.applyBeauty();
			if (persist) this.plugin.persistSoon();
		};

		// Pickr 创建前先手工铺个色，让用户没点开也知道当前值
		swatch.style.setProperty(
			"--pcr-color",
			resolveBlockBackground(this.plugin.settings.blockStyles[key][theme]),
		);

		// 懒创建：只有真的点过色块才实例化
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

			// Pickr 的 DOM 是在下一帧才挂到 body 上，首次打开等 init 再说；
			// 同一次 click 里后注册的监听也不会再触发，只能自己开
			picker.on("init", (instance: Pickr) => instance.show());
		});

		const reset = box.createDiv({
			cls: "clickable-icon runos-color-reset",
			attr: { "aria-label": `恢复默认（${THEME_LABEL[theme]}）` },
		});
		setIcon(reset, "rotate-ccw");

		reset.addEventListener("click", () => {
			const fallback = defaultBlockStyle(this.level)[theme];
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
}
