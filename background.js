// PagePDF service worker: full-page capture + PDF assembly orchestration.

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "makeScreenshotPdf") {
    handleScreenshot(msg.options)
      .then((r) => sendResponse(r))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true; // async
  }
  if (msg && msg.type === "makePrintPdf") {
    handlePrint(msg.options)
      .then((r) => sendResponse(r))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true; // async
  }
});

// Paper sizes in inches (portrait); Page.printToPDF expects inches.
const PAPER_IN = {
  Letter: { w: 8.5, h: 11 },
  A4: { w: 8.27, h: 11.69 },
  Legal: { w: 8.5, h: 14 },
};

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildTemplates(options) {
  // Header/footer templates run in an isolated context with NO inherited styles,
  // and default font-size is 0 — every style must be inline.
  const base =
    "font-family:-apple-system,'Segoe UI',Roboto,sans-serif;width:100%;" +
    "-webkit-print-color-adjust:exact;box-sizing:border-box;";

  const header =
    `<div style="${base}font-size:9px;font-weight:600;color:#111;` +
    `padding:0 12mm;">${escapeHtml(options.headerText)}</div>`;

  const leftParts = [];
  if (options.showDate) leftParts.push(escapeHtml(options.timestamp));
  if (options.showUrl) leftParts.push(escapeHtml(options.url));
  const left = leftParts.join("&nbsp;&nbsp;·&nbsp;&nbsp;");
  const right = options.showPages
    ? 'Page <span class="pageNumber"></span> of <span class="totalPages"></span>'
    : "";

  const footer =
    `<div style="${base}font-size:8px;color:#555;padding:0 12mm;` +
    `display:flex;justify-content:space-between;align-items:center;">` +
    `<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${left}</span>` +
    `<span style="white-space:nowrap;padding-left:8px;">${right}</span></div>`;

  return { header, footer };
}

async function handlePrint(options) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error("No active tab");

  const paper = PAPER_IN[options.paper] || PAPER_IN.A4;
  const { header, footer } = buildTemplates(options);
  const target = { tabId: tab.id };

  let base64;
  await chrome.debugger.attach(target, "1.3");
  try {
    await chrome.debugger.sendCommand(target, "Page.enable");
    const res = await chrome.debugger.sendCommand(target, "Page.printToPDF", {
      landscape: options.orientation === "landscape",
      displayHeaderFooter: true,
      printBackground: true,
      preferCSSPageSize: false,
      paperWidth: paper.w,
      paperHeight: paper.h,
      marginTop: 0.7,
      marginBottom: 0.7,
      marginLeft: 0.5,
      marginRight: 0.5,
      headerTemplate: header,
      footerTemplate: footer,
    });
    base64 = res.data;
  } finally {
    try {
      await chrome.debugger.detach(target);
    } catch (_) {
      /* already detached */
    }
  }

  await ensureOffscreen();
  const blob = await chrome.runtime.sendMessage({ target: "offscreen", type: "pdfBlob", base64 });
  if (!blob || !blob.objectUrl) {
    throw new Error(blob && blob.error ? blob.error : "Could not build PDF blob");
  }

  await chrome.downloads.download({ url: blob.objectUrl, filename: options.filename, saveAs: false });
  setTimeout(() => {
    chrome.runtime.sendMessage({ target: "offscreen", type: "revoke", objectUrl: blob.objectUrl });
  }, 4000);

  return { ok: true };
}

async function ensureOffscreen() {
  const existing = await chrome.offscreen.hasDocument?.();
  if (existing) return;
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["BLOBS"],
    justification: "Render the captured page into a PDF using a canvas.",
  });
}

async function captureFullPage(tabId) {
  const target = { tabId };
  await chrome.debugger.attach(target, "1.3");
  try {
    await chrome.debugger.sendCommand(target, "Page.enable");
    const metrics = await chrome.debugger.sendCommand(target, "Page.getLayoutMetrics");
    const size = metrics.cssContentSize || metrics.contentSize;
    const shot = await chrome.debugger.sendCommand(target, "Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: Math.ceil(size.width), height: Math.ceil(size.height), scale: 1 },
    });
    return "data:image/png;base64," + shot.data;
  } finally {
    try {
      await chrome.debugger.detach(target);
    } catch (_) {
      /* already detached */
    }
  }
}

async function handleScreenshot(options) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error("No active tab");

  const pngDataUrl = await captureFullPage(tab.id);

  await ensureOffscreen();
  const rendered = await chrome.runtime.sendMessage({
    target: "offscreen",
    type: "renderPdf",
    pngDataUrl,
    options,
  });
  if (!rendered || !rendered.objectUrl) {
    throw new Error(rendered && rendered.error ? rendered.error : "PDF render failed");
  }

  await chrome.downloads.download({
    url: rendered.objectUrl,
    filename: options.filename,
    saveAs: false,
  });

  // Release the blob URL shortly after the download has been handed off.
  setTimeout(() => {
    chrome.runtime.sendMessage({ target: "offscreen", type: "revoke", objectUrl: rendered.objectUrl });
  }, 4000);

  return { ok: true };
}
