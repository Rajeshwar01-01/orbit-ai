import type { AccountView, Conversation, Credits } from "../types";

type Cell = string | number;
type Sheet = { name: string; widths: number[]; rows: Cell[][] };
const xmlHead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pkg = "http://schemas.openxmlformats.org/package/2006";
const xml = (value: string) => value.slice(0, 32767).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function worksheet({ widths, rows }: Sheet) {
  const columns = widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("");
  const data = rows.map((row, i) => `<row r="${i + 1}">${row.map((value, col) => {
    const ref = String.fromCharCode(65 + col) + (i + 1);
    const style = i === 0 ? 1 : 2;
    return typeof value === "number" && Number.isFinite(value) ? `<c r="${ref}" s="${style}"><v>${value}</v></c>` : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(String(value))}</t></is></c>`;
  }).join("")}</row>`).join("");
  return `${xmlHead}<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns}</cols><sheetData>${data}</sheetData><autoFilter ref="A1:${String.fromCharCode(64 + widths.length)}${rows.length}"/></worksheet>`;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, initial) => {
  let value = initial;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function zip(files: [string, string][]): ArrayBuffer {
  const encoder = new TextEncoder();
  const entries = files.map(([path, content]) => ({ path: encoder.encode(path), content: encoder.encode(content) }));
  const localBytes = entries.reduce((sum, entry) => sum + 30 + entry.path.length + entry.content.length, 0);
  const centralBytes = entries.reduce((sum, entry) => sum + 46 + entry.path.length, 0);
  const buffer = new ArrayBuffer(localBytes + centralBytes + 22);
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true);
  let local = 0, central = localBytes;
  for (const { path, content } of entries) {
    let crc = 0xffffffff;
    for (const byte of content) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    crc ^= 0xffffffff;
    u32(local, 0x04034b50); u16(local + 4, 20); u16(local + 6, 0x800); u16(local + 12, 33);
    u32(local + 14, crc); u32(local + 18, content.length); u32(local + 22, content.length); u16(local + 26, path.length);
    bytes.set(path, local + 30); bytes.set(content, local + 30 + path.length);
    u32(central, 0x02014b50); u16(central + 4, 20); u16(central + 6, 20); u16(central + 8, 0x800); u16(central + 14, 33);
    u32(central + 16, crc); u32(central + 20, content.length); u32(central + 24, content.length); u16(central + 28, path.length); u32(central + 42, local);
    bytes.set(path, central + 46);
    local += 30 + path.length + content.length;
    central += 46 + path.length;
  }
  u32(central, 0x06054b50); u16(central + 8, entries.length); u16(central + 10, entries.length); u32(central + 12, centralBytes); u32(central + 16, localBytes);
  return buffer;
}

export function orbitWorkbook(conversations: Conversation[], credits: Credits, account: Pick<AccountView, "email" | "ledger"> | null): ArrayBuffer {
  const iso = (date: number) => Number.isFinite(date) && Math.abs(date) <= 8.64e15 ? new Date(date).toISOString() : "";
  const history = conversations.flatMap(chat => chat.messages.flatMap(message => {
    const chunks = message.content.match(/[\s\S]{1,16000}/gu) ?? [""];
    return chunks.map((part, index) => [chat.title, iso(message.timestamp), message.role, part, message.debug?.model ?? "", message.sources?.map(source => source.url).join("\n") ?? "", message.error ? "Error" : message.note ?? "", index + 1]);
  }));
  const sheets: Sheet[] = [
    { name: "Summary", widths: [25, 43], rows: [["Field", "Value"], ["Workspace", account?.email ?? "Local demo"], ["Plan", credits.pro ? "Test Pro" : "Free"], ["Daily credits remaining", credits.daily], ["Extra credits", credits.extra], ["Exported (UTC)", new Date().toISOString()]] },
    { name: "Chat History", widths: [32, 28, 15, 64, 24, 43, 19, 8], rows: [["Conversation", "Time (UTC)", "Role", "Message", "Model", "Wikipedia sources", "Status", "Part"], ...history] },
    { name: "Credit Activity", widths: [28, 48, 14], rows: [["Time (UTC)", "Activity", "Credit change"], ...(account?.ledger ?? []).map(entry => [iso(entry.at), entry.label, entry.amount])] },
  ];
  const links = sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${office}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("");
  const overrides = sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  return zip([
    ["[Content_Types].xml", `${xmlHead}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides}</Types>`],
    ["_rels/.rels", `${xmlHead}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${xmlHead}<workbook xmlns="${main}" xmlns:r="${office}"><bookViews><workbookView/></bookViews><sheets>${sheets.map(({ name }, i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${xmlHead}<Relationships xmlns="${pkg}/relationships">${links}<Relationship Id="rId4" Type="${office}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${xmlHead}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF25456A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((sheet, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, worksheet(sheet)]),
  ]);
}

export function downloadWorkbook(contents: ArrayBuffer) {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `orbit-workspace-${new Date().toISOString().slice(0, 10)}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
