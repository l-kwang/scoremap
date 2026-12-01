import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { cmapPdf, cmykPdf, rotatedPdf, symbolPdf } from "../fixtures/pdfFixtures";

async function login(page: Page, signup = false, id = "demo") {
  await page
    .getByRole("button", { name: signup ? "무료로 시작하기" : "로그인", exact: true })
    .first()
    .click();
  if (signup) await page.getByPlaceholder("어떻게 불러드릴까요?").fill("Test");
  await page.getByPlaceholder("아이디를 입력하세요").fill(signup ? "new-user" : id);
  await page.getByPlaceholder("6자 이상 입력하세요").fill("test-password");
  if (signup) await page.getByPlaceholder("비밀번호를 다시 입력하세요").fill("test-password");
  await page.locator(".auth-submit").click();
  if (signup) await page.getByRole("button", { name: "건너뛰기" }).click();
}

async function upload(page: Page, buffer: Buffer, name = "fixture.pdf") {
  await page.getByRole("button", { name: "PDF 악보 추가", exact: true }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name, mimeType: "application/pdf", buffer });
  await expect(page.getByRole("button", { name: "등록하기", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "등록하기", exact: true }).click();
}

const host = (page: Page) => page.locator(".score-viewer .pdf-page-host");
async function ready(page: Page) {
  await expect(host(page)).toHaveAttribute("data-render-state", "ready");
}
async function draw(page: Page, x = 0.1, y = 0.1, w = 0.3, h = 0.3) {
  const bounds = await host(page).boundingBox();
  if (!bounds) throw new Error("Missing PDF bounds");
  await page.mouse.move(bounds.x + bounds.width * x, bounds.y + bounds.height * y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * (x + w), bounds.y + bounds.height * (y + h), {
    steps: 4,
  });
  await page.mouse.up();
}
async function canvasPixel(page: Page, x: number, y: number) {
  return page
    .locator(".score-viewer canvas")
    .evaluate(
      (canvas: HTMLCanvasElement, { x, y }) => [
        ...canvas
          .getContext("2d")!
          .getImageData(Math.floor(canvas.width * x), Math.floor(canvas.height * y), 1, 1).data,
      ],
      { x, y },
    );
}
async function cropPixel(page: Page, index: number, x: number, y: number) {
  const preview = page.locator(".region-previews button").nth(index);
  await preview.scrollIntoViewIfNeeded();
  const image = preview.locator("img");
  await expect(image).toBeVisible();
  return image.evaluate(
    async (img: HTMLImageElement, { x, y }) => {
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(img, 0, 0);
      return [
        ...context.getImageData(Math.floor(canvas.width * x), Math.floor(canvas.height * y), 1, 1)
          .data,
      ];
    },
    { x, y },
  );
}
function closeColor(actual: number[], expected: number[], tolerance = 3) {
  expected.forEach((value, index) =>
    expect(Math.abs(actual[index] - value)).toBeLessThanOrEqual(tolerance),
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await login(page, false, "another-user");
});

test("CMap-dependent PDF fetches packed CMaps locally", async ({ page }) => {
  const resources: string[] = [];
  page.on("response", (response) => {
    if (response.ok() && response.url().includes("/cmaps/")) resources.push(response.url());
  });
  await upload(page, cmapPdf());
  await ready(page);
  expect(resources.some((url) => url.endsWith("/UniJIS-UCS2-H.bcmap"))).toBe(true);
  expect(
    await page.locator(".score-viewer canvas").evaluate((canvas: HTMLCanvasElement) =>
      canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height)
        .data.some((n, i) => i % 4 !== 3 && n < 100),
    ),
  ).toBe(true);
});

test("all auxiliary asset classes including fallback JS match installed package bytes", async ({
  request,
  baseURL,
}) => {
  const root = new URL("../../node_modules/pdfjs-dist/", import.meta.url);
  const { version } = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
  for (const name of [
    "cmaps/UniJIS-UCS2-H.bcmap",
    "standard_fonts/FoxitSymbol.pfb",
    "iccs/CGATS001Compat-v2-micro.icc",
    "wasm/qcms_bg.wasm",
    "wasm/openjpeg.wasm",
    "wasm/jbig2.wasm",
    "wasm/jbig2_nowasm_fallback.js",
    "wasm/openjpeg_nowasm_fallback.js",
    "wasm/quickjs-eval.js",
    "wasm/quickjs-eval.wasm",
    "wasm/LICENSE_QCMS",
    "LICENSE",
  ]) {
    const response = await request.get(new URL(`pdfjs/${version}/${name}`, baseURL).href);
    expect(response.ok(), name).toBe(true);
    expect(await response.body(), name).toEqual(await readFile(new URL(name, root)));
  }
});

