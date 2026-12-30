export const SCHEMA_VERSION = 3

export const TABLES = ['users', 'sessions', 'rate_limits', 'films', 'entries', 'diary', 'reviews', 'review_likes', 'review_reports', 'lists', 'list_items', 'follows', 'notifications', 'meta', 'goals', 'nights', 'night_films', 'night_guests']

const user = 'integer not null references users(id) on delete cascade'
const film = 'text not null references films(id) on delete cascade'

export const SCHEMA = [
  `create table if not exists users (
    id serial primary key, email text not null unique, handle text not null unique, name text not null,
    bio text not null default '', password_hash text not null, recovery_hash text not null,
    is_public boolean not null default true, created_at timestamptz not null default now())`,
  `create table if not exists sessions (token_hash text primary key, user_id ${user}, expires_at timestamptz not null)`,
  `create table if not exists rate_limits (key text primary key, count integer not null, reset_at timestamptz not null)`,
  `create table if not exists films (
    id text primary key, title text not null, year integer, runtime integer, genres jsonb not null default '[]',
    director text, overview text not null default '', poster text, score numeric,
    source text not null default 'catalog', owner_id integer references users(id) on delete cascade)`,
  `create table if not exists entries (
    user_id ${user}, film_id ${film}, status text check (status in ('want','watched')),
    stars smallint not null default 0 check (stars between 0 and 5), favourite boolean not null default false,
    note text not null default '', updated_at timestamptz not null default now(), primary key (user_id, film_id))`,
  `create table if not exists diary (
    id serial primary key, user_id ${user}, film_id ${film}, watched_on date not null,
    rewatch boolean not null default false, created_at timestamptz not null default now())`,
  `create table if not exists reviews (
    id serial primary key, user_id ${user}, film_id ${film}, body text not null, spoiler boolean not null default false,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (user_id, film_id))`,
  `create table if not exists review_likes (review_id integer not null references reviews(id) on delete cascade, user_id ${user}, primary key (review_id, user_id))`,
  `create table if not exists review_reports (review_id integer not null references reviews(id) on delete cascade, user_id ${user}, primary key (review_id, user_id))`,
  `create table if not exists lists (
    id text primary key, user_id ${user}, title text not null, description text not null default '',
    visibility text not null default 'public' check (visibility in ('public','link','private')),
    updated_at timestamptz not null default now())`,
  `create table if not exists list_items (
    list_id text not null references lists(id) on delete cascade, film_id ${film}, position integer not null,
    primary key (list_id, film_id))`,
  `create table if not exists follows (follower_id ${user}, followee_id ${user}, created_at timestamptz not null default now(), primary key (follower_id, followee_id))`,
  `create table if not exists notifications (
    id serial primary key, user_id ${user}, actor_id ${user}, kind text not null, ref text not null default '',
    seen boolean not null default false, created_at timestamptz not null default now())`,
  `create index if not exists films_owner on films (owner_id)`,
  `create index if not exists diary_user on diary (user_id, watched_on)`,
  `create index if not exists reviews_film on reviews (film_id)`,
  `create index if not exists notes_user on notifications (user_id, seen)`,
  `create table if not exists meta (id integer primary key, version integer not null)`,
  // Version 2: diary details, yearly goals and film nights.
  `alter table diary add column if not exists venue text not null default ''`,
  `alter table diary add column if not exists company text not null default ''`,
  `create table if not exists goals (user_id ${user}, year integer not null, target integer not null, primary key (user_id, year))`,
  `create table if not exists nights (
    id text primary key, user_id ${user}, title text not null, place text not null default '', note text not null default '',
    starts_at timestamptz not null, picked_film text references films(id) on delete set null,
    created_at timestamptz not null default now())`,
  `create table if not exists night_films (
    night_id text not null references nights(id) on delete cascade, film_id ${film}, position integer not null,
    primary key (night_id, film_id))`,
  `create table if not exists night_guests (
    id serial primary key, night_id text not null references nights(id) on delete cascade, user_id integer references users(id) on delete cascade,
    name text not null, status text not null default 'yes' check (status in ('yes','maybe','no')), seat text,
    vote text references films(id) on delete set null, key_hash text not null, created_at timestamptz not null default now())`,
  `create unique index if not exists night_seat on night_guests (night_id, seat)`,
  `create index if not exists nights_user on nights (user_id, starts_at)`,
  // Version 3: an administrator who acts on reported reviews.
  `alter table users add column if not exists is_admin boolean not null default false`,
]
