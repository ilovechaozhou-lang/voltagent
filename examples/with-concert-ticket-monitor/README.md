<div align="center">

# 🎫 演唱会开售监控 + 全渠道提醒 (Concert Ticket On-Sale Monitor)

VoltAgent 示例:在门票**全网开售的那一刻**第一时间提醒你,让你手动秒抢。

</div>

> **这是一个「监控 + 提醒」工具,不是抢票外挂。**
> 它只读取公开页面来判断「是否开售」,然后把提醒推送到你的手机 / 邮箱 / 群机器人。
> 它**不会**登录你的账号、不破解验证码、不自动下单。原因:自动下单违反大麦/猫眼等平台的用户协议与风控规则,在国内还涉及对「抢票软件」的监管;而且开售那几秒,脚本对抗风控反而最不稳。最稳、最合规的做法是——**让自动化盯梢,你本人手动下单**。

## 它能做什么

- **多平台同时盯**:大麦、猫眼、官方微博等,任意数量的页面 / 接口一起监控。
- **两段式策略**(应对「官方还没公布在哪开售」的情况):
  1. **发现入口**:在搜索/列表页上盯关键词,一旦该演出条目出现就提醒你去确认正式售票链接。
  2. **盯开售**:把正式售票页加入监控,状态从「即将开售/预约」变成「立即购买」时立刻提醒。
- **全渠道提醒**:Bark(iOS 推送)、Server酱(微信)、钉钉机器人、企业微信机器人、邮件(SMTP)——配哪个就发哪个,可多选。
- **不重复打扰**:状态持久化到 `state.json`,重启不会把旧的开售消息再发一遍;可设置开售后每 N 分钟重复提醒直到你处理。
- **可对话的控制台**:内置一个 VoltAgent agent,可以问它「现在什么状态」、让它「立即检查一次」、或「发一条测试通知」验证渠道。

## 快速开始

```bash
cd examples/with-concert-ticket-monitor

# 1) 配置监控目标
cp config.example.json config.json
#   编辑 config.json:把占位的售票页 URL 换成真实链接(开售官宣后)

# 2) 配置通知渠道(至少一个)
cp .env.example .env
#   在 .env 里填上 Bark / Server酱 / 钉钉 / 企业微信 / SMTP 任意一种的密钥

# 3) 跑起来
pnpm install
pnpm dev
```

启动后会:

