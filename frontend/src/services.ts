export type AuthCredentials = {
  id: string;
  password: string;
  name?: string;
};

export type PdfMetadata = {
  name: string;
  pages: number;
  size: number;
};

export interface ScoreMapApi {
  login(credentials: AuthCredentials): Promise<void>;
  signup(credentials: AuthCredentials): Promise<void>;
  analyzePdf(file: File, signal?: AbortSignal): Promise<PdfMetadata>;
}

// Frontend-only adapter. Replace these methods with Django API requests without
// changing the page and modal components that consume this contract.
export const scoreMapApi: ScoreMapApi = {
  async login(credentials) {
    if (credentials.id === "error") throw new Error("INVALID_CREDENTIALS");
  },
  async signup() {},
  async analyzePdf(file, signal) {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      throw new Error("INVALID_PDF");
    }
    const pages = await inspectPdf(file, signal);
    return { name: file.name, pages, size: file.size };
  },
};
import { inspectPdf } from "./pdf/pdfDocument";
