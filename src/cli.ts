#!/usr/bin/env node
// The command-line entry point. Everything else lives in mdchunk.ts.
import { readFileSync } from "node:fs";

import { main } from "./mdchunk.js";

process.exitCode = main(process.argv.slice(2), (path) => readFileSync(path, "utf8"));
