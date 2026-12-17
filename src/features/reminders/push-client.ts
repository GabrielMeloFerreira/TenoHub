'use client'

import { requestNotificationPermission } from '@/lib/notifications'
import { deletePushSubscription, savePushSubscription } from './server/actions'

/*
 * Inscrição deste aparelho no Web Push (notificações com o app fechado). Depende de:
 * chave pública VAPID configurada, service worker (só em produção) e suporte do
 * navegador — no iPhone/iPad, só com o app instalado na Tela de Início (iOS 16.4+).
 */

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY

export function pushAvailable(): boolean {
  return (
    Boolean(VAPID_PUBLIC_KEY) &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    process.env.NODE_ENV === 'production'
  )
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

async function registration() {
  return navigator.serviceWorker.getRegistration()
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushAvailable()) return null
  return (await (await registration())?.pushManager.getSubscription()) ?? null
}

export type EnablePushResult = 'enabled' | 'denied' | 'unavailable' | 'error'

export async function enablePush(): Promise<EnablePushResult> {
  if (!pushAvailable()) return 'unavailable'
  const permission = await requestNotificationPermission()
  if (permission !== 'granted') return permission === 'unsupported' ? 'unavailable' : 'denied'
  try {
    const reg = (await registration()) ?? (await navigator.serviceWorker.ready)
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY!) }))
    const json = sub.toJSON()
    const result = await savePushSubscription({
      endpoint: sub.endpoint,
      keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
    })
    return result.ok ? 'enabled' : 'error'
  } catch {
    return 'error'
  }
}

export async function disablePush(): Promise<void> {
  const sub = await currentPushSubscription()
  if (!sub) return
  await deletePushSubscription({ endpoint: sub.endpoint }).catch(() => undefined)
  await sub.unsubscribe().catch(() => undefined)
}
