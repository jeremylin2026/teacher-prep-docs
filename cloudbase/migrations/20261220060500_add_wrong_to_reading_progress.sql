ALTER TABLE public.reading_progress ADD COLUMN IF NOT EXISTS wrong JSONB NOT NULL DEFAULT '{}'::jsonb;
