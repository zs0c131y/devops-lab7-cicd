# syntax=docker/dockerfile:1

FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

# The app has no runtime dependencies, so only the manifest is copied
# before the source. Dev tools (ESLint) stay out of the image.
COPY package.json ./
COPY src ./src
COPY public ./public

# Build metadata injected by Jenkins / GitHub Actions / GitLab CI.
ARG APP_VERSION=1.0.0
ARG GIT_COMMIT=local
ARG BUILD_NUMBER=dev
ARG PIPELINE=local
ARG BUILD_TIME
ENV APP_VERSION=$APP_VERSION \
    GIT_COMMIT=$GIT_COMMIT \
    BUILD_NUMBER=$BUILD_NUMBER \
    PIPELINE=$PIPELINE \
    BUILD_TIME=$BUILD_TIME \
    PORT=3000

LABEL org.opencontainers.image.title="lab7-cicd" \
      org.opencontainers.image.description="DevOps Lab 7 CI/CD demo service" \
      org.opencontainers.image.revision=$GIT_COMMIT \
      org.opencontainers.image.version=$APP_VERSION

USER node
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "src/server.js"]
