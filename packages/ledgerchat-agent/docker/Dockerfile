# The works in the cloud (ledgerchat-agent works) on a machine of yours that is always on, so that the phone hears of them with every
# computer at home off. No folders, no Claude Code, no open ports: it only calls out, to Ledger Chat's network and to api.anthropic.com.
#
#   docker build -t ledgerchat-works packages/ledgerchat-agent/docker
#   docker volume create ledgerchat-works
#   docker run --rm -it -v ledgerchat-works:/home/agent/.ledgerchat-agent ledgerchat-works link        # scan it, once
#   docker run --rm -it -v ledgerchat-works:/home/agent/.ledgerchat-agent ledgerchat-works works-key   # your Anthropic key
#   docker run -d --name ledgerchat-works --restart unless-stopped --read-only --tmpfs /tmp --cap-drop ALL \
#     --security-opt no-new-privileges -v ledgerchat-works:/home/agent/.ledgerchat-agent ledgerchat-works
#
# The volume holds the agent's identity, its key and your Anthropic key, readable only by its user: whoever has the machine has them.
# It is an agent of its own, with its own link in Settings → Ledger Chat Agent. Never give the same volume to two containers.
# To update it, build it again with --no-cache: it installs what ledgerchat.org serves that day, checked against its SHA-256.
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 10001 agent
USER agent
WORKDIR /home/agent
ARG ORIGIN=https://ledgerchat.org
RUN curl -fsSL "$ORIGIN/agent/install.sh" -o /tmp/install.sh && LEDGERCHAT_NO_START=1 sh /tmp/install.sh && rm /tmp/install.sh \
 && mkdir -m 700 /home/agent/.ledgerchat-agent
VOLUME /home/agent/.ledgerchat-agent
STOPSIGNAL SIGTERM
ENTRYPOINT ["/home/agent/.local/bin/ledgerchat-agent"]
CMD ["works"]
