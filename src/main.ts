import type { EditorView } from "@codemirror/view";
import { MarkdownView, Plugin } from "obsidian";

import { forceRenumber, headingNumberingExtension } from "./editor";
import { clearOutlines, refreshOutlines } from "./outline";
import { clearRendered, refreshRendered } from "./rendered";
import { RunosStyleSettingTab } from "./settings";
import {
	type NumberingConfig,
	applyDefaultClasses,
	clearDefaultClasses,
	migrateLegacySettings,
	readNumberingConfig,
	sameConfig,
} from "./style-settings";

/** 阅读视图的重渲染不给插件发事件，靠 DOM 观察兜底；合并成一次刷新 */
const REFRESH_DEBOUNCE_MS = 200;

export default class RunosStylePlugin extends Plugin {
	private config: NumberingConfig = readNumberingConfig();

	private observer: MutationObserver | null = null;
	private classObserver: MutationObserver | null = null;
	private refreshTimer: number | null = null;

	async onload(): Promise<void> {
		applyDefaultClasses(this.app);
		this.config = readNumberingConfig();

		this.registerEditorExtension(
			headingNumberingExtension(() => ({
				enabled: this.config.enableBody,
				separator: this.config.separator,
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
		// Style Settings 改完变量后会广播 css-change（分隔符走这条）
		this.registerEvent(
			this.app.workspace.on("css-change", () => this.syncConfig()),
		);

		this.observer = new MutationObserver(() => this.scheduleRefresh());
		// Style Settings 在 css-change 之后才增删 body 上的类，开关要单独盯
		this.classObserver = new MutationObserver(() => this.syncConfig());
		this.register(() => this.disposeObservers());

		this.app.workspace.onLayoutReady(() => {
			// 只看结构变化：我们写 data-hn 属于属性变化，不会自激
			this.observer?.observe(document.body, {
				childList: true,
				subtree: true,
			});
			this.classObserver?.observe(document.body, {
				attributes: true,
				attributeFilter: ["class"],
			});
			applyDefaultClasses(this.app);
			this.config = readNumberingConfig();
			this.refresh();
			void this.connectStyleSettings();
		});
	}

	onunload(): void {
		this.disposeObservers();
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
			this.refreshTimer = null;
		}
		clearRendered();
		clearOutlines(this.app);
		clearDefaultClasses();
	}

	/** 全量重算：正文容器 + 大纲面板 */
	refresh(): void {
		if (this.config.enableBody) {
			refreshRendered(this.config.separator);
		} else {
			clearRendered();
		}

		if (this.config.enableOutline) {
			refreshOutlines(this.app, this.config.separator);
		} else {
			clearOutlines(this.app);
		}
	}

	/** 插件的 CSS 要主动通知 Style Settings 重新扫描，选项才会出现在它的设置页里 */
	private async connectStyleSettings(): Promise<void> {
		try {
			await migrateLegacySettings(this);
		} catch (error) {
			console.error("Runos Style: 迁移旧设置到 Style Settings 失败", error);
		}
		this.app.workspace.trigger("parse-style-settings");
	}

	private syncConfig(): void {
		const next = readNumberingConfig();
		if (sameConfig(next, this.config)) return;
		this.config = next;
		this.renumberEditors();
		this.refresh();
	}

	private scheduleRefresh(): void {
		if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
		this.refreshTimer = window.setTimeout(() => {
			this.refreshTimer = null;
			this.refresh();
		}, REFRESH_DEBOUNCE_MS);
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

	private disposeObservers(): void {
		this.observer?.disconnect();
		this.observer = null;
		this.classObserver?.disconnect();
		this.classObserver = null;
	}
}
