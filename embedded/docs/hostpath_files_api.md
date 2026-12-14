# HostPath and the files API

The firmware can host the WebUI package in a subdirectory of its filesystem
(the `HostPath`, e.g. `/www` on grblHAL) instead of the filesystem root. The
page and the mock server follow the same conventions.

## Reporting

`[ESP800]json` reports the `HostPath` (the mock echoes its configured value).
The page stores it and roots the FileSystem panel at it: listing `/` shows the
HostPath content.

## Path conventions

- Query-driven `/files` (and `/sdfiles`) actions - `list`, `delete`,
  `createdir` - use paths **relative to the HostPath**.
- Uploads and direct file access use **absolute filesystem paths**: the page
  prepends the HostPath for flash FS uploads and downloads (`toFSPath()` in
  `src/index.js`); SD paths are already absolute.
- The mock receives uploads with the absolute FS path as multipart filename
  and maps them back to the HostPath-relative listing.

## Mock server configuration

- Set with `npm run dev root=www` (launcher), the `HOSTPATH` env var, or the
  first CLI argument: `npm run server -- /www`.
- Fixtures for a host path live under `server/public/www/`.
- The packaged page is looked up at the filesystem root first, then under the
  host path.
- Git Bash mangles leading-`/` arguments into Windows paths - use `//www`
  instead of `/www` (the server rejects Windows-style values with a hint).
