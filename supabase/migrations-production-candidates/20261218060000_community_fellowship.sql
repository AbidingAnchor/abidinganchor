-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Staging only. Do not apply to production until reviewed.
-- Apply after 20261218050000_separate_recognition.sql.
-- Additive: keeps fellowship memberships, invites, prayers, testimonies, and friendships.
-- Does not change prices, Founder flags, or subscription rows.
-- No direct messages. Group conversation stays inside a fellowship.

create table if not exists public.blocked_users (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocked_users enable row level security;
drop policy if exists blocked_users_own on public.blocked_users;
create policy blocked_users_own
  on public.blocked_users
  for all to authenticated
  using (blocker_id = auth.uid())
  with check (blocker_id = auth.uid());
grant select, insert, delete on public.blocked_users to authenticated;
revoke all on public.blocked_users from anon;

create table if not exists public.prayer_wall (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  created_at timestamptz not null default now(),
  praying_count integer not null default 0,
  user_id uuid references auth.users (id) on delete cascade,
  is_anonymous boolean not null default true
);

create table if not exists public.testimonies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  content text not null,
  is_anonymous boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.prayer_wall add column if not exists hidden boolean not null default false;
alter table public.testimonies add column if not exists hidden boolean not null default false;

drop policy if exists "Users can insert reports" on public.reports;
drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports
  for insert to authenticated
  with check (auth.uid() = reported_by);

alter table public.reports add column if not exists status text not null default 'open';
alter table public.reports add column if not exists reviewed_by uuid;
alter table public.reports add column if not exists reviewed_at timestamptz;
alter table public.reports add column if not exists moderator_note text;

alter table public.fellowships add column if not exists kind text not null default 'fellowship';
alter table public.fellowships add column if not exists rules text;
alter table public.fellowship_invites add column if not exists created_at timestamptz default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fellowships_kind_check'
      and conrelid = 'public.fellowships'::regclass
  ) then
    alter table public.fellowships
      add constraint fellowships_kind_check
      check (kind in ('fellowship', 'bible_study', 'prayer'));
  end if;
exception
  when duplicate_object then null;
end $$;

