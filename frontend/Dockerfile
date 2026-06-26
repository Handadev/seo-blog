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
# SITE_URL(공개 절대 URL)은 서버 런타임 변수라 빌드 타임 주입 불필요 — 이미지 1벌 공유.
# 브랜드 구분은 compose 의 environment(.env 의 SITE_URL)로 런타임에 처리한다.
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ── runtime stage ──
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
# standalone 산출물(서버 + 최소 node_modules) + static·public 복사
# --chown 으로 nextjs 소유 복사: 비루트 런타임이 ISR 프리렌더 산출물(.next/server/app/*.html)을
# 갱신하고 .next/cache 를 생성할 수 있어야 한다(없으면 EACCES: mkdir '/app/.next/cache').
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public
# ISR 캐시 디렉터리는 standalone 산출물에 포함되지 않으므로 미리 생성(소유 nextjs)
RUN mkdir -p .next/cache && chown -R nextjs:nodejs /app/.next
USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
