-- Todo domain layer: one atomic implementation of complete / uncomplete /
-- set-tags, called by every UI and by the MCP server, replacing the per-caller
-- multi-step copies that had drifted apart. Idempotent: safe to re-run.

-- --- columns ------------------------------------------------------------------
-- spawned_from links a regenerated recurring task to the occurrence whose
-- completion created it, so un-completing can take the follow-up back out.
alter table public.todos
  add column if not exists spawned_from uuid references public.todos (id) on delete set null;

create index if not exists todos_spawned_from_idx on public.todos (spawned_from);

-- Deleting a project moves its tasks to the Inbox instead of deleting them.
alter table public.todos drop constraint if exists todos_list_id_fkey;
alter table public.todos
  add constraint todos_list_id_fkey
  foreign key (list_id) references public.todo_lists (id) on delete set null;

-- --- position -----------------------------------------------------------------
-- Every task carries a position so ordering is the same in every view and after
-- a reload. A task inserted without one lands at the top of the user's list.
create or replace function public.todos_default_position()
returns trigger
language plpgsql
as $$
begin
  if new.position is null then
    select coalesce(min(position), 1) - 1 into new.position
    from public.todos
    where user_id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_todos_default_position on public.todos;
create trigger trg_todos_default_position
  before insert on public.todos
  for each row execute function public.todos_default_position();

update public.todos t
set position = b.min_pos - b.rn
from (
  select n.id,
         row_number() over (partition by n.user_id order by n.created_at) as rn,
         coalesce((select min(p.position) from public.todos p where p.user_id = n.user_id), 1) as min_pos
  from public.todos n
  where n.position is null
) b
where t.id = b.id;

-- --- complete_task ------------------------------------------------------------
-- Marks a task done. When it belongs to an active regenerate-on-complete
-- recurrence and the caller supplies the next due time (RRULE math lives in
-- lib/todo/recurrence.ts), the next occurrence is created with the same tags.
-- When it was the last open subtask, the parent is completed too.
-- p_user_id is for service-role callers; a signed-in caller can only be itself.
create or replace function public.complete_task(
  p_task_id uuid,
  p_next_due timestamptz default null,
  p_user_id uuid default auth.uid()
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_task public.todos;
  v_clone public.todos;
  v_rec_id uuid;
  v_parent_id uuid;
begin
  if p_user_id is null or (auth.uid() is not null and auth.uid() <> p_user_id) then
    raise exception 'Not allowed';
  end if;

  select * into v_task from public.todos
  where id = p_task_id and user_id = p_user_id
  for update;
  if not found then
    raise exception 'Task not found';
  end if;

  if not v_task.completed then
    update public.todos set completed = true, completed_at = now()
    where id = p_task_id
    returning * into v_task;

    if v_task.recurrence_id is not null and p_next_due is not null then
      select id into v_rec_id from public.recurrences
      where id = v_task.recurrence_id and user_id = p_user_id
        and active and regenerate_on_complete;

      if v_rec_id is not null
         and not exists (select 1 from public.todos where spawned_from = p_task_id) then
        insert into public.todos (
          user_id, list_id, title, notes, due_at, priority, position,
          parent_task_id, recurrence_id, source, spawned_from
        ) values (
          p_user_id, v_task.list_id, v_task.title, v_task.notes, p_next_due,
          v_task.priority, v_task.position, v_task.parent_task_id,
          v_task.recurrence_id, 'auto', p_task_id
        )
        returning * into v_clone;

        insert into public.task_tags (task_id, tag_id, user_id)
        select v_clone.id, tt.tag_id, p_user_id
        from public.task_tags tt
        where tt.task_id = p_task_id;

        update public.recurrences set next_occurrence = p_next_due where id = v_rec_id;
      end if;
    end if;

    if v_task.parent_task_id is not null and not exists (
      select 1 from public.todos
      where parent_task_id = v_task.parent_task_id and user_id = p_user_id and not completed
    ) then
      update public.todos set completed = true, completed_at = now()
      where id = v_task.parent_task_id and user_id = p_user_id and not completed
      returning id into v_parent_id;
    end if;
  end if;

  return jsonb_build_object(
    'task', to_jsonb(v_task),
    'clone', case when v_clone.id is null then null else to_jsonb(v_clone) end,
    'completed_parent_id', v_parent_id
  );
end;
$$;

-- --- uncomplete_task ----------------------------------------------------------
-- Reopens a task and removes the follow-up occurrence its completion spawned,
-- provided that follow-up has not been edited or completed since.
create or replace function public.uncomplete_task(
  p_task_id uuid,
  p_user_id uuid default auth.uid()
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_task public.todos;
  v_removed uuid;
begin
  if p_user_id is null or (auth.uid() is not null and auth.uid() <> p_user_id) then
    raise exception 'Not allowed';
  end if;

  update public.todos set completed = false, completed_at = null
  where id = p_task_id and user_id = p_user_id
  returning * into v_task;
  if not found then
    raise exception 'Task not found';
  end if;

  delete from public.todos
  where spawned_from = p_task_id and user_id = p_user_id
    and not completed and updated_at = created_at
  returning id into v_removed;

  if v_removed is not null and v_task.recurrence_id is not null then
    update public.recurrences set next_occurrence = v_task.due_at
    where id = v_task.recurrence_id and user_id = p_user_id;
  end if;

  return jsonb_build_object('task', to_jsonb(v_task), 'removed_clone_id', v_removed);
end;
$$;

-- --- set_task_tags ------------------------------------------------------------
-- Replaces a task's tag set in one transaction.
create or replace function public.set_task_tags(
  p_task_id uuid,
  p_tag_ids uuid[],
  p_user_id uuid default auth.uid()
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_user_id is null or (auth.uid() is not null and auth.uid() <> p_user_id) then
    raise exception 'Not allowed';
  end if;
  if not exists (select 1 from public.todos where id = p_task_id and user_id = p_user_id) then
    raise exception 'Task not found';
  end if;

  delete from public.task_tags
  where task_id = p_task_id and user_id = p_user_id
    and not (tag_id = any (coalesce(p_tag_ids, '{}')));

  insert into public.task_tags (task_id, tag_id, user_id)
  select p_task_id, t.id, p_user_id
  from public.tags t
  where t.user_id = p_user_id and t.id = any (coalesce(p_tag_ids, '{}'))
  on conflict (task_id, tag_id) do nothing;
end;
$$;

revoke execute on function public.complete_task(uuid, timestamptz, uuid) from public, anon;
revoke execute on function public.uncomplete_task(uuid, uuid) from public, anon;
revoke execute on function public.set_task_tags(uuid, uuid[], uuid) from public, anon;
grant execute on function public.complete_task(uuid, timestamptz, uuid) to authenticated, service_role;
grant execute on function public.uncomplete_task(uuid, uuid) to authenticated, service_role;
grant execute on function public.set_task_tags(uuid, uuid[], uuid) to authenticated, service_role;

-- --- realtime -----------------------------------------------------------------
-- Tasks added from another tab, the dashboard widget or the MCP server show up
-- without a reload.
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['todos', 'todo_lists', 'tags', 'task_tags', 'recurrences'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;
