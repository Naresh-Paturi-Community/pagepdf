// Structural test for the PDF writer in offscreen.js (no browser needed).
const fs = require("fs");

// Stub the browser/extension globals so offscreen.js loads in Node.
global.chrome = { runtime: { onMessage: { addListener() {} } } };
global.document = {};
global.Image = function () {};
global.URL = { createObjectURL: () => "blob:test", revokeObjectURL() {} };
global.Blob = function () {};
global.atob = (b) => Buffer.from(b, "base64").toString("binary");

const src = fs.readFileSync(require("path").join(__dirname, "offscreen.js"), "utf8");
(0, eval)(src); // defines buildPdf in global scope

// Two fake "JPEG" payloads (content doesn't matter for structure checks).
const pages = [
  { jpeg: new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]), w: 800, h: 1000, wpt: 595.28, hpt: 744.1 },
  { jpeg: new Uint8Array([0xff, 0xd8, 9, 8, 7, 6, 0xff, 0xd9]), w: 800, h: 420, wpt: 595.28, hpt: 312.5 },
];

const bytes = buildPdf(pages);
const buf = Buffer.from(bytes);
const text = buf.toString("latin1");

let failures = 0;
const check = (cond, label) => {
  if (!cond) { failures++; console.log("FAIL: " + label); }
  else console.log("ok  : " + label);
};

check(text.startsWith("%PDF-1.4"), "PDF header present");
check(text.includes("%%EOF"), "EOF marker present");

// Verify every xref offset points at "<id> 0 obj".
const xrefIdx = text.lastIndexOf("\nxref\n") + 1;
const lines = text.slice(xrefIdx).split("\n");
const totalObjs = 2 + pages.length * 3;
check(lines[1] === `0 ${totalObjs + 1}`, "xref count header");
for (let id = 1; id <= totalObjs; id++) {
  const off = parseInt(lines[2 + id].slice(0, 10), 10);
  const at = text.slice(off, off + 20);
  check(at.startsWith(`${id} 0 obj`), `obj ${id} offset -> "${at.split("\n")[0]}"`);
}

// startxref must point at "xref"
const startxref = parseInt(text.slice(text.lastIndexOf("startxref") + 10), 10);
check(text.slice(startxref, startxref + 4) === "xref", "startxref points at xref table");

// Image stream bytes survive intact (binary safe)
check(buf.includes(Buffer.from([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])), "page 1 image bytes intact");

fs.writeFileSync("/tmp/pagepdf-test.pdf", buf);
console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS — wrote /tmp/pagepdf-test.pdf (" + buf.length + " bytes)");
process.exit(failures ? 1 : 0);
