# --- Build stage ---
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# --- Production stage ---
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html

# Cloud Run listens on PORT env var
EXPOSE 8080

# Overwrite default NGINX config so SPA routing works
RUN sed -i 's|try_files .*;|try_files $uri /index.html;|g' /etc/nginx/conf.d/default.conf

