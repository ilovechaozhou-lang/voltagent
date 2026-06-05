import { Agent, createTool } from "@voltagent/core";
import { z } from "zod";
import type { TicketMonitor } from "./monitor.js";

/**
 * Builds a VoltAgent agent that lets you chat with the monitor:
 * ask its current status, force an immediate check, or fire a test alert.
 * The agent is a control surface — it does NOT buy tickets.
 */
export function buildAgent(monitor: TicketMonitor, eventName: string): Agent {
  const statusTool = createTool({
    name: "get_monitor_status",
    description: "Get the current watch status of every ticket target.",
    parameters: z.object({}),
    execute: async () => ({ statuses: monitor.getStatuses() }),
  });

  const checkNowTool = createTool({
    name: "check_now",
    description: "Immediately poll every target once and return the fresh status.",
    parameters: z.object({}),
    execute: async () => ({ statuses: await monitor.checkAll() }),
  });

  const testNotifyTool = createTool({
    name: "send_test_notification",
    description: "Send a test message to all configured notification channels to verify setup.",
    parameters: z.object({
      message: z.string().optional().describe("Optional custom test message body."),
    }),
    execute: async ({ message }) => {
      await monitor.alert({
        title: `🔔 ${eventName} 通知测试`,
        body: message ?? "如果你收到这条消息,说明通知渠道配置成功。",
      });
      return { sent: true };
    },
  });

  return new Agent({
    name: "ticket-monitor-agent",
    instructions: `你是「${eventName}」开售监控助手。你只负责:查询监控状态、立即触发一次检查、测试通知渠道。
你不会、也不能登录账号、绕过验证码或自动下单——抢票请用户本人在收到提醒后手动完成。
回答简洁,用中文。涉及状态时调用对应工具,不要编造结果。`,
    model: process.env.AGENT_MODEL ?? "anthropic/claude-haiku-4-5-20251001",
    tools: [statusTool, checkNowTool, testNotifyTool],
    maxSteps: 6,
  });
}
