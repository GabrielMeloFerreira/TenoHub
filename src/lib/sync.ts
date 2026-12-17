/*
 * Sync incremental das listas grandes (notas e tarefas).
 *
 * O primeiro fetch de cada sessão traz a lista inteira e um cursor (hora do banco). Os
 * seguintes (voltar para a aba, a cada poucos segundos) pedem só o que mudou desde o
 * cursor — inclusive o que foi excluído (`deletedAt`), que sai da lista. O servidor
 * manda também quantos registros ativos existem: se a lista local não bater (ex.: uma
 * nota apagada de vez enquanto este aparelho estava offline), recarrega tudo. E, por
 * garantia, recarrega tudo de tempos em tempos.
 */

export type SyncPage<T> = {
  rows: T[]
  /** Registros ativos (não excluídos) no servidor. */
  total: number
  /** Próximo `since` (hora do banco, já com uma margem de sobreposição). */
  cursor: Date
  /** true = `rows` é a lista inteira; false = só o que mudou. */
  full: boolean
}

/** Recarga completa de segurança, mesmo com o cursor em dia. */
const FULL_EVERY_MS = 30 * 60 * 1000

type Cursor = { since: Date; fullAt: number }
const cursors = new Map<string, Cursor>()

/** `since` para o próximo fetch, ou null quando é hora de uma recarga completa. */
export function nextSince(key: string, now = Date.now()): Date | null {
  const cursor = cursors.get(key)
  if (!cursor || now - cursor.fullAt > FULL_EVERY_MS) return null
  return cursor.since
}

export function saveCursor(key: string, page: Pick<SyncPage<unknown>, 'cursor' | 'full'>, now = Date.now()) {
  const previous = cursors.get(key)
  cursors.set(key, { since: page.cursor, fullAt: page.full || !previous ? now : previous.fullAt })
}

/** Ao sair da conta: o próximo usuário começa do zero. */
export function resetSyncCursors() {
  cursors.clear()
}

export function syncUrl(path: string, since: Date | null) {
  return since ? `${path}?sync=1&since=${encodeURIComponent(since.toISOString())}` : `${path}?sync=1`
}

/**
 * Aplica o que mudou no servidor à lista local. Registros com escrita local pendente
 * ficam como estão (inclusive ausentes, se foram apagados aqui); excluídos no servidor
 * saem; o resto é atualizado ou entra. `preferLocal` decide casos em que a versão local
 * é mais nova que a lida (ex.: nota com `version` maior).
 */
export function applyDelta<T extends { id: string; deletedAt: Date | string | null }>(
  local: T[],
  changed: T[],
  keepLocal: (id: string) => boolean,
  preferLocal: (mine: T, remote: T) => boolean = () => false
): T[] {
  const byId = new Map(local.map((item) => [item.id, item]))
  for (const remote of changed) {
    if (keepLocal(remote.id)) continue
    const mine = byId.get(remote.id)
    if (remote.deletedAt) {
      byId.delete(remote.id)
      continue
    }
    if (mine && preferLocal(mine, remote)) continue
    byId.set(remote.id, remote)
  }
  return [...byId.values()]
}
