alter table public.examination_rooms
  add column if not exists required_invigilators integer;

update public.examination_rooms
set required_invigilators = case
  when lower(name) like '%main hall%' then 4
  else 1
end
where required_invigilators is null;

alter table public.examination_rooms
  alter column required_invigilators set default 1,
  alter column required_invigilators set not null;

alter table public.examination_rooms
  drop constraint if exists examination_rooms_required_invigilators_check,
  add constraint examination_rooms_required_invigilators_check
    check (required_invigilators between 1 and 20);

alter table public.examinations
  add column if not exists duration_days integer,
  add column if not exists start_date date;

update public.examinations
set duration_days = 1
where duration_days is null;

alter table public.examinations
  alter column duration_days set default 1,
  alter column duration_days set not null;

alter table public.examinations
  drop constraint if exists examinations_duration_days_check,
  add constraint examinations_duration_days_check
    check (duration_days between 1 and 30);

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  staff_number text,
  first_name text not null,
  last_name text not null,
  full_name text not null,
  department text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_number),
  constraint teachers_status_check check (status in ('active', 'inactive')),
  constraint teachers_names_check check (
    btrim(first_name) <> '' and btrim(last_name) <> ''
  )
);

create table if not exists public.examination_invigilation_schedules (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete restrict,
  student_allocation_id uuid references public.allocations(id) on delete restrict,
  version integer not null default 1,
  status text not null default 'generated',
  random_seed text not null,
  created_by uuid references public.profiles(id),
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (examination_id, version),
  constraint invigilation_schedules_status_check
    check (status in ('generated', 'published', 'superseded'))
);

create table if not exists public.examination_invigilation_days (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.examination_invigilation_schedules(id) on delete cascade,
  day_number integer not null check (day_number > 0),
  examination_date date,
  unique (schedule_id, day_number)
);

create table if not exists public.examination_room_invigilators (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.examination_invigilation_days(id) on delete cascade,
  room_id uuid not null references public.examination_rooms(id) on delete restrict,
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  position_number integer not null check (position_number > 0),
  teacher_snapshot jsonb not null default '{}'::jsonb,
  room_snapshot jsonb not null default '{}'::jsonb,
  unique (day_id, room_id, position_number),
  unique (day_id, teacher_id)
);

create unique index if not exists invigilation_one_current_per_exam_idx
  on public.examination_invigilation_schedules(examination_id)
  where is_current = true;

alter table public.teachers enable row level security;
alter table public.examination_invigilation_schedules enable row level security;
alter table public.examination_invigilation_days enable row level security;
alter table public.examination_room_invigilators enable row level security;

drop policy if exists "Administrators manage teachers" on public.teachers;
create policy "Administrators manage teachers" on public.teachers
  for all using (public.is_administrator()) with check (public.is_administrator());

drop policy if exists "Administrators manage invigilation schedules" on public.examination_invigilation_schedules;
create policy "Administrators manage invigilation schedules" on public.examination_invigilation_schedules
  for all using (public.is_administrator()) with check (public.is_administrator());

drop policy if exists "Administrators manage invigilation days" on public.examination_invigilation_days;
create policy "Administrators manage invigilation days" on public.examination_invigilation_days
  for all using (public.is_administrator()) with check (public.is_administrator());

drop policy if exists "Administrators manage room invigilators" on public.examination_room_invigilators;
create policy "Administrators manage room invigilators" on public.examination_room_invigilators
  for all using (public.is_administrator()) with check (public.is_administrator());

create or replace function public.create_examination(
  p_academic_year_id uuid,
  p_term_id uuid,
  p_examination_type text,
  p_session_label text,
  p_duration_days integer,
  p_start_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_year_id uuid;
  v_year public.academic_years;
  v_term public.terms;
  v_examination public.examinations;
  v_exam_name text;
  v_display_id text;
  v_session_number integer;
  v_session_label text := nullif(btrim(p_session_label), '');
begin
  if not public.is_administrator() then
    raise exception 'Administrator access required';
  end if;
  if p_examination_type not in ('BOT', 'MID', 'END') then
    raise exception 'Examination type must be BOT, MID, or END';
  end if;
  if p_duration_days is null or p_duration_days < 1 or p_duration_days > 30 then
    raise exception 'Duration must be between 1 and 30 days';
  end if;

  select active_academic_year_id into v_active_year_id
  from public.system_settings
  where id = 1
  for share;
  if v_active_year_id is null or p_academic_year_id <> v_active_year_id then
    raise exception 'Examinations can only be created in the active academic year';
  end if;

  select * into v_year
  from public.academic_years
  where id = v_active_year_id;
  select * into v_term
  from public.terms
  where id = p_term_id and academic_year_id = v_active_year_id;
  if not found then
    raise exception 'Term does not belong to the active academic year';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_term_id::text), hashtext(p_examination_type));
  select count(*) + 1 into v_session_number
  from public.examinations
  where term_id = p_term_id and examination_type = p_examination_type;

  v_exam_name := v_term.name || ' ' || p_examination_type || ' Examination ' || v_year.label;
  v_display_id := format('EXAM-%s-T%s-%s', v_year.start_year, v_term.term_number, p_examination_type);
  if v_session_label is not null then
    v_exam_name := v_exam_name || ' - ' || v_session_label;
    v_display_id := v_display_id || '-S' || lpad(v_session_number::text, 2, '0');
  end if;

  insert into public.examinations(
    name, examination_type, academic_year, academic_year_id, term, term_id,
    start_date, duration_days, status, created_by, display_id, session_label
  )
  values (
    v_exam_name, p_examination_type, v_year.label, v_year.id, v_term.name, v_term.id,
    p_start_date, p_duration_days, 'created', auth.uid(), v_display_id, v_session_label
  )
  returning * into v_examination;

  insert into public.examination_room_selections(examination_id, room_id)
  select v_examination.id, room.id
  from public.examination_rooms room
  where room.active = true
  on conflict do nothing;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    auth.uid(), 'examination', v_examination.id, 'create',
    jsonb_build_object(
      'display_id', v_examination.display_id,
      'academic_year_id', v_year.id,
      'term_id', v_term.id,
      'examination_type', p_examination_type,
      'session_label', v_session_label,
      'duration_days', p_duration_days,
      'start_date', p_start_date
    )
  );

  return to_jsonb(v_examination);
exception
  when unique_violation then
    raise exception 'An examination of this type and session already exists for the selected term';
end;
$$;

create or replace function public.create_examination(
  p_academic_year_id uuid,
  p_term_id uuid,
  p_examination_type text,
  p_session_label text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.create_examination(
    p_academic_year_id, p_term_id, p_examination_type, p_session_label, 1, null
  );
end;
$$;

create or replace function public.create_examination(
  p_academic_year_id uuid,
  p_term_id uuid,
  p_examination_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.create_examination(
    p_academic_year_id, p_term_id, p_examination_type, null, 1, null
  );
end;
$$;

revoke execute on function public.create_examination(uuid, uuid, text, text, integer, date) from public, anon;
grant execute on function public.create_examination(uuid, uuid, text, text, integer, date) to authenticated;

notify pgrst, 'reload schema';
