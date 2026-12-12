const express = require("express");
const chalk = require("chalk");
const port = 8080;

/*
 * Mock ESP3D backend for development (npm run server / npm run dev).
 * The screen UI does not talk to it yet: printer state is simulated in
 * src/core/printer.ts. This is the place to grow the firmware endpoints
 * (see embedded/config/server.js) when the UI gets wired to ESP3D.
 */
const app = express();

app.get("/command", (req, res) => {
    const cmd = String(req.query.cmd || req.query.commandText || "");
    console.log(chalk.white("[command] " + cmd));
    res.send("ok\n");
});

app.listen(port, () =>
    console.log(chalk.green(`[express] Mock ESP3D listening on port ${port}`))
);
