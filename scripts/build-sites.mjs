import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { build } from "esbuild";

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};
const files = ["index.html", "favicon.svg", ...(await readdir("dist/assets")).map(name => `assets/${name}`)];
const assets = Object.fromEntries(await Promise.all(files.map(async path => [
  `/${path}`, { body: await readFile(join("dist", path), "utf8"), contentType: contentTypes[extname(path)] },
])));

await build({
  entryPoints: ["sites/worker.ts"], bundle: true, platform: "browser", format: "esm", target: "es2022",
  outfile: "dist/server/index.js", minify: true,
  define: { "process.env.ORBIT_OPENAI_MODEL": '"gpt-5-mini"', "process.env.ORBIT_OPENAI_IMAGE_MODEL": '"gpt-image-2.6-flare"' },
  plugins: [{ name: "orbit-static-assets", setup(builder) {
    builder.onResolve({ filter: /^orbit:assets$/ }, () => ({ path: "assets", namespace: "orbit-static-assets" }));
    builder.onLoad({ filter: /^assets$/, namespace: "orbit-static-assets" }, () => ({ contents: JSON.stringify(assets), loader: "json" }));
  } }],
});
