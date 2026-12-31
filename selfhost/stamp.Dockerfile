# From the images that are for every server, the ones of this one: its address goes in (scripts/selfhost/stamp.mjs). It takes seconds, needs
# no memory to speak of, and reaches no network. `./ledgerchat` runs it.
FROM ledgerchat-selfhost/app:generic AS app
ARG HOST
ARG ALERTS
USER root
RUN --network=none node scripts/selfhost/stamp.mjs "$HOST" "$ALERTS" /app/.next /app/server.js
USER nextjs

FROM ledgerchat-selfhost/app:generic AS still
ARG HOST
ARG ALERTS
USER root
COPY --from=ledgerchat-selfhost/static:generic / /files
RUN --network=none node scripts/selfhost/stamp.mjs "$HOST" "$ALERTS" /files
# The one of the door, that is there anyway. It is only used to copy them (docker-compose.yml, files).
FROM caddy:2.10-alpine AS static
COPY --from=still /files /files
