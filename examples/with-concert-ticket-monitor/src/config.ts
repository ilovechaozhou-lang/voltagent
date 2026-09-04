import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Channels, MonitorConfig } from "./types.js";

/**
 * Loads config.json (falling back to config.example.json) and overlays
 * notification secrets from environment variables so you never commit them.
 */
export function loadConfig(cwd = process.cwd()): MonitorConfig {
  const file = tryRead(resolve(cwd, "config.json")) ?? tryRead(resolve(cwd, "config.example.json"));
  if (!file) {
    throw new Error(
      "No config found. Copy config.example.json to config.json and edit your targets.",
    );
  }

  const parsed = JSON.parse(file) as Partial<MonitorConfig>;

  const config: MonitorConfig = {
    eventName: parsed.eventName ?? "演唱会门票",
    intervalSeconds: clampInterval(parsed.intervalSeconds ?? 60),
    defaultSignal: parsed.defaultSignal ?? {
      onSaleIncludesAny: ["立即购买", "立即预订", "立即抢购", "buy now"],
      onSaleExcludesAll: ["即将开售", "敬请期待", "预约", "coming soon", "未开售"],
    },
    targets: parsed.targets ?? [],
    repeatAlertMinutes: parsed.repeatAlertMinutes ?? 5,
    port: parsed.port ?? 3141,
    channels: mergeChannelsFromEnv(parsed.channels ?? {}),
  };

  if (config.targets.length === 0) {
    throw new Error("config has no targets — add at least one platform URL to watch.");
  }

  return config;
}

function tryRead(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

/** Don't let an over-eager interval hammer ticketing sites. Floor at 10s. */
function clampInterval(seconds: number): number {
  return Math.max(10, Math.floor(seconds));
}

/**
 * Secrets live in env (.env), structure lives in config.json. Env wins so the
 * same config.json can be shared without leaking keys.
 */
function mergeChannelsFromEnv(fromFile: Channels): Channels {
  const env = process.env;
  const channels: Channels = { ...fromFile };

  if (env.BARK_SERVER_URL) {
    channels.bark = { serverUrl: env.BARK_SERVER_URL };
  }
  if (env.SERVERCHAN_SENDKEY) {
    channels.serverChan = { sendKey: env.SERVERCHAN_SENDKEY };
  }
  if (env.DINGTALK_WEBHOOK) {
    channels.dingtalk = { webhook: env.DINGTALK_WEBHOOK, secret: env.DINGTALK_SECRET };
  }
  if (env.WECHATWORK_WEBHOOK) {
    channels.wechatWork = { webhook: env.WECHATWORK_WEBHOOK };
  }
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.MAIL_TO) {
    channels.email = {
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT ?? 465),
      secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : true,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.MAIL_FROM ?? env.SMTP_USER,
      to: env.MAIL_TO.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
  }

  return channels;
}
