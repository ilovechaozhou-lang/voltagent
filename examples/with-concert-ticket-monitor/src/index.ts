import { VoltAgent } from "@voltagent/core";
import { createPinoLogger } from "@voltagent/logger";
import { honoServer } from "@voltagent/server-hono";
import { buildAgent } from "./agent.js";
import { loadConfig } from "./config.js";
import { TicketMonitor } from "./monitor.js";

const logger = createPinoLogger({ name: "concert-ticket-monitor", level: "info" });

const config = loadConfig();

const enabledChannels = Object.keys(config.channels);
logger.info(
  `[startup] event="${config.eventName}" targets=${config.targets.length} ` +
    `channels=[${enabledChannels.join(", ") || "none"}] interval=${config.intervalSeconds}s`,
);
if (enabledChannels.length === 0) {
  logger.error(
    "[startup] No notification channels configured. Set BARK_SERVER_URL / SERVERCHAN_SENDKEY / " +
      "DINGTALK_WEBHOOK / WECHATWORK_WEBHOOK / SMTP_* in your .env, or you won't be alerted.",
  );
}

// The deterministic polling loop is the reliable core — it runs with or without an LLM key.
const monitor = new TicketMonitor(config, logger);
monitor.start();

// The agent is an optional chat/control surface over the same monitor.
const agent = buildAgent(monitor, config.eventName);

new VoltAgent({
  agents: { agent },
  logger,
  server: honoServer({ port: config.port }),
});

const shutdown = () => {
  logger.info("[shutdown] stopping monitor");
  monitor.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
