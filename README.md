# Cinematic Showcase

A film watchlist, viewing diary and film night planner, with accounts, reviews, lists, following and 3D views built with three.js.

![Home](docs/screenshot.jpg)

Live: https://movie-showcase-lyart.vercel.app  
Guide: [docs/Movie-Showcase-Documentation.pdf](docs/Movie-Showcase-Documentation.pdf)

## What it does

- **Films.** 54 films ready to browse, with search, genre, decade and running time filters. Members can add films that are missing.
- **Film nights.** A date, a shortlist and one invite link. Guests vote, answer and take a seat in a 3D auditorium without an account, then save a seat pass image. The host picks the film, and anyone can add the evening to a calendar.
- **Marathon planner.** A running order with clock times, intro and breaks; calendar file, print, share link, save as a list. Works signed out.
- **Diary.** Dated viewings with where and who with, rewatches, a year calendar, editing, search and filters by place and rating, ticket stub images and CSV export.
- **Goals and figures.** A yearly goal with your pace, viewing statistics and a downloadable "my year" poster.
- **Import and export.** JSON, CSV and the CSV files of a Letterboxd export (ratings in half stars are rounded to whole stars).
- **Moderation.** A review reported by three members is hidden; the administrator keeps or removes reported reviews.
- **People.** Reviews with spoiler cover, lists, following, an activity feed, notifications and a taste match on each profile.
- Command palette (Ctrl+K), evening and matinee themes, fallbacks without WebGL and for reduced motion, and a printed title card wherever a poster is slow or missing.

## Run it

    npm install
    npm run dev     # http://localhost:3000, data kept in .data/ (embedded Postgres)
    npm test

## Deploy (Vercel)

`vercel.json` serves `public/` and routes `/api/*` to one function, `api/index.js`.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres. Every table is created in the `movies` schema on first request; newer tables and columns are added the same way. |
| `ADMIN_SETUP_CODE` | no | A long random code (8 characters or more). The first signed-in member to enter it in Settings becomes the administrator. It stops working once there is one. |
| `TMDB_API_KEY` | no | Adds live TMDB search and details. Kept on the server. |

Without `DATABASE_URL` in production the API answers 503 with a clear message.

There is no email service: a forgotten password is reset with the recovery code shown at sign-up.

## Credits

- Posters come from TMDB's image CDN. This product uses the TMDB API but is not endorsed or certified by TMDB. The TMDB logo in `public/assets/tmdb.svg` is used only for that attribution.
- 3D assets from [Poly Haven](https://polyhaven.com/license), CC0: textures `velour_velvet`, `dark_wood` and `dirty_carpet`, the HDRI `theater_01` and the model `filmstrip_projector_8mm` (in `public/assets/`, textures resized).
- [three.js](https://threejs.org) 0.180.0 from jsDelivr. Fonts: Bodoni Moda, Instrument Sans and Bebas Neue (Google Fonts).
