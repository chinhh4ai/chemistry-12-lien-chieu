FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Chạy một lần: tạo schema, role chem_app, nạp inital.db
FROM node:22-alpine AS setup
WORKDIR /app
# Chỉ cần driver pg (SQLite có sẵn trong Node)
RUN echo '{"type":"module","private":true}' > package.json && npm install --no-audit --no-fund --save-exact pg@8.23.1
COPY db ./db
COPY scripts ./scripts
USER node
CMD ["node", "scripts/db-setup.mjs"]

FROM node:22-alpine AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
