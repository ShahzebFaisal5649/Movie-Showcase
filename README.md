# Movie Showcase

Browse films, filter and sort them, keep a watchlist and get recommendations. Plain HTML, CSS and JavaScript with one Vercel serverless function; no framework and no build step.

![Movie Showcase](docs/screenshot.jpg)

## Features

- Search by title or director, filter by genre, sort by rating, year or title
- Watchlist saved in your browser
- Recommendations scored from your watchlist's genres and directors, with the reason shown
- Details dialog with similar titles, and a "Surprise me" pick

## Data

Without configuration the site shows 12 built-in **fictional** films with generated posters.

For live top-rated films, set the environment variable `TMDB_API_KEY` (a free key from [TMDB](https://www.themoviedb.org/settings/api)) in your Vercel project settings, then redeploy. The key is read only by `api/movies.js` and is never sent to the browser. TMDB's top-rated list does not include directors, so live films are recommended by genre.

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
