# The server of the group calls (README.md). With the glibc of Debian: the program that moves the sound is published for it.
#   docker build -t ledger-sfu relay/sfu
#   docker run -p 40000:40000/udp -p 40000:40000/tcp -p 127.0.0.1:8090:8090 -e SFU_TOKEN=… -e SFU_ANNOUNCE=203.0.113.7 ledger-sfu
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /sfu
COPY package.json package-lock.json worker.mjs ./
# Its installer is not run: worker.mjs brings the same program and looks at its fingerprint. Its source stays out.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && node worker.mjs && npm cache clean --force && find node_modules/mediasoup/worker -mindepth 1 -maxdepth 1 ! -name out -exec rm -rf {} +
COPY src ./src
USER node
EXPOSE 8090 40000/udp 40000/tcp
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:8090/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "src/server.mjs"]
