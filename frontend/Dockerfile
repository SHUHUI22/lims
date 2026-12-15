# LIMS frontend: built with Vite, served by nginx
FROM node:24-slim AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
# The backend is reached through nginx at /api on the same address, so one build works on any server
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
