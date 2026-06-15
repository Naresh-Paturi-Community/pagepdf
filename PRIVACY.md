# Privacy Policy — PagePDF

_Last updated: 2026-06-15_

PagePDF is designed to be private by default. In plain terms:

- **No data collection.** PagePDF does not collect, store, or transmit any personal
  information, browsing history, or page content.
- **No servers.** There is no backend. Everything happens locally inside your browser.
- **No analytics or tracking.** PagePDF includes no telemetry, trackers, or third-party scripts.
- **No accounts.** No sign-up or login is required or offered.

## What the extension accesses

When you click **Create PDF**, PagePDF reads the content of the **active tab** only — and
only at that moment — in order to render it into a PDF that is saved to your computer's
Downloads folder. The page content is processed in memory on your device and is never sent
anywhere.

## Permissions and why they are needed

- **activeTab / host access** — to read the current page so it can be converted to a PDF.
- **debugger** — to use Chrome's built-in PDF engine (`Page.printToPDF`) and full-page
  capture. This permission is used solely for generating the PDF and never for inspecting
  other activity.
- **downloads** — to save the finished PDF to your Downloads folder.
- **offscreen** — to assemble the PDF on a canvas in the background.

## Contact

Questions about privacy can be raised as an issue on the project's GitHub repository.
