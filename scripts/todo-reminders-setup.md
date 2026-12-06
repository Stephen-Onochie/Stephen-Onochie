# Todo push reminders: setup

Due reminders that arrive with the tab closed. The code is inert until the
steps below are done; until then the Todo page keeps its in-tab reminders.

## 1. Keys (Vercel env, Production)

Generate a VAPID key pair once:

```bash
npx web-push generate-vapid-keys
```

| Variable | Value |
|----------|-------|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | the public key |
| `VAPID_PRIVATE_KEY` | the private key |
| `VAPID_SUBJECT` | optional, `mailto:` address or site URL push services can contact |

`CRON_SECRET` is already set and is reused. Redeploy so the public key is
built into the client.

## 2. Database

Apply `supabase/migrations/20261206130000_todo_push_reminders.sql`
(`push_subscriptions` table, `todos.reminded_at`).

## 3. Subscribe a browser

Open `/apps/todo` and press "Enable due reminders" (or "Get reminders with the
tab closed" if notifications were already allowed). Do it once per browser. On
an iPhone the site must first be added to the Home Screen.

## 4. Schedule the sender

`GET /api/cron/todo-reminders` with `Authorization: Bearer <CRON_SECRET>` sends
whatever has come due and not been reminded. It needs to run every few minutes.
Vercel Hobby crons run at most daily, so use one of:

- **Supabase pg_cron + pg_net** (both extensions are currently off for this
  project; enable them under Database → Extensions), then:

  ```sql
  select cron.schedule(
    'todo-reminders', '*/5 * * * *',
    $$ select net.http_get(
         url := 'https://www.stephenonochie.com/api/cron/todo-reminders',
         headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
       ) $$
  );
  ```

- **Vercel Pro**: add `{ "path": "/api/cron/todo-reminders", "schedule": "*/5 * * * *" }`
  to `vercel.json`.

Use the `www` host: the apex answers with a redirect.

A reminder goes out once per due time (re-dating a task re-arms it). Date-only
tasks (stored as 23:59) are skipped. A due time missed by more than 6 hours is
not replayed.
