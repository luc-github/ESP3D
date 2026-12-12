import { link, Screen } from "../core/app";
import { duration, esc, fileSize } from "../core/html";
import { icon } from "../core/icons";
import { FileEntry, printer, StorageId } from "../core/printer";
import { segmented } from "../core/ui";

const PER_PAGE = 6;

interface State {
    src: StorageId;
    path: string[];
    page: number;
}

export class FilesScreen extends Screen<State> {
    private touchX: number | null = null;
    private onTouchStart = (ev: TouchEvent) => {
        this.touchX = ev.touches[0].clientX;
    };
    private onTouchEnd = (ev: TouchEvent) => {
        if (this.touchX === null) return;
        const dx = ev.changedTouches[0].clientX - this.touchX;
        this.touchX = null;
        if (Math.abs(dx) > 60) this.turn(dx < 0 ? 1 : -1);
    };

    protected initialState(): State {
        return { src: "sd", path: [], page: 0 };
    }

    mount() {
        this.app.root.addEventListener("touchstart", this.onTouchStart, { passive: true });
        this.app.root.addEventListener("touchend", this.onTouchEnd);
    }

    unmount() {
        this.app.root.removeEventListener("touchstart", this.onTouchStart);
        this.app.root.removeEventListener("touchend", this.onTouchEnd);
    }

    private items(): FileEntry[] {
        let list = printer.storage[this.state.src];
        for (const name of this.state.path) {
            list = list.find((f) => f.type === "folder" && f.name === name)?.children ?? [];
        }
        return list;
    }

    private pages(): number {
        return Math.max(1, Math.ceil(this.items().length / PER_PAGE));
    }

    private turn(d: number) {
        const page = Math.max(0, Math.min(this.pages() - 1, this.state.page + d));
        if (page !== this.state.page) this.setState({ page });
    }

    actions = {
        src: (el: HTMLElement) => this.setState({ src: el.dataset.arg as StorageId, path: [], page: 0 }),
        up: () => this.setState({ path: this.state.path.slice(0, -1), page: 0 }),
        prev: () => this.turn(-1),
        next: () => this.turn(1),
        open: (el: HTMLElement) => {
            const f = this.items()[Number(el.dataset.arg)];
            if (!f) return;
            if (f.type === "folder") {
                this.setState({ path: [...this.state.path, f.name], page: 0 });
            } else {
                printer.selectedFile = f;
                this.app.go("confirm");
            }
        },
    };

    private row(f: FileEntry, index: number): string {
        const common = `data-action="open" data-arg="${index}"`;
        const text = (title: string, sub: string) =>
            `<span class="col" style="flex:1;gap:3px"><span class="ellipsis" style="font-size:15px;font-weight:600">${esc(title)}</span><span class="cap ellipsis">${esc(sub)}</span></span>`;
        const thumb = (bg: string, color: string, ic: string) =>
            `<span style="width:52px;height:52px;border-radius:14px;background:${bg};color:${color};display:grid;place-items:center;flex:none" class="file-thumb">${ic}</span>`;

        if (f.type === "folder") {
            return `<button class="file-row" ${common}>
        ${thumb("var(--orange-tint-2)", "var(--orange)", icon("folder", 24))}
        ${text(f.name, `Folder · ${f.children?.length ?? 0} files`)}
        ${icon("chevronRight", 18, "color:var(--muted)")}
      </button>`;
        }
        const last = f.name === printer.lastPrinted;
        return `<button class="file-row${last ? " last" : ""}" ${common}>
        ${thumb("var(--surface-3)", "var(--blue)", icon("box", 26))}
        ${text(f.name, `${fileSize(f.size ?? 0)} · ${duration(f.duration ?? 0)}`)}
        ${f.isNew ? `<span style="font-size:11px;font-weight:700;color:var(--on-red);background:var(--red);border-radius:6px;padding:3px 6px">NEW</span>` : ""}
        ${last ? icon("play", 18, "color:var(--red)") : ""}
      </button>`;
    }

    private list(): string {
        if (this.state.src === "sd" && !printer.sdInserted) {
            return `<div class="fill card" style="align-items:center;justify-content:center;text-align:center;color:var(--muted)">
        ${icon("sdCard", 40)}
        <span style="font-size:17px;font-weight:600;color:var(--text)">SD card removed</span>
        <span style="font-size:14px">Insert a card to see its files</span>
      </div>`;
        }
        const items = this.items();
        if (items.length === 0) {
            return `<div class="fill card" style="align-items:center;justify-content:center;color:var(--muted);font-size:14px">This folder is empty</div>`;
        }
        const start = this.state.page * PER_PAGE;
        const rows = items.slice(start, start + PER_PAGE).map((f, i) => this.row(f, start + i));
        // Keep 6 equal rows so the list never jumps on the last page.
        while (rows.length < PER_PAGE) rows.push("<span></span>");
        return `<div class="fill" style="display:grid;grid-template-rows:repeat(${PER_PAGE},minmax(0,1fr));gap:8px">${rows.join("")}</div>`;
    }

    private pager(): string {
        const pages = this.pages();
        const page = Math.min(this.state.page, pages - 1);
        const count = this.items().length;
        const dots = Array.from({ length: pages }, (_, i) =>
            i === page
                ? `<span style="width:18px;height:6px;border-radius:3px;background:var(--text)"></span>`
                : `<span style="width:6px;height:6px;border-radius:3px;background:var(--disabled)"></span>`
        ).join("");
        const btn = (action: string, label: string, ic: "back" | "chevronRight", enabled: boolean) =>
            `<button data-action="${action}" aria-label="${label}"${enabled ? "" : " disabled"} style="width:56px;height:52px;border-radius:16px;display:grid;place-items:center;${enabled && action === "next" ? "background:var(--text);color:var(--bg)" : "background:var(--surface-2);color:var(--muted)"}">${icon(ic)}</button>`;
        return `<div style="display:flex;align-items:center;gap:12px">
      ${btn("prev", "Previous page", "back", page > 0)}
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px">
        <span style="display:flex;gap:6px">${dots}</span>
        <span class="cap">Page ${page + 1} of ${pages} · ${count} item${count === 1 ? "" : "s"}</span>
      </div>
      ${btn("next", "Next page", "chevronRight", page < pages - 1)}
    </div>`;
    }

    render() {
        const inFolder = this.state.path.length > 0;
        const title = inFolder ? this.state.path[this.state.path.length - 1] : "Print";
        const back = inFolder
            ? `<button class="icon-btn" data-action="up" aria-label="Up one folder">${icon("back")}</button>`
            : `<a href="${link("main")}" class="icon-btn" aria-label="Back">${icon("back")}</a>`;
        return `
<div class="screen">
  <div class="hdr">
    ${back}
    <h1>${esc(title)}</h1>
    <a href="${link("recovery", { back: "files" })}" class="icon-btn" aria-label="Last job">${icon("history", 20)}</a>
  </div>

  ${segmented(
      [
          { label: "SD card", value: "sd", html: `${icon("sdCard", 18)}SD card` },
          { label: "USB drive", value: "usb", html: `${icon("usb", 18)}USB drive` },
      ],
      this.state.src,
      "src",
      "",
      "border-radius:14px;--seg-h:44px;--seg-fs:14px;--seg-r:11px"
  )}

  ${this.list()}
  ${this.pager()}
</div>`;
    }
}
