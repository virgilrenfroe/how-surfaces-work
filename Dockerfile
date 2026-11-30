FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
# Copy the whole site. Repo-only paths stay out via .dockerignore,
# so a new lesson directory is served without another COPY line.
COPY . /srv
EXPOSE 8080
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
