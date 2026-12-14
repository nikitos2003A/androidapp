FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --chown=node:node --chmod=0444 server.mjs accounts.mjs ./
COPY --chown=node:node --chmod=0444 deploy/create-account.sh ./create-account.sh
ENV HOST=0.0.0.0 LUMA_DB=/data/luma.sqlite NODE_ENV=production
USER node
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8787/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server.mjs"]
