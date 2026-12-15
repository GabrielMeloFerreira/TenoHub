/*
 * Notificações do sistema (fora da aba). Usadas pelo fim do foco e pelos lembretes.
 *
 * No celular (app instalado) a notificação precisa sair pelo service worker; no
 * computador, `new Notification` também serve. `url` vai em `data`: o service worker
 * abre o app nesse endereço ao clicar (public/sw.js).
 */

export type NotificationPermissionState = NotificationPermission | 'unsupported'

export function notificationPermission(): NotificationPermissionState {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

/** Pede permissão (precisa vir de um clique). Devolve o estado final. */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

export function showSystemNotification(
  title: string,
  { body, tag, url }: { body?: string; tag?: string; url?: string } = {}
): boolean {
  if (notificationPermission() !== 'granted') return false
  const options: NotificationOptions = {
    body,
    tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: url ? { url } : undefined,
  }
  const viaWorker = navigator.serviceWorker?.controller
    ? navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, options))
    : Promise.reject(new Error('sem service worker'))
  viaWorker.catch(() => {
    try {
      const n = new Notification(title, options)
      if (url) {
        n.onclick = () => {
          window.focus()
          window.dispatchEvent(new CustomEvent('tenohub:open-url', { detail: url }))
          n.close()
        }
      }
    } catch {
      // sem suporte a notificações aqui
    }
  })
  return true
}