- 立即检查一次,然后按 `intervalSeconds` 周期轮询;
- 在 `http://localhost:3141` 起一个 VoltAgent 服务,可在 [console.voltagent.dev](https://console.voltagent.dev) 连上和 agent 对话。

## 配置说明(config.json)

| 字段                 | 含义                                                     |
| -------------------- | -------------------------------------------------------- |
| `eventName`          | 演出名称,出现在提醒文案里                                |
| `intervalSeconds`    | 轮询间隔秒数(最低 10s,别太狠,做个好公民)                 |
| `repeatAlertMinutes` | 开售后每隔多少分钟重复提醒,直到你处理;`0` 表示只提醒一次 |
| `port`               | VoltAgent 服务端口                                       |
| `defaultSignal`      | 默认判定规则,未单独设 `signal` 的 target 都用它          |
| `targets[]`          | 要监控的页面/接口列表                                    |

**判定规则 `signal`**(二选一或都填):

- `onSaleIncludesAny`: 内容里出现**任意一个**这些词 → 判为「开售」(如 `["立即购买"]`)。
- `onSaleExcludesAll`: 这些「预售/未开售」标记**全都消失**时 → 判为「开售」(如 `["即将开售","预约"]`)。

**发现型 target**(`discovery.appearsAny`):盯搜索/列表页,关键词首次出现就提醒——用来在官方还没公布售票平台时,第一时间发现购票入口。

**渲染型 target**(`render`):给 target 加 `render` 字段则用无头浏览器渲染后再判定,适合 JS 动态加载的页面(见下方「SPA 页面」)。

## ⚠️ 关于 SPA 页面的重要提示

大麦、猫眼的详情页大多是**前端渲染(JS 动态加载)**,直接抓 HTML 往往拿不到按钮文案。两个办法:

1. **优先用接口 URL,而不是网页 URL**(推荐)。打开浏览器开发者工具的 Network 面板,找到返回演出状态的那个 JSON 接口(通常是 `mtop.*` / `searchajax` 之类),把它的地址和必要的请求头/参数填进 target 的 `url` / `request` 里——判定会更准更快、还省资源。示例配置里的大麦「发现入口」用的就是 `searchajax` 接口。
2. **渲染模式(内置 Playwright)**。给 target 加一个 `render` 字段,就会用无头 Chromium 渲染后再判定:

   ```json
   {
     "label": "大麦-售票页(渲染)",
     "url": "https://detail.damai.cn/item.htm?id=你的itemId",
     "render": { "waitForSelector": ".buybtn", "waitMs": 1500 },
     "signal": {
       "onSaleIncludesAny": ["立即购买", "立即预订"],
       "onSaleExcludesAll": ["即将开售", "预约"]
     }
   }
   ```

   `playwright` 是**可选依赖**,启用渲染前先装一次浏览器内核:

   ```bash
   pnpm add playwright
   npx playwright install chromium
   ```

   没装也不影响其它 target——渲染型 target 会记录一条提示日志后跳过。

## 通知渠道配置

在 `.env` 里填(见 `.env.example`),配了哪个就启用哪个:

- **Bark**:`BARK_SERVER_URL=https://api.day.app/你的key`
- **Server酱 Turbo**:`SERVERCHAN_SENDKEY=SCT...`
- **钉钉机器人**:`DINGTALK_WEBHOOK=...`(可选 `DINGTALK_SECRET` 加签)
- **企业微信机器人**:`WECHATWORK_WEBHOOK=...`
- **邮件**:`SMTP_HOST/SMTP_PORT/SMTP_SECURE/SMTP_USER/SMTP_PASS/MAIL_FROM/MAIL_TO`

> 想先测一下渠道通不通?连上 console 后对 agent 说「发一条测试通知」即可。

## 部署:让它持续 / 定时运行

本地 `pnpm dev` 只在你开着终端时有效。要长期盯梢,选一种:

### 方式 A:长驻守护进程(Docker,推荐,精度最高)

开售那一刻是秒级的,长驻进程按 `intervalSeconds` 持续轮询,精度最好。

```bash
cd examples/with-concert-ticket-monitor
cp .env.example .env            # 填好通知渠道密钥
cp config.example.json config.json   # 设好真实 target
docker compose -f deploy/docker-compose.yml up -d --build
```

容器会 `restart: unless-stopped` 自动重启;`config.json` / `state.json` 以挂载卷方式保留,改目标无需重建镜像。

### 方式 B:GitHub Actions 定时(cron,零服务器)

不想自己维护服务器,可用 GitHub Actions 定时跑**一次性检查**(`--once`:检查一遍即退出),状态用缓存在多次运行间保留,避免重复提醒。

1. 把本示例目录内容拷到你**自己的私有仓库根目录**;
2. 把 `deploy/github-actions.yml` 放到 `.github/workflows/ticket-monitor.yml`;
3. 在仓库 Settings → Secrets → Actions 里添加 `BARK_SERVER_URL` / `SERVERCHAN_SENDKEY` / `DINGTALK_WEBHOOK` 等密钥;
4. 提交带真实 target 的 `config.json`(不含密钥)。

> 注意:GitHub cron 最小间隔约 5 分钟,且高峰期可能延迟。对开售瞬间的秒级精度,请用方式 A 的长驻模式。

> 一次性模式也可本地跑:`RUN_ONCE=true pnpm start:once`。

## 工作原理

```
config.json + .env
        │
        ▼
  TicketMonitor ── 周期轮询 ──► getContent()（HTTP 抓取 / Playwright 渲染，带超时）
        │                              │
        │                       isOnSale() / hasDiscoveryHit()  ← 关键词判定
        │                              │
        │            状态发生 未开售→开售 / 发现入口 的跃迁
        ▼                              ▼
   state.json（去重）           notifyAll() ──► Bark / Server酱 / 钉钉 / 企业微信 / 邮件
        ▲
        │
   VoltAgent Agent（可对话查询状态 / 立即检查 / 测试通知）
```

确定性的轮询循环是可靠的核心(没有 LLM key 也能跑);agent 只是一个叠加在它之上的对话控制层。

## 合规与边界

- 仅做**只读监控 + 提醒**,不触碰登录、支付、验证码、下单。
- 请合理设置轮询间隔,尊重目标网站。
- 抢到票请遵守平台规则与实名制要求,切勿用于黄牛倒票。