test("new signup stays empty without overwriting demo LocalStorage", async ({ page }) => {
  const existing = await page.evaluate(() => localStorage.getItem("scoremap-issues"));
  await page.locator(".nav-profile").click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await login(page, true);
  await page.locator(".nav-links").getByRole("button", { name: "연습 과제" }).click();
  await expect(page.locator(".all-task-row")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("scoremap-issues"))).toBe(existing);
  await page.locator(".nav-links").getByRole("button", { name: "내 악보" }).click();
  await upload(page, rotatedPdf());
  await ready(page);
  await page.locator(".workspace-header > button").click();
  await expect(page.locator(".score-card")).toHaveCount(1);
  await expect(page.locator(".score-card")).toContainText("실제 PDF");
});

test("rapid page/zoom changes and focus remount preserve regions; render errors never permit selection", async ({
  page,
}) => {
  await upload(page, rotatedPdf());
  await ready(page);
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  await draw(page);
  for (const index of [1, 0, 3, 0]) {
    await page.locator(".page-thumb").nth(index).click();
    await page.locator(".zoom-label + button").click();
  }
  await ready(page);
  closeColor(await canvasPixel(page, 0.2, 0.2), [0, 0, 255, 255]);
  await expect(page.locator(".score-viewer .region:not(.draft-region)")).toHaveCount(1);
  await page.getByRole("button", { name: "집중", exact: true }).click();
  await page.getByRole("button", { name: "집중 모드 종료" }).click();
  await ready(page);
  await expect(page.locator(".score-viewer .region:not(.draft-region)")).toHaveCount(1);
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      if (this.classList.contains("pdf-page-canvas")) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.locator(".zoom-label + button").click();
  await expect(page.locator(".score-viewer [role=alert]")).toBeVisible();
  const bounds = await host(page).boundingBox();
  const selectionBounds = await page.locator(".score-viewer .score-canvas").boundingBox();
  expect(selectionBounds).toEqual(bounds);
  await draw(page);
  await expect(page.locator(".issue-card")).toHaveCount(1);
});

test("actual PDF pages and crops preserve rotation, CropBox, aspect, region order and reentry", async ({
  page,
}) => {
  await upload(page, rotatedPdf());
  await ready(page);
  await expect(page.locator(".page-total")).toHaveText("/ 4");
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  const colors = [
    [0, 0, 255, 255],
    [255, 0, 0, 255],
    [0, 255, 0, 255],
    [255, 255, 0, 255],
  ];
  for (let index = 0; index < 4; index++) {
    if (index) {
      await page.getByRole("button", { name: "이어지는 영역 추가" }).click();
      await page.locator(".page-thumb").nth(index).click();
      await ready(page);
    }
    const bounds = await host(page).boundingBox();
    expect(bounds!.width / bounds!.height).toBeCloseTo(index % 2 ? 0.5 : 2, 2);
    closeColor(await canvasPixel(page, 0.2, 0.2), colors[index]);
    await draw(page);
    closeColor(await cropPixel(page, index, 0.5, 0.5), colors[index]);
    closeColor(await cropPixel(page, index, 0.01, 0.01), [0, 0, 0, 0]);
  }
  await expect(page.locator(".issue-card")).toHaveCount(1);
  await expect(page.locator(".region-previews em")).toHaveText(["p.1", "p.2", "p.3", "p.4"]);
  // A second region on the same page must not be deduplicated.
  await page.getByRole("button", { name: "이어지는 영역 추가" }).click();
  await draw(page, 0.6, 0.1);
  closeColor(await cropPixel(page, 4, 0.5, 0.5), [0, 255, 0, 255]);
  await page.locator(".issue-card textarea").fill("preserved memo");
  await page.getByRole("button", { name: "1개 과제 탭에 저장" }).click();
  await page.locator(".workspace-header > button").click();
  await page.locator(".score-card").filter({ hasText: "실제 PDF" }).click();
  await ready(page);
  await expect(page.locator(".issue-card")).toHaveCount(1);
  await expect(page.locator(".issue-card")).toContainText("preserved memo");
  await expect(page.locator(".region-previews button")).toHaveCount(5);
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  await draw(page);
  await expect(page.locator(".issue-card")).toHaveCount(1);
  await expect(page.locator(".draft-footer")).toContainText("1개 과제");
});

