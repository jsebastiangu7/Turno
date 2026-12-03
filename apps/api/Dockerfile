# Imagen de producción de la API (NestJS + Prisma)
FROM node:22-bookworm-slim AS build
RUN apt-get update -qq && apt-get install -y -qq openssl
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npx -y npm@11 ci
COPY . .
RUN npm run build && npx -y npm@11 prune --omit=dev

FROM node:22-bookworm-slim
RUN apt-get update -qq && apt-get install -y -qq openssl
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY package.json ./
USER node
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/seed/seed.js && node dist/main.js"]
