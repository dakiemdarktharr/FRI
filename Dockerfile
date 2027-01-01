FROM node:24-alpine AS build
WORKDIR /build
COPY preview/package*.json preview/
RUN npm ci --prefix preview
COPY website/package*.json website/
RUN npm ci --prefix website
COPY preview/ preview/
COPY desktop/day-core.cjs desktop/calendar-state.cjs desktop/schedule-layout.cjs desktop/package.json desktop/
COPY mobile/package.json mobile/package.json
COPY website/ website/
COPY index.html index.html
COPY brand/ brand/
COPY integrations/ integrations/
COPY apple/Packages/FRICore/Sources/FRICore/Resources/meeting-agent.js apple/Packages/FRICore/Sources/FRICore/Resources/meeting-agent.js
COPY apple/Packages/FRICore/Sources/FRICore/Resources/native-source.cjs apple/Packages/FRICore/Sources/FRICore/Resources/native-source.cjs
RUN npm run build --prefix preview
RUN node website/build.mjs

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY website/nginx-headers.conf /etc/nginx/conf.d/00-fri-headers.conf
COPY --from=build /build/website/public/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
