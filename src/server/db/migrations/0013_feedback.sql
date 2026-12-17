-- Feedback enviado pelo app. RLS ligado e sem políticas: só o servidor lê e grava
-- (a API REST já não tem acesso a tabelas novas, migration 0012).
CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"email" text,
	"context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_kind_check" CHECK ("feedback"."kind" in ('bug', 'idea', 'praise', 'other'))
);
--> statement-breakpoint
CREATE INDEX "feedback_user_created_idx" ON "feedback" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "feedback" ENABLE ROW LEVEL SECURITY;
