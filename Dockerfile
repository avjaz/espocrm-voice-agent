# Cloud Run image: Node plus the Chromium build that matches Playwright 1.66.
FROM mcr.microsoft.com/playwright:v1.66.0-noble

WORKDIR /app
ENV NODE_ENV=production \
    HEADLESS=true \
    PORT=8080

RUN npm install --global pnpm@10.28.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY tsconfig.json ./
COPY src ./src
COPY public ./public
RUN pnpm build:web \
 && pnpm exec esbuild src/entrypoints/serve.ts --bundle --platform=node --format=esm \
      --target=node22 --packages=external --outfile=dist/serve.js \
 && pnpm prune --prod --ignore-scripts \
 && rm -rf src

# The Playwright image's browsers live in /ms-playwright; run as its non-root user.
USER pwuser
EXPOSE 8080
CMD ["node", "dist/serve.js"]
