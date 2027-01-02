import type { EditorView } from "@codemirror/view";
import { MarkdownView, Plugin } from "obsidian";

import { forceRenumber, headingNumberingExtension } from "./editor";
import { clearOutlines, refreshOutlines } from "./outline";
import {
	clearLivePreviewHeadingNumbers,
	clearRendered,
	refreshRendered,
	syncLivePreviewHeadingNumbers,
} from "./rendered";
import {
	clearStyleSettingsHeadings,
	refreshStyleSettingsHeadings,
} from "./style-settings-view";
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
	/** 设置窗口弹出后不在主窗口的 document 里，每个窗口各挂一个观察器 */
	private readonly styleObservers = new Map<Document, MutationObserver>();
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
			// 设置窗口可能在插件加载前就开着，也可能之后才弹出
			this.registerInterval(
				window.setInterval(() => this.watchSettingDocuments(), 1000),
			);
		});
	}

	onunload(): void {
		this.disposeObservers();
		if (this.refreshTimer !== null) {
			window.clearTimeout(this.refreshTimer);
			this.refreshTimer = null;
		}
		clearRendered();
		clearLivePreviewHeadingNumbers();
		clearOutlines(this.app);
		clearStyleSettingsHeadings(this.settingScopes());
		for (const observer of this.styleObservers.values()) observer.disconnect();
		this.styleObservers.clear();
		clearDefaultClasses();
	}

	/** 全量重算：正文容器 + 大纲面板 + Style Settings 里的分组标题 */
	refresh(): void {
		if (this.config.enableBody) {
			refreshRendered(this.config.separator);
			syncLivePreviewHeadingNumbers();
		} else {
			clearRendered();
			clearLivePreviewHeadingNumbers();
		}

		if (this.config.enableOutline) {
			refreshOutlines(this.app, this.config.separator);
		} else {
			clearOutlines(this.app);
		}

		// 设置面板里的标题跟正文编号同一个开关：关掉正文编号时这里也去掉序号
		this.watchSettingDocuments();
		const scopes = this.settingScopes();
		if (this.config.enableBody) {
			refreshStyleSettingsHeadings(this.config.separator, scopes);
		} else {
			clearStyleSettingsHeadings(scopes);
		}
	}

	/**
	 * Style Settings 可能出现在三个地方：主窗口的设置弹窗、弹出的独立设置窗口、
	 * Style Settings 自己的侧栏视图。后两者的 document 不是主窗口的 document。
	 */
	private settingScopes(): ParentNode[] {
		const scopes = new Set<ParentNode>([document, activeDocument]);
		// 设置窗口弹出成独立窗口时，内容在 setting.win 的 document 里，
		// 主窗口的 setting.containerEl 是空的。
		const setting = (
			this.app as unknown as {
				setting?: { containerEl?: HTMLElement; win?: Window };
			}
		).setting;
		if (setting?.containerEl) scopes.add(setting.containerEl);
		if (setting?.win?.document) scopes.add(setting.win.document);
		for (const leaf of this.app.workspace.getLeavesOfType("style-settings")) {
			scopes.add(leaf.view.containerEl);
		}
		return [...scopes];
	}

	private watchSettingDocuments(): void {
		const docs = new Set<Document>();
		for (const scope of this.settingScopes()) {
			const doc = scope instanceof Document ? scope : scope.ownerDocument;
			if (doc && doc !== document) docs.add(doc);
		}
		for (const doc of docs) {
			if (this.styleObservers.has(doc)) continue;
			const observer = new MutationObserver(() => this.scheduleRefresh());
			observer.observe(doc.body, { childList: true, subtree: true });
			this.styleObservers.set(doc, observer);
			this.scheduleRefresh();
		}
		for (const [doc, observer] of this.styleObservers) {
			if (docs.has(doc)) continue;
			observer.disconnect();
			this.styleObservers.delete(doc);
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
