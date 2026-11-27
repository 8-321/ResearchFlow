import { chromium } from "playwright-core";
import fs from "node:fs";

const base = "http://127.0.0.1:8788/";
const outDir = "D:/科研/ResearchFlow/evidence/phase1/screenshots";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
page.on("pageerror", (error) => consoleErrors.push(String(error)));

await page.goto(base, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({ content: ".topbar{position:static !important} .new-plan-side{position:static !important}" });
const desktopNewOverflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
await page.screenshot({ path: outDir + "/01-new-plan.png", fullPage: true });

const sample = "围绕纤维素基摩擦纳米发电机，寻找近五年高质量综述，重点关注摩擦起电机理、纤维结构和可穿戴传感应用。";
await page.fill("textarea.natural-input", sample);
await page.fill("#topic", "纤维素基摩擦纳米发电机");
await page.fill("#object", "纤维素纳米纤维薄膜");
await page.locator("button.chip").filter({ hasText: "叙述性综述" }).click();
await page.locator("label.segment", { hasText: "近 5 年" }).click();
await page.getByRole("button", { name: /^英文/ }).click();
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: outDir + "/02-new-plan-filled.png", fullPage: true });

await page.getByTestId("submit-plan").click();
await page.waitForURL(/#\/plans\//, { timeout: 20000 });
await page.waitForSelector(".preview-head h1", { timeout: 15000 });
await page.waitForFunction(() => !document.querySelector(".preview-loading"), null, { timeout: 15000 });
await page.waitForTimeout(400);
const planUrl = page.url();
const planId = planUrl.split("/plans/")[1];
const desktopPreviewOverflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
await page.addStyleTag({ content: ".preview-rail{position:static !important}" });
await page.screenshot({ path: outDir + "/03-plan-preview.png", fullPage: true });

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mobile.goto(base, { waitUntil: "networkidle" });
await mobile.evaluate(() => document.fonts.ready);
await mobile.addStyleTag({ content: ".topbar{position:static !important}" });
const mobileNewOverflow = await mobile.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
await mobile.screenshot({ path: outDir + "/06-mobile-new-plan.png", fullPage: true });
await mobile.goto(base + "#/plans/" + planId, { waitUntil: "networkidle" });
await mobile.waitForSelector(".preview-head h1");
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: outDir + "/08-mobile-preview-viewport.png" });
const mobilePreviewOverflow = await mobile.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
await mobile.addStyleTag({ content: ".topbar{position:static !important} .preview-rail{position:static !important}" });
await mobile.screenshot({ path: outDir + "/07-mobile-preview.png", fullPage: true });

await page.getByTestId("open-confirm").click();
await page.waitForSelector("[data-testid=confirm-dialog]");
await page.waitForTimeout(400);
await page.screenshot({ path: outDir + "/04-confirm-dialog.png" });

await page.getByTestId("ack-checkbox").click();
await page.getByTestId("confirm-run-button").click();
await page.waitForSelector("[data-testid=run-box]", { timeout: 20000 });
await page.waitForTimeout(400);
await page.screenshot({ path: outDir + "/05-confirmed-run.png", fullPage: true });

const plan = await (await fetch("http://127.0.0.1:8788/api/plans/" + planId)).json();
const runs = await (await fetch("http://127.0.0.1:8788/api/plans/" + planId + "/runs")).json();
const health = await (await fetch("http://127.0.0.1:8788/health")).json();
fs.writeFileSync(outDir + "/ui-run.json", JSON.stringify({
  generated_at: new Date().toISOString(),
  plan_url: planUrl,
  plan_id: planId,
  health,
  plan: {
    status: plan.status,
    revision: plan.plan_revision,
    warnings: plan.warnings,
    concept_groups: [...new Set(plan.terms.map((term) => term.concept_group))],
    term_count: plan.terms.length,
    filters: plan.filters.map((item) => item.label),
    providers: plan.providers.filter((item) => item.enabled).map((item) => item.provider_name),
    authorization_denies_download: plan.authorization.does_not_grant.includes("下载全文 PDF")
  },
  run: runs.runs[0] ?? null,
  overflow: { desktopNew: desktopNewOverflow, desktopPreview: desktopPreviewOverflow, mobileNew: mobileNewOverflow, mobilePreview: mobilePreviewOverflow },
  console_errors: consoleErrors,
  screenshots: fs.readdirSync(outDir).filter((name) => name.endsWith(".png")).sort()
}, null, 2), "utf8");

await browser.close();
console.log(JSON.stringify({ planId, status: plan.status, run: runs.runs[0]?.status ?? null, consoleErrors }, null, 2));
