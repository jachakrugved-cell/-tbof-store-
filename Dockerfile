# Works on Railway, Fly.io, Koyeb, or any container host.
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 3000
# migrate, seed only when empty, then serve
CMD ["sh", "-c", "node db/migrate.js && node db/seed.js --if-empty && node server/index.js"]
