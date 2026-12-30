#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { parse } from "./parser.js";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run parse -- <file.zno>");
  process.exitCode = 2;
} else {
  try {
    const source = await readFile(path, "utf8");
    console.log(JSON.stringify(parse(source), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
