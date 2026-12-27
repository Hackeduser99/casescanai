-- Dedicated hearing register, separate from the historical archive.
create table if not exists public.hearings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  case_id uuid not null references public.cases(id) on delete cascade,
  hearing_date date not null,
  source_type text not null check (source_type in ('provider_case_detail','official_cause_list','email_notice','sms_notice','manual_verified','uploaded_pdf','legacy_import')),
  verification_status text not null default 'source_backed' check (verification_status in ('verified','source_backed','unverified_cache','pending_review','superseded')),
  source_url text,
  source_document_id uuid references public.cause_list_documents(id) on delete set null,
  source_page integer check (source_page is null or source_page > 0),
  source_reference text,
  source_checked_at timestamptz,
  last_successful_fetch_at timestamptz,
  is_current boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists hearings_one_current_per_case on public.hearings(case_id) where is_current;
create index if not exists hearings_user_date_idx on public.hearings(user_id, hearing_date) where is_current;
create index if not exists hearings_refresh_idx on public.hearings(user_id, source_checked_at) where is_current;
alter table public.hearings enable row level security;
grant select, insert, update, delete on public.hearings to authenticated;
drop policy if exists "Users can view own hearings" on public.hearings;
create policy "Users can view own hearings" on public.hearings for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert own hearings" on public.hearings;
create policy "Users can insert own hearings" on public.hearings for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.cases c where c.id = case_id and c.user_id = (select auth.uid())));
drop policy if exists "Users can update own hearings" on public.hearings;
create policy "Users can update own hearings" on public.hearings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and exists (select 1 from public.cases c where c.id = case_id and c.user_id = (select auth.uid())));
drop policy if exists "Users can delete own hearings" on public.hearings;
create policy "Users can delete own hearings" on public.hearings for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.hearing_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  case_id uuid not null references public.cases(id) on delete cascade,
  hearing_id uuid references public.hearings(id) on delete set null,
  event_type text not null check (event_type in ('created','date_changed','refresh_succeeded','refresh_failed','marked_unverified','notice_ingested','manually_verified','superseded')),
  previous_date date,
  new_date date,
  source_type text,
  verification_status text,
  source_reference text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists hearing_events_case_created_idx on public.hearing_events(case_id, created_at desc);
alter table public.hearing_events enable row level security;
grant select, insert on public.hearing_events to authenticated;
drop policy if exists "Users can view own hearing events" on public.hearing_events;
create policy "Users can view own hearing events" on public.hearing_events for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert own hearing events" on public.hearing_events;
create policy "Users can insert own hearing events" on public.hearing_events for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.cases c where c.id = case_id and c.user_id = (select auth.uid())));

-- Backfill existing saved next-hearing dates without inventing any new dates.
insert into public.hearings (user_id, case_id, hearing_date, source_type, verification_status, source_document_id, source_page, source_url, source_reference, source_checked_at, is_current)
select c.user_id, c.id, c.next_hearing_date,
  case when c.hearing_date_source_type = 'manual_verified' then 'manual_verified'
       when c.hearing_date_source_type = 'official_cause_list' then 'official_cause_list'
       when c.hearing_date_source_type = 'uploaded_pdf' then 'uploaded_pdf'
       else 'legacy_import' end,
  case when c.hearing_date_source_type in ('manual_verified','official_cause_list') then 'verified' else 'source_backed' end,
  c.hearing_date_source_document_id, c.hearing_date_source_page, c.hearing_date_source_url,
  c.hearing_date_source_list_type, c.hearing_date_source_checked_at, true
from public.cases c
where c.next_hearing_date is not null
  and not exists (select 1 from public.hearings h where h.case_id = c.id and h.is_current);

insert into public.hearing_events (user_id, case_id, hearing_id, event_type, new_date, source_type, verification_status, source_reference, details)
select h.user_id, h.case_id, h.id, 'created', h.hearing_date, h.source_type, h.verification_status, h.source_reference,
  jsonb_build_object('migration','initial hearing register backfill')
from public.hearings h
where not exists (select 1 from public.hearing_events e where e.hearing_id = h.id and e.event_type = 'created');
