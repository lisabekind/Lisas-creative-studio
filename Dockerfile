# Little Creative Studio – one container: API, PWA, background pipeline, ffmpeg rendering.
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg libheif-examples fontconfig ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Brand fonts for server-side typography (librsvg/fontconfig)
COPY assets/fonts/*.ttf /usr/share/fonts/truetype/brand/
RUN fc-cache -f

COPY src ./src
COPY public ./public

ENV NODE_ENV=production PORT=8080 STORAGE=gcs
EXPOSE 8080
USER node
CMD ["node", "src/server.js"]
