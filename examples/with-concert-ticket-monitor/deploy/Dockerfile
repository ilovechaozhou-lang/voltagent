# Long-lived daemon mode — runs the polling loop continuously.
# Best choice for second-level precision right at on-sale time (cron can't).
#
# Build (from the example dir):
#   docker build -f deploy/Dockerfile -t ticket-monitor .
# Run (pass your channel secrets via --env-file):
#   docker run -d --name ticket-monitor \
#     --env-file .env \
#     -v "$PWD/config.json:/app/config.json:ro" \
#     -v "$PWD/.state:/app/state" \
#     -p 3141:3141 ticket-monitor

FROM node:22-slim

WORKDIR /app

# Install pnpm via corepack.
RUN corepack enable

# Install dependencies first for better layer caching.
COPY package.json ./
RUN pnpm install --prod=false

# Build the TypeScript.
COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

# config.json is mounted at runtime (see docker run above). A baked-in copy is
# optional; mounting keeps your targets editable without rebuilding.
ENV NODE_ENV=production

EXPOSE 3141

CMD ["node", "dist/index.js"]
