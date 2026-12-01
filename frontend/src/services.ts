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
  analyzePdf(file: File): Promise<PdfMetadata>;
}

// Frontend-only adapter. Replace these methods with Django API requests without
// changing the page and modal components that consume this contract.
export const scoreMapApi: ScoreMapApi = {
  async login(credentials) {
    if (credentials.id === "error") throw new Error("INVALID_CREDENTIALS");
  },
  async signup() {},
  async analyzePdf(file) {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      throw new Error("INVALID_PDF");
    }
    const data = await file.arrayBuffer();
    const source = new TextDecoder("latin1").decode(data);
    const pages = Math.max(1, source.match(/\/Type\s*\/Page\b/g)?.length ?? 1);
    return { name: file.name, pages, size: file.size };
  },
};
