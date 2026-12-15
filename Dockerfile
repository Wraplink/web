FROM node:22-alpine AS deps

WORKDIR /app

COPY package*.json ./

RUN npm ci


FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:7080
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_TURNSTILE_SITE_KEY}
ARG NEXT_PUBLIC_OFFICE_MAP_LATITUDE=
ENV NEXT_PUBLIC_OFFICE_MAP_LATITUDE=${NEXT_PUBLIC_OFFICE_MAP_LATITUDE}
ARG NEXT_PUBLIC_OFFICE_MAP_LONGITUDE=
ENV NEXT_PUBLIC_OFFICE_MAP_LONGITUDE=${NEXT_PUBLIC_OFFICE_MAP_LONGITUDE}
ARG NEXT_PUBLIC_OFFICE_MAP_ZOOM=17
ENV NEXT_PUBLIC_OFFICE_MAP_ZOOM=${NEXT_PUBLIC_OFFICE_MAP_ZOOM}
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build


FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public

COPY --from=builder --chown=nextjs:nodejs \
    /app/.next/standalone ./

COPY --from=builder --chown=nextjs:nodejs \
    /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
