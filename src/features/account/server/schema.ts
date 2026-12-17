import { z } from 'zod'

export const FEEDBACK_KINDS = ['bug', 'idea', 'praise', 'other'] as const
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]

export const FEEDBACK_MAX = 2000
/** Envios por pessoa por hora (evita spam no banco). */
export const FEEDBACK_PER_HOUR = 5

export const feedbackSchema = z.object({
  id: z.uuid(),
  kind: z.enum(FEEDBACK_KINDS, { error: 'Escolha o tipo.' }),
  message: z
    .string()
    .trim()
    .min(5, 'Escreva um pouco mais (pelo menos 5 letras).')
    .max(FEEDBACK_MAX, `No máximo ${FEEDBACK_MAX} caracteres.`),
  allowContact: z.boolean(),
  context: z
    .object({
      screen: z.string().max(40).optional(),
      userAgent: z.string().max(400).optional(),
      viewport: z.string().max(20).optional(),
    })
    .default({}),
})

export type FeedbackInput = z.input<typeof feedbackSchema>

export const DELETE_CONFIRMATION = 'EXCLUIR'
export const deleteAccountSchema = z.object({ confirm: z.literal(DELETE_CONFIRMATION, { error: 'Confirmação inválida.' }) })
