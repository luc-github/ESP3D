import { toast } from "../core/app";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Header, Stat } from "../core/ui";

const MAX_ROWS = 5;
const ORDER = { Strong: 0, Good: 1, Weak: 2 };

function Connected() {
    const w = printer.wifi;
    if (!w.connected) {
        return (
            <div class="card" style="flex-direction:row;align-items:center;gap:12px;border:1px solid var(--line)">
                <span style="width:48px;height:48px;border-radius:14px;background:var(--surface-3);color:var(--muted);display:grid;place-items:center">
                    <Icon name="wifi" size={24} />
                </span>
                <span class="col" style="gap:2px">
                    <span style="font-size:17px;font-weight:600">Not connected</span>
                    <span class="cap">Pick a network below</span>
                </span>
            </div>
        );
    }
    return (
        <div style="background:rgba(52,199,123,.12);border:1px solid rgba(52,199,123,.35);border-radius:22px;padding:16px;display:flex;flex-direction:column;gap:14px">
            <div style="display:flex;align-items:center;gap:12px">
                <span class="fill-green" style="width:48px;height:48px;border-radius:14px;display:grid;place-items:center">
                    <Icon name="wifi" size={24} />
                </span>
                <span class="col" style="gap:2px;flex:1">
                    <span style="font-size:17px;font-weight:600">{w.connected}</span>
                    <span style="font-size:13px;color:var(--green);font-weight:500">Connected · remote control on</span>
                </span>
            </div>
            <div class="grid-2">
                <Stat k="Local IP" v={w.ip} onBg />
                <Stat k="Serial number" v={printer.machine.serial} onBg />
            </div>
        </div>
    );
}

function Networks() {
    const w = printer.wifi;
    if (w.scanning) {
        return (
            <div class="card" style="flex:1;align-items:center;justify-content:center;color:var(--muted);font-size:14px">
                <span class="spin">
                    <Icon name="refresh" size={24} />
                </span>
                Scanning available WLAN…
            </div>
        );
    }
    const nets = [...w.networks].sort((a, b) => ORDER[a.quality] - ORDER[b.quality]).slice(0, MAX_ROWS);
    return (
        <>
            {nets.map((n) => {
                const on = n.name === w.connected;
                return (
                    <button
                        key={n.name}
                        onClick={() => {
                            if (on) return;
                            // The Wi-Fi password keyboard is not designed yet (DESIGN.md §9).
                            printer.connectWifi(n.name);
                            toast(`Connected to ${n.name}`);
                        }}
                        style={`height:56px;border-radius:16px;padding:0 14px;display:flex;align-items:center;gap:12px;${
                            on ? "background:var(--surface-selected);border:1px solid var(--green)" : "background:var(--surface);border:1px solid transparent"
                        }`}
                    >
                        <Icon name="wifi" size={20} style={`color:${n.quality === "Weak" ? "var(--muted)" : "var(--green)"}`} />
                        <span class="ellipsis" style="flex:1;text-align:left;font-size:15px;font-weight:500">
                            {n.name}
                        </span>
                        <span class="cap">{on ? "Connected" : n.quality}</span>
                        {n.locked && <Icon name="lock" size={16} style="color:var(--muted)" />}
                    </button>
                );
            })}
        </>
    );
}

export function NetworkScreen() {
    return (
        <div class="screen">
            <Header title="Wi-Fi" back="main">
                <button class="icon-btn" aria-label="Scan again" disabled={printer.wifi.scanning} onClick={() => printer.scanWifi()}>
                    <Icon name="refresh" size={20} />
                </button>
            </Header>
            <Connected />
            <div class="fill" style="display:flex;flex-direction:column;gap:8px;overflow:hidden">
                <span style="font-size:13px;color:var(--muted);font-weight:500;padding:0 4px">Available networks</span>
                <Networks />
            </div>
            <div style="background:var(--surface);border-radius:18px;padding:12px 14px;display:flex;align-items:center;gap:12px">
                <span class="chip-icon" style="width:40px;height:40px;border-radius:12px;background:var(--blue-tint-2);color:var(--blue)">
                    <Icon name="download" size={20} />
                </span>
                <span style="font-size:13px;color:var(--muted);line-height:1.4">
                    Send prints straight from Cura with the <span style="color:var(--text);font-weight:600">WiFi Helper</span> plugin.
                </span>
            </div>
        </div>
    );
}
