alter table public.students
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists status text not null default 'active',
  add column if not exists pending_id boolean not null default false,
  add column if not exists withdrawal_reason text,
  add column if not exists withdrawn_at timestamptz,
  add column if not exists reactivated_at timestamptz;

alter table public.students
  alter column student_id drop not null;

alter table public.students
  drop constraint if exists students_status_check;
alter table public.students
  add constraint students_status_check check (status in ('active', 'withdrawn'));

update public.students
set first_name = coalesce(first_name, split_part(full_name, ' ', 1)),
    last_name = coalesce(last_name, nullif(trim(substr(full_name, length(split_part(full_name, ' ', 1)) + 2)), ''));

update public.students
set pending_id = (student_id is null)
where pending_id = false;

alter table public.students
  drop constraint if exists students_id_pending_check;
alter table public.students
  add constraint students_id_pending_check
  check (
    (pending_id and student_id is null)
    or (not pending_id and student_id is not null)
  );

alter table public.classes
  drop constraint if exists classes_name_key;
alter table public.classes
  add constraint classes_name_senior_level_key unique(name, senior_level);

insert into public.classes(name, senior_level) values
  ('1A', 'SENIOR 1'), ('1B', 'SENIOR 1'), ('1C', 'SENIOR 1'), ('1D', 'SENIOR 1'),
  ('2A', 'SENIOR 2'), ('2B', 'SENIOR 2'),
  ('3A', 'SENIOR 3'), ('3B', 'SENIOR 3'),
  ('ARH', 'SENIOR 4'), ('MS1', 'SENIOR 4'), ('MS2', 'SENIOR 4'),
  ('ARH', 'SENIOR 5'), ('MS1', 'SENIOR 5'), ('MS2', 'SENIOR 5'),
  ('PCB', 'SENIOR 6'), ('PCM', 'SENIOR 6'), ('MPC', 'SENIOR 6'), ('MPG', 'SENIOR 6'),
  ('MCB', 'SENIOR 6'), ('MEG', 'SENIOR 6'), ('HGL', 'SENIOR 6'), ('HLP', 'SENIOR 6')
on conflict (name, senior_level) do nothing;

create table if not exists public.student_enrolments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete restrict,
  status text not null default 'active',
  enrolled_at timestamptz not null default now(),
  ended_at timestamptz,
  transfer_reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint student_enrolments_status_check
    check (status in ('active', 'inactive', 'transferred', 'withdrawn'))
);

create unique index if not exists student_enrolments_one_active_idx
  on public.student_enrolments(student_id)
  where status = 'active';

create index if not exists student_enrolments_class_idx
  on public.student_enrolments(class_id);
create index if not exists student_enrolments_status_idx
  on public.student_enrolments(status);

create table if not exists public.student_transfer_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  from_class_id uuid references public.classes(id),
  to_class_id uuid not null references public.classes(id),
  transfer_date timestamptz not null default now(),
  administrator_id uuid references public.profiles(id),
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists student_transfer_history_student_idx
  on public.student_transfer_history(student_id);

insert into public.student_enrolments(student_id, class_id, status, enrolled_at, created_by)
select s.id, s.class_id, 'active', s.created_at, null
from public.students s
where s.status = 'active'
  and s.class_id is not null
on conflict do nothing;

create or replace function public.transfer_student(
  p_student_id uuid,
  p_destination_class_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_from uuid;
begin
  if not public.is_administrator() then
    raise exception 'Only administrators may transfer students';
  end if;

  select class_id into v_from
  from public.student_enrolments
  where student_id = p_student_id and status = 'active';

  if v_from is null then
    raise exception 'Student has no active enrolment';
  end if;
  if v_from = p_destination_class_id then
    raise exception 'Student is already enrolled in the destination class';
  end if;

  update public.student_enrolments
  set status = 'transferred',
      ended_at = now(),
      transfer_reason = p_reason
  where student_id = p_student_id and status = 'active';

  insert into public.student_enrolments(
    student_id,
    class_id,
    status,
    enrolled_at,
    transfer_reason,
    created_by
  )
  values (
    p_student_id,
    p_destination_class_id,
    'active',
    now(),
    p_reason,
    v_actor
  );

  update public.students
  set class_id = p_destination_class_id,
      status = 'active',
      withdrawn_at = null,
      withdrawal_reason = null,
      updated_at = now()
  where id = p_student_id;

  insert into public.student_transfer_history(
    student_id,
    from_class_id,
    to_class_id,
    administrator_id,
    reason
  )
  values (
    p_student_id,
    v_from,
    p_destination_class_id,
    v_actor,
    p_reason
  );
end;
$$;

create or replace function public.withdraw_student(
  p_student_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if not public.is_administrator() then
    raise exception 'Only administrators may withdraw students';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'A withdrawal reason is required';
  end if;

  update public.student_enrolments
  set status = 'withdrawn',
      ended_at = now(),
      transfer_reason = p_reason
  where student_id = p_student_id and status = 'active';

  update public.students
  set status = 'withdrawn',
      withdrawal_reason = p_reason,
      withdrawn_at = now(),
      updated_at = now()
  where id = p_student_id;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    v_actor,
    'student',
    p_student_id,
    'withdraw',
    jsonb_build_object('reason', p_reason)
  );
end;
$$;

create or replace function public.reactivate_student(
  p_student_id uuid,
  p_destination_class_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if not public.is_administrator() then
    raise exception 'Only administrators may reactivate students';
  end if;

  insert into public.student_enrolments(
    student_id,
    class_id,
    status,
    enrolled_at,
    created_by
  )
  values (
    p_student_id,
    p_destination_class_id,
    'active',
    now(),
    v_actor
  );

  update public.students
  set status = 'active',
      class_id = p_destination_class_id,
      withdrawal_reason = null,
      withdrawn_at = null,
      reactivated_at = now(),
      updated_at = now()
  where id = p_student_id;

  insert into public.audit_logs(actor_id, entity_type, entity_id, action, details)
  values (
    v_actor,
    'student',
    p_student_id,
    'reactivate',
    jsonb_build_object('class_id', p_destination_class_id)
  );
end;
$$;

alter table public.student_enrolments enable row level security;
alter table public.student_transfer_history enable row level security;

drop policy if exists "Administrators manage enrolments" on public.student_enrolments;
create policy "Administrators manage enrolments" on public.student_enrolments
  for all using (public.is_administrator()) with check (public.is_administrator());

drop policy if exists "Administrators manage transfer history" on public.student_transfer_history;
create policy "Administrators manage transfer history" on public.student_transfer_history
  for all using (public.is_administrator()) with check (public.is_administrator());
