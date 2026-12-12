/** Escape a value for use in HTML text or a quoted attribute. */
export function esc(value: unknown): string {
    return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

const ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

/** Join class names, skipping falsy ones. */
export function cls(...names: Array<string | false | null | undefined>) {
    return names.filter(Boolean).join(" ");
}

/** Render a list with a template function. */
export function each<T>(list: readonly T[], tpl: (item: T, i: number) => string) {
    return list.map(tpl).join("");
}

export function clamp(v: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, v));
}

/** Round to a number of decimals without floating-point noise. */
export function round(v: number, dp = 0): number {
    const f = 10 ** dp;
    return Math.round(v * f) / f;
}

/** 1424 s -> "00:23:44" */
export function hms(totalSeconds: number): string {
    const s = Math.max(0, Math.floor(totalSeconds));
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** 6720 s -> "1 h 52 m", 840 s -> "14 m" */
export function duration(totalSeconds: number): string {
    const m = Math.max(0, Math.round(totalSeconds / 60));
    const h = Math.floor(m / 60);
    return h > 0 ? `${h} h ${m % 60} m` : `${m} m`;
}

/** 2516582 -> "2.4 MB", 911360 -> "890 KB" */
export function fileSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${round(bytes / 1024 / 1024, 1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
}
