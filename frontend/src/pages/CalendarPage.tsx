import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ChevronRight, History, Plus, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { AppointmentBadgeLegend, AppointmentBadges } from '../components/AppointmentBadges'
import { CustomerHistoryDialog } from '../components/CustomerHistoryDialog'
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api'

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

type Appointment = {
  id: string
  startsAt: string
  endsAt: string
  status: string
  customerName: string
  customerPhone: string | null
  serviceName: string
  staffName: string
  detalle?: string | null
  notes?: string | null
  paymentMethod?: string | null
  paymentStatus?: string | null
  customerId?: string | null
}

type ServiceOption = {
  id: string
  name: string
  durationMinutes: number
  price: number
  active: boolean
}

type StaffOption = {
  id: string
  displayName: string
  active: boolean
}

type CustomerOption = {
  id: string
  name: string
  phone: string | null
  email: string | null
}

type CreatedSalonAppointment = {
  id: string
  startsAt: string
  endsAt: string
}

const currencyFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})

function defaultTimeForDate(dateKey: string) {
  const now = new Date()
  if (dateKey !== toKey(now)) return '10:00'
  const roundedMinutes = Math.ceil(now.getMinutes() / 15) * 15
  const next = new Date(now)
  next.setMinutes(roundedMinutes, 0, 0)
  return `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`
}

type AgendaResponse = {
  timezone: string
  appointments: Appointment[]
}

type PaymentChannel = 'cash' | 'transfer' | 'debit' | 'credit'
const paymentChannels: { value: PaymentChannel; label: string }[] = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'transfer', label: 'Transferencia' },
  { value: 'debit', label: 'Tarjeta de débito' },
  { value: 'credit', label: 'Tarjeta de crédito' },
]

function buildMonth(year: number, month: number) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = Math.ceil((offset + daysInMonth) / 7) * 7

  return Array.from({ length: cells }, (_, index) => new Date(year, month, index + 1 - offset))
}

function toKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function AppointmentDetailTooltip({ appointment }: { appointment: Appointment }) {
  const detalle = appointment.detalle?.trim() ?? ''
  const notes = appointment.notes?.trim() ?? ''
  const extra = notes && notes !== detalle ? notes : ''

  if (!detalle && !extra) return null

  return (
    <span className="informacion-ayuda-emergente agenda-elemento-detalle">
      <button type="button" className="informacion-ayuda-emergente-boton" aria-label="Ver detalle del turno">
        i
      </button>
      <span className="informacion-ayuda-emergente-contenido" role="tooltip">
        {detalle ? (
          <>
            {extra ? <strong>Detalle</strong> : null}
            {detalle}
          </>
        ) : null}
        {extra ? (
          <>
            {detalle ? <strong>Comentario</strong> : null}
            {extra}
          </>
        ) : null}
      </span>
    </span>
  )
}

