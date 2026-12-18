# Nginx Split Deployment Guide (Astro Site + aix-newapi)

## Architecture

- **Astro Static Site (`site/dist`)**: serves `/`, `/_astro/*`, `/pricing`, `/model-status`, `/docs`, `/coupon`, `/privacy`, `/terms`.
- **aix-newapi Backend & Console (`127.0.0.1:3000`)**: serves `/v1/*`, `/v1beta/*`, `/pg/*`, `/mj/*`, `/api/*`, WebSocket routes, and all Console SPA routes via `location /`.

## Deployment Steps

1. Build Astro static output:
   ```bash
   cd site
   npm install
   npm run build
   ```
2. Copy `site/dist` to `/var/www/aix-site/dist` (or mount it into your Nginx container).
3. Copy `deploy/nginx/aix-site-newapi.conf` to `/etc/nginx/conf.d/aix-site-newapi.conf`, replace `server_name` and TLS cert directives, then reload Nginx:
   ```bash
   nginx -t && nginx -s reload
   ```

## Zero-Downtime Website Updates

Whenever you customize branding (`site/src/config/site.config.ts`) or pages under `site/`, simply rebuild and sync `site/dist/` to `/var/www/aix-site/dist`. You do **not** need to rebuild Go or restart `aix-newapi`.
