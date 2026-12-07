import { chromium } from "@playwright/test";

const site = new URL(process.argv[2] || "https://mdip-ecru.vercel.app");
const browser = await chromium.launch({ channel: "chrome", headless: false });
const context = await browser.newContext();
const pending = new Set(["Google sign-in", "sample inspection", "authenticated upload", "DeepSeek reply with citations", "approval", "audit readback"]);
let googleVisited = false;
let approval;
function pass(step) {
  if (pending.delete(step)) console.log("PASS", step);
}
const handlers = {
  "/scheduler/inspect": () => pass("sample inspection"),
  "/scheduler/upload": async (request) => {
    if (!(await request.headerValue("authorization"))) return;
    pass("authenticated upload");
    if (googleVisited) pass("Google sign-in");
  },
  "/copilot/chat": async (_request, response) => {
    const reply = await response.json();
    if (reply.llm_enhanced && /deepseek/i.test(reply.model) && reply.citations?.length) pass("DeepSeek reply with citations");
  },
  "/risks/decisions/flag": async (_request, response) => {
    const review = await response.json();
    if (!review.success || review.decision !== "AUTHORIZED" || !review.entry?.timestamp) return;
    approval = review.entry;
    pass("approval");
  },
  "/risks/audit-log": async (_request, response) => {
    if (!approval) return;
    const rows = await response.json();
    if (rows.some(row => row.action_id === approval.action_id && row.timestamp === approval.timestamp && row.reviewer_id === approval.reviewer_id)) pass("audit readback");
  },
};
async function verifyApiResponse(path, request, response) {
  const handle = handlers[path];
  if (handle) await handle(request, response);
}
context.on("response", async response => {
  const url = new URL(response.url());
  if (url.hostname === "accounts.google.com") googleVisited = true;
  if (!response.ok() || !url.pathname.startsWith("/api/v1/")) return;
  if (url.protocol !== "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return;
  try {
    await verifyApiResponse(url.pathname.slice("/api/v1".length), response.request(), response);
  } catch (error) {
    console.error("Could not verify response for", url.pathname, error.message);
  }
});

try {
  const page = await context.newPage();
  console.log("Inspect the sample, sign in with Google, upload the demo schedule, ask about a specific task and check its cited facts. Authorize a disposable action, then refresh the audit log.");
  await page.goto(site.href);
  const deadline = Date.now() + 10 * 60_000;
  while (pending.size && Date.now() < deadline && browser.isConnected() && context.pages().length) {
    await new Promise(resolve => setTimeout(resolve, 500));
  }
} finally {
  if (pending.size) {
    console.error("UNVERIFIED", [...pending].join(", "));
    process.exitCode = 1;
  }
  await browser.close();
}
