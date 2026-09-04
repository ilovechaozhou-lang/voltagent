import { createHmac } from "node:crypto";
import { safeStringify } from "@voltagent/internal";
import nodemailer from "nodemailer";
import type { ChannelResult, Channels, NotificationMessage } from "./types.js";

/**
 * Sends a message to every configured channel and returns a per-channel result.
 * One channel failing never blocks the others.
 */
export async function notifyAll(
  channels: Channels,
  msg: NotificationMessage,
): Promise<ChannelResult[]> {
  const jobs: Promise<ChannelResult>[] = [];

  if (channels.bark) jobs.push(sendBark(channels.bark.serverUrl, msg));
  if (channels.serverChan) jobs.push(sendServerChan(channels.serverChan.sendKey, msg));
  if (channels.dingtalk)
    jobs.push(sendDingTalk(channels.dingtalk.webhook, channels.dingtalk.secret, msg));
  if (channels.wechatWork) jobs.push(sendWeChatWork(channels.wechatWork.webhook, msg));
  if (channels.email) jobs.push(sendEmail(channels.email, msg));

  if (jobs.length === 0) {
    return [{ channel: "none", ok: false, detail: "no channels configured" }];
  }
  return Promise.all(jobs);
}

function fullText(msg: NotificationMessage): string {
  return msg.url ? `${msg.body}\n\n${msg.url}` : msg.body;
}

async function sendBark(serverUrl: string, msg: NotificationMessage): Promise<ChannelResult> {
  try {
    const res = await fetch(serverUrl.replace(/\/$/, ""), {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: safeStringify({
        title: msg.title,
        body: msg.body,
        url: msg.url,
        group: "ticket-monitor",
        sound: "alarm",
        level: "timeSensitive",
      }),
    });
    return { channel: "bark", ok: res.ok, detail: `HTTP ${res.status}` };
  } catch (err) {
    return { channel: "bark", ok: false, detail: errText(err) };
  }
}

async function sendServerChan(sendKey: string, msg: NotificationMessage): Promise<ChannelResult> {
  try {
    const res = await fetch(`https://sctapi.ftqq.com/${sendKey}.send`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=utf-8" },
      body: new URLSearchParams({ title: msg.title, desp: fullText(msg) }).toString(),
    });
    return { channel: "serverChan", ok: res.ok, detail: `HTTP ${res.status}` };
  } catch (err) {
    return { channel: "serverChan", ok: false, detail: errText(err) };
  }
}

async function sendDingTalk(
  webhook: string,
  secret: string | undefined,
  msg: NotificationMessage,
): Promise<ChannelResult> {
  try {
    let url = webhook;
    if (secret) {
      const timestamp = Date.now();
      const sign = encodeURIComponent(
        createHmac("sha256", secret).update(`${timestamp}\n${secret}`).digest("base64"),
      );
      url += `&timestamp=${timestamp}&sign=${sign}`;
    }
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: safeStringify({
        msgtype: "text",
        text: { content: `${msg.title}\n${fullText(msg)}` },
      }),
    });
    return { channel: "dingtalk", ok: res.ok, detail: `HTTP ${res.status}` };
  } catch (err) {
    return { channel: "dingtalk", ok: false, detail: errText(err) };
  }
}

async function sendWeChatWork(webhook: string, msg: NotificationMessage): Promise<ChannelResult> {
  try {
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: safeStringify({
        msgtype: "text",
        text: { content: `${msg.title}\n${fullText(msg)}` },
      }),
    });
    return { channel: "wechatWork", ok: res.ok, detail: `HTTP ${res.status}` };
  } catch (err) {
    return { channel: "wechatWork", ok: false, detail: errText(err) };
  }
}

async function sendEmail(
  cfg: NonNullable<Channels["email"]>,
  msg: NotificationMessage,
): Promise<ChannelResult> {
  try {
    const transport = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
    });
    await transport.sendMail({
      from: cfg.from,
      to: cfg.to.join(","),
      subject: msg.title,
      text: fullText(msg),
    });
    return { channel: "email", ok: true, detail: `sent to ${cfg.to.length} recipient(s)` };
  } catch (err) {
    return { channel: "email", ok: false, detail: errText(err) };
  }
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "unknown error";
}
