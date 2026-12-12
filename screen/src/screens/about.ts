import { Screen } from "../core/app";
import { esc } from "../core/html";
import { icon } from "../core/icons";
import { printer } from "../core/printer";
import { header } from "../core/ui";

export class AboutScreen extends Screen {
    actions = {
        restart: async () => {
            const ok = await this.app.confirm({
                title: "Restart the screen?",
                body: "The printer keeps running. The screen reconnects in a few seconds.",
                confirmLabel: "Restart",
            });
            if (ok) this.app.toast("Restarting…");
        },
    };

    render() {
        const m = printer.machine;
        const row = (k: string, v: string, style = "") =>
            `<div class="list-row" style="height:48px;justify-content:space-between"><span>${k}</span><span style="font-family:var(--font-mono);font-size:14px;color:var(--text-2);text-align:right;${style}">${esc(v)}</span></div>`;
        const step = (n: number, html: string) =>
            `<div style="display:flex;gap:12px;align-items:center"><span style="width:28px;height:28px;border-radius:9px;background:var(--blue-tint-2);color:var(--blue);font-size:13px;font-weight:700;display:grid;place-items:center;flex:none">${n}</span><span style="font-size:14px;color:var(--text-2)">${html}</span></div>`;

        return `
<div class="screen">
  ${header("About this screen", this.back("tools"))}

  <div class="fill" style="display:flex;flex-direction:column;gap:14px">
    <div style="display:flex;align-items:center;gap:14px;padding:6px 4px">
      <span style="width:64px;height:64px;border-radius:18px;background:var(--surface);border:1px solid var(--line);display:grid;place-items:center;color:var(--blue)">${icon("monitor", 30)}</span>
      <span class="col" style="gap:2px"><span style="font-size:20px;font-weight:700">${esc(m.model)}</span><span style="font-size:13px;color:var(--muted)">${esc(m.description)}</span></span>
    </div>

    <div class="list">
      ${row("Screen version", m.screenVersion)}
      ${row("Printer firmware", m.firmware)}
      ${row("Serial number", m.serial)}
      ${row("Maker", m.maker, "font-family:var(--font-ui);font-size:13px")}
      ${row("Updates", m.updates, "color:var(--blue)")}
    </div>

    <div class="card">
      <span style="font-size:15px;font-weight:600">How to update</span>
      ${step(1, `Copy <span style="font-family:var(--font-mono);color:var(--text)">UPDATE.BIN</span> to an SD card`)}
      ${step(2, "Insert the card into the touch screen")}
      ${step(3, "Restart the screen")}
    </div>
  </div>

  <button class="btn btn-blue" style="font-size:16px" data-action="restart">${icon("refresh", 20)}Restart screen</button>
</div>`;
    }
}
