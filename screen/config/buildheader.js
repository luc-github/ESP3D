let path = require("path");
const fs = require("fs");
const chalk = require("chalk");

/*
 * Converts dist/index.html.gz into a C header (dist/screen.h), the same way
 * embedded/config/buildheader.js builds esp3d/src/modules/http/embedded.h.
 *
 * The screen UI is not wired into the firmware yet, so the header is only
 * written to dist/. Set FIRMWARE_HEADER_PATH to also copy it into the sources
 * once the firmware serves it.
 */
const FIRMWARE_HEADER_PATH = null;
// e.g. path.normalize(__dirname + "/../../esp3d/src/modules/http/screen.h");

let distPath = path.normalize(__dirname + "/../dist/");
let srcPath = path.normalize(__dirname + "/../src/");

console.log(chalk.yellow("Converting bin to text file"));
if (fs.existsSync(distPath + "out.tmp")) fs.rmSync(distPath + "out.tmp");
if (fs.existsSync(distPath + "screen.h")) fs.rmSync(distPath + "screen.h");

if (!fs.existsSync(distPath + "index.html.gz")) {
    console.log(chalk.red("[error]dist/index.html.gz not found, run npm run pack"));
    process.exit(1);
}

const data = new Uint8Array(
    fs.readFileSync(distPath + "index.html.gz", { flag: "r" })
);
console.log("data size is ", data.length);
let out = "#define screen_html_gz_size  " + data.length + "\n";
out +=
    "const unsigned char screen_html_gz[" + data.length + "] PROGMEM = {\n   ";
let nb = 0;
data.forEach((byte, index) => {
    out += " 0x" + byte.toString(16).padStart(2, "0");
    if (index < data.length - 1) out += ",";
    if (nb == 15) {
        out += "\n   ";
        nb = 0;
    } else {
        nb++;
    }
});
out += "\n};\n";
fs.writeFileSync(distPath + "out.tmp", out);
console.log(chalk.green("[ok]"));

console.log(chalk.yellow("Building header"));
fs.writeFileSync(distPath + "screen.h", fs.readFileSync(srcPath + "header.txt"));
fs.appendFileSync(distPath + "screen.h", fs.readFileSync(distPath + "out.tmp"));
fs.appendFileSync(distPath + "screen.h", fs.readFileSync(srcPath + "footer.txt"));
fs.rmSync(distPath + "out.tmp");
console.log(chalk.green("[ok] " + distPath + "screen.h"));

if (FIRMWARE_HEADER_PATH) {
    console.log(chalk.yellow("Overwriting header in sources"));
    fs.writeFileSync(
        FIRMWARE_HEADER_PATH,
        fs.readFileSync(distPath + "screen.h")
    );
    console.log(chalk.green("[ok] " + FIRMWARE_HEADER_PATH));
}
