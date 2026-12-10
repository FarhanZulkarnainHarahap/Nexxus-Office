# syntax=docker/dockerfile:1
FROM node:20-bookworm-slim AS native-base
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./

FROM native-base AS deps
RUN npm ci

FROM native-base AS prod-deps
RUN npm ci --omit=dev --omit=optional && npm cache clean --force

FROM deps AS build
COPY . .
# Prisma config validates that a datasource URL exists while generating the
# client, but generation does not connect to the database. Keep production
# credentials out of image layers and use an inert build-only URL.
RUN DATABASE_URL=postgresql://nexxus:nexxus@127.0.0.1:5432/nexxus npx prisma generate \
    && npx tsc -p tsconfig.build.json

FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -r nexxus \
    && useradd -r -g nexxus nexxus
COPY package.json package-lock.json ./
COPY --from=prod-deps --chown=nexxus:nexxus /app/node_modules ./node_modules
COPY --from=build --chown=nexxus:nexxus /app/dist ./dist
COPY --chown=nexxus:nexxus prisma ./prisma
COPY --chown=nexxus:nexxus prisma.config.ts ./
RUN mkdir -p uploads && chown -R nexxus:nexxus uploads
USER nexxus
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# The same image runs the worker with: node dist/workers/index.js
CMD ["node", "dist/server.js"]
