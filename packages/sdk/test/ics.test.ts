import { describe, expect, it } from "vitest";
import { buildIcs } from "../src/ics.js";

describe("buildIcs", () => {
  it("builds a valid calendar with CRLF lines and alarms", () => {
    const ics = buildIcs(
      "circle-1",
      [{ deadline: 1_800_003_600, title: "Pay 10 USDC; round 2", description: "Line one\nLine, two", url: "https://x.org/circle/1" }],
      1_800_000_000,
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTEND:20270115T090000Z");
    expect(ics).toContain("SUMMARY:Pay 10 USDC\\; round 2");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine\\, two");
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    for (const line of ics.split("\r\n")) expect(line.length).toBeLessThanOrEqual(75);
  });
});
