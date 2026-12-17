-- Compartilhar nota por link: token aleatório (gerado no cliente) que abre /s/<token>
-- só para leitura. Null = nota não compartilhada.
ALTER TABLE "notes" ADD COLUMN "share_token" text;--> statement-breakpoint
CREATE UNIQUE INDEX "notes_share_token_idx" ON "notes" USING btree ("share_token");