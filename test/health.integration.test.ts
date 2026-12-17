import { afterEach, describe, expect, it, vi } from 'vitest'

import { GET } from '@/app/api/health/route'
import { hasTestDb } from './db'

describe.skipIf(!hasTestDb)('GET /api/health (integração)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('banco e login respondendo: 200, sem nenhum dado', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{"name":"GoTrue"}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await GET()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body).toMatchObject({ ok: true, database: true, auth: true })
    expect(Object.keys(body).sort()).toEqual(['auth', 'database', 'ms', 'ok'])
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/auth\/v1\/health$/)
  })

  it('login fora do ar: 503 (o GitHub avisa que o job falhou)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('sem rede') }))
    const res = await GET()
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ ok: false, database: true, auth: false })
  })
})
