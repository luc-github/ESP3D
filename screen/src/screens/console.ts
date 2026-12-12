import { Screen } from "../core/app";
import { esc } from "../core/html";
import { icon } from "../core/icons";
import { printer } from "../core/printer";
import { header } from "../core/ui";

const CHIPS: Array<[string, string]> = [
    ["G28", "Home all"],
    ["M114", "Position"],
    ["M105", "Temps"],
    ["M119", "Endstops"],
    ["M503", "Settings"],
    ["M115", "Firmware"],
];

const COLORS = { cmd: "var(--log-cmd)", ok: "var(--log-ok)", warn: "var(--log-warn)" };

export class ConsoleScreen extends Screen<{ draft: string }> {
    protected initialState() {
        return { draft: "" };
    }

    private run(cmd: string) {
        if (!cmd.trim()) return;
        printer.send(cmd);
    }

    actions = {
        // Typing only updates the draft; no re-render needed.
        type: (el: HTMLElement) => {
            this.state.draft = (el as HTMLInputElement).value;
        },
        send: () => {
            this.run(this.state.draft);
            const input = this.app.root.querySelector<HTMLInputElement>("#gcode-input");
            if (input) input.value = "";
            this.setState({ draft: "" });
        },
        chip: (el: HTMLElement) => this.run(el.dataset.arg!),
        clear: () => printer.clearLog(),
    };

    render() {
        return `
<div class="screen">
  ${header("G-code console", this.back("tools"), `<button class="text-btn" data-action="clear">Clear</button>`)}

  <div class="fill console-log" role="log" aria-live="polite">
    ${printer.log.map((l) => `<span style="color:${COLORS[l.kind]}">${esc(l.text)}</span>`).join("")}
  </div>

  <div class="grid-3">
    ${CHIPS.map(
        ([code, label]) =>
            `<button data-action="chip" data-arg="${code}" style="height:52px;border-radius:14px;background:var(--surface);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px">
        <span class="mono" style="font-size:14px;color:var(--orange)">${code}</span>
        <span class="micro">${label}</span>
      </button>`
    ).join("")}
  </div>

  <div style="display:flex;gap:8px">
    <label style="flex:1;height:56px;border-radius:18px;background:var(--surface);border:1px solid var(--line-strong);display:flex;align-items:center;gap:8px;padding:0 14px">
      <span class="mono" style="color:var(--orange)">&gt;</span>
      <input id="gcode-input" aria-label="G-code command" value="${esc(this.state.draft)}" data-input="type" data-enter="send" placeholder="Type a command, e.g. G28" autocomplete="off" autocapitalize="characters" spellcheck="false" style="flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--text);font-family:var(--font-mono);font-size:15px;text-transform:uppercase">
    </label>
    <button data-action="send" aria-label="Send command" class="btn btn-orange" style="width:56px">${icon("send")}</button>
  </div>
</div>`;
    }
}
