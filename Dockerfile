FROM node:22-slim AS build
WORKDIR /app
COPY package.json ./
RUN npm install
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV DATA_DIR=/app/data
COPY package.json ./
RUN npm install --omit=dev
COPY db.js auth.js server.js ./
COPY --from=build /app/dist ./dist
VOLUME ["/app/data"]
EXPOSE 8080
CMD ["node", "server.js"]
