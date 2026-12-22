# STYLIQ Express 5 API — Cloud Run Container (asia-south1)
FROM node:20-alpine AS base
WORKDIR /app

# Install production + build dependencies (tsx runs TypeScript server cleanly)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save tsx

# Copy backend source & shared contracts/types
COPY tsconfig.json ./
COPY src/contracts ./src/contracts
COPY src/lib ./src/lib
COPY src/services/mock/mockData.ts ./src/services/mock/mockData.ts
COPY server ./server

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

# Non-root user for container hardening
USER node

CMD ["npx", "tsx", "server/src/index.ts"]
