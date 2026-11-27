import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ErrorNote from './ErrorNote'

describe('ErrorNote', () => {
  it('muestra el mensaje y llama a reintentar', () => {
    const onRetry = vi.fn()
    render(<ErrorNote onRetry={onRetry}>No se pudo cargar</ErrorNote>)

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('no muestra botón si no hay acción de reintento', () => {
    render(<ErrorNote>Sin acción</ErrorNote>)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