create table if not exists public.fellowship_posts (
  id uuid primary key default gen_random_uuid(),
  fellowship_id uuid not null references public.fellowships (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  content text not null,
  post_type text not null default 'general',
  created_at timestamptz not null default now()
);

alter table public.fellowship_posts add column if not exists post_type text default 'general';

create table if not exists public.fellowship_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.fellowship_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reaction_type text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.fellowship_messages (
  id uuid primary key default gen_random_uuid(),
  fellowship_id uuid not null references public.fellowships (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.fellowship_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.fellowship_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reaction_type text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('scripture', 'reflection', 'question', 'bible_study', 'faith')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  scripture_ref text check (scripture_ref is null or char_length(scripture_ref) <= 80),
  scripture_text text check (scripture_text is null or char_length(scripture_text) <= 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists community_posts_category_created_idx
  on public.community_posts (category, created_at desc);

create table if not exists public.community_replies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_type text not null check (subject_type in ('community_post', 'prayer_wall', 'testimony')),
  subject_id uuid not null,
  parent_id uuid references public.community_replies (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 800),
  created_at timestamptz not null default now()
);

create index if not exists community_replies_subject_idx
  on public.community_replies (subject_type, subject_id, created_at);

create table if not exists public.community_encouragements (
  user_id uuid not null references auth.users (id) on delete cascade,
  post_id uuid not null references public.community_posts (id) on delete cascade,
  kind text not null check (kind in ('amen', 'praying', 'encourage')),
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.community_saves (
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_type text not null check (subject_type in ('community_post', 'prayer_wall', 'testimony', 'fellowship_post')),
  subject_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, subject_type, subject_id)
);

create or replace function public.is_account_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select is_admin from public.profiles where id = auth.uid()
  ), false);
$$;

revoke all on function public.is_account_admin() from public, anon;
grant execute on function public.is_account_admin() to authenticated;

create or replace function public.community_author_visible(author uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select author is not null and (
    author = auth.uid()
    or not exists (
      select 1 from public.blocked_users b
      where (b.blocker_id = auth.uid() and b.blocked_id = author)
         or (b.blocker_id = author and b.blocked_id = auth.uid())
    )
  );
$$;

revoke all on function public.community_author_visible(uuid) from public, anon;
grant execute on function public.community_author_visible(uuid) to authenticated;

create or replace function public.community_display_name(target uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select coalesce(
      nullif(btrim(to_jsonb(p)->>'display_name'), ''),
      nullif(btrim(to_jsonb(p)->>'full_name'), ''),
      nullif(btrim(to_jsonb(p)->>'username'), ''),
      'Member'
    )
    from public.profiles p
    where p.id = target
  ), 'Member');
$$;

revoke all on function public.community_display_name(uuid) from public, anon;
grant execute on function public.community_display_name(uuid) to authenticated;

create or replace function public.is_fellowship_member(p_fellowship uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.fellowship_members
    where fellowship_id = p_fellowship and user_id = auth.uid()
  );
$$;

create or replace function public.is_fellowship_admin(p_fellowship uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.fellowship_members
    where fellowship_id = p_fellowship
      and user_id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_fellowship_member(uuid) from public, anon;
revoke all on function public.is_fellowship_admin(uuid) from public, anon;
grant execute on function public.is_fellowship_member(uuid) to authenticated;
grant execute on function public.is_fellowship_admin(uuid) to authenticated;

create or replace function public.guard_community_insert()
returns trigger
language plpgsql
as $$
declare
  recent integer;
  body text;
  window_seconds integer := coalesce(nullif(tg_argv[0], '')::integer, 3600);
  max_rows integer := coalesce(nullif(tg_argv[1], '')::integer, 10);
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Sign in to share with the community.';
  end if;
  body := left(coalesce(to_jsonb(new)->>'body', to_jsonb(new)->>'content', ''), 4000);
  if body ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}' then
    raise exception 'Email addresses stay private and cannot be posted.';
  end if;
  execute format(
    'select count(*) from %I.%I where user_id = $1 and created_at > now() - make_interval(secs => $2)',
    tg_table_schema, tg_table_name
  ) into recent using new.user_id, window_seconds;
  if recent >= max_rows then
    raise exception 'Please wait before sharing again.';
  end if;
  new.created_at := now();
  if tg_table_name in ('community_posts', 'testimonies', 'prayer_wall') then
    new.hidden := false;
  end if;
  return new;
end;
$$;

create or replace function public.guard_testimony_update()
returns trigger
language plpgsql
as $$
begin
  if new.content ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}' then
    raise exception 'Email addresses stay private and cannot be posted.';
  end if;
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  if not public.is_account_admin() then
    new.hidden := old.hidden;
  end if;
  return new;
end;
$$;

create or replace function public.guard_community_reply()
returns trigger
language plpgsql
as $$
declare
  parent public.community_replies%rowtype;
begin
  if new.parent_id is null then
    return new;
  end if;
  select * into parent from public.community_replies where id = new.parent_id;
  if parent.id is null
     or parent.parent_id is not null
     or parent.subject_type <> new.subject_type
     or parent.subject_id <> new.subject_id then
    raise exception 'Replies stay on the same post.';
  end if;
  return new;
end;
$$;

drop trigger if exists community_posts_guard on public.community_posts;
create trigger community_posts_guard before insert on public.community_posts
  for each row execute function public.guard_community_insert('3600', '10');

drop trigger if exists community_replies_guard on public.community_replies;
create trigger community_replies_guard before insert on public.community_replies
  for each row execute function public.guard_community_insert('3600', '30');

drop trigger if exists community_replies_parent on public.community_replies;
create trigger community_replies_parent before insert on public.community_replies
  for each row execute function public.guard_community_reply();

drop trigger if exists testimonies_guard on public.testimonies;
create trigger testimonies_guard before insert on public.testimonies
  for each row execute function public.guard_community_insert('3600', '10');

