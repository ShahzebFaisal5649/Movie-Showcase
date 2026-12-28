# Cinematic Showcase

A film discovery site: a cinematic spotlight, ranked and themed carousels, a searchable collection, a watchlist and recommendations. Plain HTML, CSS and JavaScript with one Vercel serverless function; no framework and no build step.

![Cinematic Showcase](docs/screenshot.jpg)

## Features

- Spotlight programme, Top 10 and decade carousels
- A three.js film strip that lays the collection out in release order; drag it or select a frame (plain scrolling row without WebGL)
- Search by title or director; filter by genre, decade and running time; sort by rating, year, title, length or your own score
- Watchlist with watched marks, 1 to 5 stars, private notes, time still to watch, share link, export and import
- Recommendations scored from your watchlist's genres, directors and stars, with the reason shown
- Deep links to a film, "Surprise me", light and dark themes, mobile layout

## Data

**Classics** is the curated collection of 15 films in `lib/catalog.js`, with posters from TMDB's image CDN.

**Live TMDB** shows current top-rated films. Set the environment variable `TMDB_API_KEY` (a free key from [TMDB](https://www.themoviedb.org/settings/api)) in your Vercel project settings and redeploy. The key is read only by `api/movies.js` and is never sent to the browser. With a key, live mode also searches all of TMDB and shows running time, director, cast and the real trailer. Without it the site stays on the classics. TMDB's list responses have no directors, so live films are recommended by genre.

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
