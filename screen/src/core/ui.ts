/* Shared building blocks (DESIGN.md §5). Each returns an HTML string. */
import { link } from "./app";
import { cls, esc, each } from "./html";
import { icon, IconName } from "./icons";

/** Header: back link + title + optional right-hand content. */
export function header(title: string, backRoute: string | null, right = "", backIcon: IconName = "back") {
    const back = backRoute
        ? `<a href="${link(backRoute)}" class="icon-btn" aria-label="${backIcon === "close" ? "Cancel" : "Back"}">${icon(backIcon, backIcon === "close" ? 20 : 22)}</a>`
        : "";
    return `<div class="hdr">${back}<h1>${esc(title)}</h1>${right}</div>`;
}

/** On/off switch. size: "" (52x30), "sm" (48x28), "xs" (44x26). */
export function toggle(on: boolean, action: string, label: string, size: "" | "sm" | "xs" = "", arg = "") {
    return `<button class="${cls("switch", size, on && "on")}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-action="${action}"${arg ? ` data-arg="${esc(arg)}"` : ""}><span></span></button>`;
}

export interface SegItem {
    label: string;
    value: string;
    html?: string;
}

/** Segmented control. Clicking an item calls `action` with data-arg = value. */
export function segmented(items: SegItem[], selected: string, action: string, extraClass = "", style = "") {
    return `<div class="${cls("seg", extraClass)}" role="radiogroup"${style ? ` style="${style}"` : ""}>${each(
        items,
        (it) =>
            `<button class="${cls(it.value === selected && "on")}" role="radio" aria-checked="${it.value === selected}" data-action="${action}" data-arg="${esc(it.value)}">${it.html ?? esc(it.label)}</button>`
    )}</div>`;
}

/** Small stat cell: label over a mono value. */
export function stat(label: string, value: string, opts: { onBg?: boolean; color?: string } = {}) {
    return `<div class="${cls("stat", opts.onBg && "on-bg")}"><span class="k">${esc(label)}</span><span class="v"${opts.color ? ` style="color:${opts.color}"` : ""}>${esc(value)}</span></div>`;
}

export function progressBar(pct: number, color: string) {
    return `<div class="bar"><div style="width:${Math.max(0, Math.min(100, pct))}%;background:${color}"></div></div>`;
}

/** The 3D-box placeholder used when a file has no slicer thumbnail. */
export function modelPreview(label: string) {
    return `<svg viewBox="0 0 200 160" style="width:72%;height:80%" role="img" aria-label="${esc(label)}">
  <path d="M20 130l80 24 80-24-80-24z" fill="#1E2530" stroke="#2C3440" stroke-width="1.5"/>
  <path d="M60 118V58l40-14 40 14v60l-40 14z" fill="#2B3D5E" stroke="#5B9BFF" stroke-width="1.5"/>
  <path d="M60 58l40 14 40-14M100 72v60" stroke="#5B9BFF" stroke-width="1.5"/>
  <path d="M60 58l40-14 40 14-40 14z" fill="#3A5585" stroke="#5B9BFF" stroke-width="1.5"/>
  <path d="M100 72l40-14v60l-40 14z" fill="#22324D"/>
  <path d="M100 72l40-14v60l-40 14z" stroke="#5B9BFF" stroke-width="1.5"/>
</svg>`;
}
