/* Shared building blocks (DESIGN.md §5). */
import { ComponentChildren } from "preact";
import { link } from "./app";
import { cls } from "./html";
import { Icon } from "./icons";

/** Header: back link (or ✕) + title + optional right-hand content. */
export function Header({
    title,
    back,
    close,
    children,
}: {
    title: string;
    back?: string;
    close?: boolean;
    children?: ComponentChildren;
}) {
    return (
        <div class="hdr">
            {back && (
                <a href={link(back)} class="icon-btn" aria-label={close ? "Cancel" : "Back"}>
                    <Icon name={close ? "close" : "back"} size={close ? 20 : 22} />
                </a>
            )}
            <h1>{title}</h1>
            {children}
        </div>
    );
}

/** On/off switch. size: "" (52x30), "sm" (48x28), "xs" (44x26). */
export function Toggle({
    on,
    onClick,
    label,
    size = "",
}: {
    on: boolean;
    onClick?: () => void;
    label: string;
    size?: "" | "sm" | "xs";
}) {
    return (
        <button class={cls("switch", size, on && "on")} role="switch" aria-checked={on} aria-label={label} onClick={onClick}>
            <span />
        </button>
    );
}

export interface SegItem<T extends string | number> {
    value: T;
    label: ComponentChildren;
}

/** Segmented control. */
export function Seg<T extends string | number>({
    items,
    value,
    onPick,
    class: extra,
    style,
}: {
    items: SegItem<T>[];
    value: T;
    onPick: (v: T) => void;
    class?: string;
    style?: string;
}) {
    return (
        <div class={cls("seg", extra)} role="radiogroup" style={style}>
            {items.map((it) => (
                <button
                    key={it.value}
                    class={cls(it.value === value && "on")}
                    role="radio"
                    aria-checked={it.value === value}
                    onClick={() => onPick(it.value)}
                >
                    {it.label}
                </button>
            ))}
        </div>
    );
}

/** Small stat cell: label over a mono value. */
export function Stat({ k, v, onBg, color }: { k: string; v: string; onBg?: boolean; color?: string }) {
    return (
        <div class={cls("stat", onBg && "on-bg")}>
            <span class="k">{k}</span>
            <span class="v" style={color && `color:${color}`}>
                {v}
            </span>
        </div>
    );
}

export function ProgressBar({ pct, color }: { pct: number; color: string }) {
    return (
        <div class="bar">
            <div style={`width:${Math.max(0, Math.min(100, pct))}%;background:${color}`} />
        </div>
    );
}

/** Card shown when a screen has nothing to show. */
export function Empty({ icon, title, children }: { icon?: Parameters<typeof Icon>[0]["name"]; title: string; children?: ComponentChildren }) {
    return (
        <div class="fill card empty">
            {icon && <Icon name={icon} size={40} />}
            <span class="empty-title">{title}</span>
            {children && <span style="font-size:14px;max-width:280px;line-height:1.45">{children}</span>}
        </div>
    );
}

/** The 3D-box placeholder used when a file has no slicer thumbnail. */
export function ModelPreview({ label }: { label: string }) {
    const s = { stroke: "#5B9BFF", "stroke-width": 1.5 };
    return (
        <svg viewBox="0 0 200 160" style="width:72%;height:80%" role="img" aria-label={label}>
            <path d="M20 130l80 24 80-24-80-24z" fill="#1E2530" stroke="#2C3440" stroke-width="1.5" />
            <path d="M60 118V58l40-14 40 14v60l-40 14z" fill="#2B3D5E" {...s} />
            <path d="M60 58l40 14 40-14M100 72v60" {...s} />
            <path d="M60 58l40-14 40 14-40 14z" fill="#3A5585" {...s} />
            <path d="M100 72l40-14v60l-40 14z" fill="#22324D" />
            <path d="M100 72l40-14v60l-40 14z" {...s} />
        </svg>
    );
}
