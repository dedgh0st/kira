import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

// Inventory the installed target platform. Every new license family needs a review.
const reviewed = new Set([
  "MIT",
  "OFL-1.1",
  "Apache-2.0",
  "LGPL-3.0-or-later",
  "BSD-3-Clause",
  "CC-BY-4.0",
  "ISC",
  "BlueOak-1.0.0",
  "0BSD",
]);
const command = process.env.npm_execpath;
const args = ["licenses", "list", "--prod", "--json"];
const groups = JSON.parse(
  execFileSync(command ? process.execPath : "pnpm", command ? [command, ...args] : args, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  }),
);
const packages = [];
const issues = new Set();
for (const [license, items] of Object.entries(groups)) {
  for (const { name, versions } of items) {
    assert.ok(name && Array.isArray(versions) && versions.length, "Incomplete pnpm license record");
    if (!reviewed.has(license)) issues.add(`${name} (${license})`);
    if (license === "LGPL-3.0-or-later" && !name.startsWith("@img/sharp-libvips-"))
      issues.add(`Review linkage for ${name}`);
    for (const version of versions) packages.push({ name, version, license });
  }
}
const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
for (const name of Object.keys(dependencies))
  if (!packages.some((item) => item.name === name)) issues.add(`Missing ${name}`);
packages.sort(
  (a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version, "en"),
);
const lockSha256 = createHash("sha256").update(readFileSync("pnpm-lock.yaml")).digest("hex");
if (process.argv.includes("--json"))
  console.log(
    JSON.stringify(
      { platform: process.platform, arch: process.arch, lockSha256, packages },
      null,
      2,
    ),
  );
else
  console.log(
    packages.length +
      " production package versions across " +
      Object.keys(groups).length +
      " licenses on " +
      process.platform +
      " " +
      process.arch +
      ".",
  );
if (issues.size) {
  console.error("Review dependency terms before release. See docs/RELEASE.md.");
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
}
