import { useCallback, useState } from 'react'

/** Lee un parámetro de la barra de direcciones. */
export function readParam(key: string): string | null {
  return new URLSearchParams(window.location.search).get(key)
}

/** Escribe (o borra, con null/'') un parámetro en la URL sin recargar la página. */
export function writeParam(key: string, value: string | number | null | undefined) {
  const params = new URLSearchParams(window.location.search)
  if (value === null || value === undefined || value === '') params.delete(key)
  else params.set(key, String(value))
  const query = params.toString()
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`)
}

/** Valor de selección sincronizado con la URL: sobrevive a recargas y se puede compartir. */
export function useUrlState(key: string, initial: string): [string, (value: string) => void] {
  const [value, setValue] = useState(() => readParam(key) ?? initial)
  const update = useCallback(
    (next: string) => {
      setValue(next)
      writeParam(key, next || null)
    },
    [key],
  )
  return [value, update]
}
