FROM node:24-alpine

WORKDIR /app

ARG NODE_ENV

ENV BROWSER=none
ENV NODE_ENV=${NODE_ENV:-development}
ENV PORT=${PORT:-5000}

RUN npm install -g pnpm@11

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY src/proto/package.json ./src/proto/

RUN pnpm install

COPY . .

EXPOSE $PORT

# pnpm would ask whether to reinstall node_modules, as docker-compose.yml puts it in a volume
CMD ["npm", "start"]
