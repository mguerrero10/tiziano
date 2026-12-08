const PAYMENT_STATES: Record<string, { label: string; className: string }> = {
  paid: { label: 'Pagado', className: 'estado-pagado' },
  refunded: { label: 'Reembolsado', className: 'estado-cancelado' },
}

const APPOINTMENT_STATES: Record<string, { label: string; className: string }> = {
  pending: { label: 'Pendiente', className: 'estado-pendiente' },
  confirmed: { label: 'Confirmado', className: 'estado-confirmado' },
  cancelled: { label: 'Cancelado', className: 'estado-cancelado' },
  completed: { label: 'Completado', className: 'estado-completado' },
  no_show: { label: 'No vino', className: 'estado-ausente' },
}

type AppointmentBadgesProps = {
  status: string
  paymentMethod?: string | null
  paymentStatus?: string | null
}

export function AppointmentMethodBadge({ paymentMethod }: { paymentMethod?: string | null }) {
  const isMercadoPago = paymentMethod === 'mercadopago'
  return (
    <span className={`estado etiqueta-tipo etiqueta-tipo-metodo estado-metodo-${isMercadoPago ? 'mercadopago' : 'salon'}`}>
      {isMercadoPago ? 'Mercado Pago' : 'En el salón'}
    </span>
  )
}

export function AppointmentPaymentBadge({ paymentStatus }: { paymentStatus?: string | null }) {
  const state = (paymentStatus && PAYMENT_STATES[paymentStatus]) || {
    label: 'Pago pendiente',
    className: 'estado-pendiente',
  }
  return (
    <span className={`estado etiqueta-tipo etiqueta-tipo-pago ${state.className}`}>
      {state.label}
    </span>
  )
}

export function AppointmentStatusBadge({ status }: { status: string }) {
  const state = APPOINTMENT_STATES[status]
  return (
    <span className={`estado etiqueta-tipo etiqueta-tipo-turno ${state?.className ?? ''}`}>
      {state?.label ?? status}
    </span>
  )
}

export function AppointmentBadges({
  status,
  paymentMethod,
  paymentStatus,
}: AppointmentBadgesProps) {
  return (
    <span className="turno-etiquetas">
      <AppointmentMethodBadge paymentMethod={paymentMethod} />
      <AppointmentPaymentBadge paymentStatus={paymentStatus} />
      <AppointmentStatusBadge status={status} />
    </span>
  )
}

export function AppointmentBadgeLegend() {
  return (
    <p className="etiqueta-referencias" aria-label="Referencia de badges">
      <span className="etiqueta-referencias-elemento">
        <i className="etiqueta-referencias-punto etiqueta-referencias-punto-metodo" aria-hidden="true" />
        Método de pago
      </span>
      <span className="etiqueta-referencias-elemento">
        <i className="etiqueta-referencias-punto etiqueta-referencias-punto-pago" aria-hidden="true" />
        Pago
      </span>
      <span className="etiqueta-referencias-elemento">
        <i className="etiqueta-referencias-punto etiqueta-referencias-punto-turno" aria-hidden="true" />
        Estado del turno
      </span>
    </p>
  )
}
