# ledger-button web apps on the web-app platform (EKS), replacing Vercel. One file, three targets:
#   storybook  -> static Storybook (packages/ledger-button), nginx on :8080
#   docs       -> Next.js docs (apps/docs), `next start` on :3000
#   test-dapp  -> Next.js test dApp (apps/test-dapp), `next start` on :3000
# Build one with: docker build --target <name> .
# CI: .github/workflows/eks-*.yml. Base images come through the JFrog OSS proxy (no Docker Hub limits).

# ---- shared: toolchain + dependencies (versions match .prototools) ----
FROM jfrog.ledgerlabs.net/ossproxy-oci-proxy-dockerio/node:24-slim AS base
WORKDIR /app
# HUSKY=0: no git in the image. NX_DAEMON=false: no background daemon in a container build.
ENV CI=true \
    HUSKY=0 \
    NX_DAEMON=false \
    NEXT_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@10.27.0
COPY . .
RUN pnpm install --frozen-lockfile

# ---- storybook ----
FROM base AS build-storybook
RUN pnpm nx build-storybook @ledgerhq/ledger-wallet-provider

FROM jfrog.ledgerlabs.net/ossproxy-oci-proxy-dockerio/nginxinc/nginx-unprivileged:1.29-alpine AS storybook
COPY docker/nginx-static.conf /etc/nginx/conf.d/default.conf
COPY --from=build-storybook /app/packages/ledger-button/storybook-static /usr/share/nginx/html
USER 101
EXPOSE 8080

# ---- docs ----
FROM base AS build-docs
RUN pnpm nx build @ledgerhq/ledger-wallet-provider-docs

FROM build-docs AS docs
WORKDIR /app/apps/docs
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]

# ---- test-dapp ----
FROM base AS build-test-dapp
# Inlined into the client bundle at build time (NEXT_PUBLIC_*), so it is a build arg, not a runtime secret.
ARG NEXT_PUBLIC_ETHERSCAN_API_KEY
ENV NEXT_PUBLIC_ETHERSCAN_API_KEY=$NEXT_PUBLIC_ETHERSCAN_API_KEY
RUN pnpm nx build @ledgerhq/test-dapp

FROM build-test-dapp AS test-dapp
WORKDIR /app/apps/test-dapp
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
