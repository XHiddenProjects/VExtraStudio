# Vextra server (accounts, sharing, collaboration) for the live website. Build: docker build -t vextra-server .   Run: docker run -p 8787:8787 -v vextra-data:/data vextra-server
FROM node:lts-slim
WORKDIR /app
COPY server/ ./server/
COPY VERSION ./VERSION
ENV PORT=8787 DATA_DIR=/data
VOLUME /data
EXPOSE 8787
USER node
CMD ["node", "server/server.js"]
