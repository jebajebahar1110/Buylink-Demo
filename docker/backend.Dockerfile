FROM node:24.11.1-bookworm-slim
WORKDIR /app
RUN mkdir proofs && chown node:node proofs
COPY apps/backend/package*.json ./
RUN npm ci
COPY --chown=node:node apps/backend/ ./
COPY docker/docker-health.cjs ./
USER node
CMD ["node", "src/server.js"]
