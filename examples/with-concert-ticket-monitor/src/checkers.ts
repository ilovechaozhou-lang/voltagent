import type { SaleSignal, Target } from "./types.js";

/** A realistic UA improves the chance of getting meaningful HTML/JSON back. */
export const USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const DEFAULT_HEADERS: Record<string, string> = {
  "User-Agent": USER_AGENT,
  Accept: "text/html,application/json,application/xhtml+xml,*/*",
  "Accept-Language": "zh-CN,zh;q=0.9",
};

export interface FetchResult {
  ok: boolean;
  status: number;
  content: string;
  error?: string;
}

/**
 * Get a target's content using the right strategy: a headless browser when
 * `render` is set (SPA pages), otherwise a plain HTTP fetch (pages/APIs).
 */
export async function getContent(target: Target, timeoutMs = 15000): Promise<FetchResult> {
  if (target.render) {
    const { fetchRendered } = await import("./checkers-playwright.js");
    return fetchRendered(target, timeoutMs);
  }
  return fetchTarget(target, timeoutMs);
}

/** Fetch a target's URL with a timeout. Never throws — errors are returned. */
export async function fetchTarget(target: Target, timeoutMs = 15000): Promise<FetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(target.url, {
      method: target.request?.method ?? "GET",
      headers: { ...DEFAULT_HEADERS, ...target.request?.headers },
      body: target.request?.body,
      signal: controller.signal,
      redirect: "follow",
    });
    const content = await res.text();
    return { ok: res.ok, status: res.status, content };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      content: "",
      error: err instanceof Error ? err.message : "unknown fetch error",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Decide whether content indicates tickets are on sale.
 * Rule order: an explicit include match wins; otherwise, if exclude markers
 * are configured and none are present, treat as on sale.
 */
export function isOnSale(content: string, signal: SaleSignal): boolean {
  const haystack = content.toLowerCase();

  if (signal.onSaleIncludesAny?.length) {
    const hit = signal.onSaleIncludesAny.some((kw) => haystack.includes(kw.toLowerCase()));
    if (hit) return true;
    // If we only have include rules, no hit means not on sale yet.
    if (!signal.onSaleExcludesAll?.length) return false;
  }

  if (signal.onSaleExcludesAll?.length) {
    const stillPresale = signal.onSaleExcludesAll.some((kw) => haystack.includes(kw.toLowerCase()));
    return !stillPresale;
  }

  return false;
}

/** For discovery targets: has any tracked keyword appeared in the content? */
export function hasDiscoveryHit(content: string, appearsAny: string[]): boolean {
  const haystack = content.toLowerCase();
  return appearsAny.some((kw) => haystack.includes(kw.toLowerCase()));
}
