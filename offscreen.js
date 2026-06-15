// PagePDF offscreen document: turns a full-page PNG into a multi-page PDF.
// Runs in a DOM context so it can use <canvas> and Blob URLs.

const PAPER_PT = {
  Letter: [612, 792],
  A4: [595.28, 841.89],
  Legal: [612, 1008],
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target !== "offscreen") return;

  if (msg.type === "renderPdf") {
    renderPdf(msg.pngDataUrl, msg.options)
      .then((objectUrl) => sendResponse({ objectUrl }))
      .catch((e) => sendResponse({ error: e.message }));
    return true; // async
  }
  if (msg.type === "pdfBlob") {
    try {
      const bin = atob(msg.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/pdf" });
      sendResponse({ objectUrl: URL.createObjectURL(blob) });
    } catch (e) {
      sendResponse({ error: e.message });
    }
    return true;
  }
  if (msg.type === "revoke") {
    try {
      URL.revokeObjectURL(msg.objectUrl);
    } catch (_) {}
    sendResponse({ ok: true });
  }
});

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode captured image"));
    img.src = src;
  });
}

function dataUrlToBytes(dataUrl) {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function renderPdf(pngDataUrl, options) {
  const img = await loadImage(pngDataUrl);
  const imgW = img.naturalWidth;
  const imgH = img.naturalHeight;
  if (!imgW || !imgH) throw new Error("Empty capture");

  const [paperW, paperH] = PAPER_PT[options.paper] || PAPER_PT.A4;
  const scale = paperW / imgW; // px -> pt

  const showFooter = options.showDate || options.showUrl || options.showPages;
  const footerPx = showFooter ? Math.max(26, Math.round(imgW * 0.02)) : 0;
  const contentPx = Math.max(1, Math.round(imgW * (paperH / paperW)) - footerPx);
  const pageCount = Math.max(1, Math.ceil(imgH / contentPx));

  const pages = [];
  for (let i = 0; i < pageCount; i++) {
    const srcY = i * contentPx;
    const sliceH = Math.min(contentPx, imgH - srcY);
    const canvasH = sliceH + footerPx;

    const canvas = document.createElement("canvas");
    canvas.width = imgW;
    canvas.height = canvasH;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, imgW, canvasH);
    ctx.drawImage(img, 0, srcY, imgW, sliceH, 0, 0, imgW, sliceH);

    if (footerPx) drawFooter(ctx, imgW, sliceH, footerPx, options, i + 1, pageCount);

    const jpeg = dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.9));
    pages.push({ jpeg, w: imgW, h: canvasH, wpt: paperW, hpt: canvasH * scale });
  }

  const pdfBytes = buildPdf(pages);
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  return URL.createObjectURL(blob);
}

function drawFooter(ctx, w, y, h, options, pageNum, pageTotal) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, y, w, h);
  ctx.strokeStyle = "#d0d0d0";
  ctx.lineWidth = Math.max(1, Math.round(h * 0.03));
  ctx.beginPath();
  ctx.moveTo(0, y + 1);
  ctx.lineTo(w, y + 1);
  ctx.stroke();

  const fontPx = Math.round(h * 0.42);
  const pad = Math.round(w * 0.012);
  const midY = y + h / 2;
  ctx.fillStyle = "#555555";
  ctx.font = `${fontPx}px -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textBaseline = "middle";

  const left = [];
  if (options.showDate) left.push(options.timestamp);
  if (options.showUrl) left.push(options.url);
  ctx.textAlign = "left";
  ctx.fillText(truncate(ctx, left.join("   ·   "), w * 0.7), pad, midY);

  if (options.showPages) {
    ctx.textAlign = "right";
    ctx.fillText(`Page ${pageNum} of ${pageTotal}`, w - pad, midY);
  }
}

function truncate(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

// --- Minimal PDF writer: one JPEG image per page (DCTDecode) ---
function buildPdf(pages) {
  const enc = new TextEncoder();
  const chunks = [];
  let len = 0;
  const offsets = [];

  const put = (x) => {
    const u = x instanceof Uint8Array ? x : enc.encode(x);
    chunks.push(u);
    len += u.length;
  };
  const startObj = (id) => {
    offsets[id] = len;
  };

  const totalObjs = 2 + pages.length * 3;

  put("%PDF-1.4\n%âãÏÓ\n");

  // 1: Catalog
  startObj(1);
  put("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  startObj(2);
  put(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((p, i) => {
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    const wpt = p.wpt.toFixed(2);
    const hpt = p.hpt.toFixed(2);

    // Page
    startObj(pageId);
    put(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R ` +
        `/MediaBox [0 0 ${wpt} ${hpt}] ` +
        `/Resources << /XObject << /Im0 ${imageId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>\nendobj\n`
    );

    // Content stream draws the image to fill the page.
    const stream = `q ${wpt} 0 0 ${hpt} 0 0 cm /Im0 Do Q`;
    startObj(contentId);
    put(`${contentId} 0 obj\n<< /Length ${enc.encode(stream).length} >>\nstream\n${stream}\nendstream\nendobj\n`);

    // Image XObject (JPEG)
    startObj(imageId);
    put(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image ` +
        `/Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
        `/Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`
    );
    put(p.jpeg);
    put("\nendstream\nendobj\n");
  });

  // xref
  const xrefStart = len;
  let xref = `xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= totalObjs; id++) {
    xref += String(offsets[id]).padStart(10, "0") + " 00000 n \n";
  }
  put(xref);
  put(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(len);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}
