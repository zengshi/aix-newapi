# AIX Commercial Website (Astro + Nginx Split Deployment)

Independent static marketing, live pricing, live status, docs, and promotion portal designed to run in front of `aix-newapi` under the **same domain via Nginx**.

## Quick Customization

All brand settings (name, monogram, domain, tagline, navigation, links, fallback stats) are centralized in:

- `src/config/site.config.ts`

At runtime, the header and footer automatically read `system_name` and `logo` from `GET /api/status` when reachable, falling back seamlessly to `site.config.ts`.

## Local Development

```bash
# Requires Node 20+ (Node 22 recommended) or Bun
npm install
# Proxies /api, /v1, /v1beta, /pg, /mj to http://127.0.0.1:3000 by default
NEWAPI_ORIGIN=http://127.0.0.1:3000 npm run dev
```

## Production Build

```bash
npm run check
npm run build
# Output directory: site/dist/
```

Deploy `site/dist/` to `/var/www/aix-site/dist` (or any Nginx static root) and pair it with `deploy/nginx/aix-site-newapi.conf`. Updating the website only requires rebuilding and syncing `site/dist/`—zero Go rebuilds and zero API gateway downtime.
