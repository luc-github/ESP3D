import { ComponentChildren } from "preact";
import { backOf, confirm, ScreenProps, toast } from "../core/app";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Header } from "../core/ui";

function Row({ k, v, style = "" }: { k: string; v: string; style?: string }) {
    return (
        <div class="list-row" style="height:48px;justify-content:space-between">
            <span>{k}</span>
            <span style={`font-family:var(--font-mono);font-size:14px;color:var(--text-2);text-align:right;${style}`}>{v}</span>
        </div>
    );
}

function Step({ n, children }: { n: number; children: ComponentChildren }) {
    return (
        <div style="display:flex;gap:12px;align-items:center">
            <span style="width:28px;height:28px;border-radius:9px;background:var(--blue-tint-2);color:var(--blue);font-size:13px;font-weight:700;display:grid;place-items:center;flex:none">
                {n}
            </span>
            <span style="font-size:14px;color:var(--text-2)">{children}</span>
        </div>
    );
}

async function restart() {
    const ok = await confirm({
        title: "Restart the screen?",
        body: "The printer keeps running. The screen reconnects in a few seconds.",
        confirmLabel: "Restart",
    });
    if (ok) toast("Restarting…");
}

export function AboutScreen({ params }: ScreenProps) {
    const m = printer.machine;
    return (
        <div class="screen">
            <Header title="About this screen" back={backOf(params, "tools")} />

            <div class="fill" style="display:flex;flex-direction:column;gap:14px">
                <div style="display:flex;align-items:center;gap:14px;padding:6px 4px">
                    <span style="width:64px;height:64px;border-radius:18px;background:var(--surface);border:1px solid var(--line);display:grid;place-items:center;color:var(--blue)">
                        <Icon name="monitor" size={30} />
                    </span>
                    <span class="col" style="gap:2px">
                        <span style="font-size:20px;font-weight:700">{m.model}</span>
                        <span style="font-size:13px;color:var(--muted)">{m.description}</span>
                    </span>
                </div>

                <div class="list">
                    <Row k="Screen version" v={m.screenVersion} />
                    <Row k="Printer firmware" v={m.firmware} />
                    <Row k="Serial number" v={m.serial} />
                    <Row k="Maker" v={m.maker} style="font-family:var(--font-ui);font-size:13px" />
                    <Row k="Updates" v={m.updates} style="color:var(--blue)" />
                </div>

                <div class="card">
                    <span style="font-size:15px;font-weight:600">How to update</span>
                    <Step n={1}>
                        Copy <span style="font-family:var(--font-mono);color:var(--text)">UPDATE.BIN</span> to an SD card
                    </Step>
                    <Step n={2}>Insert the card into the touch screen</Step>
                    <Step n={3}>Restart the screen</Step>
                </div>
            </div>

            <button class="btn btn-blue" style="font-size:16px" onClick={restart}>
                <Icon name="refresh" size={20} />
                Restart screen
            </button>
        </div>
    );
}
