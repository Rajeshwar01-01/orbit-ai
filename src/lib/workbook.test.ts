import { describe, expect, it } from "vitest";
import { orbitWorkbook } from "./workbook";

describe("Excel export", () => {
  it("packages all three sheets and stores untrusted chat text as plain cells", () => {
    const bytes = orbitWorkbook([{ id: "1", title: "Personal & private", updatedAt: 0, messages: [{ id: "2", role: "user", timestamp: 1000, content: '=HYPERLINK("x") <ok> 🌍' }] }], { date: "2026-12-08", daily: 8, extra: 100, pro: false }, { email: "user@example.com", ledger: [{ at: 1000, label: "Test credit pack", amount: 100 }] });
    const view = new DataView(bytes);
    const decoder = new TextDecoder();
    const entries = new Map<string, string>();
    let pos = 0;
    while (view.getUint32(pos, true) === 0x04034b50) {
      const length = view.getUint32(pos + 18, true);
      const nameLength = view.getUint16(pos + 26, true);
      const start = pos + 30 + nameLength;
      entries.set(decoder.decode(bytes.slice(pos + 30, start)), decoder.decode(bytes.slice(start, start + length)));
      pos = start + length;
    }
    expect(view.getUint32(pos, true)).toBe(0x02014b50);
    expect(view.getUint32(bytes.byteLength - 22, true)).toBe(0x06054b50);
    expect(entries.get("xl/workbook.xml")).toMatch(/Summary.*Chat History.*Credit Activity/);
    expect(entries.get("xl/worksheets/sheet1.xml")).toContain("user@example.com");
    const history = entries.get("xl/worksheets/sheet2.xml");
    expect(history).toContain('t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;x&quot;) &lt;ok&gt; 🌍');
    expect(history).not.toContain("<f>");
    expect(entries.get("xl/worksheets/sheet3.xml")).toContain("Test credit pack");
  });
});
