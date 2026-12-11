import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { EyeIcon } from '../components/EyeIcon'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

export function ResetPasswordPage() {
  const { session, loading, refreshMe } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setSubmitting(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        throw updateError
      }
      await refreshMe()
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="aplicacion-carga" role="status" aria-label="Verificando enlace">
        <span className="aplicacion-carga-simbolo" aria-hidden="true" />
      </div>
    )
  }

  return (
    <main className="acceso">
      <Brand />

      {done ? (
        <div className="acceso-bloque">
          <h2>Contraseña actualizada</h2>
          <p className="correcto">Tu nueva contraseña ya quedó guardada.</p>
          <button type="button" className="primary" onClick={() => navigate('/', { replace: true })}>
            Ir al panel
          </button>
        </div>
      ) : !session ? (
        <div className="acceso-bloque">
          <h2>Enlace inválido o vencido</h2>
          <p className="error">
            Este enlace ya no está activo. Pedí uno nuevo desde el inicio de sesión.
          </p>
          <Link to="/login" className="primary">
            Volver a ingresar
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit}>
          <div className="acceso-intro">
            <h2>Nueva contraseña</h2>
            <p className="atenuado">Elegí una nueva contraseña para tu cuenta.</p>
          </div>

          <label>
            Nueva contraseña
            <span className="campo">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
              <button
                type="button"
                className="mostrar"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <EyeIcon off={showPassword} />
              </button>
            </span>
          </label>

          <label>
            Confirmar contraseña
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>

          {error ? <p className="error">{error}</p> : null}

          <button type="submit" className="primary" disabled={submitting}>
            {submitting ? 'Guardando…' : 'Guardar nueva contraseña'}
          </button>
        </form>
      )}
    </main>
  )
}
