-- Segurança.
--
-- 1) Fecha a API REST do Supabase (PostgREST) para as tabelas do app. A chave anônima é
--    pública, então qualquer usuário logado podia chamar /rest/v1/<tabela> direto: o RLS
--    era a única barreira, e a política de `subscriptions` deixava a pessoa criar a
--    própria assinatura Pro sem pagar. O app só usa o Supabase para login e Storage; os
--    dados passam pelo servidor (Drizzle). Os papéis anon/authenticated perdem acesso às
--    tabelas, às de agora e às futuras. O RLS continua ligado como segunda barreira.
-- 2) `subscriptions`: o dono só lê (quem grava é o webhook do Stripe, pelo servidor).
-- 3) billing_grants: pagamentos Pix já creditados (idempotência do webhook).
-- 4) Storage: no máximo 1000 imagens por usuário (antes era ilimitado).
--
-- Fora do Supabase (testes/CI) os papéis e o schema storage podem não existir: pula.
CREATE TABLE "billing_grants" (
	"session_id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "billing_grants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "subscriptions_owner" ON "subscriptions";--> statement-breakpoint
CREATE POLICY "subscriptions_read_own" ON "subscriptions"
  FOR SELECT USING (auth.uid() = user_id);--> statement-breakpoint
ALTER FUNCTION tenohub_touch_changed_at() SET search_path = '';--> statement-breakpoint
REVOKE ALL ON FUNCTION tenohub_touch_changed_at() FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
  ELSE
    RAISE NOTICE 'Papéis anon/authenticated inexistentes (fora do Supabase): nada a revogar.';
  END IF;
END
$$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage') THEN
    RAISE NOTICE 'Schema storage inexistente (fora do Supabase): limite de imagens não criado.';
    RETURN;
  END IF;

  -- Fora do schema public: não aparece na API REST.
  CREATE SCHEMA IF NOT EXISTS tenohub_private;
  CREATE OR REPLACE FUNCTION tenohub_private.note_image_count(uid uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
    AS $fn$
      SELECT count(*)::integer FROM storage.objects
      WHERE bucket_id = 'note-images' AND (storage.foldername(name))[1] = uid::text
    $fn$;
  REVOKE ALL ON FUNCTION tenohub_private.note_image_count(uuid) FROM PUBLIC;
  GRANT USAGE ON SCHEMA tenohub_private TO authenticated;
  GRANT EXECUTE ON FUNCTION tenohub_private.note_image_count(uuid) TO authenticated;

  DROP POLICY IF EXISTS "note_images_insert_own" ON storage.objects;
  CREATE POLICY "note_images_insert_own" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
      bucket_id = 'note-images'
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
      AND tenohub_private.note_image_count((SELECT auth.uid())) < 1000
    );
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE WARNING 'Sem permissão para alterar o Storage: crie o limite de imagens pelo SQL Editor (ver README › Imagens).';
END
$$;
