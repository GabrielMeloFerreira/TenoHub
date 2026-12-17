/** Usuário "logado" nas actions durante os testes (ver test/setup.ts). */
export const authState: {
  userId: string | null
  metadata: Record<string, unknown>
  email: string | null
  emailConfirmed: boolean
} = {
  userId: null,
  metadata: {},
  email: null,
  emailConfirmed: true,
}

export function signInAs(
  userId: string | null,
  metadata: Record<string, unknown> = {},
  { email = null, confirmed = true }: { email?: string | null; confirmed?: boolean } = {}
) {
  authState.userId = userId
  authState.metadata = metadata
  authState.email = email
  authState.emailConfirmed = confirmed
}
