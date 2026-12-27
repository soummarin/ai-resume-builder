ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'assessment' AFTER 'interview';
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS resume_version text;