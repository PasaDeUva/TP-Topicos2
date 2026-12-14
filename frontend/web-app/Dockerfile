FROM node:22-alpine

WORKDIR /app
COPY frontend/web-app/package.json frontend/web-app/package-lock.json ./
RUN npm ci
COPY frontend/web-app/ ./
COPY contracts/ /contracts/

EXPOSE 5174
CMD ["npm", "run", "dev"]
