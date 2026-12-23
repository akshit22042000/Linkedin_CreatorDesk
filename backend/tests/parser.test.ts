import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { parseLinkedInExport, readWorkbook, toNumber } from "@/server/parsers/linkedin-export";

describe("LinkedIn export parser", () => {
  it("parses the CSV fixture", async () => {
    const sheets = await readWorkbook(new Uint8Array(fs.readFileSync("fixtures/linkedin-export-sample.csv")), "export.csv");
    const p = parseLinkedInExport(sheets);
    expect(p.impressions).toBe(184520);
    expect(p.membersReached).toBe(61230);
    expect(p.followers).toBe(48210);
    expect(p.newFollowers).toBe(153);
    expect(p.daily).toHaveLength(7);
    expect(p.engagements).toBe(1904);
    expect(p.postsCount).toBe(3);
    expect(p.avgImpressionsPerPost).toBe(19717);
    expect(p.demographics.seniority.Senior).toBe(31);
    expect(p.demographics.geography.Bengaluru).toBe(24);
    expect(p.daily[0]!.date).toBe("2026-11-01");
  });
  it("parses the XLSX fixture (dates, fractions, '< 1%', notes rows)", async () => {
    const sheets = await readWorkbook(new Uint8Array(fs.readFileSync("fixtures/linkedin-export-sample.xlsx")), "export.xlsx");
    const p = parseLinkedInExport(sheets);
    expect(p.impressions).toBe(132400);
    expect(p.followers).toBe(30120);
    expect(p.daily).toHaveLength(10);
    expect(p.postsCount).toBe(2);
    expect(p.avgImpressionsPerPost).toBe(15000);
    expect(p.demographics.seniority.Senior).toBe(28);
    expect(p.demographics.seniority.CXO).toBe(0.5);
    expect(p.engagementRate).toBeGreaterThan(0);
  });
  it("is tolerant of junk input", () => {
    const p = parseLinkedInExport([{ name: "Sheet1", rows: [["hello"], [null, undefined]] }]);
    expect(p.impressions).toBeNull();
    expect(p.warnings.length).toBeGreaterThan(0);
  });
  it("parses Indian/abbreviated numbers", () => {
    expect(toNumber("1,84,520")).toBe(184520);
    expect(toNumber("12.5k")).toBe(12500);
    expect(toNumber("2L")).toBe(200000);
    expect(toNumber("31%")).toBe(31);
    expect(toNumber("n/a")).toBeNull();
  });
});
