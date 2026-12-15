'use server'

import { and, eq, isNotNull, sql } from 'drizzle-orm'
import type { JSONContent } from '@tiptap/react'

import { imageIdsIn, removeUnusedImages } from '@/features/images/server/storage'
import { fail, ok, parseInput, type ActionFailure, type ActionResult } from '@/lib/action-result'
import { deepEqual } from '@/lib/deep-equal'
import { requireUser } from '@/server/auth'
import { db } from '@/server/db'
import { notes } from '@/server/db/schema'
import type { Note } from '../types'
import { countWords, extractPlainText, titleFromDoc } from '../utils'
import { folderBelongsTo, getNoteForUser } from './queries'
import {
  createNoteSchema,
  moveNoteSchema,
  noteIdSchema,
  setNoteFlagsSchema,
  setNoteReminderSchema,
  setNoteShareSchema,
  updateNoteContentSchema,
  type CreateNoteInput,
  type MoveNoteInput,
  type NoteIdInput,
  type SetNoteFlagsInput,
  type SetNoteReminderInput,
  type SetNoteShareInput,
  type UpdateNoteContentInput,
} from './schema'

/*
 * Escritas de notas. Todas autenticam (requireUser) e filtram por userId: o id vem do
 * cliente e nunca é confiável sozinho.
 *
 * Atenção: toda função exportada de um arquivo 'use server' vira um endpoint público.
 * Helpers que recebem userId ficam em queries.ts (server-only), nunca aqui.
 */

// Título e campos de busca são derivados do documento, no servidor, ao salvar.
function derivedFields(content: JSONContent) {
  const plainText = extractPlainText(content)
  return { title: titleFromDoc(content), plainText, wordCount: countWords(plainText) }
}

const NOTE_NOT_FOUND = 'Nota não encontrada.'

export async function createNote(input: CreateNoteInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(createNoteSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, content, folderId } = parsed.data

  // Pasta inválida (ex.: excluída em outro dispositivo enquanto esta nota era criada
  // offline) não impede a criação: a nota fica sem pasta em vez de se perder.
  const safeFolderId = folderId && (await folderBelongsTo(user.id, folderId)) ? folderId : null

  // Insert idempotente: o id vem do cliente, então um retry da fila offline reenvia o
  // mesmo createNote. DO NOTHING (e não DO UPDATE) porque um retry atrasado não pode
  // sobrescrever edições feitas depois, nem a nota de outra pessoa.
  await db
    .insert(notes)
    .values({ id, userId: user.id, folderId: safeFolderId, content, ...derivedFields(content) })
    .onConflictDoNothing({ target: notes.id })

  return ok()
}

export type UpdateNoteContentResult =
  | ActionResult<{ version: number; updatedAt: Date }>
  | (ActionFailure & { code: 'conflict'; current: Note })

/**
 * Salva o conteúdo só se a nota ainda estiver na versão em que a edição se baseou.
 * Se outra sessão salvou antes, devolve `conflict` com a versão atual para o cliente
 * decidir (ele guarda a versão local como cópia, sem perder nada).
 */
export async function updateNoteContent(
  input: UpdateNoteContentInput
): Promise<UpdateNoteContentResult> {
  const user = await requireUser()
  const parsed = parseInput(updateNoteContentSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, baseVersion, content } = parsed.data

  const [saved] = await db
    .update(notes)
    .set({
      content,
      ...derivedFields(content),
      version: sql`${notes.version} + 1`,
      updatedAt: new Date(),
    })
    .where(and(eq(notes.id, id), eq(notes.userId, user.id), eq(notes.version, baseVersion)))
    .returning({ version: notes.version, updatedAt: notes.updatedAt })

  if (saved) return ok(saved)

  const current = await getNoteForUser(user.id, id)
  if (!current) return fail('not_found', NOTE_NOT_FOUND)

  // Mesmo conteúdo já salvo (ex.: retry de um save que deu certo mas cuja resposta se
  // perdeu): não é conflito, só adota a versão do servidor.
  if (deepEqual(current.content, content)) {
    return ok({ version: current.version, updatedAt: current.updatedAt })
  }

  return {
    ...fail('conflict', 'A nota foi alterada em outro dispositivo.'),
    code: 'conflict',
    current,
  }
}

