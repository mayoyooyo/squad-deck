FROM oven/bun:1.4-alpine

# Install Docker CLI + Compose plugin so game-dock can manage sibling game containers safely
RUN apk add --no-cache docker-cli docker-cli-compose tar

WORKDIR /app
COPY package.json server.ts ./

ENV PORT=4090
ENV GAME_DOCK_DATA_ROOT=/srv/squad-deck
EXPOSE 4090

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:4090/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["bun", "run", "server.ts"]
