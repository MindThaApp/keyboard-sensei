#!/usr/bin/env node
// Fails when a workspace package is missing from a Dockerfile's list of package.json files.
// Those lists are written by hand, and the images are only built after a merge to master, so
// a forgotten package would otherwise first show up as a broken deploy.
// Usage: node scripts/check-dockerfiles.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packages = readdirSync(join(root, "packages")).filter((name) => existsSync(join(root, "packages", name, "package.json")));
const problems = [];
for (const file of ["apps/api/Dockerfile", "apps/web/Dockerfile"]) {
  const lines = readFileSync(join(root, file), "utf8").split(/\r?\n/);
  for (const name of packages) {
    const manifest = `packages/${name}/package.json`;
    if (!lines.includes(`COPY ${manifest} ${manifest}`)) problems.push(`${file}: missing "COPY ${manifest} ${manifest}"`);
  }
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`check-dockerfiles: ok (${packages.length} packages)`);
