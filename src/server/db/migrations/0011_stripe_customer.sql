-- Stripe: cliente do assinante (portal de cobrança para trocar cartão e cancelar).
ALTER TABLE "subscriptions" ADD COLUMN "customer_id" text;