/** Favorito e fixada. Não mexem na versão: não são conteúdo e não geram conflito. */
export async function setNoteFlags(input: SetNoteFlagsInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(setNoteFlagsSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, isFavorite, isPinned } = parsed.data

  const [row] = await db
    .update(notes)
    .set({ isFavorite, isPinned })
    .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
    .returning({ id: notes.id })

  return row ? ok() : fail('not_found', NOTE_NOT_FOUND)
}

/**
 * Liga (token novo) ou desliga (null) o link público de leitura. Idempotente: reenviar
 * o mesmo token não muda nada. Não mexe na versão (não é conteúdo).
 */
export async function setNoteShare(input: SetNoteShareInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(setNoteShareSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, shareToken } = parsed.data

  try {
    const [row] = await db
      .update(notes)
      .set({ shareToken })
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
      .returning({ id: notes.id })
    return row ? ok() : fail('not_found', NOTE_NOT_FOUND)
  } catch (e) {
    // Token repetido (índice único): na prática impossível com 128 bits aleatórios.
    // O Drizzle embrulha o erro do Postgres: o código vem em `cause`.
    const code = (e as { code?: string; cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code
    if (code === '23505') return fail('invalid', 'Não foi possível criar o link. Tente de novo.')
    throw e
  }
}

/**
 * Marca (ou remove) o lembrete da nota. Um horário novo volta a valer mesmo que o
 * anterior já tenha avisado (remindedAt zera). Não mexe na versão nem em updatedAt.
 */
export async function setNoteReminder(input: SetNoteReminderInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(setNoteReminderSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, remindAt } = parsed.data

  const [row] = await db
    .update(notes)
    .set({ remindAt, remindedAt: null })
    .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
    .returning({ id: notes.id })
  return row ? ok() : fail('not_found', NOTE_NOT_FOUND)
}

export async function moveNote(input: MoveNoteInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(moveNoteSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, folderId } = parsed.data

  // Sem esta checagem daria para colocar uma nota na pasta de outro usuário.
  if (folderId && !(await folderBelongsTo(user.id, folderId))) {
    return fail('not_found', 'Pasta não encontrada.')
  }

  const [row] = await db
    .update(notes)
    .set({ folderId })
    .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
    .returning({ id: notes.id })

  return row ? ok() : fail('not_found', NOTE_NOT_FOUND)
}

/** Move para a lixeira (soft delete). Idempotente. */
export async function trashNote(input: NoteIdInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(noteIdSchema, input)
  if (!parsed.success) return parsed.failure

  const [row] = await db
    .update(notes)
    .set({ deletedAt: sql`coalesce(${notes.deletedAt}, now())` })
    .where(and(eq(notes.id, parsed.data.id), eq(notes.userId, user.id)))
    .returning({ id: notes.id })

  return row ? ok() : fail('not_found', NOTE_NOT_FOUND)
}

export async function restoreNote(input: NoteIdInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(noteIdSchema, input)
  if (!parsed.success) return parsed.failure

  const [row] = await db
    .update(notes)
    .set({ deletedAt: null })
    .where(and(eq(notes.id, parsed.data.id), eq(notes.userId, user.id)))
    .returning({ id: notes.id })

  return row ? ok() : fail('not_found', NOTE_NOT_FOUND)
}

/** Apaga de vez uma nota que já está na lixeira. Idempotente. */
export async function deleteNoteForever(input: NoteIdInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(noteIdSchema, input)
  if (!parsed.success) return parsed.failure

  const deleted = await db
    .delete(notes)
    .where(
      and(eq(notes.id, parsed.data.id), eq(notes.userId, user.id), isNotNull(notes.deletedAt))
    )
    .returning({ content: notes.content })
  // As imagens da nota saem do Storage junto (se nenhuma outra nota as usa).
  await removeUnusedImages(user.id, imageIdsIn(deleted.map((r) => r.content)))
  return ok()
}

export async function emptyTrash(): Promise<ActionResult> {
  const user = await requireUser()
  const deleted = await db
    .delete(notes)
    .where(and(eq(notes.userId, user.id), isNotNull(notes.deletedAt)))
    .returning({ content: notes.content })
  await removeUnusedImages(user.id, imageIdsIn(deleted.map((r) => r.content)))
  return ok()
}

