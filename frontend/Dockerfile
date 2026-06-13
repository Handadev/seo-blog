# ============================================================================
# WowInfo frontend (Next.js 16 · App Router) — 멀티스테이지(standalone 출력)
# next.config 의 output:"standalone" 을 사용해 런타임 이미지를 최소화한다.
# ============================================================================

# ── deps stage ──
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# ── build stage ──
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# 빌드 시 공개 URL 등 NEXT_PUBLIC_* 는 compose build args 또는 런타임 env 로 주입
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ── runtime stage ──
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
# standalone 산출물(서버 + 최소 node_modules) + static·public 복사
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
