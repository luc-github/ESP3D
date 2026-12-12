import { link, Screen } from "../core/app";
import { esc } from "../core/html";
import { icon, IconName } from "../core/icons";
import { printer } from "../core/printer";
import { header } from "../core/ui";

interface Tool {
    label: string;
    sub: string;
    icon: IconName;
    bg: string;
    fill: string;
    route?: string;
    action?: string;
}

export class ToolsScreen extends Screen {
    actions = {
        macros: () => this.app.toast("G-code groups are not designed yet"),
        offline: () => this.app.toast("Offline mode is not designed yet"),
        powerOff: async () => {
            const ok = await this.app.confirm({
                title: "Power off the printer?",
                body: "It turns off once the nozzle has cooled below 50°.",
                confirmLabel: "Power off",
                danger: true,
            });
            if (!ok) return;
            printer.coolDown();
            printer.send("M81");
            this.app.toast("Powering off after cool-down");
        },
    };

    render() {
        const m = printer.machine;
        const tools: Tool[] = [
            { label: "Leveling", sub: "Guided, 5 points", icon: "leveling", bg: "bg-orange-tint", fill: "fill-orange", route: "leveling" },
            { label: "Endstops", sub: "Live switch state", icon: "endstop", bg: "bg-green-tint", fill: "fill-green", route: "endstops" },
            { label: "G-code", sub: "Console & echo", icon: "terminal", bg: "bg-blue-tint", fill: "fill-blue", route: "console" },
            { label: "G-code groups", sub: "Saved macros", icon: "layers", bg: "bg-orange-tint", fill: "fill-orange", action: "macros" },
            { label: "Offline mode", sub: "Print from screen SD", icon: "printer", bg: "bg-blue-tint", fill: "fill-blue", action: "offline" },
            { label: "Settings", sub: "Machine & screen", icon: "sliders", bg: "bg-green-tint", fill: "fill-green", route: "settings" },
            { label: "About", sub: `Screen ${m.screenVersion} · ${m.firmware}`, icon: "info", bg: "bg-surface", fill: "fill-neutral", route: "about" },
            { label: "Power off", sub: "After nozzle cools", icon: "power", bg: "bg-red-tint", fill: "fill-red", action: "powerOff" },
        ];
        const tile = (t: Tool) => {
            const inner = `<span class="chip-icon ${t.fill}">${icon(t.icon)}</span><span class="tile-text"><span class="tile-label" style="font-size:16px">${esc(t.label)}</span><span class="cap opt">${esc(t.sub)}</span></span>`;
            return t.route
                ? `<a href="${link(t.route, { back: "tools" })}" class="tile ${t.bg}">${inner}</a>`
                : `<button data-action="${t.action}" class="tile ${t.bg}">${inner}</button>`;
        };
        return `
<div class="screen">
  ${header("Tools", "main")}
  <div class="fill" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr));gap:12px">
    ${tools.map(tile).join("")}
  </div>
</div>`;
    }
}
