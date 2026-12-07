export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export const HEADING_LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4, 5, 6];

/** 单级标题的整行底色：浅色 / 深色主题各一个 */
export interface HeadingBlockStyle {
	/** 浅色主题用，hex（可带 alpha） */
	light: string;
	/** 深色主题用，hex（可带 alpha） */
	dark: string;
}

const BASE_COLOR = "#2d4f76";

/** 级别越深越淡（alpha 字节），与主题那种「比正文重一点」的分量接近 */
const ALPHA_BY_LEVEL: Record<string, string> = {
	"1": "40",
	"2": "36",
	"3": "2e",
	"4": "26",
	"5": "20",
	"6": "1a",
};

export const DEFAULT_BLOCK_STYLES: Record<string, HeadingBlockStyle> =
	Object.fromEntries(
		HEADING_LEVELS.map((level) => {
			const color = `${BASE_COLOR}${ALPHA_BY_LEVEL[String(level)]}`;
			return [String(level), { light: color, dark: color }];
		}),
	);

export function defaultBlockStyle(level: HeadingLevel): HeadingBlockStyle {
	return { ...DEFAULT_BLOCK_STYLES[String(level)] };
}

/** 深拷贝一份默认配色，避免把共享的默认对象改脏 */
export function cloneDefaultBlockStyles(): Record<string, HeadingBlockStyle> {
	return Object.fromEntries(
		Object.entries(DEFAULT_BLOCK_STYLES).map(([key, value]) => [
			key,
			{ ...value },
		]),
	);
}

/** `#abc` / `#aabbcc` / `#aabbccdd` 都能吃 */
export function parseHexColor(
	value: string,
): { r: number; g: number; b: number; a: number | null } | null {
	const match = /^#?([0-9a-f]{3,8})$/i.exec(value.trim());
	if (!match) return null;

	const raw = match[1];
	const full =
		raw.length === 3
			? raw
					.split("")
					.map((ch) => ch + ch)
					.join("")
			: raw.slice(0, 8);
	if (full.length !== 6 && full.length !== 8) return null;

	return {
		r: Number.parseInt(full.slice(0, 2), 16),
		g: Number.parseInt(full.slice(2, 4), 16),
		b: Number.parseInt(full.slice(4, 6), 16),
		a: full.length === 8 ? Number.parseInt(full.slice(6, 8), 16) / 255 : null,
	};
}

/** 给 `<input type="color">` 用：永远 6 位、带 # */
export function toHex6(value: string): string {
	const parsed = parseHexColor(value);
	if (!parsed) return "#000000";
	const hex = (n: number) => n.toString(16).padStart(2, "0");
	return `#${hex(parsed.r)}${hex(parsed.g)}${hex(parsed.b)}`;
}

/** 取 alpha 字节（"40" 这种两位十六进制） */
export function alphaByte(value: string): string {
	const parsed = parseHexColor(value);
	if (!parsed || parsed.a === null) return "ff";
	return Math.round(parsed.a * 255)
		.toString(16)
		.padStart(2, "0");
}

/**
 * 取色器只给 6 位，透明度存在原值的 alpha 里 —— 换色时保留它，
 * 不让用户点一下颜色就把半透明变成实心。
 */
export function withPreservedAlpha(nextHex6: string, previous: string): string {
	return `${toHex6(nextHex6)}${alphaByte(previous)}`;
}

/** hex（可带 alpha）→ 可直接写进 CSS 的 rgba() */
export function resolveBlockBackground(hex: string): string {
	const parsed = parseHexColor(hex);
	if (!parsed) return "transparent";
	const alpha = parsed.a ?? 1;
	return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${Number(alpha.toFixed(3))})`;
}

/**
 * 补齐/迁移 `blockStyles`：
 * - 旧格式的单色 `{ color, opacity }` → 浅深两色，alpha 由 opacity 换算；
 * - 缺级用默认值兜。
 */
export function ensureBlockStyles(
	raw: Record<string, unknown>,
): Record<string, HeadingBlockStyle> {
	const legacyColor =
		typeof raw.blockBackgroundColor === "string"
			? raw.blockBackgroundColor
			: null;
	const stored = (raw.blockStyles ?? {}) as Record<string, unknown>;

	const out: Record<string, HeadingBlockStyle> = {};
	for (const level of HEADING_LEVELS) {
		const key = String(level);
		const fallback = defaultBlockStyle(level);
		const current = (stored[key] ?? {}) as Record<string, unknown>;

		if (typeof current.light === "string" && typeof current.dark === "string") {
			out[key] = { light: current.light, dark: current.dark };
			continue;
		}

		// 老格式：单色 + 不透明度
		const sourceColor =
			typeof current.color === "string"
				? current.color
				: (legacyColor ?? null);
		if (sourceColor) {
			const opacity = typeof current.opacity === "number" ? current.opacity : 20;
			const alpha = Math.round((opacity / 100) * 255)
				.toString(16)
				.padStart(2, "0");
			const merged = `${toHex6(sourceColor)}${alpha}`;
			out[key] = { light: merged, dark: merged };
			continue;
		}

		out[key] = fallback;
	}
	return out;
}
