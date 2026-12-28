# Cinematic Showcase

A film discovery site: a cinematic spotlight, ranked and themed carousels, a searchable collection, a watchlist and recommendations. Plain HTML, CSS and JavaScript with one Vercel serverless function; no framework and no build step.

![Cinematic Showcase](docs/screenshot.jpg)

## Features

- Rotating spotlight with trailer search links, Top 10 and decade carousels
- Search by title or director; filter by genre and decade; sort by rating, year or title
- Watchlist with watched marks and stats, saved in your browser
- Recommendations scored from your watchlist's genres and directors, with the reason shown
- Details dialog with similar titles, "Surprise me", light and dark themes, mobile layout

## Data

**Classics** is the curated collection of 15 films in `lib/catalog.js`, with posters from TMDB's image CDN.

**Live TMDB** shows current top-rated films. Set the environment variable `TMDB_API_KEY` (a free key from [TMDB](https://www.themoviedb.org/settings/api)) in your Vercel project settings and redeploy. The key is read only by `api/movies.js` and is never sent to the browser. Without it the site stays on the classics. TMDB's top-rated list has no directors, so live films are recommended by genre.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Run locally

Needs Node 20 or newer. There is nothing to install.

```bash
npm run dev     # http://localhost:3000
npm test
```

PowerShell, for live data: `$env:TMDB_API_KEY="..."; npm run dev`

## Deploy

Import the repository into Vercel with the default "Other" preset. Live demo: <https://movie-showcase-lyart.vercel.app>

## Limits

The watchlist stays in one browser; there are no accounts. Tests cover the filtering, recommendation and API logic, not the UI.
