# WebTestIQ — single container: Express API + built React app + Chromium.
# The Playwright base image ships Chromium and every system library it needs;
# its tag must match the "playwright" version in backend/package-lock.json.
FROM mcr.microsoft.com/playwright:v1.63.0-noble

WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false

# 1. Dependencies (cached unless a lockfile changes)
COPY backend/package.json backend/package-lock.json backend/
RUN npm ci --omit=dev --prefix backend
COPY frontend/package.json frontend/package-lock.json frontend/
RUN npm ci --prefix frontend --legacy-peer-deps

# 2. Source, then the production React build (dev dependencies dropped after)
COPY backend backend
COPY frontend frontend
RUN CI=false GENERATE_SOURCEMAP=false npm run build --prefix frontend \
 && rm -rf frontend/node_modules frontend/src \
 && mkdir -p backend/results backend/logs

ENV NODE_ENV=production \
    PUBLIC_DEMO=true \
    PORT=10000
EXPOSE 10000
CMD ["node", "backend/src/server.js"]
