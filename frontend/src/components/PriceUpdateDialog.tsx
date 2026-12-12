import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiPatch } from '../lib/api'

type PriceUpdateDirection = 'increase' | 'decrease'

export type PriceUpdateGroup = {
  key: string
  label: string
  count: number
}

type PricedItem = {
  id: string
  price: number
}

type Props<T extends PricedItem> = {
  items: T[]
  endpoint: string
  accessToken: string | null
  subtitle: string
  itemLabelSingular: string
  itemLabelPlural: string
  groups?: PriceUpdateGroup[]
  groupLabel?: string
  getItemGroupKey?: (item: T) => string
  onClose: () => void
  onUpdated: (updatedItems: T[]) => void
}

export function PriceUpdateDialog<T extends PricedItem>({
  items,
  endpoint,
  accessToken,
  subtitle,
  itemLabelSingular,
  itemLabelPlural,
  groups,
  groupLabel = 'Categorías',
  getItemGroupKey,
  onClose,
  onUpdated,
}: Props<T>) {
  const showGroups = Boolean(groups && groups.length > 1 && getItemGroupKey)
  const [direction, setDirection] = useState<PriceUpdateDirection>('increase')
  const [percentage, setPercentage] = useState('')
  const [selectedGroups, setSelectedGroups] = useState<string[]>(() =>
    groups ? groups.map((group) => group.key) : [],
  )
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !updating) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [updating, onClose])

  const allGroupsSelected = Boolean(groups && groups.length > 0 && selectedGroups.length === groups.length)

  const targets = useMemo(() => {
    if (!showGroups || !getItemGroupKey) return items
    return items.filter((item) => selectedGroups.includes(getItemGroupKey(item)))
  }, [items, showGroups, getItemGroupKey, selectedGroups])

  function toggleGroup(key: string) {
    setSelectedGroups((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    )
    setError(null)
  }

  function toggleAllGroups() {
    if (!groups) return
    setSelectedGroups(allGroupsSelected ? [] : groups.map((group) => group.key))
    setError(null)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!accessToken) return

    const pct = Number(percentage.trim().replace(',', '.'))
    const maxPct = direction === 'decrease' ? 100 : 1000
    if (!Number.isFinite(pct) || pct <= 0 || pct > maxPct) {
      setError('Ingresá un porcentaje válido.')
      return
    }
    if (targets.length === 0) {
      setError(`No hay ${itemLabelPlural} para actualizar.`)
      return
    }

    setUpdating(true)
    setError(null)
    try {
      const multiplier = direction === 'increase' ? 1 + pct / 100 : 1 - pct / 100
      const updated = await Promise.all(
        targets.map((item) => {
          const price = Math.max(0, Math.round(item.price * multiplier * 100) / 100)
          return apiPatch<T>(`${endpoint}/${item.id}`, accessToken, { price })
        }),
      )
      onUpdated(updated)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron actualizar los precios.')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="modal-fondo" role="presentation" onClick={() => { if (!updating) onClose() }}>
      <div
        className="modal-tarjeta modal-tarjeta-form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="price-update-title"
        onClick={(event) => event.stopPropagation()}
      >
        <form className="modal-form" onSubmit={(event) => void handleSubmit(event)}>
          <h2 id="price-update-title">Actualizar precios</h2>
          <p className="modal-tarjeta-subheader">{subtitle}</p>

          <label>
            Acción
            <select
              value={direction}
              disabled={updating}
              onChange={(event) => setDirection(event.target.value as PriceUpdateDirection)}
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
              max={direction === 'decrease' ? '100' : '1000'}
              step="0.1"
              value={percentage}
              disabled={updating}
              autoFocus
              onChange={(event) => setPercentage(event.target.value)}
            />
          </label>

          {showGroups && groups ? (
            <div className="servicio-seleccion-campo">
              <div className="servicio-seleccion-cabecera">
                <span>{groupLabel}</span>
                <button
                  type="button"
                  className="servicio-seleccion-accion"
                  disabled={updating}
                  onClick={toggleAllGroups}
                >
                  {allGroupsSelected ? 'Ninguna' : 'Seleccionar todas'}
                </button>
              </div>
              <div className="servicio-seleccion">
                {groups.map((group) => (
                  <label key={group.key}>
                    <input
                      type="checkbox"
                      checked={selectedGroups.includes(group.key)}
                      disabled={updating}
                      onChange={() => toggleGroup(group.key)}
                    />
                    {group.label} ({group.count})
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <p className="atenuado">
            Se actualizarán {targets.length} {targets.length === 1 ? itemLabelSingular : itemLabelPlural}.
          </p>

          {error ? <p className="error">{error}</p> : null}

          <div className="modal-form-acciones">
            <button type="button" className="secundario" disabled={updating} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="primary" disabled={updating || targets.length === 0}>
              {updating ? 'Actualizando...' : 'Aplicar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