test("crop excludes surrounding quadrants and preserves an internal color boundary without distortion", async ({
  page,
}) => {
  await upload(page, rotatedPdf());
  await ready(page);
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  await draw(page, 0.4, 0.1, 0.2, 0.3);
  closeColor(await cropPixel(page, 0, 0.35, 0.5), [0, 0, 255, 255]);
  closeColor(await cropPixel(page, 0, 0.65, 0.5), [255, 255, 0, 255]);
  closeColor(await cropPixel(page, 0, 0.05, 0.5), [0, 0, 0, 0]);
  closeColor(await cropPixel(page, 0, 0.95, 0.5), [0, 0, 0, 0]);
  const preview = page.locator(".region-previews img");
  const paintedRatio = await preview.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = canvas.width,
      maxX = 0,
      minY = canvas.height,
      maxY = 0;
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++) {
        if (data[(y * canvas.width + x) * 4 + 3] < 200) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    return (maxX - minX + 1) / (maxY - minY + 1);
  });
  expect(Math.abs(paintedRatio - 80 / 60)).toBeLessThan(0.06);
});

test("Workspace exit keeps saved issues and retains the existing unsaved-draft confirmation", async ({
  page,
}) => {
  await upload(page, rotatedPdf());
  await ready(page);
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  await draw(page);
  await page.getByRole("button", { name: "1개 과제 탭에 저장" }).click();
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  await draw(page, 0.6, 0.1);
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.locator(".workspace-header > button").click();
  await expect(page.locator(".draft-footer")).toContainText("1개 과제");
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator(".workspace-header > button").click();
  await page.locator(".score-card").filter({ hasText: "실제 PDF" }).click();
  await ready(page);
  await expect(page.locator(".issue-card")).toHaveCount(1);
  await expect(page.locator(".region-previews button")).toHaveCount(1);
});
test("CMYK rendering actually fetches local ICC and WASM; selection blocked until completion", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requested: string[] = [];
  const failures: string[] = [];
  page.on("console", (message) => {
    if (/missing.*(?:Url|option)|Unable to load|Ensure that/.test(message.text()))
      failures.push(message.text());
  });
  await page.route("**/pdfjs/**", async (route) => {
    requested.push(route.request().url());
    await gate;
    await route.continue();
  });
  await upload(page, cmykPdf());
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  await draw(page);
  await expect(page.locator(".issue-card")).toHaveCount(0);
  release();
  await ready(page);
  expect(requested.some((url) => url.endsWith("/qcms_bg.wasm"))).toBe(true);
  expect(requested.some((url) => url.endsWith("/CGATS001Compat-v2-micro.icc"))).toBe(true);
  for (const url of requested) expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  // Profile-based cyan is intentionally not pure RGB cyan.
  const cyan = await canvasPixel(page, 0.25, 0.5);
  expect(cyan[0]).toBeLessThan(80);
  expect(cyan[1]).toBeGreaterThan(120);
  expect(cyan[2]).toBeGreaterThan(160);
  await draw(page);
  closeColor(await cropPixel(page, 0, 0.5, 0.5), cyan);
  expect(failures).toEqual([]);
});

test("blocking ICC resources is a negative control for the same CMYK fixture", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => warnings.push(message.text()));
  await page.route("**/CGATS001Compat-v2-micro.icc", (route) => route.abort());
  await upload(page, cmykPdf());
  await ready(page);
  await expect.poll(() => warnings.some((message) => /CMYK fallback/.test(message))).toBe(true);
});

test("nonembedded Symbol font uses the local standard font data", async ({ page }) => {
  const responses: string[] = [];
  page.on("response", (response) => {
    if (response.ok() && response.url().includes("/standard_fonts/"))
      responses.push(response.url());
  });
  await upload(page, symbolPdf());
  await ready(page);
  expect(responses.some((url) => url.endsWith("FoxitSymbol.pfb"))).toBe(true);
  const nonwhite = await page
    .locator(".score-viewer canvas")
    .evaluate((canvas: HTMLCanvasElement) =>
      canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height)
        .data.some((n, i) => i % 4 !== 3 && n < 100),
    );
  expect(nonwhite).toBe(true);
});

test("PDF replacement, logout cancel/confirm and another login cannot mix documents", async ({
  page,
}) => {
  await upload(page, rotatedPdf(), "first.pdf");
  await ready(page);
  await page.getByRole("button", { name: "구간 기록", exact: true }).click();
  await draw(page);
  await page.getByRole("button", { name: "1개 과제 탭에 저장" }).click();
  await page.locator(".workspace-header > button").click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await upload(page, cmykPdf(), "second.pdf");
  await expect(page.locator(".upload-modal")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "등록하기", exact: true }).click();
  await ready(page);
  await expect(page.locator(".document-name")).toContainText("second");
  await expect(page.locator(".issue-card")).toHaveCount(0);
  await page.locator(".workspace-header > button").click();
  await page.locator(".nav-profile").click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(page.locator(".score-card").filter({ hasText: "실제 PDF" })).toHaveCount(1);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await login(page);
  await page.locator(".nav-links").getByRole("button", { name: "내 악보" }).click();
  await expect(page.locator(".score-card").filter({ hasText: "실제 PDF" })).toHaveCount(0);
  await expect(page.getByText("second.pdf")).toHaveCount(0);
});
