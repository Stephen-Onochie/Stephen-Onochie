-- Internship Tracker — "Clear all" on the Expired tab.
-- Cleared rows are hidden everywhere but kept (not deleted) so their dedupe
-- keys still stop the ingestion scan from re-adding the same postings.

alter table public.internship_applications
  add column if not exists expiry_cleared_at timestamptz;
