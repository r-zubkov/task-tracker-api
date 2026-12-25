FROM node:24-alpine AS build
WORKDIR /app
ENV HUSKY=0

COPY package.json package-lock.json ./
COPY .husky/install.mjs ./.husky/install.mjs
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY .husky/install.mjs ./.husky/install.mjs
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
