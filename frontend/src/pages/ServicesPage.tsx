import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { apiGet, apiPatch, apiPost } from '../lib/api'
import { BOOKING_MODULES, MODULE_LABELS } from '../lib/modules'

type PriceUpdateDirection = 'increase' | 'decrease'

type Service = {
  id: string
  name: string
  description: string | null
  durationMinutes: number
  price: number
  active: boolean
  moduleKey: string
}

type StaffOption = {
  id: string
  displayName: string
  active: boolean
}

type ServiceFormState = {
  name: string
  description: string
  durationMinutes: string
  price: string
  moduleKey: string
  active: boolean
}

const emptyServiceForm: ServiceFormState = {
  name: '',
  description: '',
  durationMinutes: '30',
  price: '',
  moduleKey: '',
  active: true,
}

function formatPrice(value: number) {
  return value.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })
}

function sanitizeDurationInput(raw: string) {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  const parsed = Number(digits)
  if (parsed <= 0) return ''
  return String(Math.min(parsed, 480))
}

function sanitizePriceInput(raw: string) {
  return raw.replace(/[-+eE]/g, '')
}

export function ServicesPage() {
  const { session, me } = useAuth()
  const [services, setServices] = useState<Service[]>([])
  const [staff, setStaff] = useState<StaffOption[]>([])
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [activeModule, setActiveModule] = useState<string>('all')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null)
  const [priceDraft, setPriceDraft] = useState('')
  const [priceUpdateOpen, setPriceUpdateOpen] = useState(false)
  const [priceUpdateDirection, setPriceUpdateDirection] = useState<PriceUpdateDirection>('increase')
  const [priceUpdatePercentage, setPriceUpdatePercentage] = useState('')
  const [updatingPrices, setUpdatingPrices] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [form, setForm] = useState<ServiceFormState>(emptyServiceForm)
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([])

  const enabledBookingModules = useMemo(
    () => BOOKING_MODULES.filter((key) => me?.enabledModules.includes(key)),
    [me?.enabledModules],
  )

  const activeStaff = useMemo(
    () => staff.filter((person) => person.active),
    [staff],
  )

  const selectedModuleKey = form.moduleKey || enabledBookingModules[0] || ''
  const isDuplicateServiceName = useMemo(() => {
    const normalized = form.name.trim().toLowerCase()
    if (!normalized || !selectedModuleKey) return false
    return services.some(
      (service) =>
        service.moduleKey === selectedModuleKey
        && service.name.trim().toLowerCase() === normalized,
    )
  }, [form.name, selectedModuleKey, services])

  useEffect(() => {
    if (!session) return
    Promise.all([
      apiGet<Service[]>('/api/services', session.access_token),
      apiGet<StaffOption[]>('/api/staff', session.access_token).catch(() => [] as StaffOption[]),
    ])
      .then(([serviceRows, staffRows]) => {
        setServices(serviceRows)
        setStaff(staffRows)
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : 'No se pudieron cargar los servicios.')
      })
  }, [session])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), 4000)
    return () => window.clearTimeout(timer)
  }, [message])

  useEffect(() => {
    if (!createOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !creating) {
        setCreateOpen(false)
        setCreateError(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [createOpen, creating])

  async function patchService(id: string, body: { active?: boolean; price?: number }) {
    if (!session) return
    setSavingId(id)
    setError(null)
    try {
      const updated = await apiPatch<Service>(`/api/services/${id}`, session.access_token, body)
      setServices((current) => current.map((service) => (service.id === id ? updated : service)))
      setEditingPriceId(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar el servicio.')
    } finally {
      setSavingId(null)
    }
  }

  async function toggleActive(service: Service) {
    await patchService(service.id, { active: !service.active })
  }

  function startEditPrice(service: Service) {
    setEditingPriceId(service.id)
    setPriceDraft(String(service.price))
    setError(null)
  }

  function cancelEditPrice() {
    setEditingPriceId(null)
    setPriceDraft('')
  }

  async function savePrice(service: Service) {
    const price = Number(priceDraft.trim().replace(',', '.'))
    if (!Number.isFinite(price) || price < 0) {
      setError('Ingresá un precio válido.')
      return
    }
    if (price === service.price) {
      cancelEditPrice()
      return
    }
    await patchService(service.id, { price })
  }

  function openPriceUpdate() {
    setPriceUpdateOpen(true)
    setPriceUpdateDirection('increase')
    setPriceUpdatePercentage('')
    setError(null)
  }

  function closePriceUpdate() {
    if (updatingPrices) return
    setPriceUpdateOpen(false)
    setPriceUpdateDirection('increase')
    setPriceUpdatePercentage('')
  }

  async function applyPriceUpdate() {
    if (!session) return

    const percentage = Number(priceUpdatePercentage.trim().replace(',', '.'))
    if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 1000) {
      setError('Ingresá un porcentaje válido.')
      return
    }
    if (services.length === 0) {
      setError('No hay servicios para actualizar.')
      return
    }

    setUpdatingPrices(true)
    setError(null)
    try {
      const multiplier = priceUpdateDirection === 'increase'
        ? 1 + percentage / 100
        : 1 - percentage / 100
      const updatedServices = await Promise.all(
        services.map(async (service) => {
          const price = Math.round(service.price * multiplier * 100) / 100
          return apiPatch<Service>(`/api/services/${service.id}`, session.access_token, { price })
        }),
      )

      setServices(updatedServices)
      setEditingPriceId(null)
      setPriceUpdateOpen(false)
      setPriceUpdateDirection('increase')
      setPriceUpdatePercentage('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron actualizar los precios.')
    } finally {
      setUpdatingPrices(false)
    }
  }

  function openCreateService() {
    const defaultModule = activeModule !== 'all' && enabledBookingModules.includes(activeModule as (typeof BOOKING_MODULES)[number])
      ? activeModule
      : enabledBookingModules[0] ?? ''
    setForm({
      ...emptyServiceForm,
      moduleKey: defaultModule,
    })
    setSelectedStaffIds(activeStaff.map((person) => person.id))
    setCreateError(null)
    setError(null)
    setMessage(null)
    setCreateOpen(true)
  }

  function closeCreateService() {
    if (creating) return
    setCreateOpen(false)
    setCreateError(null)
    setForm(emptyServiceForm)
    setSelectedStaffIds([])
  }

  function toggleStaffSelection(staffId: string) {
    setSelectedStaffIds((current) =>
      current.includes(staffId)
        ? current.filter((id) => id !== staffId)
        : [...current, staffId],
    )
  }

  async function submitCreateService(event: FormEvent) {
    event.preventDefault()
    if (!session) return

    const name = form.name.trim()
    const durationMinutes = Number(form.durationMinutes)
    const price = Number(form.price.replace(',', '.'))
    const moduleKey = selectedModuleKey
    if (!name || !moduleKey || isDuplicateServiceName || durationMinutes <= 0 || !Number.isFinite(price) || price < 0) return

    setCreating(true)
    setCreateError(null)
    setError(null)
    setMessage(null)
    try {
      const created = await apiPost<Service>('/api/services', session.access_token, {
        name,
        description: form.description.trim() || null,
        durationMinutes,
        price,
        moduleKey,
        active: form.active,
        staffIds: selectedStaffIds,
      })

      setServices((current) => [...current, created])
      setMessage('Servicio agregado.')
      setCreateOpen(false)
      setForm(emptyServiceForm)
      setSelectedStaffIds([])
    } catch (reason) {
      setCreateError(reason instanceof Error ? reason.message : 'No se pudo agregar el servicio.')
    } finally {
      setCreating(false)
    }
  }

  const visibleServices = activeModule === 'all'
    ? services
    : services.filter((service) => service.moduleKey === activeModule)

  return (
    <div className="panel">
      <section className="header-panel">
        <div>
          <span className="antetitulo">Catálogo</span>
          <h1>Servicios</h1>
        </div>
        <div className="acciones-header-panel">
          <button
            type="button"
            className="secundario"
            disabled={!session || updatingPrices}
            onClick={openPriceUpdate}
          >
            Actualizar precios
          </button>
          <button
            type="button"
            className="primary primary-solid"
            disabled={!session || enabledBookingModules.length === 0 || updatingPrices}
            onClick={openCreateService}
          >
            Nuevo servicio
          </button>
        </div>
      </section>

      {enabledBookingModules.length > 1 ? (
        <div className="modulo-pestanas" role="tablist" aria-label="Filtrar por módulo">
          <button
            type="button"
            role="tab"
            aria-selected={activeModule === 'all'}
            className={`modulo-pestana${activeModule === 'all' ? ' esta-activo' : ''}`}
            onClick={() => setActiveModule('all')}
          >
            Todos
          </button>
          {enabledBookingModules.map((moduleKey) => (
            <button
              type="button"
              role="tab"
              key={moduleKey}
              aria-selected={activeModule === moduleKey}
              className={`modulo-pestana${activeModule === moduleKey ? ' esta-activo' : ''}`}
              onClick={() => setActiveModule(moduleKey)}
            >
              {MODULE_LABELS[moduleKey]}
            </button>
          ))}
        </div>
      ) : null}

      <section className="tarjeta-panel">
        {error ? <p className="error">{error}</p> : null}
        {message ? <p className="correcto">{message}</p> : null}
        <div className="servicio-grid">
          {visibleServices.map((service) => {
            const isEditing = editingPriceId === service.id
            const isSaving = savingId === service.id

            return (
              <article
                className={`servicio-tarjeta${service.active ? '' : ' servicio-tarjeta-inactivo'}`}
                key={service.id}
              >
                <div>
                  <div className="servicio-tarjeta-datos">
                    <span className="modulo-etiqueta">{MODULE_LABELS[service.moduleKey] ?? service.moduleKey}</span>
                    <span className={`estado ${service.active ? 'estado-confirmado' : 'estado-cancelado'}`}>
                      {service.active ? 'Activo en reservas' : 'Sin reservas online'}
                    </span>
                  </div>
                  <h2>{service.name}</h2>
                  <p>{service.description || 'Sin descripción'}</p>
                </div>

                <footer className="servicio-tarjeta-footer">
                  <div className="servicio-tarjeta-resumen">
                    <span>{service.durationMinutes} min</span>
                    <strong>{formatPrice(service.price)}</strong>
                  </div>

                  {isEditing ? (
                    <div className="servicio-tarjeta-editar">
                      <label>
                        Nuevo precio
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={priceDraft}
                          disabled={isSaving}
                          autoFocus
                          onChange={(event) => setPriceDraft(sanitizePriceInput(event.target.value))}
                          onKeyDown={(event) => {
                            if (['-', '+', 'e', 'E'].includes(event.key)) {
                              event.preventDefault()
                              return
                            }
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              void savePrice(service)
                            }
                            if (event.key === 'Escape') cancelEditPrice()
                          }}
                        />
                      </label>
                      <div className="servicio-tarjeta-acciones">
                        <button type="button" className="primary" disabled={isSaving} onClick={() => savePrice(service)}>
                          Guardar
                        </button>
                        <button type="button" className="secundario" disabled={isSaving} onClick={cancelEditPrice}>
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="servicio-tarjeta-acciones">
                      <button
                        type="button"
                        className="secundario"
                        disabled={isSaving}
                        onClick={() => startEditPrice(service)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className={`secundario servicio-tarjeta-interruptor${service.active ? ' esta-desactivado' : ' esta-activado'}`}
                        disabled={isSaving}
                        onClick={() => toggleActive(service)}
                      >
                        {service.active ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  )}
                </footer>

                {!service.active ? (
                  <p className="servicio-tarjeta-ayuda">No aparece en el portal público mientras esté desactivado.</p>
                ) : null}
              </article>
            )
          })}
        </div>
        {!error && visibleServices.length === 0 ? (
          <div className="vacio-situacion">
            <h2>No hay servicios en este módulo</h2>
          </div>
        ) : null}
      </section>

      {createOpen ? (
        <div className="modal-fondo" role="presentation" onClick={closeCreateService}>
          <div
            className="modal-tarjeta modal-tarjeta-form modal-tarjeta-profesionales"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-service-title"
            onClick={(event) => event.stopPropagation()}
          >
            <form className="modal-form" onSubmit={(event) => void submitCreateService(event)}>
              <h2 id="create-service-title">Nuevo servicio</h2>
              <p className="modal-tarjeta-subheader">
                Agregá un servicio nuevo al catálogo de tu salón.
              </p>

              {enabledBookingModules.length > 1 ? (
                <label>
                  Módulo
                  <select
                    value={form.moduleKey}
                    disabled={creating}
                    onChange={(event) => setForm((current) => ({ ...current, moduleKey: event.target.value }))}
                  >
                    {enabledBookingModules.map((moduleKey) => (
                      <option key={moduleKey} value={moduleKey}>
                        {MODULE_LABELS[moduleKey] ?? moduleKey}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label>
                Nombre
                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Ej: Corte y brushing"
                  value={form.name}
                  disabled={creating}
                  autoFocus
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                />
                {isDuplicateServiceName ? (
                  <small className="error">Ya existe un servicio con ese nombre en este módulo.</small>
                ) : null}
              </label>

              <label>
                Descripción (opcional)
                <textarea
                  rows={2}
                  maxLength={500}
                  placeholder="Breve detalle del servicio"
                  value={form.description}
                  disabled={creating}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                />
              </label>

              <div className="producto-form-fila">
                <label>
                  Duración (min)
                  <input
                    type="number"
                    required
                    min="1"
                    max="480"
                    step="5"
                    placeholder="Ej: 45"
                    value={form.durationMinutes}
                    disabled={creating}
                    onKeyDown={(event) => {
                      if (['-', '+', 'e', 'E', '.', ','].includes(event.key)) {
                        event.preventDefault()
                      }
                    }}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, durationMinutes: sanitizeDurationInput(event.target.value) }))
                    }
                  />
                </label>

                <label>
                  Precio
                  <input
                    type="number"
                    required
                    min="0"
                    step="100"
                    placeholder="Ej: 15000"
                    value={form.price}
                    disabled={creating}
                    onKeyDown={(event) => {
                      if (['-', '+', 'e', 'E'].includes(event.key)) {
                        event.preventDefault()
                      }
                    }}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, price: sanitizePriceInput(event.target.value) }))
                    }
                  />
                </label>
              </div>

              {activeStaff.length > 0 ? (
                <div className="servicio-seleccion-campo">
                  <span>Profesionales que lo realizan</span>
                  <div className="servicio-seleccion">
                    {activeStaff.map((person) => (
                      <label key={person.id}>
                        <input
                          type="checkbox"
                          checked={selectedStaffIds.includes(person.id)}
                          disabled={creating}
                          onChange={() => toggleStaffSelection(person.id)}
                        />
                        {person.displayName}
                      </label>
                    ))}
                  </div>
                  <small>Quienes estén seleccionados podrán recibir reservas para este servicio.</small>
                </div>
              ) : null}

              <label className="ajustes-interruptor">
                <input
                  type="checkbox"
                  checked={form.active}
                  disabled={creating}
                  onChange={(event) => setForm((current) => ({ ...current, active: event.target.checked }))}
                />
                Activo en reservas online
              </label>

              {createError ? <p className="error">{createError}</p> : null}

              <div className="modal-form-acciones">
                <button
                  type="submit"
                  className="primary primary-solid"
                  disabled={creating || !form.name.trim() || isDuplicateServiceName || !form.durationMinutes || form.price === ''}
                >
                  {creating ? 'Guardando…' : 'Agregar'}
                </button>
                <button type="button" className="secundario" disabled={creating} onClick={closeCreateService}>
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {priceUpdateOpen ? (
        <div className="modal-fondo" role="presentation" onClick={closePriceUpdate}>
          <div
            className="modal-tarjeta modal-tarjeta-form"
            role="dialog"
            aria-modal="true"
            aria-labelledby="price-update-title"
            onClick={(event) => event.stopPropagation()}
          >
            <form
              className="modal-form"
              onSubmit={(event) => {
                event.preventDefault()
                void applyPriceUpdate()
              }}
            >
              <h2 id="price-update-title">Actualizar precios</h2>
              <p className="modal-tarjeta-subheader">
                Aplicá un porcentaje a todos los servicios del catálogo.
              </p>

              <label>
                Acción
                <select
                  value={priceUpdateDirection}
                  disabled={updatingPrices}
                  onChange={(event) => setPriceUpdateDirection(event.target.value as PriceUpdateDirection)}
                >
                  <option value="increase">Aumentar</option>
                  <option value="decrease">Disminuir</option>
                </select>
              </label>

              <label>
                Porcentaje
                <input
                  type="number"
                  min="0"
                  max="1000"
                  step="0.1"
                  value={priceUpdatePercentage}
                  disabled={updatingPrices}
                  autoFocus
                  onChange={(event) => setPriceUpdatePercentage(event.target.value)}
                />
              </label>

              <p className="atenuado">Se actualizarán {services.length} servicios.</p>

              <div className="modal-form-acciones">
                <button type="button" className="secundario" disabled={updatingPrices} onClick={closePriceUpdate}>
                  Cancelar
                </button>
                <button type="submit" className="primary" disabled={updatingPrices}>
                  {updatingPrices ? 'Actualizando...' : 'Aplicar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
