do $$
begin
  if exists (select 1 from public.examinations) then
    raise exception 'Migration 007 requires existing examinations to be reconciled before applying';
  end if;
  if exists (select 1 from public.allocations) then
    raise exception 'Migration 007 requires existing allocations to be reconciled before applying';
  end if;
end;
$$;

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  start_year integer not null unique check (start_year between 2000 and 2100),
  label text not null unique,
  created_at timestamptz not null default now()
);

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  term_number smallint not null check (term_number between 1 and 3),
  name text not null,
  created_at timestamptz not null default now(),
  unique (academic_year_id, term_number),
  unique (id, academic_year_id)
);

alter table public.examinations
  alter column status drop default,
  alter column status type text using status::text;

alter table public.examinations
  add column academic_year_id uuid,
  add column term_id uuid,
  add column display_id text;

alter table public.examinations
  alter column academic_year_id set not null,
  alter column term_id set not null,
  alter column display_id set not null;

alter table public.examinations
  alter column start_date drop not null;

alter table public.examinations
  add constraint examinations_status_check
    check (status in ('draft', 'created', 'ready_for_allocation', 'allocated', 'published', 'completed')),
  add constraint examinations_type_check
    check (examination_type in ('BOT', 'MID', 'END')),
  add constraint examinations_display_id_key unique (display_id),
  add constraint examinations_term_year_fk
    foreign key (term_id, academic_year_id)
    references public.terms(id, academic_year_id)
    on delete restrict;

alter table public.examinations
  add constraint examinations_id_term_year_key unique (id, term_id, academic_year_id);

create unique index examinations_definition_uidx
  on public.examinations(term_id, examination_type);

alter table public.allocations
  drop constraint if exists allocations_examination_id_key;

alter table public.allocations
  add column academic_year_id uuid,
  add column term_id uuid,
  add column version integer not null default 1,
  add column display_id text,
  add column created_by uuid references public.profiles(id),
  add column total_rooms_used integer not null default 0,
  add column is_current boolean not null default false;

alter table public.allocations
  alter column academic_year_id set not null,
  alter column term_id set not null,
  alter column display_id set not null;

alter table public.allocations
  add constraint allocations_examination_version_key unique (examination_id, version),
  add constraint allocations_display_id_key unique (display_id),
  add constraint allocations_version_positive check (version is null or version > 0),
  add constraint allocations_status_check check (status in ('draft', 'generated', 'published', 'superseded')),
  add constraint allocations_current_published_check check (not is_current or status = 'published'),
  add constraint allocations_exam_term_year_fk
    foreign key (examination_id, term_id, academic_year_id)
    references public.examinations(id, term_id, academic_year_id)
    on delete restrict;

create unique index allocations_one_current_per_exam_idx
  on public.allocations(examination_id)
  where is_current = true;

create index terms_academic_year_idx on public.terms(academic_year_id);
create index examinations_year_term_idx on public.examinations(academic_year_id, term_id);
create index allocations_year_term_idx on public.allocations(academic_year_id, term_id);

alter table public.academic_years enable row level security;
alter table public.terms enable row level security;

create policy "Administrators read academic years" on public.academic_years
  for select using (public.is_administrator());
create policy "Administrators read terms" on public.terms
  for select using (public.is_administrator());

create or replace function public.create_academic_year(p_start_year integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year public.academic_years;
begin
  if not public.is_administrator() then
    raise exception 'Administrator access required';
  end if;
  if p_start_year < 2000 or p_start_year > 2100 then
    raise exception 'Academic year must start between 2000 and 2100';
  end if;

  insert into public.academic_years(start_year, label)
  values (p_start_year, p_start_year::text || '–' || (p_start_year + 1)::text)
  on conflict (start_year) do update
    set label = excluded.label
  returning * into v_year;

  insert into public.terms(academic_year_id, term_number, name)
  values
    (v_year.id, 1, 'Term 1'),
    (v_year.id, 2, 'Term 2'),
    (v_year.id, 3, 'Term 3')
  on conflict (academic_year_id, term_number) do nothing;

  return jsonb_build_object(
    'id', v_year.id,
    'start_year', v_year.start_year,
    'label', v_year.label,
    'terms', (
      select jsonb_agg(jsonb_build_object('id', t.id, 'term_number', t.term_number, 'name', t.name) order by t.term_number)
      from public.terms t
      where t.academic_year_id = v_year.id
    )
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
declare
  v_year public.academic_years;
  v_term public.terms;
  v_examination public.examinations;
  v_exam_name text;
  v_display_id text;
begin
  if not public.is_administrator() then
    raise exception 'Administrator access required';
  end if;
  if p_examination_type not in ('BOT', 'MID', 'END') then
    raise exception 'Examination type must be BOT, MID, or END';
  end if;

  select * into v_year
  from public.academic_years
  where id = p_academic_year_id;
  if not found then
    raise exception 'Academic year not found';
  end if;

  select * into v_term
  from public.terms
  where id = p_term_id and academic_year_id = p_academic_year_id;
  if not found then
    raise exception 'Term does not belong to selected academic year';
  end if;

  v_exam_name := v_term.name || ' ' || p_examination_type || ' Examination ' || v_year.label;
  v_display_id := format('EXAM-%s-T%s-%s', v_year.start_year, v_term.term_number, p_examination_type);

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
    display_id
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
    v_display_id
  )
  returning * into v_examination;

  insert into public.examination_room_selections(examination_id, room_id)
  select v_examination.id, r.id
  from public.examination_rooms r
  where r.active = true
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
      'examination_type', p_examination_type
    )
  );

  return to_jsonb(v_examination);
