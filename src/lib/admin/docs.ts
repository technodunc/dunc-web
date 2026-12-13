// Shared by the Docs screen, its upload form and its server actions.

export const DOC_CATEGORIES: Record<string, string> = {
  purchase: "Purchase",
  sales: "Sales",
  expense: "Expense",
  item: "Item",
  batch: "Batch",
  vendor: "Vendor",
  customer: "Customer",
  logistics: "Logistics",
  legal: "Legal and compliance",
  other: "Other",
};

/** File types the documents bucket accepts, and the extension each is stored with. */
export const DOC_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};
export const DOC_MAX_BYTES = 10 * 1024 * 1024;
export const DOC_PATH = /^\d{4}\/[0-9a-f-]{36}\.(pdf|webp|png|jpg|csv|docx|xlsx)$/;

export type DocKind = "pdf" | "image" | "sheet" | "word" | "file";
export const kindOfExt = (ext: string): DocKind =>
  ext === "pdf" ? "pdf" : ["webp", "png", "jpg", "jpeg"].includes(ext) ? "image" : ["csv", "xlsx"].includes(ext) ? "sheet" : ext === "docx" ? "word" : "file";
export const KIND_LABEL: Record<DocKind, string> = { pdf: "PDF", image: "Image", sheet: "Sheet", word: "Word", file: "File" };

export const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
