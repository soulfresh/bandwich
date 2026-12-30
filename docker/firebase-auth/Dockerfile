# Firebase Auth emulator for local development. The version is pinned in
# docker-compose.yml. No Java: only the database and storage emulators need it.
FROM node:26-slim
ARG FIREBASE_TOOLS_VERSION
RUN npm install -g firebase-tools@${FIREBASE_TOOLS_VERSION} \
  && firebase setup:emulators:ui
WORKDIR /app
# exec form, so the emulator receives SIGTERM from `docker compose stop`.
CMD ["firebase", "emulators:start", "--only", "auth", "--project", "demo-bandwich"]
