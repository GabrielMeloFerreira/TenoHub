import 'server-only'

import { headers } from 'next/headers'

/**
 * URL base do site para links que saem do app (e-mails, retorno do OAuth e do checkout).
 *
 * Prioriza NEXT_PUBLIC_SITE_URL: o header Origin vem do cliente. O fallback para o Origin
 * serve ao desenvolvimento local sem a variável.
 */
export async function siteUrl() {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '')
  if (fromEnv) return fromEnv
  const h = await headers()
  return h.get('origin') ?? ''
}
