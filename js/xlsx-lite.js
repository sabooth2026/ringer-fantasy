/* =====================================================================
   Reads the first sheet of an Excel file (.xlsx) into rows of text, like a CSV.
   No outside library: an .xlsx is a zip of XML files, and the browser can unzip
   with DecompressionStream. Old .xls files (before 2007) aren't supported.
   readXlsx(arrayBuffer) -> [[cell, cell, …], …]
   ===================================================================== */

async function inflate(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

/* { path: Uint8Array } for the files we ask for */
async function unzip(buf, want) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) == 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("This doesn't look like an Excel (.xlsx) file.");
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const dec = new TextDecoder(), files = {};
  for (let n = 0; n < count && dv.getUint32(p, true) == 0x02014b50; n++) {
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (!want(name)) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const data = u8.subarray(start, start + size);
    files[name] = method == 0 ? data : method == 8 ? await inflate(data) : null;
  }
  return files;
}

const xml = b => new DOMParser().parseFromString(new TextDecoder().decode(b), "application/xml");
const tags = (node, t) => [...node.getElementsByTagName(t)];
const colNum = ref => { let n = 0; for (const ch of String(ref).replace(/\d+$/, "").toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

export async function readXlsx(buf) {
  if (typeof DecompressionStream == "undefined") throw new Error("This browser can't open Excel files. Save it as CSV and upload that instead.");
  const files = await unzip(buf, n => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  /* first sheet, in the workbook's own order */
  let sheet = "xl/worksheets/sheet1.xml";
  try {
    const wb = xml(files["xl/workbook.xml"]), rels = xml(files["xl/_rels/workbook.xml.rels"]);
    const first = tags(wb, "sheet")[0];
    const rid = first && (first.getAttribute("r:id") || first.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"));
    const rel = tags(rels, "Relationship").find(r => r.getAttribute("Id") == rid);
    if (rel) { const t = rel.getAttribute("Target").replace(/^\/?(xl\/)?/, ""); sheet = "xl/" + t; }
  } catch {}
  if (!files[sheet]) sheet = Object.keys(files).filter(n => n.startsWith("xl/worksheets/")).sort()[0];
  if (!sheet || !files[sheet]) throw new Error("Couldn't find a sheet in this Excel file.");
  const shared = files["xl/sharedStrings.xml"] ? tags(xml(files["xl/sharedStrings.xml"]), "si").map(si => tags(si, "t").map(t => t.textContent).join("")) : [];
  const rows = [];
  for (const r of tags(xml(files[sheet]), "row")) {
    const row = [];
    let next = 0;
    for (const c of tags(r, "c")) {
      const ref = c.getAttribute("r"), i = ref ? colNum(ref) : next; next = i + 1;
      const t = c.getAttribute("t"), v = tags(c, "v")[0];
      let val = "";
      if (t == "s") val = shared[+(v && v.textContent)] || "";
      else if (t == "inlineStr") val = tags(c, "t").map(x => x.textContent).join("");
      else if (v) val = v.textContent;
      row[i] = val;
    }
    for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = "";
    if (row.some(x => String(x).trim())) rows.push(row);
  }
  return rows;
}
