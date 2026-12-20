CREATE TABLE public.reading_progress (
  sync_code TEXT PRIMARY KEY,
  active TEXT NOT NULL DEFAULT 'exam800',
  pos JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at BIGINT NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE ON public.reading_progress TO anon;
ALTER TABLE public.reading_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY progress_select_anon ON public.reading_progress FOR SELECT TO anon USING (true);
CREATE POLICY progress_insert_anon ON public.reading_progress FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY progress_update_anon ON public.reading_progress FOR UPDATE TO anon USING (true) WITH CHECK (true);
