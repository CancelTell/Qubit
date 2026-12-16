FROM node:24-bookworm-slim
WORKDIR /app
COPY deploy/package*.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts --no-fund --no-audit && npm cache clean --force && mkdir /catalog && chown node:node /catalog
COPY apps/module-d ./apps/module-d
USER node
ENV CONTAINER=1 PORT=3131 QUBIT_MODE=production QUBIT_CATALOG=/catalog/jobs.json
EXPOSE 3131
CMD ["node","apps/module-d/server.mjs"]
