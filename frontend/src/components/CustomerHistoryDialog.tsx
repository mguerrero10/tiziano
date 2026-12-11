import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Pencil, User, X } from 'lucide-react'
import { AppointmentBadges } from './AppointmentBadges'
import { apiGet, apiPatch } from '../lib/api'

type HistoryAppointment = {
  id: string
  startsAt: string
  status: string
  serviceName: string
  staffName: string
  notes: string | null
  paymentMethod: string | null
  paymentStatus: string | null
}

type CustomerHistory = {
  customer: { id: string; name: string; phone: string | null; email: string | null }
  appointments: HistoryAppointment[]
}

type Props = {
  customerId: string | null
  customerName?: string | null
  highlightAppointmentId?: string | null
  accessToken: string | null
  onClose: () => void
  onNotesUpdated?: (appointmentId: string, notes: string | null, detalle: string | null) => void
}

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function CustomerHistoryDialog({
  customerId,
  customerName,
  highlightAppointmentId,
  accessToken,
  onClose,
  onNotesUpdated,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [history, setHistory] = useState<CustomerHistory | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftNotes, setDraftNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (customerId && !dialog.open) dialog.showModal()
    if (!customerId && dialog.open) dialog.close()
  }, [customerId])

  useEffect(() => {
    if (!customerId || !accessToken) return
    let active = true
    apiGet<CustomerHistory>(`/api/customers/${customerId}/history`, accessToken)
      .then((data) => {
        if (!active) return
        setHistory(data)
        setError(null)
        setEditingId(null)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(reason instanceof Error ? reason.message : 'No se pudo cargar el historial.')
      })
    return () => { active = false }
  }, [customerId, accessToken])

  async function saveNotes(appointmentId: string) {
    if (!accessToken) return
    setSaving(true)
    setError(null)
    try {
      const updated = await apiPatch<{ id: string; notes: string | null; detalle: string | null }>(
        `/api/appointments/${appointmentId}/notes`,
        accessToken,
        { notes: draftNotes.trim() || null },
      )
      setHistory((prev) =>
        prev
          ? {
              ...prev,
              appointments: prev.appointments.map((item) =>
                item.id === appointmentId ? { ...item, notes: updated.notes } : item,
              ),
            }
          : prev,
      )
      onNotesUpdated?.(appointmentId, updated.notes, updated.detalle)
      setEditingId(null)
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar la nota.')
    } finally {
      setSaving(false)
    }
  }

  const currentHistory = history?.customer.id === customerId ? history : null
  const loading = Boolean(customerId && !currentHistory && !error)
  const subtitle = [
    currentHistory?.customer.phone !== 'Sin teléfono' ? currentHistory?.customer.phone : null,
    currentHistory?.customer.email,
    currentHistory ? `${currentHistory.appointments.length} visitas` : null,
  ].filter(Boolean).join(' · ')

  return (
    <dialog
      ref={dialogRef}
      className="nuevo-turno-dialog historial-cliente-dialog"
      aria-labelledby="historial-cliente-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="nuevo-turno-dialog-header">
        <div>
          <h1 id="historial-cliente-title">
            {currentHistory?.customer.name || customerName || 'Historial'}
          </h1>
          <p>{subtitle || 'Historial de turnos y notas'}</p>
        </div>
        <button type="button" className="icono-boton" aria-label="Cerrar" onClick={onClose}>
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>

      {error ? <p className="error">{error}</p> : null}

      {loading ? (
        <p className="historial-cliente-estado">Cargando historial…</p>
      ) : currentHistory && currentHistory.appointments.length === 0 ? (
        <div className="vacio-situacion historial-cliente-vacio">
          <h2>Sin visitas registradas</h2>
        </div>
      ) : currentHistory ? (
        <div className="historial-cliente-lista">
          {currentHistory.appointments.map((appointment) => (
            <article
              key={appointment.id}
              className={`historial-visita-card${highlightAppointmentId === appointment.id ? ' es-actual' : ''}`}
            >
              <div className="historial-visita-cabecera">
                <div>
                  <div className="historial-visita-titulo-fila">
                    <strong>{appointment.serviceName}</strong>
                    {highlightAppointmentId === appointment.id ? (
                      <span className="historial-visita-etiqueta-actual">Turno actual</span>
                    ) : null}
                  </div>
                  <div className="historial-visita-meta">
                    <span>
                      <CalendarDays size={13} strokeWidth={1.8} aria-hidden="true" />
                      {dateFormatter.format(new Date(appointment.startsAt))}
                    </span>
                    <span>
                      <User size={13} strokeWidth={1.8} aria-hidden="true" />
                      {appointment.staffName}
                    </span>
                  </div>
                </div>
                <AppointmentBadges
                  status={appointment.status}
                  paymentMethod={appointment.paymentMethod}
                  paymentStatus={appointment.paymentStatus}
                />
              </div>

              <div className="historial-visita-notas">
                {editingId === appointment.id ? (
                  <div className="historial-nota-editor">
                    <textarea
                      rows={3}
                      value={draftNotes}
                      disabled={saving}
                      onChange={(event) => setDraftNotes(event.target.value)}
                      placeholder="Ej: Degradé con 1.5, tintura 7.1 + 20 vol…"
                      autoFocus
                    />
                    <div className="historial-nota-editor-acciones">
                      <button
                        type="button"
                        className="boton-secundario"
                        disabled={saving}
                        onClick={() => setEditingId(null)}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="boton-principal"
                        disabled={saving}
                        onClick={() => void saveNotes(appointment.id)}
                      >
                        {saving ? 'Guardando…' : 'Guardar nota'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="historial-nota-vista">
                    <p className={appointment.notes ? '' : 'historial-nota-vacia'}>
                      {appointment.notes || 'Sin notas en este turno.'}
                    </p>
                    <button
                      type="button"
                      className="historial-nota-editar-boton"
                      onClick={() => {
                        setEditingId(appointment.id)
                        setDraftNotes(appointment.notes ?? '')
                      }}
                    >
                      <Pencil size={13} strokeWidth={1.8} aria-hidden="true" />
                      {appointment.notes ? 'Editar nota' : 'Agregar nota'}
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </dialog>
  )
}
