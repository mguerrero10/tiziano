import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { isSalonManager, useAuth } from '../auth/AuthProvider'

export function SalonAdminRoute({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth()

  if (loading || !me) {
    return (
      <div className="aplicacion-carga" role="status" aria-label="Carga en curso">
        <span className="aplicacion-carga-simbolo" aria-hidden="true" />
      </div>
    )
  }

  if (!isSalonManager(me)) {
    return <Navigate to="/" replace />
  }

  return children
}