exception
  when unique_violation then
    raise exception 'An examination of this type already exists for the selected year and term';
end;
$$;

create or replace function public.create_allocation_version(
  p_examination_id uuid,
  p_random_seed text,
  p_assignments jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exam public.examinations;
  v_year public.academic_years;
  v_term public.terms;
  v_version integer;
  v_allocation_id uuid;
  v_display_id text;
  v_expected integer;
  v_payload_count integer;
  v_unique_students integer;
  v_room_count integer;
  v_unallocated integer;
  v_capacity integer;
begin
  if not public.is_administrator() then
    raise exception 'Administrator access required';
  end if;
  if coalesce(length(btrim(p_random_seed)), 0) = 0 then
    raise exception 'Randomisation seed is required';
  end if;
  if p_assignments is null or jsonb_typeof(p_assignments) <> 'array' then
    raise exception 'Assignments must be a JSON array';
  end if;

  select * into v_exam
  from public.examinations
  where id = p_examination_id
  for update;
  if not found then
    raise exception 'Examination not found';
  end if;
  if v_exam.status = 'completed' then
    raise exception 'Completed examinations cannot receive allocations';
  end if;

  select * into v_year from public.academic_years where id = v_exam.academic_year_id;
  select * into v_term from public.terms where id = v_exam.term_id;

  select count(*) into v_expected
  from public.student_enrolments e
  join public.students s on s.id = e.student_id
  join public.classes c on c.id = e.class_id
  where e.status = 'active'
    and s.status = 'active'
    and c.active = true;

  select count(*), count(distinct (item ->> 'student_id')::uuid)
  into v_payload_count, v_unique_students
  from jsonb_array_elements(p_assignments) item;

  if v_payload_count <> v_expected or v_unique_students <> v_expected then
    raise exception 'Assignments do not contain every eligible student exactly once (expected %, got %, unique %)',
      v_expected, v_payload_count, v_unique_students;
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    left join public.student_enrolments e
      on e.student_id = (item ->> 'student_id')::uuid and e.status = 'active'
    left join public.students s
      on s.id = e.student_id and s.status = 'active'
    left join public.classes c
      on c.id = e.class_id and c.active = true
    where e.student_id is null or s.id is null or c.id is null
  ) then
    raise exception 'Assignments include students without an active class enrolment';
  end if;

  if exists (
    select 1
    from public.student_enrolments e
    join public.students s on s.id = e.student_id
    join public.classes c on c.id = e.class_id
    where e.status = 'active' and s.status = 'active' and c.active = true
      and not exists (
        select 1 from jsonb_array_elements(p_assignments) item
        where (item ->> 'student_id')::uuid = s.id
      )
  ) then
    raise exception 'One or more active students are not assigned';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    left join public.examination_room_selections ers
      on ers.examination_id = v_exam.id
      and ers.room_id = (item ->> 'room_id')::uuid
    left join public.examination_rooms r
      on r.id = ers.room_id and r.active = true
    where ers.room_id is null or r.id is null
  ) then
    raise exception 'Assignments include a room not selected and active for this examination';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    where coalesce((item ->> 'seat_number')::integer, 0) < 1
  ) then
    raise exception 'Seat numbers must be positive';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    group by (item ->> 'room_id')::uuid, (item ->> 'seat_number')::integer
    having count(*) > 1
  ) then
    raise exception 'Duplicate seat assignment';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) item
    group by (item ->> 'room_id')::uuid
    having count(*) > (
      select r.capacity
      from public.examination_rooms r
      where r.id = (item ->> 'room_id')::uuid
    )
  ) then
    raise exception 'Room capacity would be exceeded';
  end if;

  select count(distinct (item ->> 'room_id')::uuid)
  into v_room_count
  from jsonb_array_elements(p_assignments) item;

  select coalesce(sum(r.capacity), 0)
  into v_capacity
  from public.examination_room_selections ers
  join public.examination_rooms r on r.id = ers.room_id and r.active = true
  where ers.examination_id = v_exam.id;

  v_unallocated := greatest(v_expected - v_payload_count, 0);
  if v_unallocated > 0 then
    raise exception 'Cannot save an incomplete allocation';
  end if;

  select coalesce(max(version), 0) + 1 into v_version
  from public.allocations
  where examination_id = v_exam.id;

  v_display_id := format(
    'ALLOC-%s-T%s-%s-V%s',
    v_year.start_year,
    v_term.term_number,
    v_exam.examination_type,
    lpad(v_version::text, 2, '0')
  );

  insert into public.allocations(
    examination_id,
    academic_year_id,
    term_id,
    random_seed,
    status,
    total_students,
    allocated_students,
    unallocated_students,
    total_rooms_used,
    version,
    display_id,
    created_by,
    is_current
  )
  values (
    v_exam.id,
    v_exam.academic_year_id,
    v_exam.term_id,
    p_random_seed,
    'generated',
    v_expected,
    v_payload_count,
    0,
    v_room_count,
    v_version,
    v_display_id,
    auth.uid(),
    false
  )
  returning id into v_allocation_id;

  insert into public.allocation_assignments(
    allocation_id,
    student_id,
    room_id,
    student_snapshot,
    room_snapshot,
    seat_number
  )
  select
    v_allocation_id,
    s.id,
    r.id,
    jsonb_build_object(
      'id', s.id,
      'student_id', s.student_id,
      'first_name', s.first_name,
      'last_name', s.last_name,
      'full_name', s.full_name,
      'class_name', c.name,
      'senior_level', c.senior_level
    ),
    jsonb_build_object('id', r.id, 'name', r.name, 'capacity', r.capacity),
    (item ->> 'seat_number')::integer
  from jsonb_array_elements(p_assignments) item
  join public.students s on s.id = (item ->> 'student_id')::uuid
  join public.student_enrolments e
    on e.student_id = s.id and e.status = 'active'
  join public.classes c on c.id = e.class_id
  join public.examination_rooms r on r.id = (item ->> 'room_id')::uuid;

  update public.examinations
  set status = 'allocated', updated_at = now()
  where id = v_exam.id;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    auth.uid(),
    'allocation',
    v_allocation_id,
    'generate',
    jsonb_build_object(
      'examination_id', v_exam.id,
      'version', v_version,
      'display_id', v_display_id,
      'student_count', v_expected,
      'room_count', v_room_count,
      'capacity', v_capacity,
      'seed', p_random_seed
    )
  );

  return jsonb_build_object(
    'id', v_allocation_id,
    'display_id', v_display_id,
    'examination_id', v_exam.id,
    'version', v_version,
    'status', 'generated',
    'total_students', v_expected,
    'total_rooms_used', v_room_count
  );
