/*
 * Build the embedded page for one or several targets (config/targets.js):
 *
 *   node config/pack.js                            -> every target
 *   node config/pack.js all                        -> every target
 *   node config/pack.js esp3d                      -> one target (esp3d, esp3dx, esp3dlib, grblhal)
 *   node config/pack.js esp3d grblhal              -> several targets
 *   node config/pack.js --target esp3dx --out dist/esp3dx
 *   node config/pack.js --target esp3dx --copy-to ../main/embedded
 *
 * Each target is built into dist/<target>/ (or --out <dir>, single target
 * only, which webpack cleans first): index.html.gz, index.html.br and
 * favicon.ico.gz. The plain index.html is removed after the build.
 * --copy-to <dir> (or EMBEDDED_COPY_TO) also stages index.html.gz and
 * favicon.ico.gz into <dir>; without it nothing outside the repo is written.
 */
const { spawnSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const { targets } = require("./targets.js");
const { stageAssets } = require("./buildassets.js");

const root = path.join(__dirname, "..");

function parseArgs(argv) {
    const ids = [];
    let out = null;
    let copyTo = process.env.EMBEDDED_COPY_TO || null;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--target" || arg === "--out" || arg === "--copy-to") {
            const value = argv[++i];
            if (!value) {
                console.error(`Missing value for ${arg}`);
                process.exit(1);
            }
            if (arg === "--target") ids.push(value);
            else if (arg === "--out") out = value;
            else copyTo = value;
        } else if (arg.startsWith("--target=")) {
            ids.push(arg.slice("--target=".length));
        } else if (arg.startsWith("--out=")) {
            out = arg.slice("--out=".length);
        } else if (arg.startsWith("--copy-to=")) {
            copyTo = arg.slice("--copy-to=".length);
        } else {
            ids.push(arg);
        }
    }
    const selected =
        ids.length === 0 || ids.includes("all")
            ? Object.keys(targets)
            : [...new Set(ids)];
    const unknown = selected.filter((id) => !targets[id]);
    if (unknown.length) {
        console.error(
            `Unknown target(s): ${unknown.join(", ")} - expected: all, ${Object.keys(targets).join(", ")}`
        );
        process.exit(1);
    }
    if (out && selected.length > 1) {
        console.error("--out <dir> requires a single --target <id>");
        process.exit(1);
    }
    return { ids: selected, out, copyTo };
}

function runPack({ ids, out, copyTo }) {
    const webpackBin = path.join(root, "node_modules", ".bin", "webpack");
    for (const id of ids) {
        const outDir = out
            ? path.resolve(root, out)
            : path.join(root, "dist", id);
        console.log(
            `\n=== ${targets[id].name} (${id}) -> ${path.relative(root, outDir)}/`
        );
        const r = spawnSync(
            `"${webpackBin}"`,
            ["--config", "config/webpack.prod.js"],
            {
                stdio: "inherit",
                shell: true,
                cwd: root,
                env: {
                    ...process.env,
                    EMBEDDED_TARGET: id,
                    EMBEDDED_OUT_DIR: outDir,
                },
            }
        );
        if (r.status !== 0) process.exit(r.status || 1);
        fs.rmSync(path.join(outDir, "index.html"), { force: true });
        stageAssets({ targetId: id, outDir, copyTo });
    }
}

if (require.main === module) {
    runPack(parseArgs(process.argv.slice(2)));
}

module.exports = { parseArgs, runPack };
