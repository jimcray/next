// One session on a hosted build paired through the relay: add the host's project, send a message,
// wait for the reply, change math.ts in the project, open the diff. Screenshots <prefix>-NN-*.png.
// Usage: node remote-thread.mjs <profileDir> <outDir> <hosted-origin> <project-dir> <prefix>
// Env as e2e.mjs (SPIKE_RESOLVE, SPIKE_SPKI); logs sockets without queries, never tokens.
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
const require = NodeModule.createRequire(
  new URL("../../../../apps/web/package.json", import.meta.url),
);
const { chromium } = require("playwright");

const [profile, outDir, hosted, project, prefix] = process.argv.slice(2);
NodeFS.mkdirSync(outDir, { recursive: true });
const spki = process.env.SPIKE_SPKI;
const resolve = process.env.SPIKE_RESOLVE;
const ctx = await chromium.launchPersistentContext(profile, {
  viewport: { width: 1400, height: 900 },
  ignoreHTTPSErrors: !spki,
  args: [
    ...(resolve ? [`--host-resolver-rules=${resolve}`] : []),
    ...(spki ? [`--ignore-certificate-errors-spki-list=${spki}`] : []),
  ],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
const origins = new Set();
page.on("request", (r) => origins.add(new URL(r.url()).origin));
page.on("websocket", (ws) => console.log("websocket", ws.url().replace(/\?.*/, "?<query>")));
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log(`console.${m.type()}`, m.text().slice(0, 300));
});
page.on("requestfailed", (r) =>
  console.log("requestfailed", r.url().slice(0, 160), r.failure()?.errorText),
);

let n = 0;
const shot = async (name) => {
  n += 1;
  const file = `${outDir}/${prefix}-${String(n).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: file });
  console.log("screenshot", file);
  console.log("TEXT", (await page.innerText("body")).replace(/\n+/g, " | ").slice(0, 700));
};
const wait = (ms) => page.waitForTimeout(ms);
const step = async (name, run) => {
  const started = performance.now();
  try {
    await run();
    console.log("step", name, "ok", Math.round(performance.now() - started), "ms");
  } catch (error) {
    console.log("step", name, "FAILED", String(error).split("\n")[0]);
    await shot(`${name}-failed`);
    throw error;
  }
};

try {
  await step("open", async () => {
    await page.goto(hosted);
    await page
      .getByText("What should we work on?")
      .or(page.getByText("New thread"))
      .first()
      .waitFor({ timeout: 30000 });
  });
  if (await page.getByText("No projects yet").isVisible()) {
    await step("add-project", async () => {
      await page.getByText("Add project").first().click();
      await page.getByText("Local folder").click();
      const input = page.locator("input:focus");
      await input.fill(`${project}/`);
      await wait(1500);
      await input.press("Enter");
      await page.getByText(NodePath.basename(project)).first().waitFor({ timeout: 20000 });
      await wait(1500);
    });
  }
  await shot("project");
  const message = `Hello through the remote relay (${prefix})`;
  await step("send", async () => {
    const box = page.locator('[contenteditable="true"], textarea').first();
    await box.waitFor({ timeout: 20000 });
    await wait(2000);
    await box.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(message);
    await page.keyboard.press("Enter");
    // Sent once the message shows outside the composer, as the thread's first message.
    await page.getByText("You").first().waitFor({ timeout: 20000 });
  });
  await step("reply", async () => {
    await page.getByText("This turn is a replay").first().waitFor({ timeout: 60000 });
    await wait(2000);
  });
  await shot("reply");
  await step("change-file", async () => {
    NodeFS.appendFileSync(
      NodePath.join(project, "math.ts"),
      "\nexport const sub = (a: number, b: number) => a - b;\n",
    );
    await wait(5000);
  });
  await shot("after-change");
  await step("diff", async () => {
    await page
      .getByText(/Changes|\+\d+\s*-\d+/)
      .first()
      .click();
    await wait(4000);
    await page.getByText("math.ts").first().waitFor({ timeout: 20000 });
    await wait(1500);
  });
  await shot("diff");
  await step("diff-lines", async () => {
    // The diff panel lists files collapsed; its row's chevron sits left of the file name.
    const box = await page.getByText("math.ts").last().boundingBox();
    await page.mouse.click(box.x - 36, box.y + box.height / 2);
    await page.getByText("export const sub").first().waitFor({ timeout: 20000 });
    await wait(1500);
  });
  await shot("diff-lines");
} finally {
  console.log("url", page.url().replace(/#.*/, "#<fragment>"));
  console.log("origins", [...origins].join(" "));
  await ctx.close();
}
