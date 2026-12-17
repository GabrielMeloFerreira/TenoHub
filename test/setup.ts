import { vi } from 'vitest'

/*
 * O login de verdade é do Supabase. Nos testes, `@/server/auth` devolve o usuário de
 * authState (signInAs). Sem usuário, requireUser falha como o redirect do Next.
 */
vi.mock('@/server/auth', async () => {
  const { authState } = await import('./auth-state')
  const current = () => (authState.userId ? { id: authState.userId, user_metadata: authState.metadata } : null)
  return {
    getCurrentUser: async () => current(),
    requireUser: async () => {
      const user = current()
      if (!user) throw new Error('NEXT_REDIRECT /login')
      return user
    },
  }
})
