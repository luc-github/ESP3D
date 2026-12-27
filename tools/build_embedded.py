#!/usr/bin/env python3
"""Build the embedded fallback page from the ESP3D-Embedded-WebPage submodule.

The submodule is expected at embedded/ (branch main of
https://github.com/luc-github/ESP3D-Embedded-WebPage). Only the "esp3d" target
is built (npm run esp3d -> embedded/dist/esp3d/index.html.gz), then packaged
with assets/favicon.ico into esp3d/src/modules/http/embedded.h and favicon.h.

Both headers stay tracked in ESP3D so builds without the submodule or without
Node.js (Arduino IDE, plain clone, Docker/CI with up-to-date headers) keep
working. The submodule is rebuilt only when its sources, config, assets or
package files changed since the last generated embedded.h (sha256 recorded in
embedded.h), or when --force is passed.

Usage:
  python tools/build_embedded.py [--force] [--check]

Stdlib only; Node v24.23.0 / npm 12.2.3 are needed only when a rebuild runs.
"""

import argparse
import gzip
import hashlib
import re
import shutil
import subprocess
import sys
import zlib
from pathlib import Path

TARGET = "esp3d"
FORMAT_VERSION = 1
STAMP_PREFIX = "// embedded-page-sha256: "
STAMP_RE = re.compile(r"^// embedded-page-sha256: ([0-9a-f]{64})\s*$", re.M)
INPUT_DIRS = ("src", "config", "assets")
INPUT_FILES = ("package.json", "package-lock.json")
IGNORED_FILES = {".menu-last.json"}

HEADER_TEMPLATE = """/*
  {name}.h - ESP3D data file

  Copyright (c) 2014 Luc Lebosse. All rights reserved.

  This code is free software; you can redistribute it and/or
  modify it under the terms of the GNU Lesser General Public
  License as published by the Free Software Foundation; either
  version 2.1 of the License, or (at your option) any later version.

  This code is distributed in the hope that it will be useful,
  but WITHOUT ANY WARRANTY; without even the implied warranty of
  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
  Lesser General Public License for more details.

  You should have received a copy of the GNU Lesser General Public
  License along with this code; if not, write to the Free Software
  Foundation, Inc., 51 Franklin St, Fifth Floor, Boston, MA  02110-1301  USA
*/

#ifndef __{name}_h
#define __{name}_h
"""


def iter_inputs(embedded_dir):
    for name in INPUT_FILES:
        path = embedded_dir / name
        if path.is_file():
            yield path
    for folder in INPUT_DIRS:
        base = embedded_dir / folder
        if not base.is_dir():
            continue
        for path in sorted(base.rglob("*")):
            if not path.is_file():
                continue
            if path.name in IGNORED_FILES or ".vscode" in path.parts:
                continue
            yield path


def inputs_sha256(embedded_dir):
    """Hash of the page sources, identical on Windows, Linux and macOS."""
    digest = hashlib.sha256()
    digest.update(f"format={FORMAT_VERSION};target={TARGET}\n".encode("ascii"))
    # Sort on the text of the relative path: Path objects compare without
    # case on Windows and with case elsewhere.
    inputs = {p.relative_to(embedded_dir).as_posix(): p for p in iter_inputs(embedded_dir)}
    for rel in sorted(inputs):
        data = inputs[rel].read_bytes()
        # Line endings depend on the git checkout (core.autocrlf). A file with
        # a NUL byte is binary and hashed as is, whatever its extension.
        if b"\0" not in data:
            data = data.replace(b"\r\n", b"\n")
        digest.update(rel.encode("utf-8") + b"\0")
        digest.update(hashlib.sha256(data).digest())
    return digest.hexdigest()


def recorded_sha256(header_path):
    if not header_path.is_file():
        return None
    match = STAMP_RE.search(header_path.read_text(encoding="utf-8", errors="replace"))
    return match.group(1) if match else None


def c_array(data, symbol):
    lines = [
        f"#define {symbol}_size  {len(data)}",
        f"const unsigned char {symbol}[{len(data)}] PROGMEM = {{",
    ]
    for offset in range(0, len(data), 16):
        chunk = data[offset : offset + 16]
        lines.append("   " + ", ".join(f"0x{byte:02x}" for byte in chunk) + ",")
    lines[-1] = lines[-1].rstrip(",")
    lines.append("};")
    return "\n".join(lines) + "\n"


def render_header(name, stamp, body):
    text = HEADER_TEMPLATE.format(name=name)
    if stamp:
        text += f"{STAMP_PREFIX}{stamp}\n"
    return text + body + f"#endif //__{name}_h\n"


def gzip_bytes(data):
    compressor = zlib.compressobj(9, zlib.DEFLATED, 31)
    packed = compressor.compress(data) + compressor.flush()
    # gzip.compress / zlib write mtime=0 by default; force OS byte to 255
    # (unknown) so the header does not depend on the build host OS.
    return packed[:9] + b"\xff" + packed[10:]


def write_if_changed(path, text):
    data = text.encode("utf-8")
    if path.is_file() and path.read_bytes() == data:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return True


