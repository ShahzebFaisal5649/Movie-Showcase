# Cinematic Showcase

A film watchlist, viewing diary and review site with accounts, lists, following and a few 3D views built with three.js.

![Home](docs/screenshot.jpg)

## What it does

- 54 films ready to browse, with search, genre, decade and running time filters. Members can add films that are missing.
- Watchlist, watched and favourite marks, five-star ratings, private notes and a dated diary with rewatches.
- Public reviews with spoiler cover, "useful" marks and reporting; community average ratings.
- Ordered lists (public, link only or private), member profiles, following, an activity feed and notifications.
- A "Tonight" picker, viewing statistics, recommendations, share links, JSON and CSV export, JSON import.
- Command palette (Ctrl+K), light and dark themes, fallbacks without WebGL and for reduced motion.

## Run it

    npm install
    npm run dev     # http://localhost:3000, data kept in .data/ (embedded Postgres)
    npm test

## Deploy (Vercel)

`vercel.json` serves `public/` and routes `/api/*` to one function, `api/index.js`.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres. Every table is created in the `movies` schema on first request. |
| `TMDB_API_KEY` | no | Adds live TMDB search and details. Kept on the server. |

Without `DATABASE_URL` in production the API answers 503 with a clear message.

There is no email service: a forgotten password is reset with the recovery code shown at sign-up.

Posters come from TMDB's image CDN. This product uses the TMDB API but is not endorsed or certified by TMDB.