export function CalendarPage() {
  const { session } = useAuth()
  const today = new Date()
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState(() => toKey(today))
  const [data, setData] = useState<AgendaResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [paymentTarget, setPaymentTarget] = useState<Appointment | null>(null)
  const [unpayTarget, setUnpayTarget] = useState<Appointment | null>(null)
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('cash')
  const [savingPayment, setSavingPayment] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [historyTarget, setHistoryTarget] = useState<{
    customerId: string
    customerName: string
    appointmentId: string
  } | null>(null)
  const cancelDialogRef = useRef<HTMLDialogElement>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [catalogLoaded, setCatalogLoaded] = useState(false)
  const [services, setServices] = useState<ServiceOption[]>([])
  const [staff, setStaff] = useState<StaffOption[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [timingMode, setTimingMode] = useState<'now' | 'scheduled'>('now')
  const [customerMode, setCustomerMode] = useState<'new' | 'existing'>('new')
  const [newServiceId, setNewServiceId] = useState('')
  const [newStaffId, setNewStaffId] = useState('')
  const [newDate, setNewDate] = useState(() => toKey(today))
  const [newTime, setNewTime] = useState(() => defaultTimeForDate(toKey(today)))
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [markAsPaid, setMarkAsPaid] = useState(true)
  const [newPaymentChannel, setNewPaymentChannel] = useState<PaymentChannel>('cash')
  const [savingCreate, setSavingCreate] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const createDialogRef = useRef<HTMLDialogElement>(null)
  const calendarRef = useRef<HTMLElement>(null)
  const agendaPanelRef = useRef<HTMLElement>(null)
  const [agendaPanelHeight, setAgendaPanelHeight] = useState<number | null>(null)

  const days = useMemo(() => buildMonth(cursor.getFullYear(), cursor.getMonth()), [cursor])
  const selectedAppointmentsCount = useMemo(
    () => (data?.appointments ?? []).filter((a) => toKey(new Date(a.startsAt)) === selected).length,
    [data, selected],
  )

  useEffect(() => {
    function syncAgendaLayout() {
      const calendar = calendarRef.current
      if (!calendar) return
      setAgendaPanelHeight(Math.round(calendar.getBoundingClientRect().height))
    }

    syncAgendaLayout()
    const observer = new ResizeObserver(syncAgendaLayout)
    if (calendarRef.current) observer.observe(calendarRef.current)
    window.addEventListener('resize', syncAgendaLayout)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncAgendaLayout)
    }
  }, [cursor, days.length, selected, selectedAppointmentsCount])

  useEffect(() => {
    if (!session || days.length === 0) return

    const from = toKey(days[0])
    const to = toKey(days[days.length - 1])

    apiGet<AgendaResponse>(`/api/appointments?from=${from}&to=${to}`, session.access_token)
      .then((agenda) => {
        setData(agenda)
        setError(null)
      })
      .catch((reason: unknown) => {
        setData(null)
        setError(reason instanceof Error ? reason.message : 'No se pudo cargar la agenda.')
      })
  }, [session, days, refreshKey])

  async function recordAppointmentPayment() {
    if (!session || !paymentTarget || savingPayment) return
    setSavingPayment(true)
    setError(null)
    try {
      await apiPatch(
        `/api/appointments/${paymentTarget.id}/payment`,
        session.access_token,
        { paymentChannel },
      )
      setPaymentTarget(null)
      setRefreshKey((value) => value + 1)
    } catch (reason) {
      setError(reason instanceof Error && reason.message
        ? reason.message
        : 'No se pudo registrar el cobro del turno.')
    } finally {
      setSavingPayment(false)
    }
  }

  async function unrecordAppointmentPayment() {
    if (!session || !unpayTarget || savingPayment) return
    setSavingPayment(true)
    setError(null)
    try {
      await apiDelete(`/api/appointments/${unpayTarget.id}/payment`, session.access_token)
      setUnpayTarget(null)
      setRefreshKey((value) => value + 1)
    } catch (reason) {
      setError(reason instanceof Error && reason.message
        ? reason.message
        : 'No se pudo desregistrar el cobro del turno.')
    } finally {
      setSavingPayment(false)
    }
  }

  async function cancelAppointment() {
    if (!session || !cancelTarget || cancelling) return
    setCancelling(true)
    setCancelError(null)
    try {
      await apiPatch(
        `/api/appointments/${cancelTarget.id}/cancel`,
        session.access_token,
        {},
      )
      setCancelTarget(null)
      setRefreshKey((value) => value + 1)
    } catch (reason) {
      setCancelError(reason instanceof Error && reason.message
        ? reason.message
        : 'No se pudo cancelar el turno.')
    } finally {
      setCancelling(false)
    }
  }

  const timezone = data?.timezone
  const dayFormatter = useMemo(
    () => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, dateStyle: 'short' }),
    [timezone],
  )
  const timeFormatter = useMemo(
    () => new Intl.DateTimeFormat('es-AR', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }),
    [timezone],
  )

  const byDay = useMemo(() => {
    const groups = new Map<string, Appointment[]>()
    for (const appointment of data?.appointments ?? []) {
      const key = dayFormatter.format(new Date(appointment.startsAt))
      const list = groups.get(key) ?? []
      list.push(appointment)
      groups.set(key, list)
    }
    return groups
  }, [data, dayFormatter])

  const selectedAppointments = byDay.get(selected) ?? []
  const selectedLabel = new Date(`${selected}T12:00:00`).toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  function moveMonth(delta: number) {
    setCursor((value) => new Date(value.getFullYear(), value.getMonth() + delta, 1))
  }

  useEffect(() => {
    const dialog = cancelDialogRef.current
    if (!dialog) return
    if (cancelTarget && !dialog.open) {
      dialog.showModal()
    } else if (!cancelTarget && dialog.open) {
      dialog.close()
    }
  }, [cancelTarget])

  useEffect(() => {
    const dialog = cancelDialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
    let pressedOutside = false
    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect()
      return event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom
    }
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event)
    }
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && !cancelling) {
        dialog.close()
      }
    }
    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [cancelling])

  useEffect(() => {
    const dialog = createDialogRef.current
    if (!dialog) return
    if (createOpen && !dialog.open) {
      dialog.showModal()
    } else if (!createOpen && dialog.open) {
      dialog.close()
    }
  }, [createOpen])

  useEffect(() => {
    const dialog = createDialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
    let pressedOutside = false
    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect()
      return event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom
    }
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event)
    }
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && !savingCreate) {
        dialog.close()
      }
    }
    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [savingCreate])

  async function openCreateModal() {
    const isTodaySelected = selected === toKey(new Date())
    setTimingMode(isTodaySelected ? 'now' : 'scheduled')
    setMarkAsPaid(isTodaySelected)
    setNewDate(selected)
    setNewTime(defaultTimeForDate(selected))
    setCustomerMode('new')
    setCustomerSearch('')
    setSelectedCustomerId('')
    setCustomerName('')
    setCustomerPhone('')
    setCustomerEmail('')
    setNotes('')
    setNewPaymentChannel('cash')
    setCreateError(null)
    setCreateOpen(true)

    if (!session || catalogLoaded) return
    try {
      const [serviceItems, staffItems, customerItems] = await Promise.all([
        apiGet<ServiceOption[]>('/api/services', session.access_token),
        apiGet<StaffOption[]>('/api/staff', session.access_token),
        apiGet<CustomerOption[]>('/api/customers', session.access_token),
      ])
      const activeServices = serviceItems.filter((item) => item.active)
      const activeStaff = staffItems.filter((item) => item.active)
      setServices(activeServices)
      setStaff(activeStaff)
      setCustomers(customerItems)
      setNewServiceId((current) => current || activeServices[0]?.id || '')
      setCatalogLoaded(true)
    } catch (reason) {
      setCreateError(
        reason instanceof Error && reason.message
          ? reason.message
          : 'No se pudieron cargar los servicios y profesionales.',
      )
    }
  }

  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLocaleLowerCase('es')
    if (!term) return customers.slice(0, 20)
    const digits = term.replace(/\D/g, '')
    return customers
      .filter((customer) => {
        const phone = customer.phone ?? ''
        return customer.name.toLocaleLowerCase('es').includes(term)
          || (customer.email ?? '').toLocaleLowerCase('es').includes(term)
          || phone.toLocaleLowerCase('es').includes(term)
          || (digits.length > 0 && phone.replace(/\D/g, '').includes(digits))
      })
      .slice(0, 20)
  }, [customers, customerSearch])

  const selectedService = useMemo(
    () => services.find((item) => item.id === newServiceId) ?? null,
    [services, newServiceId],
  )

  async function submitNewAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || savingCreate) return

    if (!newServiceId) {
      setCreateError('Elegí un servicio para registrar el turno.')
      return
    }

    if (customerMode === 'existing' && !selectedCustomerId) {
      setCreateError('Seleccioná un cliente de la lista o cambiá a cliente nuevo.')
      return
    }

    if (customerMode === 'new' && !customerName.trim()) {
      setCreateError('Ingresá el nombre del cliente.')
      return
    }

    let startsAtIso: string | null = null
    if (timingMode === 'scheduled') {
      if (!newDate || !newTime) {
        setCreateError('Completá la fecha y el horario del turno.')
        return
      }
      const parsed = new Date(`${newDate}T${newTime}:00`)
      if (Number.isNaN(parsed.getTime())) {
        setCreateError('Ingresá una fecha y horario válidos.')
        return
      }
      startsAtIso = parsed.toISOString()
    }

    setSavingCreate(true)
    setCreateError(null)
    try {
      const created = await apiPost<CreatedSalonAppointment>(
        '/api/appointments',
        session.access_token,
        {
          serviceId: newServiceId,
          staffId: newStaffId || null,
          startsAt: startsAtIso,
          customerId: customerMode === 'existing' ? selectedCustomerId : null,
          customerName: customerMode === 'new' ? customerName.trim() || null : null,
          customerPhone: customerMode === 'new' ? customerPhone.trim() || null : null,
          customerEmail: customerMode === 'new' ? customerEmail.trim() || null : null,
          notes: notes.trim() || null,
          markAsPaid,
          paymentChannel: markAsPaid ? newPaymentChannel : null,
        },
      )

      const createdDate = new Date(created.startsAt)
      const createdDayKey = dayFormatter.format(createdDate)
      setSelected(createdDayKey)
      setCursor(new Date(createdDate.getFullYear(), createdDate.getMonth(), 1))
      setCatalogLoaded(false)
      setCreateOpen(false)
      setRefreshKey((value) => value + 1)
    } catch (reason) {
      setCreateError(
        reason instanceof Error && reason.message
          ? reason.message
          : 'No se pudo registrar el turno.',
      )
    } finally {
      setSavingCreate(false)
    }
  }

  return (
    <div className="panel">
      <section className="header-panel">
        <div>
          <span className="antetitulo">Agenda</span>
          <h1>Turnos del salón</h1>
          {data ? (
            <p>{`${data.appointments.length} turno${data.appointments.length === 1 ? '' : 's'} en ${MONTHS[cursor.getMonth()].toLowerCase()}`}</p>
          ) : null}
        </div>
        <div className="acciones-header-panel">
          <button
            type="button"
            className="primary"
            onClick={() => void openCreateModal()}
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            Nuevo turno
          </button>
        </div>
      </section>

      {error ? <p className="error">{error}</p> : null}

      <div className="agenda-estructura">
        <section ref={calendarRef} className="tarjeta-panel calendario">
          <header className="calendario-header">
            <div className="calendario-mes">
              <button type="button" className="icono-boton" onClick={() => moveMonth(-1)} aria-label="Mes anterior">
                <span className="agenda-navegacion-anterior">
                  <ChevronRight size={16} strokeWidth={1.8} />
                </span>
              </button>
              <h2>
                {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
              </h2>
              <button type="button" className="icono-boton" onClick={() => moveMonth(1)} aria-label="Mes siguiente">
                <ChevronRight size={16} strokeWidth={1.8} />
              </button>
            </div>

            <button
              type="button"
              className="texto-boton"
              onClick={() => {
                const now = new Date()
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1))
                setSelected(toKey(now))
              }}
            >
              Hoy
            </button>
          </header>

          <div className="calendario-grid" role="presentation">
            {WEEKDAYS.map((weekday) => (
              <span key={weekday} className="calendario-dia-semana">
                {weekday}
              </span>
            ))}

            {days.map((day) => {
              const key = toKey(day)
              const isOutside = day.getMonth() !== cursor.getMonth()
              const isToday = day.toDateString() === today.toDateString()
              const count = (byDay.get(key) ?? []).filter(
                (appointment) => appointment.status !== 'cancelled',
              ).length

              return (
                <button
                  type="button"
                  key={day.toISOString()}
                  onClick={() => setSelected(key)}
                  className={`calendario-dia${isOutside ? ' esta-fuera' : ''}${isToday ? ' esta-hoy' : ''}${
                    key === selected ? ' esta-seleccionado' : ''
                  }`}
                >
                  {day.getDate()}
                  {count > 0 ? <small>{count}</small> : null}
                </button>
              )
            })}
          </div>
        </section>

        <section
          ref={agendaPanelRef}
          className="tarjeta-panel agenda-panel"
          style={
            agendaPanelHeight
              ? { height: agendaPanelHeight, maxHeight: agendaPanelHeight }
              : undefined
          }
        >
          <div className="tarjeta-panel-header">
            <div>
              <h2>{selectedLabel}</h2>
              <p>
                {selectedAppointments.length
                  ? `${selectedAppointments.length} turno${selectedAppointments.length === 1 ? '' : 's'}`
                  : 'Sin turnos'}
              </p>
              <AppointmentBadgeLegend />
            </div>
          </div>

          <div className="agenda-reservas personalizado-desplazamiento">
            {selectedAppointments.length ? (
              <div className="agenda-lista">
                {selectedAppointments.map((appointment) => {
                  const canRecordPayment = (appointment.paymentStatus === 'unpaid'
                    || appointment.paymentStatus === 'pending')
                    && appointment.status !== 'cancelled'
                  const canUnrecordPayment = appointment.paymentStatus === 'paid'
                    && appointment.paymentMethod === 'salon'
                  const canCancel = appointment.status === 'pending' || appointment.status === 'confirmed'
                  return (
                    <article
                      className={`agenda-elemento${appointment.status === 'cancelled' ? ' agenda-elemento-cancelado' : ''}`}
                      key={appointment.id}
                    >
                      <time>
                        {timeFormatter.format(new Date(appointment.startsAt))}
                        <small>{timeFormatter.format(new Date(appointment.endsAt))}</small>
                      </time>
                      <div>
                        <strong>{appointment.customerName}</strong>
                        <span>
                          {appointment.serviceName} · {appointment.staffName}
                        </span>
                        <span>{appointment.customerPhone || 'Sin teléfono'}</span>
                      </div>
                      <div className="agenda-elemento-datos">
                        <div className="agenda-elemento-estados">
                          <AppointmentDetailTooltip appointment={appointment} />
                          <AppointmentBadges
                            status={appointment.status}
                            paymentMethod={appointment.paymentMethod}
                            paymentStatus={appointment.paymentStatus}
                          />
                        </div>
                        {appointment.customerId || canRecordPayment || canUnrecordPayment || canCancel ? (
                          <div className="agenda-elemento-acciones">
                            {appointment.customerId ? (
                              <button
                                type="button"
                                className="agenda-elemento-historial-accion"
                                onClick={() =>
                                  setHistoryTarget({
                                    customerId: appointment.customerId!,
                                    customerName: appointment.customerName,
                                    appointmentId: appointment.id,
                                  })
                                }
                              >
                                <History size={12} strokeWidth={2} aria-hidden="true" />
                                Historial
                              </button>
                            ) : null}
                            {canRecordPayment ? (
                              <button
                                type="button"
                                className="agenda-elemento-pago-accion"
                                disabled={savingPayment || cancelling}
                                onClick={() => {
                                  setPaymentChannel('cash')
                                  setPaymentTarget(appointment)
                                }}
                              >
                                Registrar cobro
                              </button>
                            ) : null}
                            {canUnrecordPayment ? (
                              <button
                                type="button"
                                className="agenda-elemento-desregistrar-pago-accion"
                                disabled={savingPayment || cancelling}
                                onClick={() => {
                                  setError(null)
                                  setUnpayTarget(appointment)
                                }}
                              >
                                Desregistrar cobro
                              </button>
                            ) : null}
                            {canCancel ? (
                              <button
                                type="button"
                                className="agenda-elemento-cancelar-accion"
                                disabled={savingPayment || cancelling}
                                onClick={() => {
                                  setCancelError(null)
                                  setCancelTarget(appointment)
                                }}
                              >
                                Cancelar
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="vacio-situacion agenda-reservas-vacio">
                <h2>Día libre</h2>
                <p>Elegí otro día en el calendario.</p>
              </div>
            )}
          </div>
        </section>
      </div>
      <dialog
        ref={createDialogRef}
        className="nuevo-turno-dialog"
        aria-labelledby="nuevo-turno-title"
        onClose={() => setCreateOpen(false)}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="nuevo-turno-dialog-header">
          <div>
            <h1 id="nuevo-turno-title">Nuevo turno</h1>
            <p>Registrá una atención en el momento o agendá un turno desde recepción.</p>
          </div>
          <button
            type="button"
            className="icono-boton"
            aria-label="Cerrar"
            disabled={savingCreate}
            onClick={() => setCreateOpen(false)}
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <form className="modal-form" onSubmit={(event) => void submitNewAppointment(event)}>
          <div className="nuevo-turno-segmentos" role="group" aria-label="Momento del turno">
            <button
              type="button"
              className={`nuevo-turno-segmento${timingMode === 'now' ? ' activo' : ''}`}
              disabled={savingCreate}
              onClick={() => {
                setTimingMode('now')
                setMarkAsPaid(true)
              }}
            >
              Atención ahora
            </button>
            <button
              type="button"
              className={`nuevo-turno-segmento${timingMode === 'scheduled' ? ' activo' : ''}`}
              disabled={savingCreate}
              onClick={() => {
                setTimingMode('scheduled')
                setMarkAsPaid(false)
              }}
            >
              Agendar fecha y hora
            </button>
          </div>

          {timingMode === 'scheduled' ? (
            <div className="nuevo-turno-grid">
              <label>
                Fecha
                <input
                  type="date"
                  value={newDate}
                  disabled={savingCreate}
                  onChange={(event) => setNewDate(event.target.value)}
                  required
                />
              </label>
              <label>
                Horario
                <input
                  type="time"
                  value={newTime}
                  disabled={savingCreate}
                  onChange={(event) => setNewTime(event.target.value)}
                  required
                />
              </label>
            </div>
          ) : null}

          <div className="nuevo-turno-grid">
            <label>
              Servicio
              <select
                value={newServiceId}
                disabled={savingCreate || services.length === 0}
                onChange={(event) => setNewServiceId(event.target.value)}
                required
                autoFocus
              >
                {services.length === 0 ? (
                  <option value="">Cargando servicios…</option>
                ) : (
                  services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name} · {service.durationMinutes} min · {currencyFormatter.format(service.price)}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label>
              Profesional
              <select
                value={newStaffId}
                disabled={savingCreate}
                onChange={(event) => setNewStaffId(event.target.value)}
              >
                <option value="">Cualquier profesional disponible</option>
                {staff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="nuevo-turno-segmentos" role="group" aria-label="Tipo de cliente">
            <button
              type="button"
              className={`nuevo-turno-segmento${customerMode === 'new' ? ' activo' : ''}`}
              disabled={savingCreate}
              onClick={() => setCustomerMode('new')}
            >
              Cliente nuevo
            </button>
            <button
              type="button"
              className={`nuevo-turno-segmento${customerMode === 'existing' ? ' activo' : ''}`}
              disabled={savingCreate}
              onClick={() => setCustomerMode('existing')}
            >
              Cliente registrado ({customers.length})
            </button>
          </div>

          {customerMode === 'existing' ? (
            <>
              <label>
                Buscar cliente
                <input
                  type="search"
                  placeholder="Nombre, teléfono o email"
                  value={customerSearch}
                  disabled={savingCreate}
                  onChange={(event) => setCustomerSearch(event.target.value)}
                />
              </label>
              <div className="nuevo-turno-clientes-lista">
                {filteredCustomers.length > 0 ? (
                  filteredCustomers.map((customer) => (
                    <button
                      type="button"
                      key={customer.id}
                      className={`nuevo-turno-cliente-opcion${
                        selectedCustomerId === customer.id ? ' seleccionado' : ''
                      }`}
                      disabled={savingCreate}
                      onClick={() => setSelectedCustomerId(customer.id)}
                    >
                      <span>{customer.name}</span>
                      <small>{customer.phone || customer.email || 'Sin contacto'}</small>
                    </button>
                  ))
                ) : (
                  <p className="nuevo-turno-ayuda" style={{ padding: '6px 8px' }}>
                    No encontramos clientes con esa búsqueda.
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="nuevo-turno-grid">
                <label>
                  Nombre
                  <input
                    type="text"
                    required
                    placeholder="Ej. María Gómez"
                    value={customerName}
                    disabled={savingCreate}
                    onChange={(event) => setCustomerName(event.target.value)}
                  />
                </label>
                <label>
                  Teléfono (opcional)
                  <input
                    type="tel"
                    placeholder="Ej. 11 5555-5555"
                    value={customerPhone}
                    disabled={savingCreate}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                  />
                </label>
              </div>
              <label>
                Email (opcional)
                <input
                  type="email"
                  placeholder="cliente@ejemplo.com"
                  value={customerEmail}
                  disabled={savingCreate}
                  onChange={(event) => setCustomerEmail(event.target.value)}
                />
              </label>
            </>
          )}

          <label>
            Nota / detalle (opcional)
            <input
              type="text"
              placeholder="Ej. Corte con máquina, pidió turno en mostrador"
              value={notes}
              disabled={savingCreate}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>

          <div className="nuevo-turno-cobro-bloque">
            <label className="nuevo-turno-cobro-check">
              <input
                type="checkbox"
                checked={markAsPaid}
                disabled={savingCreate}
                onChange={(event) => setMarkAsPaid(event.target.checked)}
              />
              <span>
                Marcar como pagado ahora
                {selectedService ? ` (${currencyFormatter.format(selectedService.price)})` : ''}
              </span>
            </label>

            {markAsPaid ? (
              <label>
                Medio de pago
                <select
                  value={newPaymentChannel}
                  disabled={savingCreate}
                  onChange={(event) => setNewPaymentChannel(event.target.value as PaymentChannel)}
                >
                  {paymentChannels.map((channel) => (
                    <option value={channel.value} key={channel.value}>{channel.label}</option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          {createError ? <p className="error" role="alert">{createError}</p> : null}

          <div className="modal-form-acciones">
            <button
              type="button"
              className="secundario"
              disabled={savingCreate}
              onClick={() => setCreateOpen(false)}
            >
              Cancelar
            </button>
            <button type="submit" className="primary" disabled={savingCreate || !newServiceId}>
              {savingCreate
                ? 'Guardando…'
                : markAsPaid
                  ? 'Guardar y cobrar'
                  : 'Guardar turno'}
            </button>
          </div>
        </form>
      </dialog>
      <dialog
        ref={cancelDialogRef}
        className="cancelar-turno-dialog"
        aria-labelledby="cancelar-turno-title"
        onCancel={(event) => {
          if (cancelling) event.preventDefault()
        }}
        onClose={() => {
          if (!cancelling) {
            setCancelTarget(null)
            setCancelError(null)
          }
        }}
        {...({ closedby: cancelling ? 'none' : 'any' } as Record<string, string>)}
      >
        {cancelTarget ? (
          <>
            <div className="nuevo-turno-dialog-header">
              <div>
                <h1 id="cancelar-turno-title">Cancelar turno</h1>
                <p>
                  {cancelTarget.customerName} · {cancelTarget.serviceName}
                </p>
              </div>
              <button
                type="button"
                className="icono-boton"
                aria-label="Cerrar"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
              >
                <X size={16} strokeWidth={1.8} />
              </button>
            </div>
            <p className="cancelar-turno-resumen">
              {cancelTarget.staffName} · {timeFormatter.format(new Date(cancelTarget.startsAt))} –{' '}
              {timeFormatter.format(new Date(cancelTarget.endsAt))}
            </p>
            <p className="cancelar-turno-aviso">
              {cancelTarget.paymentStatus === 'paid'
                ? 'Este turno figura como pagado. Cancelarlo libera el horario en la agenda, pero no realiza devoluciones automáticas.'
                : 'Se liberará el horario en la agenda para nuevas reservas. Esta acción no se puede deshacer.'}
            </p>
            {cancelError ? <p className="error" role="alert">{cancelError}</p> : null}
            <div className="modal-form-acciones">
              <button
                type="button"
                className="secundario"
                disabled={cancelling}
                autoFocus
                onClick={() => setCancelTarget(null)}
              >
                Volver
              </button>
              <button
                type="button"
                className="primary primary-peligro"
                disabled={cancelling}
                onClick={() => void cancelAppointment()}
              >
                {cancelling ? 'Cancelando…' : 'Confirmar cancelación'}
              </button>
            </div>
          </>
        ) : null}
      </dialog>
      {paymentTarget ? (
        <div className="modal-fondo" role="presentation">
          <section
            className="modal-tarjeta modal-tarjeta-form"
            role="dialog"
            aria-modal="true"
            aria-labelledby="appointment-payment-title"
          >
            <h2 id="appointment-payment-title">Registrar pago del turno</h2>
            <p>{paymentTarget.customerName} · {paymentTarget.serviceName}</p>
            <p>{paymentTarget.staffName} · {timeFormatter.format(new Date(paymentTarget.startsAt))}</p>
            <label className="turno-pago-metodo">
              Medio de pago
              <select
                value={paymentChannel}
                disabled={savingPayment}
                onChange={(event) => setPaymentChannel(event.target.value as PaymentChannel)}
              >
                {paymentChannels.map((channel) => (
                  <option value={channel.value} key={channel.value}>{channel.label}</option>
                ))}
              </select>
            </label>
            {error ? <p className="error" role="alert">{error}</p> : null}
            <div className="modal-form-acciones">
              <button type="button" className="primary" disabled={savingPayment}
                onClick={() => void recordAppointmentPayment()}>
                {savingPayment ? 'Guardando…' : 'Confirmar pago'}
              </button>
              <button type="button" className="secundario" disabled={savingPayment}
                onClick={() => setPaymentTarget(null)}>Cancelar</button>
            </div>
          </section>
        </div>
      ) : null}
      {unpayTarget ? (
        <div className="modal-fondo" role="presentation">
          <section
            className="modal-tarjeta modal-tarjeta-form"
            role="dialog"
            aria-modal="true"
            aria-labelledby="appointment-unpay-title"
          >
            <h2 id="appointment-unpay-title">Desregistrar cobro del turno</h2>
            <p>{unpayTarget.customerName} · {unpayTarget.serviceName}</p>
            <p>{unpayTarget.staffName} · {timeFormatter.format(new Date(unpayTarget.startsAt))}</p>
            <p>
              El turno volverá a figurar como sin pagar y podrás registrar el cobro nuevamente si corresponde.
            </p>
            {error ? <p className="error" role="alert">{error}</p> : null}
            <div className="modal-form-acciones">
              <button type="button" className="primary primary-peligro" disabled={savingPayment}
                onClick={() => void unrecordAppointmentPayment()}>
                {savingPayment ? 'Guardando…' : 'Confirmar desregistro'}
              </button>
              <button type="button" className="secundario" disabled={savingPayment}
                onClick={() => setUnpayTarget(null)}>Cancelar</button>
            </div>
          </section>
        </div>
      ) : null}
      <CustomerHistoryDialog
        customerId={historyTarget?.customerId ?? null}
        customerName={historyTarget?.customerName ?? null}
        highlightAppointmentId={historyTarget?.appointmentId ?? null}
        accessToken={session?.access_token ?? null}
        onClose={() => setHistoryTarget(null)}
        onNotesUpdated={(appointmentId, updatedNotes, updatedDetalle) => {
          setData((current) =>
            current
              ? {
                  ...current,
                  appointments: current.appointments.map((item) =>
                    item.id === appointmentId
                      ? { ...item, notes: updatedNotes, detalle: updatedDetalle }
                      : item,
                  ),
                }
              : current,
          )
        }}
      />
    </div>
  )
}
