/* Home, Preheat, Keypad, Wi-Fi. */
import { fireEvent, screen } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import { button, byLabel, h1, nav, printer, renderApp, route, settle, spySend, tick, update } from "../helpers";

const radio = (name: string) => screen.getByRole("radio", { name });
const sw = (name: string) => screen.getByRole("switch", { name });

describe("Home", () => {
    it("shows the printer, temperatures and tiles", () => {
        renderApp("main");
        expect(h1()).toBe("Ready to print");
        expect(screen.getByText("JZ-TS35 · Marlin")).toBeTruthy();
        expect(screen.getAllByText("target off")).toHaveLength(3);
        for (const t of ["Preheat", "Motion", "Filament", "Tools", "Wi-Fi", "Settings"]) {
            expect(screen.getByText(t, { selector: ".tile-label" })).toBeTruthy();
        }
        expect(document.querySelector('a[href="#/files"]')!.textContent).toContain("Print");
    });

    it("says Heating while a heater is below its target", () => {
        renderApp("main");
        update(() => printer.setTarget("bed", 60));
        expect(h1()).toBe("Heating");
        expect(screen.getByText("→ 60°")).toBeTruthy();
        tick(180);
        expect(h1()).toBe("Ready to print");
    });

    it("replaces the Print card with the running job", () => {
        renderApp("main");
        update(() => printer.startPrint(printer.storage.sd[4], 0.5));
        expect(h1()).toBe("Printing 50%");
        const card = document.querySelector('a[href="#/printing"]')!;
        expect(card.textContent).toContain("model.gcode");
        expect(card.textContent).toContain("left");
        update(() => printer.pause());
        expect(h1()).toBe("Paused 50%");
        expect(card.textContent).toContain("Paused");
    });

    it("quick actions home, cool down and turn motors off", () => {
        renderApp("main");
        const sent = spySend();
        fireEvent.click(button("Home all"));
        fireEvent.click(button("Cool down"));
        expect(screen.getByRole("status").textContent).toBe("Heaters off");
        fireEvent.click(button("Motors off"));
        expect(screen.getByRole("status").textContent).toBe("Motors off");
        expect(sent()).toEqual(["G28", "M104 S0 T0", "M104 S0 T1", "M140 S0", "M84"]);
    });

    it("shows the Wi-Fi button grey when not connected", () => {
        printer.wifi.connected = null;
        renderApp("main");
        expect(byLabel("Wi-Fi").getAttribute("style")).toContain("var(--muted)");
    });
});

describe("Preheat", () => {
    it("starts with heaters off and remembered targets dimmed", () => {
        renderApp("preheat");
        expect(sw("Nozzle heater").getAttribute("aria-checked")).toBe("false");
        expect(sw("Bed heater").getAttribute("aria-checked")).toBe("false");
        expect(button("Start heating")).toBeTruthy();
        expect(screen.getByText("200°", { selector: ".mono" }).getAttribute("style")).toContain("opacity");
    });

    it("a preset sets both targets and is highlighted", () => {
        renderApp("preheat");
        const sent = spySend();
        fireEvent.click(button(/^PETG/));
        expect(sent()).toEqual(["M104 S235 T0", "M140 S80"]);
        expect(button(/^PETG/).getAttribute("style")).toContain("var(--orange)");
        expect(button("Heating to 235° / 80°")).toBeTruthy();
    });

    it("the heater switches turn heaters on and off", () => {
        renderApp("preheat");
        fireEvent.click(sw("Bed heater"));
        expect(printer.heaters.bed.target).toBe(60);
        fireEvent.click(sw("Bed heater"));
        expect(printer.heaters.bed.target).toBe(0);
    });

    it("steppers change the target when on, the memory when off", () => {
        renderApp("preheat");
        fireEvent.click(button("Raise bed target"));
        expect(printer.heatMemory.bed).toBe(65);
        expect(printer.heaters.bed.target).toBe(0);
        fireEvent.click(sw("Bed heater"));
        fireEvent.click(button("Lower bed target"));
        expect(printer.heaters.bed.target).toBe(60);
    });

    it("disables steppers at the limits", () => {
        printer.heatMemory.bed = 120;
        renderApp("preheat");
        expect((button("Raise bed target") as HTMLButtonElement).disabled).toBe(true);
        expect((button("Lower bed target") as HTMLButtonElement).disabled).toBe(false);
    });

    it("E2 switches the nozzle the controls act on", () => {
        renderApp("preheat");
        fireEvent.click(radio("E2"));
        expect(screen.getByText("Nozzle 2")).toBeTruthy();
        fireEvent.click(sw("Nozzle heater"));
        expect(printer.heaters.e1.target).toBe(200);
        expect(printer.heaters.e0.target).toBe(0);
    });

    it("Start heating heats the selected nozzle and the bed; Cool down stops", () => {
        renderApp("preheat");
        fireEvent.click(button("Start heating"));
        expect(printer.heaters.e0.target).toBe(200);
        expect(printer.heaters.bed.target).toBe(60);
        fireEvent.click(button("Cool down"));
        expect(printer.heaters.e0.target).toBe(0);
    });

    it("draws history and dashed target lines", () => {
        renderApp("preheat");
        update(() => printer.setTarget("e0", 200));
        tick(5);
        const paths = document.querySelectorAll("svg[role=img] path");
        expect(paths).toHaveLength(4); // grid, nozzle target, nozzle line, bed line
        expect(paths[1].getAttribute("stroke-dasharray")).toBe("4 5");
    });

    it("the target box opens the keypad", () => {
        renderApp("preheat");
        expect(document.querySelector('a[href="#/keypad?h=e0&back=preheat"]')).toBeTruthy();
        expect(document.querySelector('a[href="#/keypad?h=bed&back=preheat"]')).toBeTruthy();
    });
});

