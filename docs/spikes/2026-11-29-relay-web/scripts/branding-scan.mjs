// Visit every Settings page of the paired hosted build and report upstream names in the text.
// Usage: node branding-scan.mjs <profileDir> <hostedOrigin> <outDir>
import * as NodeModule from "node:module";
const require = NodeModule.createRequire(
  new URL("../../../../apps/web/package.json", import.meta.url),
);
const { chromium } = require("playwright");

const [profile, hosted, outDir] = process.argv.slice(2);
const pages =
  "about access appearance archived beta browser chat connections devices diagnostics diffs general integrations keybindings labs maintenance open-source-licenses projects providers relay scheduled-tasks secrets snap-shot source-control storage threads voice workers worktrees".split(
    " ",
  );
const upstream =
  /\bT3\b|T3 ?Code|T3 Connect|T3 Chat|t3\.codes|t3\.chat|app\.t3|Clerk|Axiom|\bt3\b/g;
const resolve = process.env.SPIKE_RESOLVE;
const ctx = await chromium.launchPersistentContext(profile, {
  viewport: { width: 1400, height: 900 },
  ignoreHTTPSErrors: true,
  args: resolve ? [`--host-resolver-rules=${resolve}`] : [],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
const origins = new Set();
page.on("request", (r) => origins.add(new URL(r.url()).origin));
for (const name of pages) {
  await page.goto(`${hosted}/settings/${name}`);
  await page.waitForTimeout(2500);
  const text = await page.innerText("body");
  const hits = [...new Set(text.match(upstream) ?? [])];
  if (hits.length > 0) {
    const lines = text
      .split("\n")
      .filter((l) => upstream.test(l))
      .slice(0, 4);
    console.log(`${name}: ${hits.join(", ")} :: ${lines.join(" | ").slice(0, 300)}`);
    await page.screenshot({ path: `${outDir}/branding-${name}.png` });
  }
}
console.log("origins requested:", [...origins].join(" "));
await ctx.close();
