FROM node:22-alpine

WORKDIR /app

COPY team/package.json team/package-lock.json ./team/
RUN npm ci --prefix ./team --omit=dev --ignore-scripts

COPY audio.js ./audio.js
COPY moth/index.html moth/style.css moth/journal.css moth/frontier.css ./moth/
COPY moth/js ./moth/js
COPY deploy/webp ./deploy/webp
COPY team/server.cjs team/engine.cjs team/room-store.cjs team/archive.cjs ./team/

ENV NODE_ENV=production \
    PORT=3000 \
    FOG_HOST=0.0.0.0 \
    FOG_WEBP=1 \
    FOG_WORLDS=/data/worlds

RUN mkdir -p /data/worlds && chown -R node:node /data /app
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "team/server.cjs"]
