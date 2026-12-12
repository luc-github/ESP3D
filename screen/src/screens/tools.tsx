import { confirm, link, toast } from "../core/app";
import { Icon, IconName } from "../core/icons";
import { printer } from "../core/printer";
import { Header } from "../core/ui";

async function powerOff() {
    const ok = await confirm({
        title: "Power off the printer?",
        body: "It turns off once the nozzle has cooled below 50°.",
        confirmLabel: "Power off",
        danger: true,
    });
    if (!ok) return;
    printer.coolDown();
    printer.send("M81");
    toast("Powering off after cool-down");
}

/** [label, sub, icon, accent, route or action] */
type Tool = [string, string, IconName, string, string | (() => void)];

export function ToolsScreen() {
    const m = printer.machine;
    const tools: Tool[] = [
        ["Leveling", "Guided, 5 points", "leveling", "orange", "leveling"],
        ["Endstops", "Live switch state", "endstop", "green", "endstops"],
        ["G-code", "Console & echo", "terminal", "blue", "console"],
        ["G-code groups", "Saved macros", "layers", "orange", () => toast("G-code groups are not designed yet")],
        ["Offline mode", "Print from screen SD", "printer", "blue", () => toast("Offline mode is not designed yet")],
        ["Settings", "Machine & screen", "sliders", "green", "settings"],
        ["About", `Screen ${m.screenVersion} · ${m.firmware}`, "info", "", "about"],
        ["Power off", "After nozzle cools", "power", "red", powerOff],
    ];
    return (
        <div class="screen">
            <Header title="Tools" back="main" />
            <div class="fill" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr));gap:12px">
                {tools.map(([label, sub, icon, accent, to]) => {
                    const inner = (
                        <>
                            <span class={`chip-icon ${accent ? "fill-" + accent : "fill-neutral"}`}>
                                <Icon name={icon} />
                            </span>
                            <span class="tile-text">
                                <span class="tile-label" style="font-size:16px">
                                    {label}
                                </span>
                                <span class="cap opt">{sub}</span>
                            </span>
                        </>
                    );
                    const bg = `tile ${accent ? `bg-${accent}-tint` : "bg-surface"}`;
                    return typeof to === "string" ? (
                        <a key={label} href={link(to, { back: "tools" })} class={bg}>
                            {inner}
                        </a>
                    ) : (
                        <button key={label} class={bg} onClick={to}>
                            {inner}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
