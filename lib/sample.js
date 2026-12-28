// Fictional films, used when no TMDB key is configured. Posters are generated SVG.
const PALETTES = [
  ['#1e1b4b', '#f472b6'], ['#082f49', '#38bdf8'], ['#3f1d0b', '#fb923c'],
  ['#052e16', '#4ade80'], ['#3b0764', '#c084fc'], ['#450a0a', '#f87171'],
]

function poster(title, i) {
  const [bg, fg] = PALETTES[i % PALETTES.length]
  const words = title.split(' ')
  const lines = words.map((w, n) => `<text x="30" y="${520 + n * 62 - (words.length - 3) * 40}">${w.toUpperCase()}</text>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 750"><rect width="500" height="750" fill="${bg}"/><circle cx="${120 + (i * 97) % 300}" cy="${170 + (i * 53) % 150}" r="${110 + (i * 29) % 80}" fill="${fg}" opacity=".85"/><path d="M0 ${430 - (i * 41) % 120}L500 ${300 + (i * 67) % 140}V750H0Z" fill="#000" opacity=".35"/><g font-family="Georgia,serif" font-size="52" font-weight="700" fill="#fff">${lines}</g></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// title, year, rating, genres, director, plot
const FILMS = [
  ['The Glass Orbit', 2021, 8.7, ['Science Fiction', 'Drama'], 'Mara Ellison', 'A station engineer finds that each orbit returns her to a slightly different Earth.'],
  ['Harbor of Lanterns', 2018, 8.4, ['Drama', 'Romance'], 'Idris Vale', 'Two night-ferry workers trade letters for a year before realising they share a shift.'],
  ['Signal Nine', 2023, 8.1, ['Science Fiction', 'Thriller'], 'Mara Ellison', 'A radio archivist decodes a broadcast that predicts tomorrow, nine minutes at a time.'],
  ['The Last Cartographer', 2015, 8.6, ['Adventure', 'Drama'], 'Tomas Brandt', 'An ageing mapmaker crosses a drowned country to correct one final chart.'],
  ['Copper Street', 2012, 7.9, ['Crime', 'Drama'], 'Lena Okafor', 'A pawnbroker is pulled into a robbery planned with the things people left behind.'],
  ['Midnight Orchard', 2020, 7.6, ['Mystery', 'Thriller'], 'Idris Vale', 'Fruit ripens overnight on a dead farm, and someone has been watering it.'],
  ['Paper Kites', 2017, 8.2, ['Animation', 'Family'], 'Noor Halim', 'A girl rebuilds her grandfather’s kites to send messages over a closed border.'],
  ['Falling Upward', 2019, 7.4, ['Comedy', 'Drama'], 'Priya Anand', 'A lift repairman is mistaken for a motivational speaker and cannot find the exit.'],
  ['Iron Tide', 2022, 7.8, ['Action', 'Adventure'], 'Tomas Brandt', 'A salvage crew races a storm to reach a freighter nobody admits owning.'],
  ['The Quiet Verdict', 2014, 8.3, ['Crime', 'Thriller'], 'Lena Okafor', 'A juror realises the defendant is the only person telling the truth.'],
  ['Second Sunrise', 2024, 8.0, ['Science Fiction', 'Adventure'], 'Noor Halim', 'Colonists on a tidally locked world set out to see night for the first time.'],
  ['Small Hours Diner', 2016, 7.7, ['Comedy', 'Romance'], 'Priya Anand', 'Five regulars try to save the only kitchen still open at four in the morning.'],
]

export const SAMPLE_MOVIES = FILMS.map(([title, year, rating, genres, director, overview], i) => ({
  id: `sample-${i + 1}`, title, year, rating, genres, director, overview, poster: poster(title, i),
}))
