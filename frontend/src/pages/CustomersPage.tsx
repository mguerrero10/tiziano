import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { History, Pencil, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { CustomerHistoryDialog } from '../components/CustomerHistoryDialog'
import { apiGet, apiPatch } from '../lib/api'

type Customer = {
  id: string
  name: string
  phone: string | null
  email: string | null
  appointmentCount: number
  lastAppointmentAt: string | null
}

type UpdatedCustomer = {
  id: string
  name: string
  phone: string | null
  email: string | null
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function CustomersPage() {
  const { session } = useAuth()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const editDialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!session) return
    apiGet<Customer[]>('/api/customers', session.access_token)
      .then(setCustomers)
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : 'No se pudieron cargar los clientes.')
      })
  }, [session])

  useEffect(() => {
    const dialog = editDialogRef.current
    if (!dialog) return
    if (editingCustomer && !dialog.open) dialog.showModal()
    if (!editingCustomer && dialog.open) dialog.close()
  }, [editingCustomer])

  function openEdit(customer: Customer) {
    setEditingCustomer(customer)
    setEditName(customer.name)
    setEditPhone(customer.phone && customer.phone !== 'Sin teléfono' ? customer.phone : '')
    setEditEmail(customer.email ?? '')
    setEditError(null)
  }

  function closeEdit() {
    if (savingEdit) return
    setEditingCustomer(null)
    setEditError(null)
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || !editingCustomer || savingEdit) return

    const trimmedName = editName.trim()
    if (!trimmedName) {
      setEditError('Ingresá el nombre y apellido del cliente.')
      return
    }

    setSavingEdit(true)
    setEditError(null)
    try {
      const updated = await apiPatch<UpdatedCustomer>(
        `/api/customers/${editingCustomer.id}`,
        session.access_token,
        {
          name: trimmedName,
          phone: editPhone.trim() || null,
          email: editEmail.trim() || null,
        },
      )
      setCustomers((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? { ...item, name: updated.name, phone: updated.phone, email: updated.email }
            : item,
        ),
      )
      setEditingCustomer(null)
    } catch (reason: unknown) {
      setEditError(reason instanceof Error ? reason.message : 'No se pudo actualizar el cliente.')
    } finally {
      setSavingEdit(false)
    }
  }

  const visibleCustomers = useMemo(() => {
    const normalizedQuery = normalize(query.trim())
    if (!normalizedQuery) return customers

    const digits = normalizedQuery.replace(/\D/g, '')
    return customers.filter((customer) => {
      const name = normalize(customer.name)
      const email = normalize(customer.email ?? '')
      const phone = (customer.phone ?? '').toLowerCase()
      const phoneDigits = (customer.phone ?? '').replace(/\D/g, '')
      return (
        name.includes(normalizedQuery)
        || email.includes(normalizedQuery)
        || phone.includes(normalizedQuery)
        || (digits.length > 0 && phoneDigits.includes(digits))
      )
    })
  }, [customers, query])

  return (
    <div className="panel">
      <section className="header-panel">
        <div>
          <span className="antetitulo">Base del salón</span>
          <h1>Clientes</h1>
          {customers.length > 0 ? (
            <p>{customers.length} {customers.length === 1 ? 'cliente registrado' : 'clientes registrados'}</p>
          ) : null}
        </div>
        {customers.length ? (
          <label className="lista-busqueda">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              placeholder="Buscar por nombre, teléfono o email"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Buscar clientes"
            />
          </label>
        ) : null}
      </section>

      <section className="tarjeta-panel tabla-tarjeta">
        {error ? <p className="error">{error}</p> : null}
        {visibleCustomers.length ? (
          <div className="datos-tabla clientes-tabla">
            <div className="datos-tabla-cabecera">
              <span>Cliente</span>
              <span>Contacto</span>
              <span>Turnos</span>
              <span>Última visita</span>
              <span>Acciones</span>
            </div>
            {visibleCustomers.map((customer) => (
              <article
                className="datos-tabla-fila clientes-fila-interactiva"
                key={customer.id}
                onClick={() => setSelectedCustomer(customer)}
              >
                <strong className="clientes-nombre">{customer.name}</strong>
                <span className="clientes-contacto">
                  {customer.phone || 'Sin teléfono'}
                  {customer.email ? <small>{customer.email}</small> : null}
                </span>
                <span className="clientes-turnos">{customer.appointmentCount}</span>
                <span className="clientes-ultima-visita">
                  {customer.lastAppointmentAt
                    ? new Date(customer.lastAppointmentAt).toLocaleDateString('es-AR')
                    : '—'}
                </span>
                <span className="clientes-historial-celda">
                  <button
                    type="button"
                    className="clientes-historial-boton"
                    aria-label={`Editar datos de ${customer.name}`}
                    title="Editar cliente"
                    onClick={(event) => {
                      event.stopPropagation()
                      openEdit(customer)
                    }}
                  >
                    <Pencil size={14} strokeWidth={2} aria-hidden="true" />
                    <span className="clientes-historial-texto">Editar</span>
                  </button>
                  <button
                    type="button"
                    className="clientes-historial-boton"
                    aria-label={`Ver historial de ${customer.name}`}
                    title="Ver historial"
                    onClick={(event) => {
                      event.stopPropagation()
                      setSelectedCustomer(customer)
                    }}
                  >
                    <History size={14} strokeWidth={2} aria-hidden="true" />
                    <span className="clientes-historial-texto">Historial</span>
                  </button>
                </span>
              </article>
            ))}
          </div>
        ) : !error && customers.length === 0 ? (
          <div className="vacio-situacion">
            <h2>Sin clientes registrados</h2>
          </div>
        ) : !error ? (
          <div className="vacio-situacion">
            <h2>Sin resultados</h2>
            <p>Ningun cliente coincide con “{query.trim()}”.</p>
          </div>
        ) : null}
      </section>
      <CustomerHistoryDialog
        customerId={selectedCustomer?.id ?? null}
        customerName={selectedCustomer?.name ?? null}
        accessToken={session?.access_token ?? null}
        onClose={() => setSelectedCustomer(null)}
      />
      <dialog
        ref={editDialogRef}
        className="nuevo-turno-dialog"
        aria-labelledby="editar-cliente-title"
        onClose={closeEdit}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="nuevo-turno-dialog-header">
          <div>
            <h1 id="editar-cliente-title">Editar cliente</h1>
            <p>Actualizá el nombre, apellido o datos de contacto.</p>
          </div>
          <button
            type="button"
            className="icono-boton"
            aria-label="Cerrar"
            disabled={savingEdit}
            onClick={closeEdit}
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <form className="modal-form" onSubmit={(event) => void submitEdit(event)}>
          <label>
            Nombre y apellido
            <input
              type="text"
              required
              maxLength={120}
              placeholder="Ej. Nadia Pérez"
              value={editName}
              disabled={savingEdit}
              onChange={(event) => setEditName(event.target.value)}
            />
          </label>
          <label>
            Teléfono
            <input
              type="tel"
              placeholder="Ej. 351 555-5555"
              value={editPhone}
              disabled={savingEdit}
              onChange={(event) => setEditPhone(event.target.value)}
            />
          </label>
          <label>
            Email (opcional)
            <input
              type="email"
              placeholder="cliente@ejemplo.com"
              value={editEmail}
              disabled={savingEdit}
              onChange={(event) => setEditEmail(event.target.value)}
            />
          </label>
          {editError ? <p className="error">{editError}</p> : null}
          <div className="modal-form-acciones">
            <button
              type="button"
              className="secundario"
              disabled={savingEdit}
              onClick={closeEdit}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="primary"
              disabled={savingEdit}
            >
              {savingEdit ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
