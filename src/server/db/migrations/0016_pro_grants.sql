-- Pro de cortesia (dono e amigos), liberado pelo e-mail. RLS ligado e sem políticas: só o
-- servidor lê (a API REST já não tem acesso a tabelas novas, migration 0012).
CREATE TABLE "pro_grants" (
	"email" text PRIMARY KEY NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pro_grants_email_lowercase" CHECK ("pro_grants"."email" = lower(btrim("pro_grants"."email")))
);
--> statement-breakpoint
ALTER TABLE "pro_grants" ENABLE ROW LEVEL SECURITY;
