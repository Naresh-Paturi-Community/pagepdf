<div align="center">

# PagePDF — Save any web page as a professional PDF

**A free, open-source Chrome / Edge extension that converts any web page into a polished PDF —
selectable-text print quality or a pixel-perfect full-page screenshot — stamped with date/time,
the source URL, and page numbers on every page.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-2563eb)
![No dependencies](https://img.shields.io/badge/dependencies-zero-7c3aed)
![Privacy](https://img.shields.io/badge/data%20collected-none-16a34a)

🌐 **Website:** https://naresh-paturi-community.github.io/pagepdf/

<img src="docs/screenshots/popup.png" alt="PagePDF popup" width="320">

</div>

---

## What it does

PagePDF gives you two ways to archive the page you're reading — both stamped with a clean,
professional footer (capture date/time, source URL, and **Page X of Y**):

| Mode | Best for | Output |
|------|----------|--------|
| **Print quality** | Articles, invoices, docs | Selectable / searchable text via Chrome's PDF engine |
| **Full screenshot** | Dashboards, visual pages | Pixel-perfect capture sliced into paper-sized pages |

Everything runs **locally** in your browser. Nothing is uploaded, tracked, or stored.

<div align="center">
<img src="docs/screenshots/print-output.png" alt="Generated PDF page with header and footer" width="420">
<br><em>A generated print-quality page — header, body, and a running footer.</em>
<br><br>
<img src="docs/screenshots/footer-detail.png" alt="Footer with date, URL and page number" width="620">
<br><em>The footer on every page: date/time · source URL · Page X of Y.</em>
</div>

## Features

- 🅰️ **Print-quality PDF** — selectable, searchable text rendered by Chrome's own engine.
- 🖼️ **Full-page screenshot** — the entire scrolling page, captured and paginated.
- 🕒 **Date & time stamp** on every export.
- 🔗 **Source URL & accurate page numbers** in a styled footer on every page.
- 📐 Letter / A4 / Legal, portrait or landscape, with toggles for each footer element.
- 🔒 **100% local & private** — no servers, no analytics, no accounts.
- ⚙️ **Zero dependencies** — even the screenshot PDF writer is purpose-built.

## Install (load unpacked)

1. **Download** this repository (clone, or *Code → Download ZIP* and unzip).
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the project folder.
4. Pin **PagePDF** from the puzzle-piece menu.

Then open any page → click the icon → pick a mode → **Create PDF**. The file saves to your Downloads.

> Internal pages (`chrome://`, the Web Store, etc.) can't be captured by any extension.

## How it works

A Manifest V3 extension built from first principles, no third-party code:

- **Print mode** calls Chrome's DevTools Protocol `Page.printToPDF` with custom header/footer
  templates — selectable text, correct pagination, no print-dialog dependency.
- **Screenshot mode** captures the full page beyond the viewport, slices it to paper proportions
  on an offscreen canvas, and assembles a multi-page PDF with a **hand-written PDF encoder**
  (DCTDecode image XObjects + a correct cross-reference table).
- **Privacy by architecture** — no remote calls, no storage of page content.

## Project layout

| Path | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest |
| `popup.{html,css,js}` | Toolbar UI |
| `background.js` | Print (`Page.printToPDF`) + full-page capture + downloads |
| `offscreen.{html,js}` | Canvas slicing, the screenshot PDF encoder, blob URLs |
| `icons/` | Generated extension icons |
| `docs/` | The project website (GitHub Pages) |
| `generate-icons.js` | Dev: regenerates `icons/*.png` |
| `test-pdf.js` | Dev: structural test of the screenshot PDF encoder |
| `test-cdp.{html,js}` | Dev: drives headless Chrome to verify the print pipeline |

## Build a distributable zip

```bash
./build.sh        # → dist/pagepdf.zip (shippable files only)
```

## Privacy

PagePDF collects nothing and transmits nothing. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE) © 2026 Naresh Paturi