describe("Keypad", () => {
    const key = (k: string) => fireEvent.click(byLabel(k));
    const value = () => document.querySelector(".fill .mono")!.textContent;

    it("starts from the remembered target and shows context", () => {
        renderApp("keypad?h=e0&back=preheat");
        expect(h1()).toBe("Nozzle 1 target");
        expect(value()).toBe("200");
        expect(screen.getByText("Currently 26° · target off")).toBeTruthy();
        expect(screen.getByText("Allowed range 0–300°")).toBeTruthy();
        expect(byLabel("Cancel").getAttribute("href")).toBe("#/preheat");
    });

    it("types digits, one decimal point, and deletes", () => {
        renderApp("keypad?h=bed");
        key("Delete");
        key("Delete");
        key("Delete");
        expect(value()).toBe("0");
        key("7");
        key(".");
        key(".");
        key("5");
        expect(value()).toBe("7.5");
    });

    it("limits input to five digits", () => {
        renderApp("keypad?h=e0");
        for (const k of ["1", "2", "3", "4"]) key(k);
        expect(value()).toBe("20012");
    });

    it("nudges by ±1 and ±10, never below zero", () => {
        renderApp("keypad?h=bed");
        fireEvent.click(button("+10"));
        fireEvent.click(button("−1"));
        expect(value()).toBe("69");
        for (let i = 0; i < 8; i++) fireEvent.click(button("−10"));
        expect(value()).toBe("0");
    });

    it("blocks values above the limit", () => {
        renderApp("keypad?h=bed");
        key("0"); // 600
        expect(screen.getByText("Above the 120° limit")).toBeTruthy();
        expect((button("Set target") as HTMLButtonElement).disabled).toBe(true);
    });

    it("Set target applies the value and goes back", () => {
        renderApp("keypad?h=e1&back=preheat");
        fireEvent.click(button("+10"));
        fireEvent.click(button("Set target"));
        settle();
        expect(printer.heaters.e1.target).toBe(210);
        expect(route()).toBe("preheat");
    });

    it("falls back to Nozzle 1 for an unknown target", () => {
        renderApp("keypad?h=nope");
        expect(h1()).toBe("Nozzle 1 target");
    });
});

describe("Wi-Fi", () => {
    it("shows the connected network, IP and serial number", () => {
        renderApp("network");
        expect(screen.getByText("Connected · remote control on")).toBeTruthy();
        expect(screen.getByText("192.168.1.57")).toBeTruthy();
        expect(screen.getByText("123456")).toBeTruthy();
        expect(button(/^Workshop/).textContent).toContain("Connected");
    });

    it("lists networks strongest first", () => {
        renderApp("network");
        const names = [...document.querySelectorAll(".fill button")].map((b) => b.querySelector(".ellipsis")!.textContent);
        expect(names).toEqual(["Workshop", "Home-2.4G", "Garage_AP", "Office Guest", "Neighbour-5G"]);
    });

    it("connects to another network", () => {
        renderApp("network");
        fireEvent.click(button(/^Garage_AP/));
        expect(printer.wifi.connected).toBe("Garage_AP");
        expect(screen.getByRole("status").textContent).toBe("Connected to Garage_AP");
        fireEvent.click(button(/^Garage_AP/)); // already connected: nothing happens
        expect(printer.wifi.connected).toBe("Garage_AP");
    });

    it("scans for networks", () => {
        renderApp("network");
        fireEvent.click(byLabel("Scan again"));
        expect(screen.getByText("Scanning available WLAN…")).toBeTruthy();
        expect((byLabel("Scan again") as HTMLButtonElement).disabled).toBe(true);
        tick(2);
        expect(screen.queryByText("Scanning available WLAN…")).toBeNull();
    });

    it("shows a not-connected card", () => {
        printer.wifi.connected = null;
        renderApp("network");
        expect(screen.getByText("Not connected")).toBeTruthy();
    });

    it("links back home", () => {
        renderApp("network");
        expect(byLabel("Back").getAttribute("href")).toBe("#/main");
        nav("main");
        expect(h1()).toBe("Ready to print");
    });
});
