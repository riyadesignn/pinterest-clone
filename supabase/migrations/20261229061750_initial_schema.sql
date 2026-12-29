-- Tessel: core schema
-- Tables hold people, tiles (image/video posts), boards, saves, likes, follows and comments.
-- Counters live on tiles and are maintained by triggers, never by clients.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.media_kind as enum ('image', 'video');

-- ---------------------------------------------------------------- tables

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 50),
  bio          text not null default '' check (char_length(bio) <= 280),
  website      text check (website is null or (website ~* '^https?://' and char_length(website) <= 300)),
  avatar_path  text check (avatar_path is null or starts_with(avatar_path, id::text || '/')),
  created_at   timestamptz not null default now()
);

create table public.tiles (
  id            uuid primary key default gen_random_uuid(),
  creator_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 100),
  description   text not null default '' check (char_length(description) <= 800),
  link_url      text check (link_url is null or (link_url ~* '^https?://' and char_length(link_url) <= 2000)),
  tags          text[] not null default '{}' check (cardinality(tags) <= 8 and char_length(array_to_string(tags, '')) <= 240),
  media_kind    public.media_kind not null,
  media_path    text not null unique,
  preview_path  text not null unique,
  width         integer not null check (width between 1 and 20000),
  height        integer not null check (height between 1 and 20000),
  color_hex     text not null check (color_hex ~ '^#[0-9a-f]{6}$'),
  color_family  text not null check (color_family in
                  ('red','orange','yellow','green','teal','blue','purple','pink','brown','black','grey','white')),
  save_count    integer not null default 0,
  like_count    integer not null default 0,
  comment_count integer not null default 0,
  search        tsvector,
  created_at    timestamptz not null default now(),
  -- a tile can only point at files inside its creator's own storage folder
  constraint tiles_media_in_own_folder check (
    starts_with(media_path, creator_id::text || '/') and starts_with(preview_path, creator_id::text || '/')
  )
);

create table public.boards (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  description text not null default '' check (char_length(description) <= 280),
  is_private  boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.board_tiles (
  board_id   uuid not null references public.boards (id) on delete cascade,
  tile_id    uuid not null references public.tiles (id) on delete cascade,
  saved_by   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (board_id, tile_id)
);

create table public.likes (
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tile_id    uuid not null references public.tiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, tile_id)
);

create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  tile_id    uuid not null references public.tiles (id) on delete cascade,
  author_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

-- --------------------------------------------------------------- indexes

create index tiles_newest_idx       on public.tiles (created_at desc, id);
create index tiles_popular_idx      on public.tiles (save_count desc, created_at desc, id);
create index tiles_creator_idx      on public.tiles (creator_id, created_at desc);
create index tiles_color_idx        on public.tiles (color_family, created_at desc);
create index tiles_tags_idx         on public.tiles using gin (tags);
create index tiles_search_idx       on public.tiles using gin (search);
create index boards_owner_idx       on public.boards (owner_id, created_at desc);
create index board_tiles_newest_idx on public.board_tiles (board_id, created_at desc);
create index board_tiles_tile_idx   on public.board_tiles (tile_id);
create index board_tiles_saver_idx  on public.board_tiles (saved_by, tile_id);
create index likes_tile_idx         on public.likes (tile_id);
create index follows_followee_idx   on public.follows (followee_id);
create index comments_tile_idx      on public.comments (tile_id, created_at);
create index comments_author_idx    on public.comments (author_id);

-- -------------------------------------------------------------- triggers

-- Every new auth user gets a profile. A taken username gets a short suffix
-- so a sign-up never fails because of a race on the name.
create function private.create_profile_for_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  base text := left(regexp_replace(lower(coalesce(new.raw_user_meta_data ->> 'username', '')), '[^a-z0-9_]', '', 'g'), 24);
  candidate text;
begin
  if char_length(base) < 3 then
    base := 'user' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  candidate := base;
  while exists (select 1 from public.profiles p where p.username = candidate) loop
    candidate := left(base, 18) || '_' || substr(md5(random()::text), 1, 5);
  end loop;
  insert into public.profiles (id, username, display_name)
  values (
    new.id, candidate,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), candidate), 50)
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.create_profile_for_user();

create function private.set_tile_search() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.search :=
    setweight(to_tsvector('pg_catalog.english', new.title), 'A') ||
    setweight(to_tsvector('pg_catalog.english', array_to_string(new.tags, ' ')), 'B') ||
    setweight(to_tsvector('pg_catalog.english', new.description), 'C');
  return new;
end $$;

create trigger tiles_set_search before insert or update of title, description, tags on public.tiles
  for each row execute function private.set_tile_search();

create function private.refresh_tile_counts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid := case when tg_op = 'DELETE' then old.tile_id else new.tile_id end;
begin
  if tg_table_name = 'board_tiles' then
    update public.tiles set save_count = (select count(distinct saved_by) from public.board_tiles where tile_id = target) where id = target;
  elsif tg_table_name = 'likes' then
    update public.tiles set like_count = (select count(*) from public.likes where tile_id = target) where id = target;
  else
    update public.tiles set comment_count = (select count(*) from public.comments where tile_id = target) where id = target;
  end if;
  return null;
end $$;

create trigger board_tiles_count after insert or delete on public.board_tiles for each row execute function private.refresh_tile_counts();
create trigger likes_count       after insert or delete on public.likes       for each row execute function private.refresh_tile_counts();
create trigger comments_count    after insert or delete on public.comments    for each row execute function private.refresh_tile_counts();