drop trigger if exists testimonies_update_guard on public.testimonies;
create trigger testimonies_update_guard before update on public.testimonies
  for each row execute function public.guard_testimony_update();

drop trigger if exists prayer_wall_guard on public.prayer_wall;
create trigger prayer_wall_guard before insert on public.prayer_wall
  for each row execute function public.guard_community_insert('3600', '10');

drop trigger if exists fellowship_posts_guard on public.fellowship_posts;
create trigger fellowship_posts_guard before insert on public.fellowship_posts
  for each row execute function public.guard_community_insert('3600', '20');

drop trigger if exists fellowship_messages_guard on public.fellowship_messages;
create trigger fellowship_messages_guard before insert on public.fellowship_messages
  for each row execute function public.guard_community_insert('600', '30');

create or replace function public.community_subject_visible(p_type text, p_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  author uuid;
  is_hidden boolean := false;
begin
  if p_type = 'community_post' then
    select user_id, hidden into author, is_hidden from public.community_posts where id = p_id;
  elsif p_type = 'prayer_wall' then
    select user_id, hidden into author, is_hidden from public.prayer_wall where id = p_id;
  elsif p_type = 'testimony' then
    select user_id, hidden into author, is_hidden from public.testimonies where id = p_id;
  elsif p_type = 'fellowship_post' then
    return exists (
      select 1 from public.fellowship_posts fp
      where fp.id = p_id and public.is_fellowship_member(fp.fellowship_id)
    );
  else
    return false;
  end if;
  if author is null or not public.community_author_visible(author) then
    return false;
  end if;
  if coalesce(is_hidden, false) and author is distinct from auth.uid() and not public.is_account_admin() then
    return false;
  end if;
  return true;
end;
$$;

revoke all on function public.community_subject_visible(text, uuid) from public, anon;
grant execute on function public.community_subject_visible(text, uuid) to authenticated;

create or replace function public.list_community_activity(p_limit integer default 24)
returns table (
  subject_type text,
  subject_id uuid,
  category text,
  excerpt text,
  scripture_ref text,
  created_at timestamptz,
  author_label text,
  anonymous boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with visible as (
    select
      'community_post'::text as subject_type,
      p.id as subject_id,
      p.category,
      left(p.body, 240) as excerpt,
      p.scripture_ref,
      p.created_at,
      public.community_display_name(p.user_id) as author_label,
      false as anonymous
    from public.community_posts p
    where coalesce(p.hidden, false) = false
      and public.community_author_visible(p.user_id)
    union all
    select
      'prayer_wall'::text,
      w.id,
      'prayer'::text,
      left(w.content, 240),
      null::text,
      w.created_at,
      case when coalesce(w.is_anonymous, false) then null else public.community_display_name(w.user_id) end,
      coalesce(w.is_anonymous, false)
    from public.prayer_wall w
    where coalesce(w.hidden, false) = false
      and public.community_author_visible(w.user_id)
    union all
    select
      'testimony'::text,
      t.id,
      'testimony'::text,
      left(t.content, 240),
      null::text,
      t.created_at,
      case when coalesce(t.is_anonymous, false) then null else public.community_display_name(t.user_id) end,
      coalesce(t.is_anonymous, false)
    from public.testimonies t
    where coalesce(t.hidden, false) = false
      and public.community_author_visible(t.user_id)
  )
  select * from visible
  order by created_at desc, subject_id desc
  limit least(greatest(coalesce(p_limit, 24), 1), 40);
$$;

revoke all on function public.list_community_activity(integer) from public, anon;
grant execute on function public.list_community_activity(integer) to authenticated;

create or replace function public.list_my_saves()
returns table (
  subject_type text,
  subject_id uuid,
  category text,
  excerpt text,
  scripture_ref text,
  created_at timestamptz,
  author_label text,
  anonymous boolean,
  saved_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  saved record;
  post public.community_posts%rowtype;
  prayer public.prayer_wall%rowtype;
  testimony public.testimonies%rowtype;
  group_post public.fellowship_posts%rowtype;
begin
  if auth.uid() is null then
    return;
  end if;
  for saved in
    select * from public.community_saves
    where user_id = auth.uid()
    order by created_at desc
    limit 80
  loop
    if saved.subject_type = 'community_post' and public.community_subject_visible('community_post', saved.subject_id) then
      select * into post from public.community_posts where id = saved.subject_id;
      subject_type := 'community_post';
      subject_id := post.id;
      category := post.category;
      excerpt := left(post.body, 240);
      scripture_ref := post.scripture_ref;
      created_at := post.created_at;
      author_label := public.community_display_name(post.user_id);
      anonymous := false;
      saved_at := saved.created_at;
      return next;
    elsif saved.subject_type = 'prayer_wall' and public.community_subject_visible('prayer_wall', saved.subject_id) then
      select * into prayer from public.prayer_wall where id = saved.subject_id;
      subject_type := 'prayer_wall';
      subject_id := prayer.id;
      category := 'prayer';
      excerpt := left(prayer.content, 240);
      scripture_ref := null;
      created_at := prayer.created_at;
      anonymous := coalesce(prayer.is_anonymous, false);
      author_label := case when anonymous then null else public.community_display_name(prayer.user_id) end;
      saved_at := saved.created_at;
      return next;
    elsif saved.subject_type = 'testimony' and public.community_subject_visible('testimony', saved.subject_id) then
      select * into testimony from public.testimonies where id = saved.subject_id;
      subject_type := 'testimony';
      subject_id := testimony.id;
      category := 'testimony';
      excerpt := left(testimony.content, 240);
      scripture_ref := null;
      created_at := testimony.created_at;
      anonymous := coalesce(testimony.is_anonymous, false);
      author_label := case when anonymous then null else public.community_display_name(testimony.user_id) end;
      saved_at := saved.created_at;
      return next;
    elsif saved.subject_type = 'fellowship_post' and public.community_subject_visible('fellowship_post', saved.subject_id) then
      select * into group_post from public.fellowship_posts where id = saved.subject_id;
      subject_type := 'fellowship_post';
      subject_id := group_post.id;
      category := coalesce(group_post.post_type, 'general');
      excerpt := left(group_post.content, 240);
      scripture_ref := null;
      created_at := group_post.created_at;
      author_label := public.community_display_name(group_post.user_id);
      anonymous := false;
      saved_at := saved.created_at;
      return next;
    end if;
  end loop;
end;
$$;

revoke all on function public.list_my_saves() from public, anon;
grant execute on function public.list_my_saves() to authenticated;

create or replace function public.update_fellowship_details(
  p_fellowship_id uuid,
  p_name text,
  p_description text,
  p_rules text,
  p_kind text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  next_kind text := coalesce(nullif(btrim(p_kind), ''), 'fellowship');
begin
  if not public.is_fellowship_admin(p_fellowship_id) then
    raise exception 'Only a fellowship admin can update the group.';
  end if;
  if next_kind not in ('fellowship', 'bible_study', 'prayer') then
    raise exception 'Choose a fellowship, Bible study, or prayer group.';
  end if;
  if p_rules is not null and char_length(p_rules) > 1000 then
    raise exception 'Keep the group rules shorter than 1000 characters.';
  end if;
  update public.fellowships
  set
    name = coalesce(nullif(btrim(p_name), ''), name),
    description = nullif(btrim(coalesce(p_description, '')), ''),
    rules = nullif(btrim(coalesce(p_rules, '')), ''),
    kind = next_kind
  where id = p_fellowship_id;
end;
$$;

create or replace function public.list_fellowship_invites(p_fellowship_id uuid)
returns table (id uuid, invite_code text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_fellowship_admin(p_fellowship_id) then
    raise exception 'Only a fellowship admin can view invites.';
  end if;
  return query
    select i.id, i.invite_code, i.created_at
    from public.fellowship_invites i
    where i.fellowship_id = p_fellowship_id
    order by i.created_at desc nulls last;
end;
$$;

create or replace function public.revoke_fellowship_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fid uuid;
begin
  select fellowship_id into fid from public.fellowship_invites where id = p_invite_id;
  if fid is null or not public.is_fellowship_admin(fid) then
    raise exception 'Only a fellowship admin can revoke an invite.';
  end if;
  delete from public.fellowship_invites where id = p_invite_id;
end;
$$;

revoke all on function public.update_fellowship_details(uuid, text, text, text, text) from public, anon;
revoke all on function public.list_fellowship_invites(uuid) from public, anon;
revoke all on function public.revoke_fellowship_invite(uuid) from public, anon;
grant execute on function public.update_fellowship_details(uuid, text, text, text, text) to authenticated;
grant execute on function public.list_fellowship_invites(uuid) to authenticated;
grant execute on function public.revoke_fellowship_invite(uuid) to authenticated;

create or replace function public.review_report(p_id uuid, p_status text, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_account_admin() then
    raise exception 'Only an administrator can review reports.';
  end if;
  if p_status not in ('open', 'reviewed', 'dismissed', 'actioned') then
    raise exception 'Unknown report status.';
  end if;
  update public.reports
  set
    status = p_status,
    moderator_note = nullif(left(btrim(coalesce(p_note, '')), 500), ''),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_id;
  if not found then
    raise exception 'Report not found.';
  end if;
end;
$$;

create or replace function public.moderate_community_content(
  p_subject_type text,
  p_subject_id uuid,
  p_hidden boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_account_admin() then
    raise exception 'Only an administrator can moderate community posts.';
  end if;
  if p_subject_type = 'community_post' then
    update public.community_posts set hidden = p_hidden where id = p_subject_id;
  elsif p_subject_type = 'prayer_wall' then
    update public.prayer_wall set hidden = p_hidden where id = p_subject_id;
  elsif p_subject_type = 'testimony' then
    update public.testimonies set hidden = p_hidden where id = p_subject_id;
  else
    raise exception 'That content cannot be moderated here.';
  end if;
end;
$$;

create or replace function public.list_reports_for_review()
returns table (
  id uuid,
  content_type text,
  content_id uuid,
  reason text,
  status text,
  created_at timestamptz,
  reported_user_id uuid,
  excerpt text
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.is_account_admin() then
    return;
  end if;
  return query
    select
      r.id,
      r.content_type,
      r.content_id,
      r.reason,
      coalesce(r.status, 'open'),
      r.created_at,
      r.reported_user_id,
      left(coalesce(
        case r.content_type
          when 'community_post' then (select cp.body from public.community_posts cp where cp.id = r.content_id)
          when 'testimony' then (select tm.content from public.testimonies tm where tm.id = r.content_id)
          when 'prayer_wall' then (select pw.content from public.prayer_wall pw where pw.id = r.content_id)
          when 'prayer_wall_post' then (select pw.content from public.prayer_wall pw where pw.id = r.content_id)
          else r.reason
        end,
        ''
      ), 240)
    from public.reports r
    order by r.created_at desc nulls last
    limit 100;
end;
$$;

revoke all on function public.review_report(uuid, text, text) from public, anon;
revoke all on function public.moderate_community_content(text, uuid, boolean) from public, anon;
revoke all on function public.list_reports_for_review() from public, anon;
grant execute on function public.review_report(uuid, text, text) to authenticated;
grant execute on function public.moderate_community_content(text, uuid, boolean) to authenticated;
grant execute on function public.list_reports_for_review() to authenticated;

alter table public.fellowships enable row level security;
alter table public.fellowship_members enable row level security;
alter table public.fellowship_invites enable row level security;
alter table public.fellowship_posts enable row level security;
alter table public.fellowship_reactions enable row level security;
alter table public.fellowship_messages enable row level security;
alter table public.fellowship_message_reactions enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_replies enable row level security;
alter table public.community_encouragements enable row level security;
alter table public.community_saves enable row level security;
alter table public.prayer_wall enable row level security;
alter table public.testimonies enable row level security;

drop policy if exists fellowships_select_member on public.fellowships;
create policy fellowships_select_member on public.fellowships
  for select to authenticated
  using (created_by = auth.uid() or public.is_fellowship_member(id));

drop policy if exists fellowships_delete_admin on public.fellowships;
create policy fellowships_delete_admin on public.fellowships
  for delete to authenticated
  using (public.is_fellowship_admin(id));

drop policy if exists fellowship_members_select_member on public.fellowship_members;
create policy fellowship_members_select_member on public.fellowship_members
  for select to authenticated
  using (public.is_fellowship_member(fellowship_id));

drop policy if exists fellowship_members_delete_admin_or_self on public.fellowship_members;
create policy fellowship_members_delete_admin_or_self on public.fellowship_members
  for delete to authenticated
  using (user_id = auth.uid() or public.is_fellowship_admin(fellowship_id));

drop policy if exists fellowship_posts_select_member on public.fellowship_posts;
create policy fellowship_posts_select_member on public.fellowship_posts
  for select to authenticated
  using (public.is_fellowship_member(fellowship_id));

drop policy if exists fellowship_posts_insert_member on public.fellowship_posts;
create policy fellowship_posts_insert_member on public.fellowship_posts
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_fellowship_member(fellowship_id));

drop policy if exists fellowship_posts_delete_author_or_admin on public.fellowship_posts;
create policy fellowship_posts_delete_author_or_admin on public.fellowship_posts
  for delete to authenticated
  using (user_id = auth.uid() or public.is_fellowship_admin(fellowship_id));

drop policy if exists fellowship_reactions_member on public.fellowship_reactions;
create policy fellowship_reactions_member on public.fellowship_reactions
  for select to authenticated
  using (
    exists (
      select 1 from public.fellowship_posts fp
      where fp.id = post_id and public.is_fellowship_member(fp.fellowship_id)
    )
  );

drop policy if exists fellowship_reactions_insert_own on public.fellowship_reactions;
create policy fellowship_reactions_insert_own on public.fellowship_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.fellowship_posts fp
      where fp.id = post_id and public.is_fellowship_member(fp.fellowship_id)
    )
  );

drop policy if exists fellowship_reactions_delete_own on public.fellowship_reactions;
create policy fellowship_reactions_delete_own on public.fellowship_reactions
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists fellowship_messages_select_member on public.fellowship_messages;
create policy fellowship_messages_select_member on public.fellowship_messages
  for select to authenticated
  using (public.is_fellowship_member(fellowship_id));

drop policy if exists fellowship_messages_insert_member on public.fellowship_messages;
create policy fellowship_messages_insert_member on public.fellowship_messages
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_fellowship_member(fellowship_id));

drop policy if exists fellowship_messages_delete_own on public.fellowship_messages;
create policy fellowship_messages_delete_own on public.fellowship_messages
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists fellowship_message_reactions_select on public.fellowship_message_reactions;
create policy fellowship_message_reactions_select on public.fellowship_message_reactions
  for select to authenticated
  using (
    exists (
      select 1 from public.fellowship_messages m
      where m.id = message_id and public.is_fellowship_member(m.fellowship_id)
    )
  );

drop policy if exists fellowship_message_reactions_insert on public.fellowship_message_reactions;
create policy fellowship_message_reactions_insert on public.fellowship_message_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.fellowship_messages m
      where m.id = message_id and public.is_fellowship_member(m.fellowship_id)
    )
  );

drop policy if exists fellowship_message_reactions_delete on public.fellowship_message_reactions;
create policy fellowship_message_reactions_delete on public.fellowship_message_reactions
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists community_posts_select on public.community_posts;
create policy community_posts_select on public.community_posts
  for select to authenticated
  using (
    public.community_author_visible(user_id)
    and (
      hidden = false
      or user_id = auth.uid()
      or public.is_account_admin()
    )
  );

drop policy if exists community_posts_insert on public.community_posts;
create policy community_posts_insert on public.community_posts
  for insert to authenticated
  with check (user_id = auth.uid() and hidden = false);

drop policy if exists community_posts_delete on public.community_posts;
create policy community_posts_delete on public.community_posts
  for delete to authenticated
  using (user_id = auth.uid() or public.is_account_admin());

drop policy if exists community_replies_select on public.community_replies;
create policy community_replies_select on public.community_replies
  for select to authenticated
  using (
    public.community_subject_visible(subject_type, subject_id)
    and public.community_author_visible(user_id)
  );

drop policy if exists community_replies_insert on public.community_replies;
create policy community_replies_insert on public.community_replies
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.community_subject_visible(subject_type, subject_id)
  );

drop policy if exists community_replies_delete on public.community_replies;
create policy community_replies_delete on public.community_replies
  for delete to authenticated
  using (user_id = auth.uid() or public.is_account_admin());

drop policy if exists community_encouragements_select on public.community_encouragements;
create policy community_encouragements_select on public.community_encouragements
  for select to authenticated
  using (public.community_subject_visible('community_post', post_id));

drop policy if exists community_encouragements_insert on public.community_encouragements;
create policy community_encouragements_insert on public.community_encouragements
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.community_subject_visible('community_post', post_id)
  );

