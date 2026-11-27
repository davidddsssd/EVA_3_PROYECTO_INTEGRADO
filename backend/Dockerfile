FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY tsconfig.json tsconfig.test.json jest.config.cjs ./
COPY src ./src
COPY tests ./tests
COPY sql ./sql
RUN npm run build

FROM node:20-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY --from=build /app/dist ./dist
COPY sql ./sql
EXPOSE 3000
CMD ["npm", "start"]
