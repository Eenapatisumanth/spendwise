# build the React client
FROM node:22-alpine AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client .
RUN npm run build

# build the TypeScript server
FROM node:22-alpine AS server
WORKDIR /server
COPY server/package*.json ./
RUN npm ci
COPY server .
RUN npm run build && npm prune --omit=dev

# runtime: one process serves the API and the static client
FROM node:22-alpine
WORKDIR /app/server
ENV NODE_ENV=production PORT=4000 CLIENT_DIST=/app/client/dist DB_PATH=/data/spendwise.db
COPY --from=server /server/node_modules ./node_modules
COPY --from=server /server/dist ./dist
COPY --from=server /server/package.json .
COPY --from=client /client/dist /app/client/dist
RUN mkdir /data && chown node /data
USER node
VOLUME /data
EXPOSE 4000
CMD ["node", "--no-warnings", "dist/index.js"]