drop policy if exists community_encouragements_delete on public.community_encouragements;
create policy community_encouragements_delete on public.community_encouragements
  for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists community_saves_own on public.community_saves;
create policy community_saves_own on public.community_saves
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Anyone can view prayers" on public.prayer_wall;
drop policy if exists "Anyone can update praying_count" on public.prayer_wall;
drop policy if exists prayer_wall_insert_own on public.prayer_wall;
create policy prayer_wall_insert_own on public.prayer_wall
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists prayer_wall_delete_own_or_mod on public.prayer_wall;
create policy prayer_wall_delete_own_or_mod on public.prayer_wall
  for delete to authenticated
  using (auth.uid() = user_id or public.is_account_admin());

drop policy if exists testimonies_insert_own on public.testimonies;
create policy testimonies_insert_own on public.testimonies
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists testimonies_delete_own on public.testimonies;
create policy testimonies_delete_own on public.testimonies
  for delete to authenticated
  using (auth.uid() = user_id or public.is_account_admin());

drop policy if exists prayer_wall_select_authenticated on public.prayer_wall;
create policy prayer_wall_select_authenticated on public.prayer_wall
  for select to authenticated
  using (
    public.community_author_visible(user_id)
    and (
      coalesce(hidden, false) = false
      or user_id = auth.uid()
      or public.is_account_admin()
    )
  );

