alter table public.academic_years
  drop constraint if exists academic_years_start_year_check,
  add constraint academic_years_start_year_check
    check (start_year between 2026 and 2100),
  add constraint academic_years_label_check
    check (label = start_year::text || '–' || (start_year + 1)::text);

create table public.system_settings (
  id smallint primary key default 1 check (id = 1),
  active_academic_year_id uuid not null
    references public.academic_years(id) on delete restrict,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id)
);

create table public.academic_year_transition_history (
  id uuid primary key default gen_random_uuid(),
  from_academic_year_id uuid not null
    constraint academic_year_transition_history_from_fkey
    references public.academic_years(id) on delete restrict,
  to_academic_year_id uuid not null
    constraint academic_year_transition_history_to_unique unique
    constraint academic_year_transition_history_to_fkey
    references public.academic_years(id) on delete restrict,
  changed_by uuid not null
    constraint academic_year_transition_history_actor_fkey
    references public.profiles(id) on delete restrict,
  changed_at timestamptz not null default now()
);

insert into public.academic_years(start_year, label)
values (2026, '2026–2027')
on conflict (start_year) do nothing;

insert into public.terms(academic_year_id, term_number, name)
select year.id, term.term_number, 'Term ' || term.term_number::text
from public.academic_years year
cross join (values (1::smallint), (2::smallint), (3::smallint)) as term(term_number)
where year.start_year = 2026
on conflict (academic_year_id, term_number) do nothing;

insert into public.system_settings(id, active_academic_year_id)
select 1, id from public.academic_years where start_year = 2026
on conflict (id) do nothing;

alter table public.system_settings enable row level security;
alter table public.academic_year_transition_history enable row level security;

drop policy if exists "Administrators read system settings" on public.system_settings;
create policy "Administrators read system settings" on public.system_settings
  for select using (public.is_administrator());

drop policy if exists "Administrators read academic year transitions" on public.academic_year_transition_history;
create policy "Administrators read academic year transitions" on public.academic_year_transition_history
  for select using (public.is_administrator());

alter table public.examinations
  add column if not exists session_label text,
  add constraint examinations_session_label_check
    check (
      session_label is null
      or (
        session_label = btrim(session_label)
        and length(session_label) between 1 and 40
        and session_label ~ '^[A-Za-z0-9][A-Za-z0-9 -]*$'
      )
    );

drop index if exists public.examinations_definition_uidx;
create unique index examinations_definition_uidx
  on public.examinations(term_id, examination_type, coalesce(session_label, ''));

create or replace function public.guard_academic_year_sequence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_start_year integer;
  v_expected_start_year integer;
begin
  if tg_op <> 'INSERT' then
    raise exception 'Academic year records cannot be changed or deleted';
  end if;

  select year.start_year into v_active_start_year
  from public.system_settings setting
  join public.academic_years year on year.id = setting.active_academic_year_id
  where setting.id = 1;

  if v_active_start_year is null then
    v_expected_start_year := 2026;
  else
    v_expected_start_year := v_active_start_year + 1;
  end if;

  if new.start_year <> v_expected_start_year then
    raise exception 'Only the next consecutive academic year (%) may be created', v_expected_start_year;
  end if;

  return new;
end;
$$;

create trigger academic_year_sequence_guard
  before insert or update or delete on public.academic_years
  for each row execute function public.guard_academic_year_sequence();

create or replace function public.guard_active_year_examination()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_year_id uuid;
begin
  select active_academic_year_id into v_active_year_id
  from public.system_settings
  where id = 1
  for share;

  if tg_op = 'DELETE' then
    if old.academic_year_id <> v_active_year_id then
      raise exception 'Historical examinations cannot be deleted';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.academic_year_id <> v_active_year_id then
      raise exception 'Historical examinations are read-only';
    end if;
    if new.academic_year_id <> old.academic_year_id then
      raise exception 'An examination academic year cannot be changed';
    end if;
    return new;
  end if;

  if new.academic_year_id <> v_active_year_id then
    raise exception 'New examinations must belong to the active academic year';
  end if;
  return new;
end;
$$;

create trigger examinations_active_year_guard
  before insert or update or delete on public.examinations
  for each row execute function public.guard_active_year_examination();

create or replace function public.guard_active_year_allocation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_year_id uuid;
  v_exam_year_id uuid;
  v_exam_term_id uuid;
