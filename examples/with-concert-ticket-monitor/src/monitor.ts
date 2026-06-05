import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { safeStringify } from "@voltagent/internal";
import type { Logger as VoltLogger } from "@voltagent/logger";
import { fetchTarget, hasDiscoveryHit, isOnSale } from "./checkers.js";
import { notifyAll } from "./notifier.js";
import type { MonitorConfig, NotificationMessage, Target, TargetStatus } from "./types.js";

/** Only the log methods the monitor actually uses (console also satisfies this). */
type Logger = Pick<VoltLogger, "info" | "error">;

/**
 * Polls every target on an interval, detects the not-on-sale -> on-sale
 * transition (and discovery hits), and fires notifications. State is persisted
 * to disk so a restart does not re-alert for something already handled.
 */
export class TicketMonitor {
  private readonly statuses = new Map<string, TargetStatus>();
  private readonly statePath: string;
  private timer?: ReturnType<typeof setTimeout>;
  private running = false;

  constructor(
    private readonly config: MonitorConfig,
    private readonly logger: Logger = console,
    cwd = process.cwd(),
  ) {
    this.statePath = resolve(cwd, "state.json");
    this.restoreState();
    for (const t of config.targets) {
      if (!this.statuses.has(t.label)) {
        this.statuses.set(t.label, { label: t.label, url: t.url, state: "unknown" });
      }
    }
  }

  /** Start the polling loop. Runs one check immediately, then on interval. */
  start(): void {
    if (this.running) return;
    this.running = true;
    const tick = async () => {
      if (!this.running) return;
      await this.checkAll();
      this.timer = setTimeout(tick, this.config.intervalSeconds * 1000);
    };
    void tick();
    this.logger.info(
      `[monitor] watching ${this.config.targets.length} target(s) every ${this.config.intervalSeconds}s`,
    );
  }

  stop(): void {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
  }

  getStatuses(): TargetStatus[] {
    return [...this.statuses.values()];
  }

  private ensureStatus(target: Target): TargetStatus {
    let status = this.statuses.get(target.label);
    if (!status) {
      status = { label: target.label, url: target.url, state: "unknown" };
      this.statuses.set(target.label, status);
    }
    return status;
  }

  /** Check every target once. Returns the snapshot after checking. */
  async checkAll(): Promise<TargetStatus[]> {
    for (const target of this.config.targets) {
      await this.checkOne(target);
    }
    this.persistState();
    return this.getStatuses();
  }

  private async checkOne(target: Target): Promise<void> {
    const status = this.ensureStatus(target);
    const now = new Date().toISOString();
    status.lastCheckedAt = now;

    const result = await fetchTarget(target);
    if (!result.ok && result.status === 0) {
      status.state = "error";
      status.error = result.error;
      this.logger.error(`[monitor] ${target.label}: fetch error: ${result.error}`);
      return;
    }
    status.error = undefined;

    // Discovery targets: alert when the tracked keyword first appears.
    if (target.discovery) {
      const hit = hasDiscoveryHit(result.content, target.discovery.appearsAny);
      if (hit && !status.discoveredAt) {
        status.discoveredAt = now;
        await this.alert(this.discoveryMessage(target));
        this.logger.info(`[monitor] ${target.label}: discovery hit -> alerted`);
      }
      return;
    }

    const signal = target.signal ?? this.config.defaultSignal;
    const onSale = isOnSale(result.content, signal);
    const previous = status.state;
    status.state = onSale ? "on-sale" : "not-on-sale";

    if (!onSale) return;

    const shouldAlert = previous !== "on-sale" || this.repeatDue(status.lastAlertedAt);
    if (shouldAlert) {
      status.lastAlertedAt = now;
      await this.alert(this.onSaleMessage(target));
      this.logger.info(`[monitor] ${target.label}: ON SALE -> alerted`);
    }
  }

  private repeatDue(lastAlertedAt?: string): boolean {
    if (this.config.repeatAlertMinutes <= 0 || !lastAlertedAt) return false;
    const elapsedMs = Date.now() - new Date(lastAlertedAt).getTime();
    return elapsedMs >= this.config.repeatAlertMinutes * 60_000;
  }

  private onSaleMessage(target: Target): NotificationMessage {
    return {
      title: `🎫 ${this.config.eventName} 开售了!`,
      body: `[${target.label}] 检测到可购买状态,立刻去抢票!\n时间: ${new Date().toLocaleString("zh-CN")}`,
      url: target.url,
    };
  }

  private discoveryMessage(target: Target): NotificationMessage {
    return {
      title: `🔎 ${this.config.eventName} 出现购票入口`,
      body: `[${target.label}] 检索到相关条目,去确认正式售票页并加入监控。`,
      url: target.url,
    };
  }

  /** Public so the agent's "send test notification" tool can reuse it. */
  async alert(msg: NotificationMessage): Promise<void> {
    const results = await notifyAll(this.config.channels, msg);
    for (const r of results) {
      const line = `[notify] ${r.channel}: ${r.ok ? "ok" : "FAIL"} ${r.detail ?? ""}`;
      if (r.ok) this.logger.info(line);
      else this.logger.error(line);
    }
  }

  private persistState(): void {
    try {
      writeFileSync(this.statePath, safeStringify(this.getStatuses(), { indentation: 2 }), "utf8");
    } catch (err) {
      this.logger.error(`[monitor] failed to persist state: ${errText(err)}`);
    }
  }

  private restoreState(): void {
    try {
      const raw = readFileSync(this.statePath, "utf8");
      const saved = JSON.parse(raw) as TargetStatus[];
      for (const s of saved) this.statuses.set(s.label, s);
    } catch {
      // No prior state — fresh start.
    }
  }
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : "unknown error";
}
