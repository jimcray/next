// Drives the hosted web build in headless Chromium; logs console errors, failed requests, origins.
// Usage: node e2e.mjs <profileDir> <outDir> pair <hosted> <host> <token> | pairurl <link>|- | open <url>
//        | click <text>[||<text>...] | type <text>
// `pairurl -` reads the link from stdin, for links that carry a relay device token.
import * as NodeModule from "node:module";
import * as NodeFS from "node:fs";
const require = NodeModule.createRequire(
  new URL("../../../../apps/web/package.json", import.meta.url),
);
const { chromium } = require("playwright");

const [profile, outDir, step, ...args] = process.argv.slice(2);
NodeFS.mkdirSync(outDir, { recursive: true });
// SPIKE_RESOLVE="MAP *.test 127.0.0.1" gives loopback servers non-loopback names, so the browser
// applies mixed-content and local-network rules as it would for a real hosted origin.
const resolve = process.env.SPIKE_RESOLVE;
// SPIKE_SPKI="<base64 sha256 of a key>,..." trusts only those keys' certificates in this profile;
// without it the profile ignores every certificate error, as in the local run.
const spki = process.env.SPIKE_SPKI;
const ctx = await chromium.launchPersistentContext(profile, {
  viewport: { width: 1400, height: 900 },
  ignoreHTTPSErrors: !spki,
  args: [
    ...(resolve ? [`--host-resolver-rules=${resolve}`] : []),
    ...(spki ? [`--ignore-certificate-errors-spki-list=${spki}`] : []),
  ],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
if (process.env.SPIKE_TRACE_HISTORY) {
  // Logs who changes the address, to find what leaves a page.
  await page.addInitScript(() => {
    for (const name of ["pushState", "replaceState"]) {
      const original = history[name].bind(history);
      history[name] = (state, title, url) => {
        console.warn(
          `history.${name} ${String(url).split("#")[0]} ${new Error().stack.split("\n").slice(2, 7).join(" | ")}`,
        );
        return original(state, title, url);
      };
    }
  });
}
const origins = new Set();
page.on("request", (r) => origins.add(new URL(r.url()).origin));
page.on("websocket", (ws) => console.log("websocket", ws.url().replace(/\?.*/, "?<query>")));
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log(
      `console.${m.type()}`,
      m.text().slice(0, process.env.SPIKE_TRACE_HISTORY ? 900 : 300),
    );
});
page.on("response", (r) => {
  if (r.status() >= 400) console.log("http", r.status(), r.url().replace(/[?#].*/, ""));
});
page.on("requestfailed", (r) =>
  console.log("requestfailed", r.url().slice(0, 160), r.failure()?.errorText),
);

const state = `${outDir}/.last-url`;
const wait = (ms) => page.waitForTimeout(ms);
if (step === "pairurl") {
  // A whole hosted pairing link, such as one whose fragment carries a relay route.
  let link = args[0];
  if (link === "-") {
    link = "";
    for await (const chunk of process.stdin) link += chunk;
    link = link.trim();
  }
  await page.goto(link);
  await wait(3000);
  await page.screenshot({ path: `${outDir}/pair-confirm.png` });
  const clicked = performance.now();
  await page.getByRole("button", { name: "Add backend" }).click();
  await page
    .getByText("Backend paired")
    .waitFor({ timeout: 30000 })
    .then(() =>
      console.log("paired", Math.round(performance.now() - clicked), "ms after Add backend"),
    )
    .catch(() => console.log("not paired after 30 s"));
  for (let i = 0; i < Number(args[1] ?? 12000) / 1000; i++) {
    await wait(1000);
    console.log("at", i + 1, "s", page.url());
    if (i === 2) await page.screenshot({ path: `${outDir}/pair-after-3s.png` });
  }
} else if (step === "pair") {
  const [hosted, host, token] = args;
  const url = new URL("/pair", hosted);
  url.searchParams.set("host", host);
  url.searchParams.set("label", "Spike host");
  url.hash = `token=${token}`;
  await page.goto(url.toString());
  await wait(3000);
  await page.screenshot({ path: `${outDir}/pair-confirm.png` });
  await page.getByRole("button", { name: "Add backend" }).click();
  await wait(8000);
} else {
  await page.goto(step === "open" ? args[0] : NodeFS.readFileSync(state, "utf8"));
  await wait(5000);
  if (step === "click") {
    // "A||B" clicks A, then B, in one page load.
    for (const text of args[0].split("||")) {
      await page.getByText(text, { exact: false }).first().click();
      await wait(Number(args[1] ?? 4000));
    }
  } else if (step === "type") {
    const box = page.locator('[contenteditable="true"], textarea').first();
    await box.click();
    await page.keyboard.type(args[0]);
    await page.keyboard.press("Enter");
    await wait(Number(args[1] ?? 15000));
  }
}
NodeFS.writeFileSync(state, page.url());
const n = NodeFS.readdirSync(outDir).filter((f) => f.endsWith(".png")).length;
const png = `${outDir}/${String(n).padStart(2, "0")}-${step}.png`;
await page.screenshot({ path: png });
console.log("screenshot", png);
console.log("url", page.url().replace(/#.*/, "#<fragment>"));
console.log("origins", [...origins].join(" "));
console.log("TEXT", (await page.innerText("body")).replace(/\n+/g, " | ").slice(0, 1200));
await ctx.close();
