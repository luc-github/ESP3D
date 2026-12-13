/* Tools, Leveling, Endstops, Console, Settings, About. */
import { fireEvent, screen } from "@testing-library/preact";
import { describe, expect, it, vi } from "vitest";
import { button, byLabel, h1, printer, renderApp, route, settle, spySend, tick, update } from "../helpers";

const toastText = () => screen.getByRole("status").textContent;
const confirmSheet = () => fireEvent.click(document.querySelector(".sheet .btn-red, .sheet .btn-green")!);

describe("Tools", () => {
    it("links to the tool screens with Tools as their parent", () => {
        renderApp("tools");
        for (const r of ["leveling", "endstops", "console", "settings", "about"]) {
            expect(document.querySelector(`a[href="#/${r}?back=tools"]`)).toBeTruthy();
        }
        expect(screen.getByText("Screen V3.0.0 · Marlin")).toBeTruthy();
    });

    it("says which tools are not designed yet", () => {
        renderApp("tools");
        fireEvent.click(button(/^G-code groups/));
        expect(toastText()).toBe("G-code groups are not designed yet");
        fireEvent.click(button(/^Offline mode/));
        expect(toastText()).toBe("Offline mode is not designed yet");
    });

    it("powers off after confirmation: cool down then M81", async () => {
        renderApp("tools");
        const sent = spySend();
        fireEvent.click(button(/^Power off/));
        expect(screen.getByRole("alertdialog", { name: "Power off the printer?" })).toBeTruthy();
        confirmSheet();
        await Promise.resolve();
        settle();
        expect(sent()).toEqual(["M104 S0 T0", "M104 S0 T1", "M140 S0", "M81"]);
        expect(toastText()).toBe("Powering off after cool-down");
    });
});

describe("Leveling", () => {
    const point = (n: number) => document.querySelectorAll(".bed button")[n - 1];

    it("homes once and moves to the first point when opened", () => {
        const sent = spySend();
        renderApp("leveling");
        expect(sent()).toEqual(["G28", "G1 Z5 F600", "G1 X31 Y189 F3000", "G1 Z0 F600"]);
        expect(screen.getByText("the back-left corner")).toBeTruthy();
        expect((button("Previous") as HTMLButtonElement).disabled).toBe(true);
    });

    it("walks through the points, marking visited ones done", () => {
        renderApp("leveling");
        const sent = spySend();
        fireEvent.click(button("Next point"));
        expect(sent()).toEqual(["G1 Z5 F600", "G1 X189 Y189 F3000", "G1 Z0 F600"]); // no second G28
        expect(screen.getByText("the back-right corner")).toBeTruthy();
        expect(point(1).textContent).toBe("✓");
        expect(point(2).textContent).toBe("2");
        fireEvent.click(button("Previous"));
        expect(screen.getByText("the back-left corner")).toBeTruthy();
    });

    it("jumps to a tapped point; the last one is the centre and finishes", () => {
        renderApp("leveling?back=tools");
        fireEvent.click(byLabel("Point 5, centre"));
        expect(screen.getByText("the centre")).toBeTruthy();
        const sent = spySend();
        fireEvent.click(button("Finish"));
        settle();
        expect(sent()).toEqual(["G1 Z5 F600"]);
        expect(toastText()).toBe("Leveling done");
        expect(route()).toBe("tools");
    });

    it("has settings to come", () => {
        renderApp("leveling");
        fireEvent.click(byLabel("Leveling settings"));
        expect(toastText()).toBe("Leveling settings are not designed yet");
    });
});

describe("Endstops", () => {
    const states = () => [...document.querySelectorAll(".card .es")].map((e) => e.textContent);

    it("shows MIN/MAX per axis and the runout sensors", () => {
        renderApp("endstops");
        expect(states()).toEqual(["Triggered", "Open", "Open", "Open", "Open", "Open", "Open", "Open"]);
        expect(screen.getByText("Live · 1 s")).toBeTruthy();
    });

    it("follows the switches live", () => {
        renderApp("endstops");
        update(() => printer.home());
        tick(1);
        expect(states().slice(0, 6)).toEqual(["Triggered", "Open", "Triggered", "Open", "Triggered", "Open"]);
        update(() => (printer.runout[1] = true));
        tick(1);
        expect(states()[7]).toBe("Triggered");
    });

    it("stops polling when the screen closes", () => {
        const { unmount } = renderApp("endstops");
        const poll = spyPoll();
        tick(3);
        expect(poll()).toBe(3);
        unmount();
        tick(3);
        expect(poll()).toBe(3);
    });

    it("links to the endstop setup in Settings", () => {
        renderApp("endstops");
        expect(document.querySelector('a[href="#/settings?back=endstops"]')).toBeTruthy();
    });
});