begin
  if tg_op = 'DELETE' then
    raise exception 'Allocation history cannot be deleted';
  end if;

  select active_academic_year_id into v_active_year_id
  from public.system_settings
  where id = 1
  for share;

  select academic_year_id, term_id
  into v_exam_year_id, v_exam_term_id
  from public.examinations
  where id = new.examination_id;

  if v_exam_year_id is null
     or new.academic_year_id <> v_exam_year_id
     or new.term_id <> v_exam_term_id then
    raise exception 'Allocation year and term must match its examination';
  end if;

  if new.academic_year_id <> v_active_year_id then
    raise exception 'Historical examinations cannot receive allocation changes';
  end if;
  return new;
end;
$$;

create trigger allocations_active_year_guard
  before insert or update or delete on public.allocations
  for each row execute function public.guard_active_year_allocation();

create or replace function public.transition_active_academic_year(
  p_expected_active_academic_year_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_setting public.system_settings;
  v_current_year public.academic_years;
  v_next_year public.academic_years;
  v_next_start_year integer;
begin
  if not public.is_administrator() then
    raise exception 'Administrator access required';
  end if;

  select * into v_setting
  from public.system_settings
  where id = 1
  for update;
  if not found then
    raise exception 'Active academic year is not configured';
  end if;
  if v_setting.active_academic_year_id <> p_expected_active_academic_year_id then
    raise exception 'The active academic year changed. Reload and review before trying again';
  end if;

  select * into v_current_year
  from public.academic_years
  where id = v_setting.active_academic_year_id;
  v_next_start_year := v_current_year.start_year + 1;
  if v_next_start_year > 2100 then
    raise exception 'The maximum supported academic year has been reached';
  end if;

  insert into public.academic_years(start_year, label)
  values (
    v_next_start_year,
    v_next_start_year::text || '–' || (v_next_start_year + 1)::text
  )
  on conflict (start_year) do nothing;

  select * into v_next_year
  from public.academic_years
  where start_year = v_next_start_year;

  insert into public.terms(academic_year_id, term_number, name)
  values
    (v_next_year.id, 1, 'Term 1'),
    (v_next_year.id, 2, 'Term 2'),
    (v_next_year.id, 3, 'Term 3')
  on conflict (academic_year_id, term_number) do nothing;

  update public.system_settings
  set active_academic_year_id = v_next_year.id,
      updated_at = now(),
      updated_by = auth.uid()
  where id = 1;

  insert into public.academic_year_transition_history(
    from_academic_year_id,
    to_academic_year_id,
    changed_by
  )
  values (v_current_year.id, v_next_year.id, auth.uid());

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    auth.uid(),
    'academic_year',
    v_next_year.id,
    'transition',
    jsonb_build_object(
      'from_academic_year_id', v_current_year.id,
      'from_label', v_current_year.label,
      'to_academic_year_id', v_next_year.id,
      'to_label', v_next_year.label
    )
  );

  return jsonb_build_object(
    'previousAcademicYear', jsonb_build_object(
      'id', v_current_year.id,
      'label', v_current_year.label,
      'start_year', v_current_year.start_year
    ),
    'activeAcademicYear', jsonb_build_object(
      'id', v_next_year.id,
      'label', v_next_year.label,
      'start_year', v_next_year.start_year
    )
  );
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
  if v_session_label is not null and (
    length(v_session_label) > 40
    or v_session_label !~ '^[A-Za-z0-9][A-Za-z0-9 -]*$'
  ) then
    raise exception 'Session label must use letters, numbers, spaces, or hyphens and be 40 characters or fewer';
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
    name,
    examination_type,
    academic_year,
    academic_year_id,
    term,
    term_id,
    start_date,
    status,
    created_by,
    display_id,
    session_label
  )
  values (
    v_exam_name,
    p_examination_type,
    v_year.label,
    v_year.id,
    v_term.name,
    v_term.id,
    current_date,
    'created',
    auth.uid(),
    v_display_id,
    v_session_label
  )
  returning * into v_examination;

  insert into public.examination_room_selections(examination_id, room_id)
  select v_examination.id, room.id
  from public.examination_rooms room
  where room.active = true
  on conflict do nothing;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    auth.uid(),
    'examination',
    v_examination.id,
    'create',
    jsonb_build_object(
      'display_id', v_examination.display_id,
      'academic_year_id', v_year.id,
      'term_id', v_term.id,
      'examination_type', p_examination_type,
      'session_label', v_session_label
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
  p_examination_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.create_examination(
    p_academic_year_id,
    p_term_id,
    p_examination_type,
    null
  );
end;
$$;

revoke execute on function public.create_academic_year(integer) from public, anon, authenticated;
revoke execute on function public.transition_active_academic_year(uuid) from public, anon;
revoke execute on function public.create_examination(uuid, uuid, text, text) from public, anon;
grant execute on function public.transition_active_academic_year(uuid) to authenticated;
grant execute on function public.create_examination(uuid, uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
