// CSV for the accountant. Opens in Excel and Google Sheets; imports into Tally.

type Cell = string | number | null | undefined;

/**
 * One cell. Text that a spreadsheet would run as a formula (it starts with
 * = + - @ or a tab) gets a leading apostrophe, so a customer name can never
 * execute anything when the file is opened. Numbers are written as they are.
 */
function cell(value: Cell) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = String(value).replace(/\r\n?/g, "\n");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows to CSV text, with a byte-order mark so Excel reads it as UTF-8. */
export function toCsv(headers: string[], rows: Cell[][]) {
  return `﻿${[headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

/** A calendar day in India as the start and end instants. */
export const dayRange = (from: string, to: string) => ({ start: `${from}T00:00:00+05:30`, end: `${to}T23:59:59.999+05:30` });

/** An instant as DD/MM/YYYY in India time, the form Tally reads. */
export const csvDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso)) : "";