end;
$$;

create or replace function public.publish_allocation(p_allocation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_allocation public.allocations;
begin
  if not public.is_administrator() then
    raise exception 'Administrator access required';
  end if;

  select * into v_allocation
  from public.allocations
  where id = p_allocation_id
  for update;

  if not found then
    raise exception 'Allocation not found';
  end if;
  if v_allocation.unallocated_students <> 0
     or v_allocation.allocated_students <> v_allocation.total_students
  then
    raise exception 'Only complete allocations can be published';
  end if;

  update public.allocations
  set is_current = false,
      status = 'superseded',
      updated_at = now()
  where examination_id = v_allocation.examination_id
    and is_current = true
    and id <> p_allocation_id;

  update public.allocations
  set is_current = true,
      status = 'published',
      updated_at = now()
  where id = p_allocation_id;

  update public.examinations
  set status = 'published', updated_at = now()
  where id = v_allocation.examination_id;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    auth.uid(),
    'allocation',
    p_allocation_id,
    'publish',
    jsonb_build_object('examination_id', v_allocation.examination_id, 'version', v_allocation.version)
  );
end;
$$;

revoke execute on function public.create_academic_year(integer) from public, anon;
revoke execute on function public.create_examination(uuid, uuid, text) from public, anon;
revoke execute on function public.create_allocation_version(uuid, text, jsonb) from public, anon;
revoke execute on function public.publish_allocation(uuid) from public, anon;
grant execute on function public.create_academic_year(integer) to authenticated;
grant execute on function public.create_examination(uuid, uuid, text) to authenticated;
grant execute on function public.create_allocation_version(uuid, text, jsonb) to authenticated;
grant execute on function public.publish_allocation(uuid) to authenticated;
