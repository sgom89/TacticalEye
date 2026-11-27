import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import ErrorNote from './ErrorNote'
import { I18nProvider } from '../i18n'

function renderEs(ui: ReactElement) {
  localStorage.setItem('te-lang', 'es')
  return render(<I18nProvider>{ui}</I18nProvider>)
}

describe('ErrorNote', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('muestra el mensaje y llama a reintentar', () => {
    const onRetry = vi.fn()
    renderEs(<ErrorNote onRetry={onRetry}>No se pudo cargar</ErrorNote>)

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('no muestra botón si no hay acción de reintento', () => {
    renderEs(<ErrorNote>Sin acción</ErrorNote>)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
