#!/usr/bin/env node

import {readFile, writeFile, appendFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";

const executable = process.env.UNPIN_BIN || "unpin";
const lockPath = new URL("../unpins-lock.json", import.meta.url);
const lock = JSON.parse(await readFile(lockPath, "utf8"));
const versions = {unpins: {}, github: {}};

for (const name of ["ffmpeg", "poppler-utils"]) {
  const result = spawnSync(executable, ["info", name], {encoding: "utf8", stdio: "pipe"});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`unpin info ${name} non riuscito: ${(result.stderr || result.stdout).trim()}`);
  const output = result.stdout + "\n" + result.stderr;
  const version = output.match(/^\s*Version:\s*([^\s"']+)(?=\s|$)/im)?.[1];
  if (!version) throw new Error(`Versione di ${name} non trovata nell'output di unpin info; lock lasciato invariato.`);
  versions.unpins[name] = version;
}

for (const [name, repository] of [["magick", "ImageMagick/ImageMagick"], ["yt-dlp", "yt-dlp/yt-dlp"]]) {
  const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {headers: {Accept: "application/vnd.github+json", "User-Agent": "biolaris-runtime-update-check"}});
  if (!response.ok) throw new Error(`Controllo release ${repository} fallito: HTTP ${response.status}`);
  const release = await response.json();
  if (!release.tag_name || release.draft || release.prerelease) throw new Error(`Release stabile non trovata per ${repository}`);
  versions.github[name] = release.tag_name;
}

const changed = Object.entries(versions).some(([source, entries]) => Object.entries(entries).some(([name, version]) => lock[source]?.[name] !== version));
if (changed) await writeFile(lockPath, JSON.stringify({schemaVersion: 1, ...versions}, null, 2) + "\n");
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
console.log(changed ? `Versioni unpins aggiornate: ${JSON.stringify(versions)}` : "Versioni unpins invariate.");