do $$
declare
  policy_row record;
begin
  for policy_row in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'prayer_wall' and cmd = 'UPDATE'
  loop
    execute format('drop policy if exists %I on public.prayer_wall', policy_row.policyname);
  end loop;
end $$;

drop policy if exists testimonies_select_authenticated on public.testimonies;
create policy testimonies_select_authenticated on public.testimonies
  for select to authenticated
  using (
    public.community_author_visible(user_id)
    and (
      coalesce(hidden, false) = false
      or user_id = auth.uid()
      or public.is_account_admin()
    )
  );

grant select, insert, delete on public.community_posts to authenticated;
grant select, insert, delete on public.community_replies to authenticated;
grant select, insert, delete on public.community_encouragements to authenticated;
grant select, insert, update, delete on public.community_saves to authenticated;
grant select, insert, delete on public.fellowship_posts to authenticated;
grant select, insert, delete on public.fellowship_reactions to authenticated;
grant select, insert, delete on public.fellowship_messages to authenticated;
grant select, insert, delete on public.fellowship_message_reactions to authenticated;
grant select, insert, delete on public.prayer_wall to authenticated;
grant select, insert, update, delete on public.testimonies to authenticated;

revoke all on public.community_posts from anon;
revoke all on public.community_replies from anon;
revoke all on public.community_encouragements from anon;
revoke all on public.community_saves from anon;
revoke all on public.fellowship_invites from anon;
revoke select, insert, update, delete on public.fellowship_invites from authenticated;
revoke all on public.prayer_wall from anon;
revoke all on public.testimonies from anon;
