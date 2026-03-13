FROM node:20-alpine

WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY public ./public
COPY secret.txt ./secret.txt

ENV PORT=8080
EXPOSE 8080

CMD ["npm", "start"]
