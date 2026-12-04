-- Sixth form photo wall: tables, security rules and storage.
-- Run once in the Supabase SQL editor (safe to re-run).
--
-- How it works
--   Anyone with the link can view approved photos.
--   Visitors get an anonymous login the first time they like or submit.
--   Submitted photos start as 'pending' and stay private until an admin approves.
--   Only users listed in public.admins can approve, hide or delete.

-- ---------- admins ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- photos ----------
create table if not exists public.photos (
  id           uuid primary key default gen_random_uuid(),
  -- '<uploader id>/<item id>'; files live at <path>/thumb.jpg plus <path>/full.jpg (photo) or <path>/video.mp4 (video)
  path         text not null unique
               check (path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  width        int  not null check (width  between 1 and 10000),
  height       int  not null check (height between 1 and 10000),
  kind         text not null default 'photo' check (kind in ('photo', 'video')),
  duration     real check (duration is null or duration between 0 and 3600),
  status       text not null default 'pending' check (status in ('pending', 'approved')),
  like_count   int  not null default 0,
  submitted_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  approved_at  timestamptz
);
create index if not exists photos_live_new   on public.photos (status, created_at desc);
create index if not exists photos_live_liked on public.photos (status, like_count desc);
create index if not exists photos_submitter  on public.photos (submitted_by, created_at);
alter table public.photos enable row level security;

-- Column-level grants: visitors can only ever set the path, size, kind and duration.
-- status, like_count and submitted_by always come from defaults/triggers.
revoke all on public.photos from anon, authenticated;
grant select (id, path, width, height, kind, duration, status, like_count, created_at, approved_at)
  on public.photos to anon, authenticated;
grant insert (path, width, height, kind, duration) on public.photos to authenticated;
grant update (status) on public.photos to authenticated;  -- admins only, via policy
grant delete on public.photos to authenticated;                            -- admins only, via policy

create or replace function public.my_recent_submissions()
returns int
language sql stable security definer
set search_path = ''
as $$
  select count(*)::int from public.photos
  where submitted_by = auth.uid() and created_at > now() - interval '24 hours';
$$;

drop policy if exists "read approved, admins read all" on public.photos;
create policy "read approved, admins read all" on public.photos
  for select to anon, authenticated
  using (status = 'approved' or (select public.is_admin()));

drop policy if exists "visitors submit to own folder" on public.photos;
create policy "visitors submit to own folder" on public.photos
  for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and split_part(path, '/', 1) = (select auth.uid())::text
    and public.my_recent_submissions() < 30
  );

drop policy if exists "admins update" on public.photos;
create policy "admins update" on public.photos
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "admins delete" on public.photos;
create policy "admins delete" on public.photos
  for delete to authenticated
  using ((select public.is_admin()));

-- approved_at = when it went live
create or replace function public.stamp_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    new.approved_at := now();
  elsif new.status <> 'approved' then
    new.approved_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists photos_stamp_approval on public.photos;
create trigger photos_stamp_approval
  before update of status on public.photos
  for each row execute function public.stamp_approval();

-- ---------- likes ----------
create table if not exists public.likes (
  photo_id   uuid not null references public.photos (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, user_id)
);
alter table public.likes enable row level security;
revoke all on public.likes from anon, authenticated;
grant select (photo_id, user_id) on public.likes to authenticated;
grant insert (photo_id) on public.likes to authenticated;
grant delete on public.likes to authenticated;

drop policy if exists "see own likes" on public.likes;
create policy "see own likes" on public.likes
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "like approved photos" on public.likes;
create policy "like approved photos" on public.likes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.photos p where p.id = photo_id and p.status = 'approved')
  );

drop policy if exists "remove own likes" on public.likes;
create policy "remove own likes" on public.likes
  for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.sync_like_count()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.photos set like_count = like_count + 1 where id = new.photo_id;
  else
    update public.photos set like_count = greatest(like_count - 1, 0) where id = old.photo_id;
  end if;
  return null;
end;
$$;
drop trigger if exists likes_sync_count on public.likes;
create trigger likes_sync_count
  after insert or delete on public.likes
  for each row execute function public.sync_like_count();

revoke execute on function public.sync_like_count() from public, anon, authenticated;
revoke execute on function public.stamp_approval() from public, anon, authenticated;
revoke execute on function public.my_recent_submissions() from public, anon;
grant execute on function public.my_recent_submissions() to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- storage ----------
-- Private bucket: files are only reachable through short-lived signed links,
-- which the rules below only allow for approved items (or for admins).
-- 50 MB is the most the Free plan allows per file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 52428800, array['image/jpeg', 'video/mp4'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "photos: visitors upload to own folder" on storage.objects;
create policy "photos: visitors upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) = 2
    and storage.filename(name) in ('full.jpg', 'thumb.jpg', 'video.mp4')
  );

drop policy if exists "photos: read approved, admins read all" on storage.objects;
create policy "photos: read approved, admins read all" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'photos'
    and (
      (select public.is_admin())
      or exists (
        select 1 from public.photos p
        where p.status = 'approved'
          and p.path = (storage.foldername(name))[1] || '/' || (storage.foldername(name))[2]
      )
    )
  );

drop policy if exists "photos: admins delete" on storage.objects;
create policy "photos: admins delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (select public.is_admin()));

-- ---------- reports ----------
-- Anyone can flag a live item once. Three reports hide it again until an admin looks.
alter table public.photos add column if not exists report_count int not null default 0;
grant select (report_count) on public.photos to authenticated;

create table if not exists public.reports (
  photo_id   uuid not null references public.photos (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, user_id)
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant insert (photo_id) on public.reports to authenticated;

drop policy if exists "report live items" on public.reports;
create policy "report live items" on public.reports
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.photos p where p.id = photo_id and p.status = 'approved')
  );

create or replace function public.count_report()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.photos
     set report_count = report_count + 1,
         status = case when report_count + 1 >= 3 then 'pending' else status end
   where id = new.photo_id;
  return null;
end;
$$;
drop trigger if exists reports_count on public.reports;
create trigger reports_count
  after insert on public.reports
  for each row execute function public.count_report();

-- Approving (or an admin pressing Keep) clears an item's reports.
create or replace function public.clear_reports(target uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  delete from public.reports where photo_id = target;
  update public.photos set report_count = 0 where id = target;
end;
$$;

create or replace function public.clear_reports_on_approve()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' and new.report_count > 0 then
    delete from public.reports where photo_id = new.id;
    update public.photos set report_count = 0 where id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists photos_clear_reports on public.photos;
create trigger photos_clear_reports
  after update of status on public.photos
  for each row execute function public.clear_reports_on_approve();

revoke execute on function public.count_report() from public, anon, authenticated;
revoke execute on function public.clear_reports_on_approve() from public, anon, authenticated;
revoke execute on function public.clear_reports(uuid) from public, anon;
grant execute on function public.clear_reports(uuid) to authenticated;
