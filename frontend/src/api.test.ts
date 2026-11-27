import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'

const encoder = new TextEncoder()

/** Respuesta SSE simulada que entrega los trozos indicados al lector. */
function sseResponse(chunks: string[]) {
  let index = 0
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({}),
    body: {
      getReader: () => ({
        read: async () =>
          index < chunks.length
            ? { done: false, value: encoder.encode(chunks[index++]) }
            : { done: true, value: undefined },
      }),
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('api.fotmobMatchPlanStream', () => {
  it('entrega meta, deltas y done, incluso con eventos partidos entre trozos', async () => {
    const chunks = [
      'event: meta\ndata: {"model":"qwen3","cached":false}\n\nevent: de',
      'lta\ndata: {"text":"Hola "}\n\nevent: delta\ndata: {"text":"mundo"}\n\n',
      'event: done\ndata: {"elapsed_ms":1200,"model":"qwen3","cached":false}\n\n',
    ]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sseResponse(chunks)))

    const deltas: string[] = []
    let meta: { model: string; cached: boolean } | undefined
    let done: { elapsed_ms: number } | undefined

    await api.fotmobMatchPlanStream('ESP-La Liga', '2026/2027', 1, 5, {
      onMeta: (info) => {
        meta = info
      },
      onDelta: (text) => {
        deltas.push(text)
      },
      onDone: (info) => {
        done = info
      },
    })

    expect(meta).toEqual({ model: 'qwen3', cached: false })
    expect(deltas.join('')).toBe('Hola mundo')
    expect(done?.elapsed_ms).toBe(1200)
  })

  it('lanza el error que envía el servidor por el evento «error»', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(sseResponse(['event: error\ndata: {"detail":"Ollama no responde"}\n\n'])),
    )
    await expect(
      api.fotmobMatchPlanStream('ESP-La Liga', '2026/2027', 1, 5, { onDelta: () => {} }),
    ).rejects.toThrow('Ollama no responde')
  })

  it('lanza el «detail» del backend cuando la respuesta HTTP falla', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        json: async () => ({ detail: 'FotMob no respondió' }),
      }),
    )
    await expect(
      api.fotmobMatchPlanStream('ESP-La Liga', '2026/2027', 1, 5, { onDelta: () => {} }),
    ).rejects.toThrow('FotMob no respondió')
  })

  it('ignora el corte de conexión que llega después del evento «done»', async () => {
    const reader = {
      read: vi
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: encoder.encode('event: done\ndata: {"elapsed_ms":10,"model":"m","cached":true}\n\n'),
        })
        .mockRejectedValueOnce(new Error('net::ERR_ABORTED')),
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({}),
        body: { getReader: () => reader },
      }),
    )
    await expect(
      api.fotmobMatchPlanStream('ESP-La Liga', '2026/2027', 1, 5, { onDelta: () => {} }),
    ).resolves.toBeUndefined()
  })

  it('sí propaga el corte de conexión si el plan no había terminado', async () => {
    const reader = { read: vi.fn().mockRejectedValueOnce(new Error('net::ERR_ABORTED')) }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({}),
        body: { getReader: () => reader },
      }),
    )
    await expect(
      api.fotmobMatchPlanStream('ESP-La Liga', '2026/2027', 1, 5, { onDelta: () => {} }),
    ).rejects.toThrow('net::ERR_ABORTED')
  })
})

describe('api (peticiones GET)', () => {
  it('propaga el estado del error cuando el backend no responde', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        json: async () => ({}),
      }),
    )
    await expect(api.fotmobTable('ESP-La Liga', '2026/2027')).rejects.toThrow(
      'API 503: Service Unavailable',
    )
  })
})
