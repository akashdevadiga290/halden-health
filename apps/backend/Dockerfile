FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.21.0 --activate

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/storefront/package.json apps/storefront/package.json
RUN pnpm install --filter @dtc/backend... --frozen-lockfile --prod=false

FROM deps AS dev
COPY apps/backend apps/backend
WORKDIR /app/apps/backend
EXPOSE 9000
CMD ["sh", "-c", "pnpm exec medusa db:migrate && pnpm dev"]

FROM deps AS builder
COPY apps/backend apps/backend
WORKDIR /app/apps/backend
RUN DISABLE_MEDUSA_ADMIN=false pnpm build

FROM base AS prod
ENV NODE_ENV=production
WORKDIR /app/apps/backend
COPY --from=builder /app/apps/backend/.medusa/server ./
# Preserve pnpm allowBuilds and overrides for the standalone compiled server package.
RUN printf "allowBuilds:\n  \"@medusajs/telemetry\": true\n  \"@swc/core\": true\n  esbuild: true\n  msgpackr-extract: true\n  protobufjs: true\n  unrs-resolver: true\noverrides:\n  \"@types/react\": \"^19.3.0\"\n  \"@types/react-dom\": \"^19.3.0\"\n  \"tsconfig-paths\": \"^4.2.0\"\n" > pnpm-workspace.yaml && pnpm install --prod --no-frozen-lockfile
EXPOSE 9000
CMD ["sh", "-c", "pnpm exec medusa db:migrate && pnpm start"]
