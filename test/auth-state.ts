/** Usuário "logado" nas actions durante os testes (ver test/setup.ts). */
export const authState: { userId: string | null; metadata: Record<string, unknown> } = {
  userId: null,
  metadata: {},
}

export function signInAs(userId: string | null, metadata: Record<string, unknown> = {}) {
  authState.userId = userId
  authState.metadata = metadata
}
