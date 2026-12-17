import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { JSONContent } from '@tiptap/react'

import type { Recurrence } from '@/features/tasks/recurrence'

/*
 * Fonte da verdade do banco. Os tipos de domínio das features derivam daqui
 * (typeof notes.$inferSelect) através da fachada em features/[feature]/types.ts.
 *
 * userId referencia auth.users.id (schema gerenciado pelo Supabase). Não declaramos
 * FK no Drizzle para não tentar gerenciar o schema auth; a integridade fica por conta
 * do filtro por userId na camada de servidor, com o RLS (auth.uid()) como segunda
 * barreira para acessos pelo SDK do Supabase.
 *
 * IDs nunca têm default: são gerados no cliente (src/lib/id.ts) para permitir criação
 * offline. Ver a seção "Sincronização" do README.
 */

export const folders = pgTable(
  'folders',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    name: text('name').notNull(),
    color: text('color').notNull().default('gray'),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [index('folders_user_position_idx').on(t.userId, t.position)]
)

export const notes = pgTable(
  'notes',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    folderId: uuid('folder_id').references(() => folders.id, { onDelete: 'set null' }),
    title: text('title').notNull().default(''),
    content: jsonb('content').$type<JSONContent>().notNull().default({}),
    // Texto puro extraído do content. Redundante de propósito: permite buscar no banco
    // sem parsear jsonb. Preenchido no servidor ao salvar.
    plainText: text('plain_text').notNull().default(''),
    wordCount: integer('word_count').notNull().default(0),
    isPinned: boolean('is_pinned').notNull().default(false),
    isFavorite: boolean('is_favorite').notNull().default(false),
    // Link público de leitura (/s/<token>). Null = não compartilhada. Gerado no cliente
    // (offline-first), aleatório (128 bits): quem não tem o link não chega à nota.
    shareToken: text('share_token'),
    // Lembrete: avisar em remindAt. remindedAt = quando o aviso saiu; o lembrete está
    // pendente enquanto remindAt existe e não foi avisado depois dele (ver reminders/).
    remindAt: timestamp('remind_at', { withTimezone: true }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    // Versão do conteúdo, incrementada a cada save. O cliente envia a versão em que a
    // edição se baseou; se o banco estiver em outra, houve edição concorrente (conflito).
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    // Última alteração de QUALQUER campo (trigger no banco, migration 0010). Base do sync
    // incremental: o cliente pede só o que mudou desde o último cursor.
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('notes_user_changed_idx').on(t.userId, t.changedAt),
    // Listagem padrão: notas de um usuario, mais recentes primeiro, exceto lixeira.
    index('notes_user_updated_idx')
      .on(t.userId, t.updatedAt.desc())
      .where(sql`${t.deletedAt} is null`),
    index('notes_user_folder_idx')
      .on(t.userId, t.folderId)
      .where(sql`${t.deletedAt} is null`),
    uniqueIndex('notes_share_token_idx').on(t.shareToken),
    // Busca dos lembretes vencidos (agendador de notificações).
    index('notes_remind_at_idx')
      .on(t.remindAt)
      .where(sql`${t.remindAt} is not null and ${t.deletedAt} is null`),
  ]
)

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    name: text('name').notNull(),
  },
  // Único sem diferenciar maiúsculas: "Work" e "work" são a mesma tag.
  (t) => [uniqueIndex('tags_user_name_idx').on(t.userId, sql`lower(${t.name})`)]
)

