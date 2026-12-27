# Internship tracker scheduled tasks

Two Claude scheduled tasks keep the tracker in step with email and OneDrive. They hold no key: both reach the
database through the Supabase connector. To change one, edit it in Claude's scheduled tasks and update this file.

## Email response scan (twice a day)

Reads company emails in Gmail and Purdue Outlook and records them with `internship_record_responses`. The function
decides what moves a card, so the task only has to classify and match. Safe to rerun: a message is recorded once.

Item fields: `message_id` (`gmail:<id>` or `outlook:<id>`), `company`, `role_title`, `kind` (`confirmation`,
`rejection`, `assessment`, `interview`, `offer`, `other`), `summary` (one plain sentence, no codes or links),
`email_url` (https), `received_at` (ISO), `application_id` (only when the match is certain).

## Tailored resume copy (OneDrive)

Finds `internship_documents` rows with a `sync_token`, downloads each from
`https://www.stephenonochie.com/api/internship/resume-file?t=<sync_token>`, uploads it to
`Career/Tailored Resumes` under its `label`, then sets `sync_token = null, synced_at = now()`.
