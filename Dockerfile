FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY apps/module-d ./apps/module-d
USER node
ENV CONTAINER=1 PORT=3131 QUBIT_MODE=production
EXPOSE 3131
CMD ["node","apps/module-d/server.mjs"]
