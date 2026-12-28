import type { App, Plugin } from "obsidian";

/** Style Settings 的插件 id，也是它设置页签的 id */
export const STYLE_SETTINGS_ID = "obsidian-style-settings";
/** styles.css 里 `@settings` 块的 id，Style Settings 存值时用它做前缀 */
export const SECTION_ID = "runos-style";

const DEFAULT_SEPARATOR = ".";

export interface NumberingConfig {
	enableBody: boolean;
	enableOutline: boolean;
	separator: string;
}

/** `default: true` 的开关。类在 body 上才算开启，和 Style Settings 的写法一致 */
const DEFAULT_ON_CLASSES = [
	"runos-hn-body",
	"runos-hn-outline",
	"runos-hn-hide-labels",
	"runos-bold-glow",
] as const;

/**
 * 编号相关的选项由 Style Settings 写在 body 上：开关是类，分隔符是
 * `--runos-hn-separator`（带引号的字符串）。
 */
export function readNumberingConfig(): NumberingConfig {
	const body = document.body;
	return {
		enableBody: body.classList.contains("runos-hn-body"),
		enableOutline: body.classList.contains("runos-hn-outline"),
		separator: readSeparator(body),
	};
}

/**
 * Style Settings 会按 `default: true` 自己挂类。没装它时这些类不存在，
 * 默认开启的选项就会全部失效，所以由插件补上。装了 Style Settings 时不动，
 * 交给它按用户的选择增删。
 */
export function applyDefaultClasses(app: App): void {
	if (isStyleSettingsEnabled(app)) return;
	document.body.classList.add(...DEFAULT_ON_CLASSES);
}

export function clearDefaultClasses(): void {
	document.body.classList.remove(...DEFAULT_ON_CLASSES);
}

function readSeparator(body: HTMLElement): string {
	const raw = getComputedStyle(body)
		.getPropertyValue("--runos-hn-separator")
		.trim();
	const unquoted = raw.replace(/^(['"])([\s\S]*)\1$/, "$2").trim();
	return unquoted.length > 0 ? unquoted : DEFAULT_SEPARATOR;
}

export function sameConfig(a: NumberingConfig, b: NumberingConfig): boolean {
	return (
		a.enableBody === b.enableBody &&
		a.enableOutline === b.enableOutline &&
		a.separator === b.separator
	);
}

type SettingValue = string | number | boolean;

interface StyleSettingsPlugin {
	settingsManager?: {
		settings?: Record<string, unknown>;
		setSettings(values: Record<string, SettingValue>): unknown;
	};
}

interface AppInternals {
	plugins?: {
		enabledPlugins?: Set<string>;
		getPlugin(id: string): unknown;
	};
	setting?: {
		open(): void;
		openTabById(id: string): unknown;
	};
}

function internals(app: App): AppInternals {
	return app as unknown as AppInternals;
}

export function isStyleSettingsEnabled(app: App): boolean {
	return internals(app).plugins?.enabledPlugins?.has(STYLE_SETTINGS_ID) ?? false;
}

export function openStyleSettings(app: App): void {
	const setting = internals(app).setting;
	if (!setting) return;
	setting.open();
	setting.openTabById(STYLE_SETTINGS_ID);
}

const LEGACY_COLOR_VERSION = 2;
const DEFAULT_BLOCK_COLORS = [
	"#301928",
	"#342621",
	"#242c25",
	"#1b1f2f",
	"#1f1a2e",
	"#23222a",
];
const DEFAULT_BOLD_COLOR = "#ff5555";
const HEX_COLOR = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;

/** 旧版不透明色存成 `#rrggbbff`，和默认值比较前去掉这个尾巴 */
function sameColor(value: string, fallback: string): boolean {
	return value.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/, "$1") === fallback;
}

function clampInt(value: unknown, min: number, max: number): number | null {
	const raw = Number(value);
	if (!Number.isFinite(raw)) return null;
	return Math.min(max, Math.max(min, Math.round(raw)));
}

/** 旧版 data.json → Style Settings 的键值；只收和默认值不同的项 */
function collectLegacyValues(
	raw: Record<string, unknown>,
): Record<string, SettingValue> {
	const out: Record<string, SettingValue> = {};
	const set = (id: string, value: SettingValue) => {
		out[`${SECTION_ID}@@${id}`] = value;
	};

	if (raw.enableBody === false) set("runos-hn-body", false);
	if (raw.enableOutline === false) set("runos-hn-outline", false);
	if (typeof raw.separator === "string") {
		const separator = raw.separator.trim();
		if (separator.length > 0 && separator !== DEFAULT_SEPARATOR) {
			set("runos-hn-separator", separator);
		}
	}
	if (raw.weakColor === true) set("runos-hn-weak", true);
	if (raw.hideHeadingLabels === false) set("runos-hn-hide-labels", false);

	if (raw.enableBlockBackground === true) set("runos-hn-block", true);
	const gap = clampInt(raw.blockGap, 0, 40);
	if (gap !== null && gap !== 12) set("runos-hn-block-gap", gap);

	// 旧版配色版本落后时，下次加载本来就会被重置成默认色，不必搬
	const styles = raw.blockStyles as
		| Record<string, { light?: unknown; dark?: unknown }>
		| undefined;
	if (styles && raw.colorVersion === LEGACY_COLOR_VERSION) {
		DEFAULT_BLOCK_COLORS.forEach((fallback, index) => {
			const level = index + 1;
			const style = styles[String(level)];
			for (const theme of ["light", "dark"] as const) {
				const value = style?.[theme];
				if (
					typeof value === "string" &&
					HEX_COLOR.test(value) &&
					!sameColor(value, fallback)
				) {
					set(`runos-hn-block-${level}@@${theme}`, value);
				}
			}
		});
	}

	if (raw.enableBoldStyle === true) set("runos-bold", true);
	if (
		typeof raw.boldColor === "string" &&
		HEX_COLOR.test(raw.boldColor) &&
		!sameColor(raw.boldColor, DEFAULT_BOLD_COLOR)
	) {
		set("runos-bold-color@@light", raw.boldColor);
		set("runos-bold-color@@dark", raw.boldColor);
	}
	if (raw.boldGlow === false) set("runos-bold-glow", false);
	const glow = clampInt(raw.boldGlowSize, 0, 24);
	if (glow !== null && glow !== 8) set("runos-bold-glow-size", glow);

	return out;
}

/**
 * 1.10 之前的选项存在插件自己的 data.json 里，现在全部交给 Style Settings。
 * 首次在装了 Style Settings 的库里加载时把旧值搬过去，之后 data.json 只留
 * 一个迁移标记。Style Settings 里已经有本插件的值时不覆盖。
 */
export async function migrateLegacySettings(plugin: Plugin): Promise<void> {
	const raw = (await plugin.loadData()) as Record<string, unknown> | null;
	if (!raw || raw.migratedToStyleSettings === true) return;

	const host = internals(plugin.app).plugins?.getPlugin(STYLE_SETTINGS_ID) as
		| StyleSettingsPlugin
		| null
		| undefined;
	const manager = host?.settingsManager;
	if (!manager) return;

	const prefix = `${SECTION_ID}@@`;
	const alreadySet = Object.keys(manager.settings ?? {}).some((key) =>
		key.startsWith(prefix),
	);
	const values = alreadySet ? {} : collectLegacyValues(raw);
	if (Object.keys(values).length > 0) await manager.setSettings(values);

	await plugin.saveData({ migratedToStyleSettings: true });
}
