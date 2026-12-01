FROM node:24-bookworm-slim
WORKDIR /prism/apps/bot
COPY apps/bot/package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY apps/bot/src/ src/
COPY apps/web/lib/discord/room-themes.json apps/web/lib/discord/community-commands.ts ../web/lib/discord/
COPY apps/web/components/cards/catalog.ts ../web/components/cards/
COPY apps/web/types/discord.ts ../web/types/
RUN mkdir -p /data && chown node:node /data
ENV PRISM_STATE_PATH=/data/voice.json
USER node
CMD ["node", "src/index.mjs"]
