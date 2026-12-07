export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export const HEADING_LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4, 5, 6];

/** 单级标题的整行底色 */
export interface HeadingBlockStyle {
	/** hex 颜色，允许 #rgb / #rrggbb / #rrggbbaa */
	color: string;
	/** 0~100；颜色自带 alpha 时以颜色为准 */
	opacity: number;
}

/** 默认底色：同一色相，级别越深越淡，接近主题那种「比正文重一点」的分量 */
export const DEFAULT_BLOCK_STYLES: Record<string, HeadingBlockStyle> = {
	"1": { color: "#2d4f76", opacity: 22 },
	"2": { color: "#2d4f76", opacity: 18 },
	"3": { color: "#2d4f76", opacity: 15 },
	"4": { color: "#2d4f76", opacity: 12 },
	"5": { color: "#2d4f76", opacity: 10 },
	"6": { color: "#2d4f76", opacity: 8 },
};

export function defaultBlockStyle(level: HeadingLevel): HeadingBlockStyle {
	return { ...DEFAULT_BLOCK_STYLES[String(level)] };
}

/** `#abc` / `#aabbcc` / `#aabbccdd` 都能吃；返回 [r,g,b,a?] */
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

/** 颜色 + 不透明度 → 可直接写进 CSS 的 rgba() */
export function resolveBlockBackground(style: HeadingBlockStyle): string {
	const parsed = parseHexColor(style.color);
	if (!parsed) return "transparent";

	const alpha =
		parsed.a ?? Math.min(100, Math.max(0, style.opacity)) / 100;

	return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${Number(alpha.toFixed(3))})`;
}

/**
 * 补齐/迁移 `blockStyles`：缺级用默认值兜；1.1.0 的单一
 * `blockBackgroundColor` / `blockBackgroundOpacity` 迁移到全部级别。
 */
export function ensureBlockStyles(
	raw: Record<string, unknown>,
): Record<string, HeadingBlockStyle> {
	const legacyColor =
		typeof raw.blockBackgroundColor === "string"
			? raw.blockBackgroundColor
			: null;
	const legacyOpacity =
		typeof raw.blockBackgroundOpacity === "number"
			? raw.blockBackgroundOpacity
			: null;
	const stored = (raw.blockStyles ?? {}) as Record<
		string,
		Partial<HeadingBlockStyle>
	>;

	const out: Record<string, HeadingBlockStyle> = {};
	for (const level of HEADING_LEVELS) {
		const key = String(level);
		const fallback = defaultBlockStyle(level);
		const current = stored[key] ?? {};
		out[key] = {
			color:
				typeof current.color === "string" && current.color.trim()
					? current.color
					: (legacyColor ?? fallback.color),
			opacity:
				typeof current.opacity === "number"
					? current.opacity
					: (legacyOpacity ?? fallback.opacity),
		};
	}
	return out;
}
