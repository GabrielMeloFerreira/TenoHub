import 'server-only'

import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm'

import { db } from '@/server/db'
import { folders, notes } from '@/server/db/schema'
import type { Note } from '../types'

/*
 * Leituras de notas. Recebem o userId já autenticado (quem chama — página, rota ou
 * action — é responsável por autenticar), o que deixa as queries fáceis de testar.
 */

/** Notas ativas do usuário, mais recentes primeiro. */
export function listNotes(userId: string): Promise<Note[]> {
  return db
    .select()
    .from(notes)
    .where(and(eq(notes.userId, userId), isNull(notes.deletedAt)))
    .orderBy(desc(notes.updatedAt))
}

/** Notas na lixeira, excluídas mais recentemente primeiro. */
export function listTrashedNotes(userId: string): Promise<Note[]> {
  return db
    .select()
    .from(notes)
    .where(and(eq(notes.userId, userId), isNotNull(notes.deletedAt)))
    .orderBy(desc(notes.deletedAt))
}

export async function getNoteForUser(userId: string, id: string): Promise<Note | null> {
  const [note] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), eq(notes.userId, userId)))
    .limit(1)
  return note ?? null
}

/**
 * Nota compartilhada pelo link (página pública /s/<token>). Sem usuário: quem tem o
 * token lê. Nota na lixeira deixa de abrir.
 */
export async function getSharedNote(token: string) {
  const [note] = await db
    .select({
      userId: notes.userId,
      title: notes.title,
      content: notes.content,
      plainText: notes.plainText,
      updatedAt: notes.updatedAt,
    })
    .from(notes)
    .where(and(eq(notes.shareToken, token), isNull(notes.deletedAt)))
    .limit(1)
  return note ?? null
}

/** A pasta existe e é do usuário? Usado antes de colocar uma nota nela. */
export async function folderBelongsTo(userId: string, folderId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.userId, userId), isNull(folders.deletedAt)))
    .limit(1)
  return Boolean(row)
}

/** A nota existe e é do usuário (na lixeira ou não)? */
export async function noteBelongsTo(userId: string, noteId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: notes.id })
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)))
    .limit(1)
  return Boolean(row)
}
