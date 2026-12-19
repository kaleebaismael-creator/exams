create extension if not exists "pgcrypto";

create type public.examination_status as enum (
  'draft',
  'ready_for_allocation',
  'allocated',
  'published',
  'completed'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  senior_level text not null,
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  student_id text not null unique,
  full_name text not null,
  class_id uuid not null references public.classes(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.examination_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  capacity integer not null check (capacity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.examinations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  examination_type text not null,
  academic_year text not null,
  term text not null,
  start_date date not null,
  end_date date,
  description text,
  status public.examination_status not null default 'draft',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.examination_room_selections (
  examination_id uuid not null references public.examinations(id) on delete cascade,
  room_id uuid not null references public.examination_rooms(id),
  primary key (examination_id, room_id)
);

create table public.allocations (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null unique references public.examinations(id) on delete cascade,
  random_seed text not null,
  status text not null default 'draft',
  total_students integer not null default 0,
  allocated_students integer not null default 0,
  unallocated_students integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.allocation_assignments (
  id uuid primary key default gen_random_uuid(),
  allocation_id uuid not null references public.allocations(id) on delete cascade,
  student_id uuid not null references public.students(id),
  room_id uuid not null references public.examination_rooms(id),
  student_snapshot jsonb not null,
  room_snapshot jsonb not null,
  seat_number integer not null,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (allocation_id, student_id),
  unique (allocation_id, room_id, seat_number)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  entity_type text not null,
  entity_id uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index students_class_id_idx on public.students(class_id);
create index students_full_name_idx on public.students(full_name);
create index allocations_examination_id_idx on public.allocations(examination_id);
create index assignment_allocation_room_idx on public.allocation_assignments(allocation_id, room_id);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);

insert into public.classes(name, senior_level) values
  ('1A', 'SENIOR 1'), ('1B', 'SENIOR 1'), ('1C', 'SENIOR 1'), ('1D', 'SENIOR 1'),
  ('2A', 'SENIOR 2'), ('2B', 'SENIOR 2'),
  ('3A', 'SENIOR 3'), ('3B', 'SENIOR 3'),
  ('4 Arts', 'SENIOR 4'), ('4 Sciences', 'SENIOR 4'),
  ('5 Arts', 'SENIOR 5'), ('5 Sciences', 'SENIOR 5'),
  ('6 Arts', 'SENIOR 6'), ('6 Sciences', 'SENIOR 6');

insert into public.examination_rooms(name, capacity) values
  ('Room 3A', 60), ('Room 3B', 60), ('Room 2A', 60), ('Main Hall', 120),
  ('Room 1A', 40), ('Room 1B', 40), ('Room 1C', 40), ('Room 1D', 40),
  ('Room 4 Arts', 40), ('Room 4 Sciences', 40),
  ('Room 5 Arts', 40), ('Room 5 Sciences', 40),
  ('Room 6 Arts', 40), ('Room 6 Sciences', 40);

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.examination_rooms enable row level security;
alter table public.examinations enable row level security;
alter table public.examination_room_selections enable row level security;
alter table public.allocations enable row level security;
alter table public.allocation_assignments enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.is_administrator()
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'administrator'
  );
$$;

create policy "Administrators read profiles" on public.profiles
  for select using (auth.uid() = id or public.is_administrator());
create policy "Administrators update profiles" on public.profiles
  for update using (public.is_administrator());

create policy "Administrators manage classes" on public.classes
  for all using (public.is_administrator()) with check (public.is_administrator());
create policy "Administrators manage students" on public.students
  for all using (public.is_administrator()) with check (public.is_administrator());
create policy "Administrators manage rooms" on public.examination_rooms
  for all using (public.is_administrator()) with check (public.is_administrator());
create policy "Administrators manage examinations" on public.examinations
  for all using (public.is_administrator()) with check (public.is_administrator());
create policy "Administrators manage room selections" on public.examination_room_selections
  for all using (public.is_administrator()) with check (public.is_administrator());
create policy "Administrators manage allocations" on public.allocations
  for all using (public.is_administrator()) with check (public.is_administrator());
create policy "Administrators manage assignment" on public.allocation_assignments
  for all using (public.is_administrator()) with check (public.is_administrator());
create policy "Administrators read audit" on public.audit_logs
  for select using (public.is_administrator());
create policy "Administrators insert audit" on public.audit_logs
  for insert with check (public.is_administrator());
