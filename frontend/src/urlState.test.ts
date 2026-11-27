import { beforeEach, describe, expect, it } from 'vitest'
import { readParam, writeParam } from './urlState'

describe('urlState', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('lee un parámetro de la URL y devuelve null si no está', () => {
    window.history.replaceState(null, '', '/?liga=ESP-La%20Liga&modo=entrenador')
    expect(readParam('liga')).toBe('ESP-La Liga')
    expect(readParam('modo')).toBe('entrenador')
    expect(readParam('season')).toBeNull()
  })

  it('escribe un parámetro sin recargar la página', () => {
    writeParam('team_id', 42)
    expect(window.location.search).toBe('?team_id=42')
  })

  it('borra el parámetro al pasar null o cadena vacía', () => {
    writeParam('team_id', 42)
    writeParam('team_id', null)
    expect(window.location.search).toBe('')

    writeParam('team_id', 42)
    writeParam('team_id', '')
    expect(window.location.search).toBe('')
  })
})
