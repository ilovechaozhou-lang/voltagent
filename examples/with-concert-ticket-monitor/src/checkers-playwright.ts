import { USER_AGENT } from "./checkers.js";
import type { FetchResult } from "./checkers.js";
import type { Target } from "./types.js";

/**
 * Minimal structural types for the bits of Playwright we touch. Declaring them
 * locally (instead of importing playwright's types) keeps `playwright` a truly
 * OPTIONAL dependency — this file compiles whether or not it is installed.
 */
interface PwPage {
  goto(url: string, opts: { timeout: number; waitUntil: string }): Promise<unknown>;
  waitForSelector(selector: string, opts: { timeout: number }): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  content(): Promise<string>;
}
interface PwBrowser {
  newPage(opts: { userAgent: string }): Promise<PwPage>;
  close(): Promise<void>;
}
interface PwModule {
  chromium: { launch(opts: { headless: boolean }): Promise<PwBrowser> };
}

/**
 * Render a target in a headless Chromium and return the post-render HTML.
 * Use this for JS-rendered SPA pages (e.g. some 大麦/猫眼 detail pages) where a
 * plain HTTP fetch only returns an empty shell.
 *
 * `playwright` is an OPTIONAL dependency. If it isn't installed (or the browser
 * binary wasn't downloaded), this returns a descriptive error instead of
 * throwing, and the monitor logs it and moves on.
 */
export async function fetchRendered(target: Target, timeoutMs = 20000): Promise<FetchResult> {
  let pw: PwModule;
  try {
    // Computed specifier so the compiler does not require the optional module.
    const specifier = "playwright";
    pw = (await import(specifier)) as PwModule;
  } catch {
    return {
      ok: false,
      status: 0,
      content: "",
      error:
        "playwright not installed. Run `pnpm add playwright` then `npx playwright install chromium` to enable render mode.",
    };
  }

  let browser: PwBrowser | undefined;
  try {
    browser = await pw.chromium.launch({ headless: true });
    const page = await browser.newPage({ userAgent: USER_AGENT });
    await page.goto(target.url, { timeout: timeoutMs, waitUntil: "domcontentloaded" });

    if (target.render?.waitForSelector) {
      // Don't fail the whole check if the selector never shows — read what we have.
      await page
        .waitForSelector(target.render.waitForSelector, { timeout: timeoutMs })
        .catch(() => {});
    }
    if (target.render?.waitMs) {
      await page.waitForTimeout(target.render.waitMs);
    }

    const content = await page.content();
    return { ok: true, status: 200, content };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      content: "",
      error: err instanceof Error ? err.message : "unknown render error",
    };
  } finally {
    await browser?.close().catch(() => {});
  }
}
