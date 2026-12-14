import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  AppointmentMethodBadge,
  AppointmentPaymentBadge,
  AppointmentStatusBadge,
} from '../components/AppointmentBadges'
import { DashboardInsights, type DashboardInsightsData } from '../components/DashboardInsights'
import { apiErrorMessage, apiGet } from '../lib/api'
import { defaultDashboardRange } from '../lib/dashboardDates'
import { hasBookingModules, hasModule } from '../lib/modules'

type DashboardData = {
  salon: { name: string; slug: string; timezone: string; role: string }
  period?: { from: string; to: string }
  stats: { today: number; upcoming: number; customers: number; visits?: number }
  insights?: DashboardInsightsData
  modules: Array<{ key: string; name: string }>
  appointments: Array<{
    id: string
    startsAt: string
    customerName: string
    serviceName: string
    staffName: string
    status: string
    paymentMethod?: string | null
    paymentStatus?: string | null
  }>
}

export function DashboardPage() {
  const { session, me } = useAuth()
  const [from, setFrom] = useState(() => defaultDashboardRange().from)
  const [to, setTo] = useState(() => defaultDashboardRange().to)
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const showBooking = hasBookingModules(me?.enabledModules)
  const showProducts = hasModule(me?.enabledModules, 'products')

  useEffect(() => {
    if (!session || !from || !to || from > to) return

    let active = true
    const query = new URLSearchParams({ from, to })
    apiGet<DashboardData>(`/api/dashboard?${query}`, session.access_token)
      .then((response) => {
        if (!active) return
        setData(response)
        setError(null)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(apiErrorMessage(reason))
      })

    return () => {
      active = false
    }
  }, [session, from, to])

  if (!session) return null

  const activePeriod = data?.period ?? { from, to }
  const dateFormatter = new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: data?.salon.timezone,
  })

  return (
    <div className="panel">
      <section className="header-panel">
        <div>
          <span className="antetitulo">Panel general</span>
          <h1>{data?.salon.name ?? me?.salon?.name}</h1>
          {data?.modules.length ? (
            <div className="modulo-etiquetas">
              {data.modules.map((module) => (
                <span className="modulo-etiqueta" key={module.key}>{module.name}</span>
              ))}
            </div>
          ) : null}
        </div>
        <div className="dashboard-header-derecha">
          <div className="acciones-header-panel">
            {data && showBooking ? (
              <Link className="secundario" to={`/s/${data.salon.slug}`}>
                Web reservas
              </Link>
            ) : null}
            {data && showProducts && me?.salon?.storeEnabled !== false ? (
              <Link className="secundario" to={`/s/${data.salon.slug}/tienda`}>
                Tienda pública
              </Link>
            ) : null}
          </div>
          {showBooking ? (
            <div className="dashboard-filtros" aria-label="Filtro por rango de fechas">
              <label>
                Desde
                <input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
              </label>
              <label>
                Hasta
                <input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
              </label>
            </div>
          ) : null}
        </div>
      </section>

      {error ? (
        <section className="tarjeta-panel vacio-situacion">
          <p className="error">{error}</p>
        </section>
      ) : null}

      {data && showProducts && !showBooking ? (
        <section className="tarjeta-panel">
          <div className="tarjeta-panel-header">
            <div>
              <h2>Productos</h2>
              <p>Tu salón tiene habilitada la venta de productos.</p>
            </div>
            <div className="tarjeta-panel-acciones">
              <Link className="texto-boton" to="/productos">Gestionar catálogo</Link>
              {me?.salon?.storeEnabled !== false ? (
                <Link className="texto-boton" to={`/s/${data.salon.slug}/tienda`}>
                  Ver tienda
                </Link>
              ) : (
                <Link className="texto-boton" to="/ajustes">Activar tienda</Link>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {data && showBooking ? (
        <>
          <section className="tarjeta-panel">
            <div className="tarjeta-panel-header">
              <div>
                <h2 id="dashboard-turnos-titulo">Turnos del período</h2>
              </div>
            </div>

            {data.appointments.length ? (
              <div
                className="dashboard-turnos-envoltura personalizado-desplazamiento"
                tabIndex={0}
                role="region"
                aria-labelledby="dashboard-turnos-titulo"
              >
                <table className="dashboard-turnos-tabla">
                  <thead>
                    <tr>
                      <th scope="col">Reserva</th>
                      <th scope="col">Cliente</th>
                      <th scope="col">Profesional</th>
                      <th scope="col">Método de pago</th>
                      <th scope="col">Estado de pago</th>
                      <th scope="col">Estado de turno</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.appointments.map((appointment) => (
                      <tr key={appointment.id}>
                        <td className="dashboard-turnos-fecha">
                          <time>{dateFormatter.format(new Date(appointment.startsAt))}</time>
                        </td>
                        <td className="dashboard-turnos-cliente">
                          <strong>{appointment.customerName}</strong>
                          <span>{appointment.serviceName}</span>
                        </td>
                        <td className="dashboard-turnos-profesional">{appointment.staffName}</td>
                        <td className="dashboard-turnos-badge"><AppointmentMethodBadge paymentMethod={appointment.paymentMethod} /></td>
                        <td className="dashboard-turnos-badge"><AppointmentPaymentBadge paymentStatus={appointment.paymentStatus} /></td>
                        <td className="dashboard-turnos-badge"><AppointmentStatusBadge status={appointment.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="vacio-situacion">
                <h2>Sin turnos en este período</h2>
              </div>
            )}
          </section>

          {data.insights ? (
            <DashboardInsights
              insights={data.insights}
              period={activePeriod}
              timezone={data.salon.timezone}
              showProducts={showProducts}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}
