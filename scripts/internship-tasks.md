# Internship tracker scheduled task

One Claude scheduled task (12:43 PM and 8:43 PM Indianapolis) keeps the tracker in step with email and OneDrive. It
holds no key: it reaches the database through the Supabase connector. Its two jobs:

## Email response scan

Reads company emails in Gmail and Purdue Outlook and records them with `internship_record_responses`. The function
decides what moves a card, so the task only has to classify and match. Safe to rerun: a message is recorded once.

Item fields: `message_id` (`gmail:<id>` or `outlook:<id>`), `company`, `role_title`, `kind` (`confirmation`,
`rejection`, `assessment`, `interview`, `offer`, `other`), `summary` (one plain sentence, no codes or links),
`email_url` (https), `received_at` (ISO), `application_id` (only when the match is certain), and when stated: `due_at`
(adds a task), `interview_at` + `interview_type` (adds the interview), `create_card` (confirmation with no card).

## Tailored resume copy (OneDrive)

Tailor starts a separate task, "Tailored resume to OneDrive", through its API trigger; the twice-daily task retries what
it missed. It has to be a Claude Code task (chat tasks have no API trigger), and its cloud environment must allow
`www.stephenonochie.com`. Both take `internship_documents` rows with a `sync_token` and a `.pdf` label, download
`https://www.stephenonochie.com/api/internship/resume-file?t=<sync_token>`, upload to `Career/Tailored Resumes` under
`label` (`replace` when `replaces_synced`, else `rename`), then set `sync_token = null, synced_at = now()` and
`external_url` to the file's web link.
