import fs from "node:fs/promises";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  textNodeName: "#text",
});

function asArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function cellIndex(ref = "") {
  const letters = String(ref).match(/[A-Z]+/i)?.[0] || "A";
  let index = 0;
  for (const letter of letters.toUpperCase()) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

function extractText(node) {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (node.t != null) return extractText(node.t);
  if (node["#text"] != null) return String(node["#text"]);
  if (node.r) return asArray(node.r).map(extractText).join("");
  return "";
}

async function readSharedStrings(zip) {
  const file = zip.file("xl/sharedStrings.xml");
  if (!file) return [];
  const xml = await file.async("text");
  const parsed = parser.parse(xml);
  return asArray(parsed.sst?.si).map(extractText);
}

function readCellValue(cell, sharedStrings) {
  if (cell.t === "s") return sharedStrings[Number(cell.v)] ?? "";
  if (cell.t === "inlineStr") return extractText(cell.is);
  if (cell.t === "str") return extractText(cell.v);
  return cell.v == null ? "" : String(cell.v);
}

export async function readFirstSheetRows(filePath) {
  const zip = await JSZip.loadAsync(await fs.readFile(filePath));
  const sharedStrings = await readSharedStrings(zip);
  const sheetFile = zip.file("xl/worksheets/sheet1.xml");
  if (!sheetFile) throw new Error("未找到第一个工作表 xl/worksheets/sheet1.xml");
  const parsed = parser.parse(await sheetFile.async("text"));
  const rows = asArray(parsed.worksheet?.sheetData?.row);
  return rows.map((row) => {
    const values = [];
    for (const cell of asArray(row.c)) {
      values[cellIndex(cell.r)] = readCellValue(cell, sharedStrings);
    }
    return values.map((value) => value ?? "");
  });
}
