FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save tsx

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV CLOUD_REGION=asia-south1

RUN addgroup -S indexhms && adduser -S indexhms -G indexhms
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY api ./api
COPY server ./server
USER indexhms

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

CMD ["npx", "tsx", "server/index.ts"]
