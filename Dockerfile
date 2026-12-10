# syntax=docker/dockerfile:1

# ---------- Etapa 1: compilación del sitio estático ----------
FROM node:24-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Astro inyecta las variables PUBLIC_* en tiempo de compilación.
ARG PUBLIC_API_URL
ARG PUBLIC_AUTH_API_URL

RUN test -n "$PUBLIC_API_URL" && test -n "$PUBLIC_AUTH_API_URL" \
    && npm run build

# ---------- Etapa 2: servidor web ----------
FROM nginx:1.29-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
