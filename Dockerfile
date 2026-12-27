FROM node:26-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

RUN mkdir -p /data /tmp/cerb-cache && chown -R node:node /data /tmp/cerb-cache /app

USER node

EXPOSE 7171

VOLUME ["/data"]

CMD ["node", "src/index.js"]
