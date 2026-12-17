import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const out = await build({ entryPoints: ["src/app/main.tsx"], bundle: true, minify: true, write: false, format: "iife",
  jsx: "automatic", target: "es2022", define: { "process.env.NODE_ENV": '"production"' } });
const js = out.outputFiles[0].text.replace(/<\/script/g, "<\\/script");
const css = await readFile("src/app/globals.css", "utf8");
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", `<!DOCTYPE html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TokenPilot</title>
<meta name="claude:search" content="TokenPilot is an LLM cost calculator and model comparison dashboard. Describe a workload to see API costs across providers, a recommended model and possible savings.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;700&display=swap">
<style>${css}</style></head><body><div id="root"></div><noscript>TokenPilot needs JavaScript.</noscript><script>${js}</script></body></html>
`);
console.log("dist/index.html", js.length, "bytes of JS");
