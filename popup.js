// PagePDF popup controller

let mode = "print";

const $ = (sel) => document.querySelector(sel);
const statusEl = $("#status");

function setStatus(text, kind) {
  statusEl.textContent = text || "";
  statusEl.className = "status" + (kind ? " " + kind : "");
}

function applyModeVisibility() {
  document.querySelectorAll("[data-only]").forEach((el) => {
    el.hidden = el.getAttribute("data-only") !== mode;
  });
}

// --- mode switch ---
document.querySelectorAll(".mode").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".mode").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    mode = btn.dataset.mode;
    applyModeVisibility();
    setStatus("");
  });
});

// --- prefill header with the active tab's title ---
async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

(async () => {
  applyModeVisibility();
  const tab = await getActiveTab();
  if (tab && tab.title) $("#headerText").value = tab.title;
})();

function sanitizeFilename(name) {
  return (name || "page")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "page";
}

function collectOptions(tab) {
  const now = new Date();
  return {
    headerText: $("#headerText").value.trim() || tab.title || "",
    url: tab.url || "",
    paper: $("#paper").value,
    orientation: $("#orientation").value,
    showDate: $("#showDate").checked,
    showUrl: $("#showUrl").checked,
    showPages: $("#showPages").checked,
    timestamp: now.toLocaleString(),
    filename:
      sanitizeFilename($("#headerText").value || tab.title) +
      " - " +
      now.toISOString().slice(0, 10) +
      ".pdf",
  };
}

// --- PRINT MODE: Chrome DevTools Protocol Page.printToPDF. Generates a
// selectable-text PDF directly, with a styled header/footer (date/time, URL,
// Page X of Y) on every page. Runs in the background — no reflow, no print
// dialog — and downloads straight to Downloads, like screenshot mode.
async function runPrint(tab, opts) {
  setStatus("Generating PDF…", "");
  const res = await chrome.runtime.sendMessage({ type: "makePrintPdf", options: opts });
  if (res && res.ok) {
    setStatus("PDF saved to your Downloads.", "ok");
  } else {
    setStatus("Failed: " + (res && res.error ? res.error : "unknown error"), "err");
  }
}

async function runScreenshot(tab, opts) {
  setStatus("Capturing full page…", "");
  const res = await chrome.runtime.sendMessage({ type: "makeScreenshotPdf", options: opts });
  if (res && res.ok) {
    setStatus("PDF saved to your Downloads.", "ok");
  } else {
    setStatus("Failed: " + (res && res.error ? res.error : "unknown error"), "err");
  }
}

$("#create").addEventListener("click", async () => {
  const btn = $("#create");
  btn.disabled = true;
  try {
    const tab = await getActiveTab();
    if (!tab) throw new Error("No active tab");
    if (/^(chrome|edge|about|chrome-extension):/i.test(tab.url || "")) {
      throw new Error("This page cannot be captured by extensions.");
    }
    const opts = collectOptions(tab);
    if (mode === "print") await runPrint(tab, opts);
    else await runScreenshot(tab, opts);
  } catch (e) {
    setStatus("Failed: " + e.message, "err");
  } finally {
    btn.disabled = false;
  }
});