revoke all on all functions in schema private from public, anon, authenticated;

-- ---------------------------------------------------- views and functions
-- security_invoker keeps row level security of the person asking in force.

create view public.board_cards with (security_invoker = true) as
select b.*,
  (select count(*) from public.board_tiles bt where bt.board_id = b.id)::int as tile_count,
  array(select t.preview_path from public.board_tiles bt join public.tiles t on t.id = bt.tile_id
        where bt.board_id = b.id order by bt.created_at desc limit 4) as covers
from public.boards b;

create view public.profile_cards with (security_invoker = true) as
select p.*,
  (select count(*) from public.follows f where f.followee_id = p.id)::int as follower_count,
  (select count(*) from public.follows f where f.follower_id = p.id)::int as following_count
from public.profiles p;

create function public.following_tiles() returns setof public.tiles
language sql stable security invoker set search_path = '' as $$
  select t.* from public.tiles t
  join public.follows f on f.followee_id = t.creator_id
  where f.follower_id = (select auth.uid())
$$;

create function public.related_tiles(p_tile uuid) returns setof public.tiles
language sql stable security invoker set search_path = '' as $$
  select t.* from public.tiles t
  join public.tiles s on s.id = p_tile
  where t.id <> s.id
    and (t.tags && s.tags or t.color_family = s.color_family or t.creator_id = s.creator_id)
  order by
    (select count(*) from unnest(t.tags) tag where tag = any (s.tags)) desc,
    (t.color_family = s.color_family) desc,
    t.created_at desc
  limit 30
$$;

-- ---------------------------------------------------- row level security

alter table public.profiles    enable row level security;
alter table public.tiles       enable row level security;
alter table public.boards      enable row level security;
alter table public.board_tiles enable row level security;
alter table public.likes       enable row level security;
alter table public.follows     enable row level security;
alter table public.comments    enable row level security;

create policy "profiles are public"      on public.profiles for select using (true);
create policy "edit own profile"         on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "tiles are public"         on public.tiles for select using (true);
create policy "add own tiles"            on public.tiles for insert to authenticated with check (creator_id = (select auth.uid()));
create policy "edit own tiles"           on public.tiles for update to authenticated using (creator_id = (select auth.uid())) with check (creator_id = (select auth.uid()));
create policy "delete own tiles"         on public.tiles for delete to authenticated using (creator_id = (select auth.uid()));

create policy "public or own boards"     on public.boards for select using (not is_private or owner_id = (select auth.uid()));
create policy "add own boards"           on public.boards for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "edit own boards"          on public.boards for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own boards"        on public.boards for delete to authenticated using (owner_id = (select auth.uid()));

-- the subquery is itself filtered by the boards policy, so private boards stay private
create policy "saves on visible boards"  on public.board_tiles for select using (exists (select 1 from public.boards b where b.id = board_id));
create policy "save to own boards"       on public.board_tiles for insert to authenticated with check (
  saved_by = (select auth.uid()) and exists (select 1 from public.boards b where b.id = board_id and b.owner_id = (select auth.uid())));
create policy "remove from own boards"   on public.board_tiles for delete to authenticated using (saved_by = (select auth.uid()));

create policy "see own likes"            on public.likes for select to authenticated using (user_id = (select auth.uid()));
create policy "add own likes"            on public.likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "remove own likes"         on public.likes for delete to authenticated using (user_id = (select auth.uid()));

create policy "follows are public"       on public.follows for select using (true);
create policy "follow as yourself"       on public.follows for insert to authenticated with check (follower_id = (select auth.uid()));
create policy "unfollow as yourself"     on public.follows for delete to authenticated using (follower_id = (select auth.uid()));

create policy "comments are public"      on public.comments for select using (true);
create policy "comment as yourself"      on public.comments for insert to authenticated with check (author_id = (select auth.uid()));
create policy "author or tile owner deletes comments" on public.comments for delete to authenticated using (
  author_id = (select auth.uid()) or exists (select 1 from public.tiles t where t.id = tile_id and t.creator_id = (select auth.uid())));

-- ----------------------------------------------------------------- grants
-- Column-level grants keep ids, owners and counters out of clients' reach.

revoke all on all tables in schema public from anon, authenticated;
revoke all on function public.following_tiles(), public.related_tiles(uuid) from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.tiles, public.boards, public.board_tiles, public.follows, public.comments,
                public.board_cards, public.profile_cards to anon, authenticated;
grant select on public.likes to authenticated;

grant update (username, display_name, bio, website, avatar_path) on public.profiles to authenticated;
grant insert (title, description, link_url, tags, media_kind, media_path, preview_path, width, height, color_hex, color_family) on public.tiles to authenticated;
grant update (title, description, link_url, tags) on public.tiles to authenticated;
grant insert (title, description, is_private), update (title, description, is_private) on public.boards to authenticated;
grant insert (board_id, tile_id) on public.board_tiles to authenticated;
grant insert (tile_id) on public.likes to authenticated;
grant insert (followee_id) on public.follows to authenticated;
grant insert (tile_id, body) on public.comments to authenticated;
grant delete on public.tiles, public.boards, public.board_tiles, public.likes, public.follows, public.comments to authenticated;

grant execute on function public.related_tiles(uuid) to anon, authenticated;
grant execute on function public.following_tiles() to authenticated;
