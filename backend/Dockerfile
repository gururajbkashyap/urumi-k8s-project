# Backend image: Node + helm + kubectl for in-cluster provisioning
FROM node:20-alpine

RUN apk add --no-cache curl bash && \
  curl -fsSL https://get.helm.sh/helm-v3.14.0-linux-amd64.tar.gz | tar xz -C /tmp && \
  mv /tmp/linux-amd64/helm /usr/local/bin/helm && \
  curl -sLO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl" && \
  chmod +x kubectl && mv kubectl /usr/local/bin/

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

USER node
CMD ["node", "src/index.js"]
