// Generates fixtures/linkedin-export-sample.xlsx with LinkedIn-style sheets (messy on purpose).
import ExcelJS from "exceljs";

const wb = new ExcelJS.Workbook();
const d = wb.addWorksheet("DISCOVERY");
d.addRows([["Overall Performance", "10/30/2026 - 11/28/2026"], ["Impressions", 132400], ["Members reached", "45,900"]]);
const e = wb.addWorksheet("ENGAGEMENT");
e.addRows([["Date", "Impressions", "Engagements"], ...Array.from({ length: 10 }, (_, i) => [new Date(Date.UTC(2026, 10, i + 1)), 4000 + i * 900, 150 + i * 20])]);
const t = wb.addWorksheet("TOP POSTS");
t.addRows([["Maximum of 50 posts available to include in this list"], [], ["Post URL", "Post publish date", "Engagements", "", "Post URL", "Post publish date", "Impressions"],
  ["https://www.linkedin.com/feed/update/urn:li:activity:1", "11/2/2026", 300, "", "https://www.linkedin.com/feed/update/urn:li:activity:1", "11/2/2026", 18000],
  ["https://www.linkedin.com/feed/update/urn:li:activity:2", "11/9/2026", 260, "", "https://www.linkedin.com/feed/update/urn:li:activity:2", "11/9/2026", 12000]]);
const f = wb.addWorksheet("FOLLOWERS");
f.addRows([["Total followers on 11/28/2026:", 30120], [], ["Date", "New followers"], ["11/1/2026", 20], ["11/2/2026", 31]]);
const g = wb.addWorksheet("DEMOGRAPHICS");
g.addRows([["Top Demographics", "Value", "Percentage"], ["Seniority", "Senior", 0.28], ["Seniority", "CXO", "< 1%"], ["Industries", "IT Services", 0.19], ["Locations", "Pune", 0.13]]);
await wb.xlsx.writeFile("fixtures/linkedin-export-sample.xlsx");
console.log("wrote fixtures/linkedin-export-sample.xlsx");
