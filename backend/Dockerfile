# LIMS backend (NestJS + Prisma)
FROM node:24-slim

WORKDIR /app

# Prisma's migration engine needs OpenSSL
RUN apt-get update \
   && apt-get install -y --no-install-recommends openssl \
   && rm -rf /var/lib/apt/lists/*

# Install packages first, so they are only reinstalled when package*.json changes.
# Dev packages stay: the Prisma CLI and ts-node run the migrations and the seed at start.
COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma generate && npm run build

ENV NODE_ENV=production
EXPOSE 3000

# On every start: apply new migrations, seed (only creates what is missing), then run the app
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && node dist/main"]
