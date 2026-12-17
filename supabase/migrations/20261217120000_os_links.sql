-- 1. A task can link back to the mini app it came from.
-- 2. Reminder keys live in Supabase Vault and the schedule in pg_cron, so
--    turning reminders on is one button instead of three Vercel variables.

alter table public.todos add column if not exists link text
  check (link is null or link ~ '^/apps(/|$)');

-- Same function as 20261206120000, with `link` copied to the next occurrence.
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
          parent_task_id, recurrence_id, source, spawned_from, link
        ) values (
          p_user_id, v_task.list_id, v_task.title, v_task.notes, p_next_due,
          v_task.priority, v_task.position, v_task.parent_task_id,
          v_task.recurrence_id, 'auto', p_task_id, v_task.link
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

-- --- reminder config (service role only) ---------------------------------------
create or replace function public.todo_push_config()
returns table (public_key text, private_key text, cron_secret text)
language sql
security definer
set search_path = ''
as $$
  select
    max(decrypted_secret) filter (where name = 'todo_push_vapid_public'),
    max(decrypted_secret) filter (where name = 'todo_push_vapid_private'),
    max(decrypted_secret) filter (where name = 'todo_push_cron_secret')
  from vault.decrypted_secrets
  where name in ('todo_push_vapid_public', 'todo_push_vapid_private', 'todo_push_cron_secret')
$$;

-- Stores the keys once (existing keys are never replaced, since every
-- subscribed browser is tied to them) and schedules the sender. The job only
-- calls the site when something timed has come due and not been reminded, so a
-- quiet minute costs nothing. 23:59 marks a task with no time of its own.
create or replace function public.todo_push_setup(p_public text, p_private text, p_cron_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('todo_push_setup'));
  if not exists (select 1 from vault.secrets where name = 'todo_push_vapid_private') then
    perform vault.create_secret(p_public, 'todo_push_vapid_public', 'Todo reminders: VAPID public key');
    perform vault.create_secret(p_private, 'todo_push_vapid_private', 'Todo reminders: VAPID private key');
    perform vault.create_secret(p_cron_secret, 'todo_push_cron_secret', 'Todo reminders: pg_cron to site');
  end if;

  perform cron.schedule('todo-reminders', '* * * * *', $job$
    select net.http_get(
      url := 'https://www.stephenonochie.com/api/cron/todo-reminders',
      headers := jsonb_build_object('Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets where name = 'todo_push_cron_secret'
      )),
      timeout_milliseconds := 20000
    )
    where exists (select 1 from public.push_subscriptions)
      and exists (
        select 1 from public.todos t
        where not t.completed
          and t.due_at <= now()
          and t.due_at > now() - interval '6 hours'
          and (t.reminded_at is null or t.reminded_at < t.due_at)
          and to_char(t.due_at at time zone 'America/New_York', 'HH24:MI') <> '23:59'
      )
  $job$);
end;
$$;

revoke all on function public.todo_push_config() from public, anon, authenticated;
revoke all on function public.todo_push_setup(text, text, text) from public, anon, authenticated;
grant execute on function public.todo_push_config() to service_role;
grant execute on function public.todo_push_setup(text, text, text) to service_role;

-- --- Home Assistant connection (Dorm OS) ---------------------------------------
-- {"url","token"} as JSON, encrypted in Vault, read only by the server route.
create or replace function public.home_assistant_config_get()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'home_assistant_config' limit 1
$$;

create or replace function public.home_assistant_config_set(p_config text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'home_assistant_config';
  if v_id is null then
    perform vault.create_secret(p_config, 'home_assistant_config', 'Dorm OS: Home Assistant URL and token');
  else
    perform vault.update_secret(v_id, p_config);
  end if;
end;
$$;

revoke all on function public.home_assistant_config_get() from public, anon, authenticated;
revoke all on function public.home_assistant_config_set(text) from public, anon, authenticated;
grant execute on function public.home_assistant_config_get() to service_role;
grant execute on function public.home_assistant_config_set(text) to service_role;