export const noteTags = pgTable(
  'note_tags',
  {
    noteId: uuid('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.noteId, t.tagId] })]
)

/**
 * Colunas do quadro de tarefas, criadas pelo usuário (como os buckets do Planner ou os
 * status do ClickUp). A categoria diz o que a coluna significa: mover uma tarefa para
 * uma coluna 'done' a conclui.
 */
export const taskColumns = pgTable(
  'task_columns',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    name: text('name').notNull(),
    color: text('color').notNull().default('gray'),
    category: text('category').$type<'todo' | 'doing' | 'done'>().notNull().default('todo'),
    position: doublePrecision('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('task_columns_user_idx').on(t.userId, t.position),
    check('task_columns_category_check', sql`${t.category} in ('todo', 'doing', 'done')`),
  ]
)

export type ChecklistItem = { id: string; text: string; done: boolean }

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    noteId: uuid('note_id').references(() => notes.id, { onDelete: 'set null' }),
    // Coluna do quadro. Sem coluna (ex.: a coluna foi apagada), a tarefa aparece na
    // primeira coluna da categoria do status.
    columnId: uuid('column_id').references(() => taskColumns.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    // 'task': tem prazo, atrasa e é concluída. 'event': acontece numa data/hora
    // (startAt → dueAt), não atrasa nem é concluído, e não aparece na lista/quadro.
    kind: text('kind').$type<'task' | 'event'>().notNull().default('task'),
    // Evento de dia inteiro (sem hora): startAt/dueAt ficam ao meio-dia, como os prazos.
    allDay: boolean('all_day').notNull().default(false),
    location: text('location').notNull().default(''),
    // Repetição ("toda semana", "todo mês no dia 10"…), validada pelo Zod. Tarefa: ao
    // concluir, vai para a próxima data. Evento: aparece em cada repetição.
    recurrence: jsonb('recurrence').$type<Recurrence>(),
    description: text('description').notNull().default(''),
    checklist: jsonb('checklist').$type<ChecklistItem[]>().notNull().default([]),
    // Soma das sessões de foco (Pomodoro) feitas nesta tarefa.
    focusMinutes: integer('focus_minutes').notNull().default(0),
    // Categoria da coluna ('todo' | 'doing' | 'done'), mantida em sincronia pelo servidor.
    status: text('status').$type<'todo' | 'doing' | 'done'>().notNull().default('todo'),
    // 0 sem, 1 baixa, 2 média, 3 alta, 4 urgente.
    priority: integer('priority').notNull().default(0),
    // Ordem dentro da coluna do quadro (fracionária: mover não renumera as outras).
    sortOrder: doublePrecision('sort_order').notNull().default(0),
    startAt: timestamp('start_at', { withTimezone: true }),
    dueAt: timestamp('due_at', { withTimezone: true }),
    // Lembrete, como nas notas.
    remindAt: timestamp('remind_at', { withTimezone: true }),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    // Como em notes: mantido por trigger, base do sync incremental.
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('tasks_user_idx').on(t.userId),
    index('tasks_user_changed_idx').on(t.userId, t.changedAt),
    index('tasks_user_due_idx')
      .on(t.userId, t.dueAt)
      .where(sql`${t.deletedAt} is null`),
    index('tasks_remind_at_idx')
      .on(t.remindAt)
      .where(sql`${t.remindAt} is not null and ${t.deletedAt} is null`),
    check('tasks_status_check', sql`${t.status} in ('todo', 'doing', 'done')`),
    check('tasks_kind_check', sql`${t.kind} in ('task', 'event')`),
    check('tasks_priority_check', sql`${t.priority} between 0 and 4`),
  ]
)

/**
 * Automações simples das tarefas ("quando X, então Y"). Gatilho e ação são JSON
 * validados pelo Zod em features/tasks/automations.
 */
export const taskAutomations = pgTable(
  'task_automations',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    trigger: jsonb('trigger').$type<Record<string, unknown>>().notNull(),
    action: jsonb('action').$type<Record<string, unknown>>().notNull(),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('task_automations_user_idx').on(t.userId)]
)

/** Sessões de foco (Pomodoro) concluídas. */
export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    minutes: integer('minutes').notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('focus_sessions_user_ended_idx').on(t.userId, t.endedAt),
    check('focus_sessions_minutes_check', sql`${t.minutes} between 1 and 240`),
  ]
)

/**
 * Pagamentos avulsos (Pix) já creditados, um por sessão de checkout do Stripe. Inserir
 * aqui antes de somar o período torna o crédito idempotente: o mesmo pagamento entregue
 * duas vezes pelo webhook (inclusive ao mesmo tempo) soma uma vez só.
 */
export const billingGrants = pgTable('billing_grants', {
  sessionId: text('session_id').primaryKey(),
  userId: uuid('user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Feedback enviado pelo app (Configurações › Enviar feedback). Lido pelo dono no painel
 * do Supabase (Table Editor). O e-mail só é guardado quando a pessoa aceita resposta.
 */
export const feedback = pgTable(
  'feedback',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    kind: text('kind').$type<'bug' | 'idea' | 'praise' | 'other'>().notNull(),
    message: text('message').notNull(),
    email: text('email'),
    // Onde a pessoa estava e com qual navegador (ajuda a reproduzir bugs).
    context: jsonb('context').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('feedback_user_created_idx').on(t.userId, t.createdAt),
    check('feedback_kind_check', sql`${t.kind} in ('bug', 'idea', 'praise', 'other')`),
  ]
)

/**
 * Aparelhos que aceitaram notificações (Web Push). Um por navegador/app instalado; o
 * endpoint é único. Removido quando o serviço de push diz que expirou (404/410).
 */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull(),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('push_subscriptions_endpoint_idx').on(t.endpoint), index('push_subscriptions_user_idx').on(t.userId)]
)

/**
 * Preferências do usuário que acompanham a conta (aparência). Um JSON validado pelo
 * Zod em features/appearance: novas opções não exigem migration.
 */
export const userPreferences = pgTable('user_preferences', {
  userId: uuid('user_id').primaryKey(),
  appearance: jsonb('appearance').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Pro de cortesia (dono, amigos, parceiros): liberado pelo e-mail, sem pagamento e sem
 * passar pelo Stripe. Gerenciado no SQL Editor do Supabase (ver README). Vale só para
 * e-mail confirmado; sem expires_at, não expira. Dá para liberar antes de a pessoa criar
 * a conta. E-mail sempre em minúsculas (a restrição recusa o resto).
 */
export const proGrants = pgTable(
  'pro_grants',
  {
    email: text('email').primaryKey(),
    note: text('note').notNull().default(''),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('pro_grants_email_lowercase', sql`${t.email} = lower(btrim(${t.email}))`)]
)

/*
 * Agnóstica ao gateway de propósito. externalId + provider guardam a referência de
 * quem processa o pagamento; a escolha do gateway não força migração.
 */
export const subscriptions = pgTable('subscriptions', {
  userId: uuid('user_id').primaryKey(),
  status: text('status').notNull().default('inactive'),
  plan: text('plan').notNull().default('free'),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  provider: text('provider'),
  // Stripe: id da assinatura (cartão, "sub_…") ou da sessão de checkout que pagou o
  // período (Pix, "cs_…"). customerId abre o portal de cobrança (trocar cartão, cancelar).
  externalId: text('external_id'),
  customerId: text('customer_id'),
})
