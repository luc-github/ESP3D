/* The printing flow: Files, Confirm, Printing, Tuning, Finished, Recovery. */
import { fireEvent, screen } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import { button, byLabel, h1, nav, printer, renderApp, route, settle, spySend, tick, update } from "../helpers";

const rows = () => [...document.querySelectorAll(".file-row")].map((r) => r.querySelector(".ellipsis")!.textContent);
const radio = (name: string) => screen.getByRole("radio", { name });
const confirmSheet = () => fireEvent.click(document.querySelector(".sheet .btn-red, .sheet .btn-green")!);

describe("Files", () => {
    it("lists six items per page with a pager", () => {
        renderApp("files");
        expect(h1()).toBe("Print");
        expect(rows()).toEqual(["Marble Machine", "Iron Man MK6 Suit", "Soldering Fingers.gcode", "OTTO_head_v3.gcode", "model.gcode", "calibration_cube.gcode"]);
        expect(screen.getByText("Page 1 of 3 · 16 items")).toBeTruthy();
        expect((byLabel("Previous page") as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows folder size, file size and time, NEW and the last printed file", () => {
        renderApp("files");
        expect(screen.getByText("Folder · 14 files")).toBeTruthy();
        expect(screen.getByText("2.4 MB · 1 h 52 m")).toBeTruthy();
        expect(screen.getAllByText("NEW")).toHaveLength(1);
        expect(document.querySelector(".file-row.last")!.textContent).toContain("model.gcode");
    });

    it("pages with the buttons and by swiping", () => {
        renderApp("files");
        fireEvent.click(byLabel("Next page"));
        expect(rows()[0]).toBe("benchy.gcode");
        fireEvent.click(byLabel("Next page"));
        expect(screen.getByText("Page 3 of 3 · 16 items")).toBeTruthy();
        expect(rows()).toHaveLength(4);
        expect((byLabel("Next page") as HTMLButtonElement).disabled).toBe(true);

        const s = document.querySelector(".screen")!;
        fireEvent.touchStart(s, { touches: [{ clientX: 100 }] });
        fireEvent.touchEnd(s, { changedTouches: [{ clientX: 300 }] }); // swipe right = previous
        expect(screen.getByText("Page 2 of 3 · 16 items")).toBeTruthy();
        fireEvent.touchStart(s, { touches: [{ clientX: 300 }] });
        fireEvent.touchEnd(s, { changedTouches: [{ clientX: 280 }] }); // too short
        expect(screen.getByText("Page 2 of 3 · 16 items")).toBeTruthy();
    });

    it("opens folders and goes back up", () => {
        renderApp("files");
        fireEvent.click(button(/^Marble Machine/));
        expect(h1()).toBe("Marble Machine");
        expect(rows()[0]).toBe("marble_part_01.gcode");
        expect(screen.getByText("Page 1 of 3 · 14 items")).toBeTruthy();
        fireEvent.click(byLabel("Up one folder"));
        expect(h1()).toBe("Print");
    });

    it("switches to the USB drive", () => {
        renderApp("files");
        fireEvent.click(radio("USB drive"));
        expect(rows()).toEqual(["drawer_handle.gcode", "plant_pot.gcode", "raspberry_case.gcode"]);
        expect(screen.getByText("Page 1 of 1 · 3 items")).toBeTruthy();
    });

    it("shows an empty state when the SD card is removed or a folder is empty", () => {
        printer.sdInserted = false;
        renderApp("files");
        expect(screen.getByText("SD card removed")).toBeTruthy();
        fireEvent.click(radio("USB drive"));
        expect(rows()).toHaveLength(3);
        printer.storage.usb = [];
        update(() => printer.setSdInserted(false));
        expect(screen.getByText("This folder is empty")).toBeTruthy();
    });

    it("opening a file selects it and asks to confirm", () => {
        renderApp("files");
        fireEvent.click(button(/^OTTO_head_v3/));
        settle();
        expect(route()).toBe("confirm");
        expect(printer.selectedFile!.name).toBe("OTTO_head_v3.gcode");
    });
});

describe("Confirm print", () => {
    const pick = (name: string) => (printer.selectedFile = printer.storage.sd.find((f) => f.name === name)!);

    it("shows the file and its stats", () => {
        pick("model.gcode");
        renderApp("confirm");
        expect(h1()).toBe("Start print?");
        expect(screen.getByText("model.gcode")).toBeTruthy();
        expect(screen.getByText("38 m")).toBeTruthy();
        expect(screen.getByText("3.2 m")).toBeTruthy();
        expect(screen.getByText("890 KB")).toBeTruthy();
    });

    it("toggles the finish sound and auto power off", () => {
        pick("model.gcode");
        renderApp("confirm");
        fireEvent.click(screen.getByRole("switch", { name: "Sound when finished" }));
        fireEvent.click(screen.getByRole("switch", { name: "Power off after cool-down" }));
        expect(printer.options).toMatchObject({ finishSound: false, autoOff: true });
    });

    it("starts the print", () => {
        pick("model.gcode");
        renderApp("confirm");
        fireEvent.click(button("Start print"));
        settle();
        expect(route()).toBe("printing");
        expect(printer.job!.file.name).toBe("model.gcode");
    });

    it("deletes the file after confirmation", () => {
        pick("benchy.gcode");
        renderApp("confirm");
        const sent = spySend();
        fireEvent.click(byLabel("Delete file"));
        expect(screen.getByRole("alertdialog", { name: "Delete this file?" })).toBeTruthy();
        fireEvent.click(button("Cancel"));
        expect(sent()).toEqual([]);

        fireEvent.click(byLabel("Delete file"));
        confirmSheet();
        return Promise.resolve().then(() => {
            settle();
            expect(sent()).toEqual(["M30 benchy.gcode"]);
            expect(route()).toBe("files");
        });
    });

    it("is busy while another job runs, and says so with no file", () => {
        pick("model.gcode");
        printer.startPrint(printer.storage.sd[5]);
        renderApp("confirm");
        expect((button("Printer busy") as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(button("Schedule"));
        expect(screen.getByRole("status").textContent).toBe("Scheduled printing is not designed yet");

        update(() => (printer.selectedFile = null));
        nav("main");
        nav("confirm");
        expect(screen.getByText("No file selected")).toBeTruthy();
    });
});

describe("Printing", () => {
    it("offers to choose a file when nothing is printing", () => {
        renderApp("printing");
        expect(screen.getByText("No print running")).toBeTruthy();
        expect(document.querySelector('a[href="#/files"]')).toBeTruthy();
    });

    it("shows progress, layer, times, temperatures and rates", () => {
        printer.startPrint(printer.storage.sd[4], 0.5); // model.gcode
        renderApp("printing");
        tick(1);
        expect(h1()).toBe("model.gcode");
        expect(screen.getByText("Printing")).toBeTruthy();
        expect(screen.getByText("Layer 25 of 48")).toBeTruthy();
        expect(screen.getByText("00:00:01")).toBeTruthy();
        expect(screen.getByText("~19 m")).toBeTruthy();
        expect(screen.getByText("of 200°")).toBeTruthy();
        expect(screen.getByText("off")).toBeTruthy(); // nozzle 2
        expect(screen.getAllByText("100%")).toHaveLength(3);
        const ring = document.querySelectorAll(".ring circle")[1];
        expect(ring.getAttribute("opacity")).toBe("1");
    });

    it("pauses and resumes", () => {
        printer.startPrint(printer.storage.sd[4]);
        renderApp("printing");
        expect(document.querySelectorAll(".ring circle")[1].getAttribute("opacity")).toBe("0");
        fireEvent.click(button("Pause"));
        expect(screen.getByText("Paused")).toBeTruthy();
        fireEvent.click(button("Resume"));
        expect(printer.job!.status).toBe("printing");
    });

    it("stops only after confirmation, then shows Finished", async () => {
        printer.startPrint(printer.storage.sd[4]);
        renderApp("printing");
        fireEvent.click(byLabel("Stop print"));
        fireEvent.click(button("Cancel"));
        await Promise.resolve();
        expect(printer.job).not.toBeNull();

        fireEvent.click(byLabel("Stop print"));
        confirmSheet();
        await Promise.resolve();
        settle();
        expect(route()).toBe("finished");
        expect(h1()).toBe("Print stopped");
    });

    it("links to tuning", () => {
        printer.startPrint(printer.storage.sd[4]);
        renderApp("printing");
        expect(byLabel("Tune").getAttribute("href")).toBe("#/tuning");
    });
});

describe("Tuning", () => {
    const value = (label: string) => byLabel(`Raise ${label}`).previousElementSibling!.textContent;

    it("steps every value live and respects the limits", () => {
        printer.startPrint(printer.storage.sd[4], 0.62);
        renderApp("tuning");
        expect(screen.getByText("Applies live · 62% done")).toBeTruthy();
        const sent = spySend();
        fireEvent.click(byLabel("Raise Print speed"));
        fireEvent.click(byLabel("Lower Flow"));
        fireEvent.click(byLabel("Lower Part fan"));
        fireEvent.click(byLabel("Raise Nozzle 1"));
        fireEvent.click(byLabel("Raise Bed"));
        fireEvent.click(byLabel("Raise Z offset"));
        expect(sent()).toEqual(["M220 S105", "M221 S99", "M106 S230", "M104 S205 T0", "M140 S65", "M290 Z0.02"]);
        expect(value("Print speed")).toBe("105%");
        expect(value("Z offset")).toBe("+0.02");
        expect((byLabel("Raise Part fan") as HTMLButtonElement).disabled).toBe(false);
        fireEvent.click(byLabel("Raise Part fan"));
        expect((byLabel("Raise Part fan") as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows a negative Z offset without a plus sign", () => {
        renderApp("tuning");
        fireEvent.click(byLabel("Lower Z offset"));
        expect(value("Z offset")).toBe("-0.02");
        expect(screen.getByText("Applies live · no print running")).toBeTruthy();
    });

    it("Reset restores 100 % rates, zero offset and the start temperatures", () => {
        printer.startPrint(printer.storage.sd[4]);
        renderApp("tuning");
        fireEvent.click(byLabel("Raise Print speed"));
        fireEvent.click(byLabel("Raise Nozzle 1"));
        fireEvent.click(byLabel("Raise Z offset"));
        fireEvent.click(button("Reset"));
        expect(printer.rates).toEqual({ speed: 100, flow: 100, fan: 100 });
        expect(printer.zOffset).toBe(0);
        expect(printer.heaters.e0.target).toBe(200);
    });

    it("swaps filament and toggles auto-off and autosave", () => {
        renderApp("tuning");
        const sent = spySend();
        fireEvent.click(button(/^Swap filament/));
        expect(screen.getByRole("status").textContent).toBe("Filament change started (M600)");
        fireEvent.click(screen.getByRole("switch", { name: /^Auto-off/ }));
        fireEvent.click(screen.getByRole("switch", { name: /^Autosave/ }));
        expect(printer.options).toMatchObject({ autoOff: true, autosave: false });
        expect(sent()).toEqual(["M600", "M413 S0"]);
        expect(document.querySelector('a[href="#/console?back=tuning"]')).toBeTruthy();
    });
});

describe("Finished", () => {
    it("says so when there is no finished print", () => {
        renderApp("finished");
        expect(screen.getByText("No finished print yet")).toBeTruthy();
    });

    it("shows the totals of a finished print", () => {
        // 1 s before the end of the 38 min model.gcode
        printer.startPrint(printer.storage.sd[4], 1 - 1 / (38 * 60));
        printer.job!.elapsed = 38 * 60 - 1;
        tick(1);
        renderApp("finished");
        expect(h1()).toBe("Print finished");
        expect(screen.getByText("00:38:00")).toBeTruthy();
        expect(screen.getByText("3.2 m")).toBeTruthy();
        expect(screen.getByText("48")).toBeTruthy();
    });

    it("shows partial totals of a stopped print", () => {
        printer.startPrint(printer.storage.sd[4], 0.5);
        printer.stop();
        renderApp("finished");
        expect(h1()).toBe("Print stopped");
        expect(screen.getByText("Ran for")).toBeTruthy();
        expect(screen.getByText("1.6 m")).toBeTruthy();
        expect(screen.getByText("24/48")).toBeTruthy();
    });

    it("Done turns heaters off unless Keep heaters on", () => {
        printer.startPrint(printer.storage.sd[4]);
        printer.stop();
        renderApp("finished");
        fireEvent.click(screen.getByRole("switch", { name: "Keep heaters on" }));
        fireEvent.click(button("Done"));
        settle();
        expect(route()).toBe("main");
        expect(printer.heaters.e0.target).toBe(200);

        nav("finished");
        fireEvent.click(button("Done"));
        expect(printer.heaters.e0.target).toBe(0);
    });

    it("prints again", () => {
        printer.startPrint(printer.storage.sd[4]);
        printer.stop();
        renderApp("finished");
        fireEvent.click(button("Print again"));
        settle();
        expect(route()).toBe("printing");
        expect(printer.job!.file.name).toBe("model.gcode");
    });

    it("deletes the file after confirmation", async () => {
        printer.startPrint(printer.storage.sd[4]);
        printer.stop();
        renderApp("finished");
        fireEvent.click(button("Delete file"));
        confirmSheet();
        await Promise.resolve();
        settle();
        expect(route()).toBe("main");
        expect(printer.storage.sd.map((f) => f.name)).not.toContain("model.gcode");
    });
});

describe("Recovery", () => {
    it("shows the saved job", () => {
        renderApp("recovery");
        expect(screen.getByText("Unfinished print found")).toBeTruthy();
        expect(screen.getByText("62%")).toBeTruthy();
        expect(screen.getByText("112.40")).toBeTruthy();
        expect(screen.getByText("00:23")).toBeTruthy();
    });

    it("resumes the print", () => {
        renderApp("recovery");
        fireEvent.click(button("Resume print"));
        settle();
        expect(route()).toBe("printing");
        expect(printer.job!.progress).toBe(0.62);
    });

    it("discards after confirmation", async () => {
        renderApp("recovery");
        fireEvent.click(button("Discard"));
        confirmSheet();
        await Promise.resolve();
        settle();
        expect(route()).toBe("main");
        expect(printer.recovery).toBeNull();
    });

    it("cannot resume while printing, and is empty when nothing was saved", () => {
        printer.startPrint(printer.storage.sd[5]);
        renderApp("recovery?back=files");
        expect((button("Resume print") as HTMLButtonElement).disabled).toBe(true);
        expect(byLabel("Back").getAttribute("href")).toBe("#/files");
        update(() => printer.discardRecovery());
        expect(screen.getByText("No unfinished print")).toBeTruthy();
    });
});
