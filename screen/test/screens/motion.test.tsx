/* Motion and Filament. */
import { fireEvent, screen } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import { button, byLabel, printer, renderApp, spySend, tick, update } from "../helpers";

const radio = (name: string) => screen.getByRole("radio", { name });
const positions = () => [...document.querySelectorAll(".card .mono")].map((e) => e.textContent);

describe("Motion", () => {
    it("shows the position of each axis", () => {
        renderApp("motion");
        expect(positions()).toEqual(["0.00", "120.50", "10.00"]);
    });

    it("jogs by the selected step (10 mm by default)", () => {
        renderApp("motion");
        const sent = spySend();
        fireEvent.click(byLabel("Move X plus"));
        expect(positions()[0]).toBe("10.00");
        expect(sent()).toEqual(["G91", "G1 X10 F3000", "G90"]);
    });

    it("changes the step", () => {
        renderApp("motion");
        fireEvent.click(radio("0.1 mm"));
        fireEvent.click(byLabel("Move Z minus"));
        expect(positions()[2]).toBe("9.90");
        fireEvent.click(radio("50 mm"));
        fireEvent.click(byLabel("Move Y plus"));
        expect(positions()[1]).toBe("170.50");
        fireEvent.click(byLabel("Move Y minus"));
        fireEvent.click(byLabel("Move X minus")); // clamps at 0
        expect(positions()).toEqual(["0.00", "120.50", "9.90"]);
        fireEvent.click(byLabel("Move Z plus"));
        expect(positions()[2]).toBe("59.90");
    });

    it("homes XY, Z and all axes", () => {
        renderApp("motion");
        const sent = spySend();
        fireEvent.click(byLabel("Home Z"));
        expect(positions()).toEqual(["0.00", "120.50", "0.00"]);
        fireEvent.click(byLabel("Home X and Y"));
        expect(positions()).toEqual(["0.00", "0.00", "0.00"]);
        fireEvent.click(button("Home all"));
        expect(sent()).toEqual(["G28 Z", "G28 X Y", "G28"]);
    });

    it("turns the motors off", () => {
        renderApp("motion");
        const sent = spySend();
        fireEvent.click(button("Motors off"));
        expect(sent()).toEqual(["M84"]);
        expect(screen.getByRole("status").textContent).toBe("Motors off");
    });
});

describe("Filament", () => {
    const btn = (name: RegExp | string) => button(name) as HTMLButtonElement;

    it("is locked while the nozzle is cold, with a Heat shortcut", () => {
        renderApp("filament");
        expect(screen.getByText("Nozzle is cold — heat it to at least 180° to extrude")).toBeTruthy();
        for (const b of [/^Load/, /^Unload/, "Retract", "Extrude"]) expect(btn(b).disabled).toBe(true);
        fireEvent.click(button("Heat to 200°"));
        expect(printer.heaters.e0.target).toBe(200);
        expect(screen.getByText("Heating — extrusion unlocks at 180°")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Heat to 200°" })).toBeNull();
    });

    it("unlocks once the nozzle is hot enough", () => {
        renderApp("filament");
        update(() => printer.setTarget("e0", 200));
        tick(120);
        expect(screen.getByText("Hot enough to extrude")).toBeTruthy();
        expect(btn(/^Load/).disabled).toBe(false);
    });

    it("loads, unloads and extrudes with the chosen length and speed", () => {
        printer.heaters.e0 = { current: 200, target: 200 };
        renderApp("filament");
        const sent = spySend();
        fireEvent.click(button(/^Load/));
        expect(screen.getByRole("status").textContent).toBe("Loading 100 mm");
        fireEvent.click(button(/^Unload/));
        fireEvent.click(radio("50 mm"));
        fireEvent.click(radio("Fast"));
        fireEvent.click(button("Extrude"));
        fireEvent.click(radio("5 mm"));
        fireEvent.click(radio("Slow"));
        fireEvent.click(button("Retract"));
        expect(sent()).toEqual(["M701 T0", "M702 T0", "T0", "M83", "G1 E50 F600", "T0", "M83", "G1 E-5 F60"]);
        expect(screen.getByText("45 mm")).toBeTruthy();
    });

    it("E2 controls the second extruder", () => {
        printer.heaters.e1 = { current: 210, target: 210 };
        renderApp("filament");
        fireEvent.click(radio("E2"));
        expect(screen.getByText("Nozzle 2")).toBeTruthy();
        const sent = spySend();
        fireEvent.click(button(/^Load/));
        expect(sent()).toEqual(["M701 T1"]);
    });
});
