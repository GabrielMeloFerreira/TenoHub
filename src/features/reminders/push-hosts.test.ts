import { describe, expect, it } from 'vitest'

import { isPushEndpoint } from './push-hosts'

describe('isPushEndpoint', () => {
  it('aceita os serviços de push dos navegadores', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc:def')).toBe(true)
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/xyz')).toBe(true)
    expect(isPushEndpoint('https://web.push.apple.com/QGx')).toBe(true)
    expect(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=1')).toBe(true)
  })

  it('recusa qualquer outro host, http, porta, usuário na URL e lixo', () => {
    expect(isPushEndpoint('https://vitima.example/x')).toBe(false)
    expect(isPushEndpoint('https://fcm.googleapis.com.evil.com/x')).toBe(false)
    expect(isPushEndpoint('https://evilnotify.windows.com/x')).toBe(false)
    expect(isPushEndpoint('http://fcm.googleapis.com/x')).toBe(false)
    expect(isPushEndpoint('https://fcm.googleapis.com:8443/x')).toBe(false)
    expect(isPushEndpoint('https://a:b@fcm.googleapis.com/x')).toBe(false)
    expect(isPushEndpoint('https://localhost/x')).toBe(false)
    expect(isPushEndpoint('não é url')).toBe(false)
  })
})
