-- KanDone: shared projects
create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  email text not null,
  added_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (project_id, email)
);
alter table public.project_members enable row level security;

create or replace function public.is_project_owner(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects where id = pid and owner_id = auth.uid());
$$;

create or replace function public.can_access_project(pid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects where id = pid and owner_id = auth.uid())
      or exists (select 1 from project_members
                 where project_id = pid and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- projects
drop policy if exists "Users manage own projects" on public.projects;
drop policy if exists "projects_select" on public.projects;
drop policy if exists "projects_insert" on public.projects;
drop policy if exists "projects_update" on public.projects;
drop policy if exists "projects_delete" on public.projects;
create policy "projects_select" on public.projects for select using (public.can_access_project(id));
create policy "projects_insert" on public.projects for insert with check (auth.uid() = owner_id);
create policy "projects_update" on public.projects for update using (public.can_access_project(id)) with check (public.can_access_project(id));
create policy "projects_delete" on public.projects for delete using (auth.uid() = owner_id);

-- tasks
drop policy if exists "Users manage own tasks" on public.tasks;
drop policy if exists "tasks_all" on public.tasks;
create policy "tasks_all" on public.tasks for all
  using (public.can_access_project(project_id))
  with check (public.can_access_project(project_id));

-- members
drop policy if exists "members_select" on public.project_members;
drop policy if exists "members_insert" on public.project_members;
drop policy if exists "members_delete" on public.project_members;
create policy "members_select" on public.project_members for select using (public.can_access_project(project_id));
create policy "members_insert" on public.project_members for insert with check (public.is_project_owner(project_id));
create policy "members_delete" on public.project_members for delete
  using (public.is_project_owner(project_id) or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- realtime
do $$
declare t text;
begin
  foreach t in array array['projects','tasks','project_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'ok' as result;
