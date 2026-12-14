/*
 * Post-build assets for the embedded page (config/targets.js):
 *
 *   node config/buildassets.js [--target <id>] [--out <dir>] [--copy-to <dir>]
 *
 * Writes favicon.ico.gz next to the built page (dist/<target>/ by default,
 * or --out <dir>). With --copy-to <dir> (or EMBEDDED_COPY_TO), also copies
 * index.html.gz and favicon.ico.gz into that directory (e.g. a firmware
 * staging folder). Nothing outside this repository is touched by default.
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { targets, defaultTarget } = require("./targets.js");

const root = path.join(__dirname, "..");

function gzipFavicon(outDir) {
    const favicon = path.join(root, "assets", "favicon.ico");
    const dest = path.join(outDir, "favicon.ico.gz");
    fs.mkdirSync(outDir, { recursive: true });
    const gz = zlib.gzipSync(fs.readFileSync(favicon), { level: 9 });
    gz[9] = 0xff;
    fs.writeFileSync(dest, gz);
    return dest;
}

function stageAssets({ targetId, outDir, copyTo }) {
    const pageGz = path.join(outDir, "index.html.gz");
    if (!fs.existsSync(pageGz)) {
        throw new Error(
            `Missing ${pageGz} - run "node config/pack.js ${targetId}" first`
        );
    }
    const faviconGz = gzipFavicon(outDir);
    console.log(`favicon.ico.gz -> ${path.relative(root, faviconGz)}`);
    if (copyTo) {
        const destDir = path.resolve(root, copyTo);
        fs.mkdirSync(destDir, { recursive: true });
        for (const file of [pageGz, faviconGz]) {
            const dest = path.join(destDir, path.basename(file));
            fs.copyFileSync(file, dest);
            console.log(`copied ${path.basename(file)} -> ${dest}`);
        }
    }
}

function runCli(argv) {
    let targetId = process.env.EMBEDDED_TARGET || defaultTarget;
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
            if (arg === "--target") targetId = value;
            else if (arg === "--out") out = value;
            else copyTo = value;
        } else if (arg.startsWith("--target=")) {
            targetId = arg.slice("--target=".length);
        } else if (arg.startsWith("--out=")) {
            out = arg.slice("--out=".length);
        } else if (arg.startsWith("--copy-to=")) {
            copyTo = arg.slice("--copy-to=".length);
        } else {
            console.error(`Unknown argument: ${arg}`);
            process.exit(1);
        }
    }
    if (!targets[targetId]) {
        console.error(
            `Unknown target "${targetId}" - expected: ${Object.keys(targets).join(", ")}`
        );
        process.exit(1);
    }
    const outDir = out
        ? path.resolve(root, out)
        : path.join(root, "dist", targetId);
    try {
        stageAssets({ targetId, outDir, copyTo });
    } catch (e) {
        console.error(e.message);
        process.exit(1);
    }
}

if (require.main === module) {
    runCli(process.argv.slice(2));
}

module.exports = { gzipFavicon, stageAssets };
