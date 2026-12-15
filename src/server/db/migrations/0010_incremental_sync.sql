-- Sync incremental: changed_at marca a última alteração de qualquer campo de notes e
-- tasks. Mantido por trigger (pega toda escrita, inclusive as do agendador de lembretes),
-- para o cliente buscar só o que mudou desde o último cursor (GET /api/notes?sync=1&since=).
ALTER TABLE "notes" ADD COLUMN "changed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "changed_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "notes_user_changed_idx" ON "notes" USING btree ("user_id","changed_at");--> statement-breakpoint
CREATE INDEX "tasks_user_changed_idx" ON "tasks" USING btree ("user_id","changed_at");--> statement-breakpoint
CREATE OR REPLACE FUNCTION tenohub_touch_changed_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.changed_at := now();
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER notes_touch_changed_at BEFORE UPDATE ON "notes"
  FOR EACH ROW EXECUTE FUNCTION tenohub_touch_changed_at();--> statement-breakpoint
CREATE TRIGGER tasks_touch_changed_at BEFORE UPDATE ON "tasks"
  FOR EACH ROW EXECUTE FUNCTION tenohub_touch_changed_at();
