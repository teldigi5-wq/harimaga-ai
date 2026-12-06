"use strict";

const path = require("node:path");
const {spawnSync} = require("node:child_process");

const root = path.dirname(
    require.resolve("eslint/package.json")
);

const result = spawnSync(
    process.execPath,
    [
        path.join(root, "bin", "eslint.js"),
        "--ext",
        ".js,.ts",
        "."
    ],
    {
        cwd: __dirname,
        env: {
            ...process.env,
            ESLINT_USE_FLAT_CONFIG: "false"
        },
        stdio: "inherit"
    }
);

if (result.error) throw result.error;

process.exitCode = result.status ?? 1;