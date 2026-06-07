/**
 * Configuration & runtime types for the concert ticket on-sale monitor.
 *
 * The monitor is intentionally NOTIFY-ONLY: it watches public pages/endpoints
 * for the moment tickets become purchasable and alerts you. It never logs in,
 * solves captchas, or places orders. See README for the rationale.
 */

/** How a target page is judged to be "on sale". */
export interface SaleSignal {
  /**
   * If ANY of these strings appears in the fetched content, treat as ON SALE.
   * Example: ["立即购买", "立即预订", "buy now"].
   */
  onSaleIncludesAny?: string[];
  /**
   * If ALL of these strings are ABSENT from the fetched content, treat as ON SALE.
   * Use this for "presale" markers that disappear once tickets drop.
   * Example: ["即将开售", "敬请期待", "预约", "coming soon"].
   */
  onSaleExcludesAll?: string[];
}

/** A single thing to watch — a platform page or a JSON API endpoint. */
export interface Target {
  /** Human-readable label, e.g. "大麦-赵雷鸟巢" (shown in alerts). */
  label: string;
  /** URL to poll. Prefer a JSON API endpoint over a JS-rendered SPA page. */
  url: string;
  /** Optional request overrides (method/headers/body) for API endpoints. */
  request?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  };
  /**
   * Render the page in a headless browser (Playwright) before matching.
   * Use this for JS-rendered SPA pages where a plain HTTP fetch returns an
   * empty shell. Presence of this object switches the target to browser mode.
   * Requires the optional `playwright` dependency + `npx playwright install chromium`.
   */
  render?: {
    /** Wait until this CSS selector appears before reading content. */
    waitForSelector?: string;
    /** Extra settle time in ms after load (for late XHR-driven updates). */
    waitMs?: number;
  };
  /** Detection rule. If omitted, falls back to global default keywords. */
  signal?: SaleSignal;
  /**
   * "Discovery" target: not the sale page itself, but a search/listing page.
   * When the configured keyword first APPEARS here, you get a "listing found"
   * alert so you can grab the real sale URL. Useful while the official
   * platform is still unannounced.
   */
  discovery?: {
    /** Notify when any of these strings first appears (e.g. event/artist name). */
    appearsAny: string[];
  };
}

/** Notification channel configs. Secrets come from env, see config.ts. */
export interface Channels {
  bark?: {
    /** Full Bark server base, e.g. https://api.day.app/<your-key> */
    serverUrl: string;
  };
  serverChan?: {
    /** ServerChan Turbo SendKey (SCT...). */
    sendKey: string;
  };
  dingtalk?: {
    /** DingTalk custom-robot webhook URL. */
    webhook: string;
    /** Optional signing secret (加签). */
    secret?: string;
  };
  wechatWork?: {
    /** WeCom (企业微信) group robot webhook URL. */
    webhook: string;
  };
  email?: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
    to: string[];
  };
}

export interface MonitorConfig {
  /** Event name, used in alert text. */
  eventName: string;
  /** Poll interval in seconds. Be a good citizen — keep it reasonable. */
  intervalSeconds: number;
  /** Default detection rule applied to targets without their own `signal`. */
  defaultSignal: SaleSignal;
  /** Targets to watch. */
  targets: Target[];
  /** Resend the on-sale alert every N minutes until acknowledged (0 = once). */
  repeatAlertMinutes: number;
  /** HTTP server port for the VoltAgent control panel / chat. */
  port: number;
  /** Channels are merged from config + env at load time. */
  channels: Channels;
}

export type TargetState = "unknown" | "not-on-sale" | "on-sale" | "error";

export interface TargetStatus {
  label: string;
  url: string;
  state: TargetState;
  /** Last time this target was checked (ISO string). */
  lastCheckedAt?: string;
  /** Last time an on-sale alert was sent for this target (ISO string). */
  lastAlertedAt?: string;
  /** Last discovery hit (for discovery targets). */
  discoveredAt?: string;
  /** Last error message, if state === "error". */
  error?: string;
}

export interface NotificationMessage {
  title: string;
  body: string;
  /** Optional URL to open from the notification. */
  url?: string;
}

export interface ChannelResult {
  channel: string;
  ok: boolean;
  detail?: string;
}
