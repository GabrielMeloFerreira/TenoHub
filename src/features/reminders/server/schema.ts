import { z } from 'zod'

import { isPushEndpoint } from '../push-hosts'

export const reminderRefSchema = z.object({
  kind: z.enum(['note', 'task']),
  id: z.uuid(),
  /** O horário que o aparelho viu: se mudou desde então, é outro lembrete. */
  remindAt: z.date(),
})

export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .max(2000)
    .refine(isPushEndpoint, 'Endereço de notificação inválido.'),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
})

export const pushEndpointSchema = z.object({ endpoint: z.string().min(1).max(2000) })

export type ReminderRef = z.input<typeof reminderRefSchema>
export type PushSubscriptionInput = z.input<typeof pushSubscriptionSchema>
