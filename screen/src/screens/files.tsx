import { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { go, link } from "../core/app";
import { duration, fileSize } from "../core/html";
import { Icon } from "../core/icons";
import { FileEntry, printer, StorageId } from "../core/printer";
import { Empty, Seg } from "../core/ui";

const PER_PAGE = 6;

function Thumb({ bg, color, children }: { bg: string; color: string; children: ComponentChildren }) {
    return (
        <span class="file-thumb" style={`width:52px;height:52px;border-radius:14px;background:${bg};color:${color};display:grid;place-items:center;flex:none`}>
            {children}
        </span>
    );
}

function Row({ f, onOpen }: { f: FileEntry; onOpen: () => void }) {
    const folder = f.type === "folder";
    const last = !folder && f.name === printer.lastPrinted;
    return (
        <button class={`file-row${last ? " last" : ""}`} onClick={onOpen}>
            {folder ? (
                <Thumb bg="var(--orange-tint-2)" color="var(--orange)">
                    <Icon name="folder" size={24} />
                </Thumb>
            ) : (
                <Thumb bg="var(--surface-3)" color="var(--blue)">
                    <Icon name="box" size={26} />
                </Thumb>
            )}
            <span class="col" style="flex:1;gap:3px">
                <span class="ellipsis" style="font-size:15px;font-weight:600">
                    {f.name}
                </span>
                <span class="cap ellipsis">{folder ? `Folder · ${f.children?.length ?? 0} files` : `${fileSize(f.size ?? 0)} · ${duration(f.duration ?? 0)}`}</span>
            </span>
            {folder && <Icon name="chevronRight" size={18} style="color:var(--muted)" />}
            {f.isNew && <span style="font-size:11px;font-weight:700;color:var(--on-red);background:var(--red);border-radius:6px;padding:3px 6px">NEW</span>}
            {last && <Icon name="play" size={18} style="color:var(--red)" />}
        </button>
    );
}

export function FilesScreen() {
    const [src, setSrc] = useState<StorageId>("sd");
    const [path, setPath] = useState<string[]>([]);
    const [page, setPage] = useState(0);
    const touchX = useRef<number | null>(null);

    let items = printer.storage[src];
    for (const name of path) items = items.find((f) => f.type === "folder" && f.name === name)?.children ?? [];
    const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    const p = Math.min(page, pages - 1);
    const turn = (d: number) => setPage(Math.max(0, Math.min(pages - 1, p + d)));
    const open = (f: FileEntry) => {
        if (f.type === "folder") {
            setPath([...path, f.name]);
            setPage(0);
        } else {
            printer.selectedFile = f;
            go("confirm");
        }
    };

    let list;
    if (src === "sd" && !printer.sdInserted) {
        list = (
            <Empty icon="sdCard" title="SD card removed">
                Insert a card to see its files
            </Empty>
        );
    } else if (!items.length) {
        list = <Empty title="This folder is empty" />;
    } else {
        const rows = items.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
        list = (
            <div class="fill" style={`display:grid;grid-template-rows:repeat(${PER_PAGE},minmax(0,1fr));gap:8px`}>
                {rows.map((f) => (
                    <Row key={f.name} f={f} onOpen={() => open(f)} />
                ))}
            </div>
        );
    }

    const pagerBtn = (d: number, label: string, enabled: boolean) => (
        <button
            aria-label={label}
            disabled={!enabled}
            onClick={() => turn(d)}
            style={`width:56px;height:52px;border-radius:16px;display:grid;place-items:center;${
                enabled && d > 0 ? "background:var(--text);color:var(--bg)" : "background:var(--surface-2);color:var(--muted)"
            }`}
        >
            <Icon name={d > 0 ? "chevronRight" : "back"} />
        </button>
    );

    return (
        <div
            class="screen"
            onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
                if (touchX.current === null) return;
                const dx = e.changedTouches[0].clientX - touchX.current;
                touchX.current = null;
                if (Math.abs(dx) > 60) turn(dx < 0 ? 1 : -1);
            }}
        >
            <div class="hdr">
                {path.length ? (
                    <button
                        class="icon-btn"
                        aria-label="Up one folder"
                        onClick={() => {
                            setPath(path.slice(0, -1));
                            setPage(0);
                        }}
                    >
                        <Icon name="back" />
                    </button>
                ) : (
                    <a href={link("main")} class="icon-btn" aria-label="Back">
                        <Icon name="back" />
                    </a>
                )}
                <h1>{path.length ? path[path.length - 1] : "Print"}</h1>
                <a href={link("recovery", { back: "files" })} class="icon-btn" aria-label="Last job">
                    <Icon name="history" size={20} />
                </a>
            </div>

            <Seg
                items={[
                    {
                        value: "sd",
                        label: (
                            <>
                                <Icon name="sdCard" size={18} />
                                SD card
                            </>
                        ),
                    },
                    {
                        value: "usb",
                        label: (
                            <>
                                <Icon name="usb" size={18} />
                                USB drive
                            </>
                        ),
                    },
                ]}
                value={src}
                onPick={(v) => {
                    setSrc(v);
                    setPath([]);
                    setPage(0);
                }}
                style="border-radius:14px;--seg-h:44px;--seg-fs:14px;--seg-r:11px"
            />

            {list}

            <div style="display:flex;align-items:center;gap:12px">
                {pagerBtn(-1, "Previous page", p > 0)}
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px">
                    <span style="display:flex;gap:6px">
                        {Array.from({ length: pages }, (_, i) => (
                            <span key={i} style={`width:${i === p ? 18 : 6}px;height:6px;border-radius:3px;background:${i === p ? "var(--text)" : "var(--disabled)"}`} />
                        ))}
                    </span>
                    <span class="cap">
                        Page {p + 1} of {pages} · {items.length} item{items.length === 1 ? "" : "s"}
                    </span>
                </div>
                {pagerBtn(1, "Next page", p < pages - 1)}
            </div>
        </div>
    );
}
