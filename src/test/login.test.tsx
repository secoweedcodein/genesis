import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '@/hooks/useAuth'
import { LoginPage } from '@/pages/Login'
import { RegisterPage } from '@/pages/Register'

function renderWithAuth(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  )
}

describe('Auth pages', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('renderiza el formulario de inicio de sesión', () => {
    renderWithAuth(<LoginPage />)
    expect(screen.getByRole('button', { name: /ingresar/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /correo/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/contrase/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /regístrate/i })).toBeInTheDocument()
  })

  it('renderiza el formulario de registro', () => {
    renderWithAuth(<RegisterPage />)
    expect(screen.getByRole('button', { name: /crear cuenta/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /nombre completo/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /correo/i })).toBeInTheDocument()
  })
})
