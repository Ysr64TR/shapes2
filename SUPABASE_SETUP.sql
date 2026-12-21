-- ŞEKİL-ÇİZ / Supabase kurulumu
-- SQL Editor'de bu dosyanın tamamını tek seferde çalıştırın.
-- İstenen yapı gereği RLS kapalıdır. Publishable key kullanan herkes bu tablolara erişebilir.

create table if not exists public.shape_users (
  username text primary key,
  created_at timestamptz not null default now(),
  constraint shape_users_username_check check (username ~ '^[a-z0-9_-]{3,24}$')
);

create table if not exists public.shape_sessions (
  session_id uuid primary key,
  username text not null references public.shape_users(username),
  started_utc timestamptz not null,
  consent_version text not null default '1.1.2-demo',
  created_at timestamptz not null default now()
);

create table if not exists public.shape_games (
  game_id uuid primary key,
  session_id uuid not null references public.shape_sessions(session_id) on delete cascade,
  username text not null references public.shape_users(username),
  game_index integer not null check (game_index between 0 and 79),
  schema_version integer not null,
  radius_css double precision not null,
  center_x_css double precision not null,
  center_y_css double precision not null,
  duration_ms double precision not null,
  status text not null check (status = 'completed'),
  end_reason text not null,
  meta jsonb not null,
  quality jsonb not null,
  final_state jsonb not null,
  created_at timestamptz not null default now(),
  unique (session_id, game_index)
);

-- Her fare/işaretçi olayı ayrı satırdır; tüm özgün alanlar JSONB içinde korunur.
create table if not exists public.shape_events (
  game_id uuid not null references public.shape_games(game_id) on delete cascade,
  seq bigint not null,
  event_data jsonb not null,
  primary key (game_id, seq)
);

-- 20 Hz durum örnekleri ayrı satırlardır.
create table if not exists public.shape_samples (
  game_id uuid not null references public.shape_games(game_id) on delete cascade,
  seq bigint not null,
  sample_index bigint not null,
  sample_data jsonb not null,
  primary key (game_id, seq),
  unique (game_id, sample_index)
);

create index if not exists shape_sessions_username_idx on public.shape_sessions(username);
create index if not exists shape_games_username_idx on public.shape_games(username);
create index if not exists shape_games_session_idx on public.shape_games(session_id, game_index);
create index if not exists shape_events_game_idx on public.shape_events(game_id, seq);
create index if not exists shape_samples_game_idx on public.shape_samples(game_id, sample_index);

-- RLS bilinçli olarak kapalı.
alter table public.shape_users disable row level security;
alter table public.shape_sessions disable row level security;
alter table public.shape_games disable row level security;
alter table public.shape_events disable row level security;
alter table public.shape_samples disable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.shape_users, public.shape_sessions,
  public.shape_games, public.shape_events, public.shape_samples to anon, authenticated;

-- Tek RPC çağrısı içinde tüm kayıtları transaction olarak yazar.
-- Aynı game_id tekrar gönderilirse mevcut oyun/olay/örnek kayıtları çoğaltılmaz.
create or replace function public.save_shape_games(
  p_username text,
  p_session_id uuid,
  p_started_utc timestamptz,
  p_games jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  g jsonb;
  e jsonb;
  s jsonb;
  v_username text;
  v_added integer := 0;
  v_expected integer;
  v_count integer;
begin
  v_username := lower(btrim(p_username));
  if v_username !~ '^[a-z0-9_-]{3,24}$' then
    raise exception 'Kullanıcı adı 3-24 karakter olmalı; yalnız harf, rakam, _ ve - kullanılabilir.';
  end if;
  if jsonb_typeof(p_games) <> 'array' or jsonb_array_length(p_games) < 1 or jsonb_array_length(p_games) > 80 then
    raise exception 'Oyun listesi geçersiz.';
  end if;

  insert into shape_users(username) values (v_username) on conflict (username) do nothing;
  insert into shape_sessions(session_id, username, started_utc)
    values (p_session_id, v_username, p_started_utc)
    on conflict (session_id) do nothing;
  if not exists (select 1 from shape_sessions where session_id = p_session_id and username = v_username) then
    raise exception 'Oturum kimliği başka bir kullanıcıya ait.';
  end if;

  select coalesce(max(game_index), -1) + 1 into v_expected
    from shape_games where session_id = p_session_id;
  v_count := jsonb_array_length(p_games);
  if v_expected = 0 and (v_count < 10 or (p_games->0->>'game_index')::integer <> 0) then
    raise exception 'İlk kayıt için 0-9 arasındaki ilk 10 tamamlanmış tur birlikte gönderilmelidir.';
  end if;

  for g in select value from jsonb_array_elements(p_games) loop
    if g->>'status' <> 'completed' then raise exception 'Yalnız tamamlanmış turlar kaydedilir.'; end if;
    if (g->>'game_index')::integer < 0 or (g->>'game_index')::integer > 79 then raise exception '80 tur sınırı aşılamaz.'; end if;
    if (g->>'game_index')::integer < v_expected then
      -- Aynı isteğin ağ hatasından sonra tekrar edilmesi güvenlidir.
      if exists (select 1 from shape_games where game_id = (g->>'game_id')::uuid and session_id = p_session_id) then
        continue;
      else
        raise exception 'Oyun sırası uyuşmuyor.';
      end if;
    end if;
    if (g->>'game_index')::integer <> v_expected then raise exception 'Oyun sırası uyuşmuyor.'; end if;

    insert into shape_games(game_id, session_id, username, game_index, schema_version,
      radius_css, center_x_css, center_y_css, duration_ms, status, end_reason, meta, quality, final_state)
    values ((g->>'game_id')::uuid, p_session_id, v_username, (g->>'game_index')::integer,
      (g->>'schema_version')::integer, (g->'meta'->>'radius_css')::double precision,
      (g->'meta'->>'center_x_css')::double precision, (g->'meta'->>'center_y_css')::double precision,
      (g->>'duration_ms')::double precision, 'completed', g->>'end_reason', g->'meta', g->'quality', g->'final_state');

    for e in select value from jsonb_array_elements(g->'events') loop
      insert into shape_events(game_id, seq, event_data)
      values ((g->>'game_id')::uuid, (e->>'seq')::bigint, e);
    end loop;
    for s in select value from jsonb_array_elements(g->'samples') loop
      insert into shape_samples(game_id, seq, sample_index, sample_data)
      values ((g->>'game_id')::uuid, (s->>'seq')::bigint, (s->>'sample_index')::bigint, s);
    end loop;
    v_expected := v_expected + 1;
    v_added := v_added + 1;
  end loop;
  return jsonb_build_object('saved', true, 'username', v_username, 'added_games', v_added, 'saved_games', v_expected);
end;
$$;

revoke all on function public.save_shape_games(text, uuid, timestamptz, jsonb) from public;
grant execute on function public.save_shape_games(text, uuid, timestamptz, jsonb) to anon, authenticated;
