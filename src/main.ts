import type { EditorView } from "@codemirror/view";
import { MarkdownView, Plugin } from "obsidian";

import {
	HEADING_LEVELS,
	cloneDefaultBlockStyles,
	defaultBlockStyle,
	ensureBlockStyles,
	resolveBlockBackground,
} from "./block-style";
import { forceRenumber, headingNumberingExtension } from "./editor";
import { clearOutlines, refreshOutlines } from "./outline";
import { clearRendered, refreshRendered } from "./rendered";
import {
	DEFAULT_SETTINGS,
	type RunosStyleSettings,
	RunosStyleSettingTab,
	normalizeSeparator,
} from "./settings";

/** 阅读视图的重渲染不给插件发事件，靠 DOM 观察兜底；合并成一次刷新 */
const REFRESH_DEBOUNCE_MS = 200;

/** 配色迁移版本：换默认配色时 +1，老配置会自动跟上 */
const COLOR_VERSION = 2;

export default class RunosStylePlugin extends Plugin {
	settings: RunosStyleSettings = { ...DEFAULT_SETTINGS };

	private observer: MutationObserver | null = null;
	private refreshTimer: number | null = null;
	private saveTimer: number | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.applyBodyClasses();

		this.registerEditorExtension(
			headingNumberingExtension(() => ({
				enabled: this.settings.enableBody,
				separator: this.settings.separator,
			})),
		);

		this.addSettingTab(new RunosStyleSettingTab(this.app, this));

		this.registerEvent(
			this.app.workspace.on("layout-change", () => this.scheduleRefresh()),
		);
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () =>
				this.scheduleRefresh(),
			),
		);
		this.registerEvent(
			this.app.workspace.on("file-open", () => this.scheduleRefresh()),
		);
		this.registerEvent(
			this.app.metadataCache.on("changed", () => this.scheduleRefresh()),
		);

		this.observer = new MutationObserver(() => this.scheduleRefresh());
		this.register(() => this.disposeObserver());

		this.app.workspace.onLayoutReady(() => {
			// 只看结构变化：我们写 data-hn 属于属性变化，不会自激
			this.observer?.observe(document.body, {
				childList: true,
				subtree: true,
			});
			this.refresh();
		});
	}

	onunload(): void {
		this.disposeObserver();
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
			this.refreshTimer = null;
		}
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
		}
		clearRendered();
		clearOutlines(this.app);
	}

	/** 只重算「美化」相关外观（body 类 + CSS 变量），不触碰编号 */
	applyBeauty(): void {
		this.applyBodyClasses();
	}

	/** 取色器拖拽时高频触发，落盘延后合并，避免每帧写一次 data.json */
	persistSoon(): void {
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			void this.saveData(this.settings);
		}, 300);
	}

	/** 点「保存」时立刻落盘，不让去抖计时器留着尾巴 */
	persistNow(): void {
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
		}
		void this.saveData(this.settings);
	}

	async loadSettings(): Promise<void> {
		const raw = ((await this.loadData()) ?? {}) as Partial<RunosStyleSettings> &
			Record<string, unknown>;

		// 配色迁移：版本号落后就重置成当前默认色，跑完置为新版本。
		// 只在版本变化时执行一次，之后用户的改动不会再被覆盖。
		const resetColors = raw.colorVersion !== COLOR_VERSION;

		this.settings = {
			...DEFAULT_SETTINGS,
			...raw,
			// 1.1.0 的单一颜色迁移到各级，缺失级别用默认值兜
			blockStyles: resetColors
				? cloneDefaultBlockStyles()
				: ensureBlockStyles(raw),
			colorVersion: COLOR_VERSION,
		};
		this.settings.separator = normalizeSeparator(this.settings.separator);

		// 旧版本遗留的字段，顺手清掉，别留在 data.json 里误导人
		const bag = this.settings as unknown as Record<string, unknown>;
		delete bag.colorReset;
		delete bag.blockBackgroundColor;
		delete bag.blockBackgroundOpacity;

		if (resetColors) await this.saveData(this.settings);
	}

	async saveSettings(): Promise<void> {
		this.settings.separator = normalizeSeparator(this.settings.separator);
		await this.saveData(this.settings);
		this.applyBodyClasses();
		this.renumberEditors();
		this.refresh();
	}

	/** 全量重算：正文容器 + 大纲面板 */
	refresh(): void {
		if (this.settings.enableBody) {
			refreshRendered(this.settings.separator);
		} else {
			clearRendered();
		}

		if (this.settings.enableOutline) {
			refreshOutlines(this.app, this.settings.separator);
		} else {
			clearOutlines(this.app);
		}
	}

	private scheduleRefresh(): void {
		if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
		this.refreshTimer = window.setTimeout(() => {
			this.refreshTimer = null;
			this.refresh();
		}, REFRESH_DEBOUNCE_MS);
	}

	private applyBodyClasses(): void {
		document.body.classList.toggle(
			"runos-hn-weak",
			this.settings.weakColor,
		);
		document.body.classList.toggle(
			"runos-hn-hide-labels",
			this.settings.hideHeadingLabels,
		);

		// 标题块背景：每级浅/深两套色各自塞进 CSS 变量，主题切换由样式表自己选
		document.body.classList.toggle(
			"runos-hn-block",
			this.settings.enableBlockBackground,
		);
		if (this.settings.enableBlockBackground) {
			document.body.style.setProperty(
				"--runos-hn-block-gap",
				`${this.blockGap()}px`,
			);
		} else {
			document.body.style.removeProperty("--runos-hn-block-gap");
		}
		for (const level of HEADING_LEVELS) {
			const lightKey = `--runos-hn-block-light-${level}`;
			const darkKey = `--runos-hn-block-dark-${level}`;
			if (this.settings.enableBlockBackground) {
				const style =
					this.settings.blockStyles[String(level)] ??
					defaultBlockStyle(level);
				document.body.style.setProperty(
					lightKey,
					resolveBlockBackground(style.light),
				);
				document.body.style.setProperty(
					darkKey,
					resolveBlockBackground(style.dark),
				);
			} else {
				document.body.style.removeProperty(lightKey);
				document.body.style.removeProperty(darkKey);
			}
		}
	}

	/** 块间距：夹到 0~40，坏数据也不会让标题散架 */
	private blockGap(): number {
		const raw = Number(this.settings.blockGap);
		if (!Number.isFinite(raw)) return 12;
		return Math.min(40, Math.max(0, Math.round(raw)));
	}

	/** 改分隔符后，实时预览需要重算装饰（文档没变，CodeMirror 不会自己刷新） */
	private renumberEditors(): void {
		for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
			const view = leaf.view;
			if (!(view instanceof MarkdownView)) continue;
			const cm = (view.editor as unknown as { cm?: EditorView }).cm;
			cm?.dispatch({ effects: forceRenumber.of(null) });
		}
	}

	private disposeObserver(): void {
		this.observer?.disconnect();
		this.observer = null;
	}
}
