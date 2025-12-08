# --- Build stage ---
FROM node:20-alpine AS build

WORKDIR /app

# Copy package.json & package-lock.json
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy all source files
COPY . .

# Build production bundle
RUN npm run build

# --- Production stage ---
FROM nginx:alpine

# Copy built app
COPY --from=build /app/dist /usr/share/nginx/html

# Copy custom nginx config (overwrites default)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose the port Cloud Run uses
EXPOSE 8080

# Start NGINX in foreground
CMD ["nginx", "-g", "daemon off;"]