describe("Console", () => {
    const input = () => byLabel("G-code command") as HTMLInputElement;
    const lines = () => [...document.querySelectorAll(".console-log span")].map((e) => e.textContent);

    it("shows the log", () => {
        renderApp("console");
        expect(lines()).toEqual([">>> M115", "FIRMWARE_NAME:Marlin 2.1 PROTOCOL_VERSION:1.0"]);
    });

    it("sends a typed command with Enter and clears the field", () => {
        renderApp("console");
        fireEvent.input(input(), { target: { value: "m114" } });
        fireEvent.keyDown(input(), { key: "Enter" });
        expect(lines().slice(-2)).toEqual([">>> M114", "X:0.00 Y:120.50 Z:10.00 E:0.00"]);
        expect(input().value).toBe("");
    });

    it("sends with the button and ignores blank input", () => {
        renderApp("console");
        const sent = spySend();
        fireEvent.click(byLabel("Send command"));
        expect(sent()).toEqual([]);
        fireEvent.input(input(), { target: { value: "g28" } });
        fireEvent.click(byLabel("Send command"));
        expect(sent()).toEqual(["g28"]);
    });

    it("sends quick chips and clears the log", () => {
        renderApp("console");
        fireEvent.click(button(/^M119/));
        expect(lines()).toContain("x_min: TRIGGERED");
        expect(document.querySelector(".console-log span:last-child")!.getAttribute("style")).toContain("--log-ok");
        fireEvent.click(button("Clear"));
        expect(lines()).toEqual([]);
    });

    it("goes back to where it was opened from", () => {
        renderApp("console?back=tuning");
        expect(byLabel("Back").getAttribute("href")).toBe("#/tuning");
    });
});

describe("Settings", () => {
    const sw = (name: string) => screen.getByRole("switch", { name });

    it("toggles the screen options", () => {
        renderApp("settings");
        const sent = spySend();
        fireEvent.click(sw("Warning sound"));
        fireEvent.click(sw("Finish sound"));
        fireEvent.click(sw("Autosave"));
        fireEvent.click(sw("Auto power off"));
        expect(printer.options).toMatchObject({ warnSound: false, finishSound: false, autosave: false, autoOff: true });
        expect(sent()).toEqual(["M413 S0"]);
        expect(sw("Auto power off").getAttribute("aria-checked")).toBe("true");
    });

    it("shows machine values; unfinished rows say so", () => {
        renderApp("settings");
        expect(screen.getByText("220×220×250")).toBeTruthy();
        fireEvent.click(button(/^Language/));
        expect(toastText()).toBe("Language is not designed yet");
        fireEvent.click(button(/^Touch calibration/));
        expect(toastText()).toBe("Touch calibration is not designed yet");
        expect(document.querySelector('a[href="#/endstops?back=settings"]')).toBeTruthy();
    });

    it("saves to and reverts from EEPROM", () => {
        renderApp("settings");
        const sent = spySend();
        fireEvent.click(button("Save to EEPROM"));
        expect(toastText()).toBe("Saved to EEPROM");
        fireEvent.click(button("Revert"));
        expect(toastText()).toBe("Settings reverted from EEPROM");
        expect(sent()).toEqual(["M500", "M501"]);
    });
});

describe("About", () => {
    it("shows the screen and firmware details", () => {
        renderApp("about");
        expect(h1()).toBe("About this screen");
        for (const t of ["V3.0.0", "Marlin", "123456", "ShenZhen JiZhi Technology", "github.com/miblooming", "UPDATE.BIN"]) {
            expect(screen.getByText(t)).toBeTruthy();
        }
    });

    it("restarts the screen after confirmation", async () => {
        renderApp("about");
        fireEvent.click(button("Restart screen"));
        confirmSheet();
        await Promise.resolve();
        settle();
        expect(toastText()).toBe("Restarting…");
    });
});

function spyPoll() {
    const spy = vi.spyOn(printer, "pollEndstops");
    return () => spy.mock.calls.length;
}