def find_tool(name):
    path = shutil.which(name)
    if not path and sys.platform == "win32":
        path = shutil.which(name + ".cmd") or shutil.which(name + ".exe")
    return path


def find_npm_cli(node, npm):
    node_bin = Path(node).resolve().parent
    candidates = [
        node_bin / "node_modules" / "npm" / "bin" / "npm-cli.js",
        node_bin.parent / "lib" / "node_modules" / "npm" / "bin" / "npm-cli.js",
        Path(npm).resolve().parent / "npm-cli.js",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def run_npm(node, npm, args, cwd):
    npm_cli = find_npm_cli(node, npm)
    if npm_cli:
        cmd = [node, str(npm_cli)] + args
        shell = False
    else:
        cmd = [npm] + args
        shell = sys.platform == "win32"
    print("$ npm " + " ".join(args), flush=True)
    subprocess.run(cmd, cwd=str(cwd), check=True, shell=shell)


def run_embedded_build(embedded_dir):
    node = find_tool("node")
    npm = find_tool("npm")
    if not node or not npm:
        raise RuntimeError(
            "Embedded page sources changed, but Node.js / npm were not found. "
            "Install Node v24.23.0 / npm 12.2.3 and run "
            "'python tools/build_embedded.py'."
        )
    node_modules = embedded_dir / "node_modules"
    lock_file = embedded_dir / "package-lock.json"
    installed_lock = node_modules / ".package-lock.json"
    webpack_bin = node_modules / ".bin" / (
        "webpack.cmd" if sys.platform == "win32" else "webpack"
    )
    need_ci = (
        not node_modules.is_dir()
        or not webpack_bin.exists()
        or (lock_file.is_file() and (
            not installed_lock.is_file()
            or installed_lock.stat().st_mtime < lock_file.stat().st_mtime
        ))
    )
    if need_ci:
        run_npm(node, npm, ["ci", "--no-audit", "--no-fund"], embedded_dir)
    run_npm(node, npm, ["run", TARGET], embedded_dir)


def ensure_embedded_assets(root_dir, force=False, check=False):
    root = Path(root_dir)
    embedded_dir = root / "embedded"
    http_dir = root / "esp3d" / "src" / "modules" / "http"
    header_path = http_dir / "embedded.h"
    favicon_header_path = http_dir / "favicon.h"

    if not (embedded_dir / "package.json").is_file():
        if header_path.is_file() and favicon_header_path.is_file():
            print(
                "Embedded page: submodule embedded/ not initialized, "
                "using committed embedded.h and favicon.h "
                "(git submodule update --init embedded)"
            )
            return False
        raise RuntimeError(
            "Embedded page submodule embedded/ is missing and "
            "esp3d/src/modules/http/embedded.h or favicon.h is absent. "
            "Run 'git submodule update --init embedded'."
        )

    current = inputs_sha256(embedded_dir)
    recorded = recorded_sha256(header_path)
    up_to_date = (
        not force
        and current == recorded
        and header_path.is_file()
        and favicon_header_path.is_file()
    )
    if up_to_date:
        print("Embedded page: up to date (target esp3d)")
        return False
    if check:
        raise RuntimeError(
            "Embedded page headers are out of date with embedded/. "
            "Run 'python tools/build_embedded.py'."
        )

    run_embedded_build(embedded_dir)

    bundle = embedded_dir / "dist" / TARGET / "index.html.gz"
    favicon_ico = embedded_dir / "assets" / "favicon.ico"
    if not bundle.is_file():
        raise RuntimeError(
            f"Embedded page build did not produce {bundle}. "
            "Check ESP3D-Embedded-WebPage (expected: npm run esp3d -> "
            "dist/esp3d/index.html.gz)."
        )
    if not favicon_ico.is_file():
        raise RuntimeError(f"Embedded page favicon not found: {favicon_ico}")

    page_gz = bundle.read_bytes()
    favicon_gz = gzip_bytes(favicon_ico.read_bytes())
    # Validate gzip streams before embedding them in flash.
    gzip.decompress(page_gz)
    gzip.decompress(favicon_gz)

    changed_h = write_if_changed(
        header_path,
        render_header("embedded", current, c_array(page_gz, "tool_html_gz")),
    )
    changed_fav = write_if_changed(
        favicon_header_path,
        render_header("favicon", None, c_array(favicon_gz, "favicon")),
    )
    print(
        f"Embedded page: rebuilt target '{TARGET}' "
        f"(index.html.gz {len(page_gz)} bytes, favicon.ico.gz {len(favicon_gz)} bytes; "
        f"embedded.h {'updated' if changed_h else 'unchanged'}, "
        f"favicon.h {'updated' if changed_fav else 'unchanged'})"
    )
    return changed_h or changed_fav


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--force", action="store_true", help="rebuild even if the sha256 matches"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="fail if embedded.h is out of date, without building",
    )
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent
    try:
        ensure_embedded_assets(root, force=args.force, check=args.check)
    except (RuntimeError, subprocess.CalledProcessError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
