import { z } from 'zod'

export const reminderRefSchema = z.object({
  kind: z.enum(['note', 'task']),
  id: z.uuid(),
  /** O horário que o aparelho viu: se mudou desde então, é outro lembrete. */
  remindAt: z.date(),
})

export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/, error: 'Endereço de notificação inválido.' }).max(2000),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
})

export const pushEndpointSchema = z.object({ endpoint: z.string().min(1).max(2000) })

export type ReminderRef = z.input<typeof reminderRefSchema>
export type PushSubscriptionInput = z.input<typeof pushSubscriptionSchema>
