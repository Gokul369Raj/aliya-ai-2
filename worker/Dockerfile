FROM node:20-bookworm-slim
RUN groupadd --gid 10001 aliya && useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin aliya
WORKDIR /app
COPY worker/package.json ./package.json
COPY worker/server.js ./server.js
COPY server/security-tool-registry.json ../server/security-tool-registry.json
RUN chown -R 10001:10001 /app /server
USER 10001:10001
EXPOSE 8787
CMD ["node", "server.js"]
