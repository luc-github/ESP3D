import { useRef, useState } from "preact/hooks";
import { backOf, ScreenProps } from "../core/app";
import { Icon } from "../core/icons";
import { printer } from "../core/printer";
import { Header } from "../core/ui";

const CHIPS: Array<[string, string]> = [
    ["G28", "Home all"],
    ["M114", "Position"],
    ["M105", "Temps"],
    ["M119", "Endstops"],
    ["M503", "Settings"],
    ["M115", "Firmware"],
];

export function ConsoleScreen({ params }: ScreenProps) {
    const [draft, setDraft] = useState("");
    const input = useRef<HTMLInputElement>(null);
    // Read the field itself: Enter can arrive before the draft state re-renders.
    const send = () => {
        const cmd = input.current?.value ?? draft;
        if (cmd.trim()) printer.send(cmd);
        if (input.current) input.current.value = "";
        setDraft("");
    };

    return (
        <div class="screen">
            <Header title="G-code console" back={backOf(params, "tools")}>
                <button class="text-btn" onClick={() => printer.clearLog()}>
                    Clear
                </button>
            </Header>

            <div class="fill console-log" role="log" aria-live="polite">
                {printer.log.map((l, i) => (
                    <span key={i} style={`color:var(--log-${l.kind})`}>
                        {l.text}
                    </span>
                ))}
            </div>

            <div class="grid-3">
                {CHIPS.map(([code, label]) => (
                    <button
                        key={code}
                        onClick={() => printer.send(code)}
                        style="height:52px;border-radius:14px;background:var(--surface);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px"
                    >
                        <span class="mono" style="font-size:14px;color:var(--orange)">
                            {code}
                        </span>
                        <span class="micro">{label}</span>
                    </button>
                ))}
            </div>

            <div style="display:flex;gap:8px">
                <label style="flex:1;height:56px;border-radius:18px;background:var(--surface);border:1px solid var(--line-strong);display:flex;align-items:center;gap:8px;padding:0 14px">
                    <span class="mono" style="color:var(--orange)">
                        &gt;
                    </span>
                    <input
                        ref={input}
                        aria-label="G-code command"
                        value={draft}
                        onInput={(e) => setDraft(e.currentTarget.value)}
                        onKeyDown={(e) => e.key === "Enter" && send()}
                        placeholder="Type a command, e.g. G28"
                        autocomplete="off"
                        autocapitalize="characters"
                        spellcheck={false}
                        style="flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--text);font-family:var(--font-mono);font-size:15px;text-transform:uppercase"
                    />
                </label>
                <button aria-label="Send command" class="btn btn-orange" style="width:56px" onClick={send}>
                    <Icon name="send" />
                </button>
            </div>
        </div>
    );
}
