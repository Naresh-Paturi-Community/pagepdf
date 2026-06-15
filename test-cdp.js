// Drives headless Chrome via the DevTools Protocol to exercise the exact
// Page.printToPDF call (and header/footer templates) the extension uses.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;
const FILE_URL = "file://" + path.join(__dirname, "test-cdp.html");

// ---- mirror background.js buildTemplates() exactly ----
function escapeHtml(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function buildTemplates(options) {
  const base = "font-family:-apple-system,'Segoe UI',Roboto,sans-serif;width:100%;-webkit-print-color-adjust:exact;box-sizing:border-box;";
  const header = `<div style="${base}font-size:9px;font-weight:600;color:#111;padding:0 12mm;">${escapeHtml(options.headerText)}</div>`;
  const leftParts = [];
  if (options.showDate) leftParts.push(escapeHtml(options.timestamp));
  if (options.showUrl) leftParts.push(escapeHtml(options.url));
  const left = leftParts.join("&nbsp;&nbsp;·&nbsp;&nbsp;");
  const right = options.showPages ? 'Page <span class="pageNumber"></span> of <span class="totalPages"></span>' : "";
  const footer = `<div style="${base}font-size:8px;color:#555;padding:0 12mm;display:flex;justify-content:space-between;align-items:center;">` +
    `<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${left}</span>` +
    `<span style="white-space:nowrap;padding-left:8px;">${right}</span></div>`;
  return { header, footer };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const profile = fs.mkdtempSync("/tmp/cdp-");
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`, FILE_URL,
  ]);
  try {
    // Wait for the page target and its websocket URL.
    let target;
    for (let i = 0; i < 50; i++) {
      await sleep(200);
      try {
        const list = await (await fetch(`http://localhost:${PORT}/json`)).json();
        target = list.find((t) => t.type === "page" && t.url.startsWith("file://"));
        if (target && target.webSocketDebuggerUrl) break;
      } catch (_) {}
    }
    if (!target) throw new Error("no page target");

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const { resolve, reject } = pending.get(m.id);
        pending.delete(m.id);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      }
    };
    const send = (method, params) =>
      new Promise((resolve, reject) => { id++; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });

    await send("Page.enable");
    await sleep(800); // let the file finish rendering

    const options = {
      headerText: "Acme Pay — Payment Statement (June 2026)",
      url: "https://dashboard.acmepay.com/statements/2026-06",
      timestamp: "6/15/2026, 1:15 PM",
      paper: "A4", orientation: "portrait",
      showDate: true, showUrl: true, showPages: true,
    };
    const { header, footer } = buildTemplates(options);

    const res = await send("Page.printToPDF", {
      landscape: false, displayHeaderFooter: true, printBackground: true, preferCSSPageSize: false,
      paperWidth: 8.27, paperHeight: 11.69,
      marginTop: 0.7, marginBottom: 0.7, marginLeft: 0.5, marginRight: 0.5,
      headerTemplate: header, footerTemplate: footer,
    });

    const buf = Buffer.from(res.data, "base64");
    fs.writeFileSync("/tmp/cdp-out.pdf", buf);
    const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    console.log("OK: wrote /tmp/cdp-out.pdf  bytes=" + buf.length + "  pages=" + pages);
    ws.close();
  } finally {
    chrome.kill();
  }
}
main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
