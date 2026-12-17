# Todo reminders

Open `/apps/todo` and press **Turn on reminders for this device**, once per
browser. On an iPhone or iPad, add the site to the Home Screen first and open it
from there; iOS only allows notifications for installed sites.

The first press creates the Web Push keys (Supabase Vault) and the
`todo-reminders` pg_cron job. Nothing to set in Vercel.

- The job runs every minute but only calls the site when a task with a time has
  come due and not been reminded.
- A reminder goes out once per due time; moving a task re-arms it. Tasks with a
  day but no time (stored as 23:59) are skipped. A due time missed by more than
  6 hours is not replayed.
- Turn it off for good: `select cron.unschedule('todo-reminders');`
