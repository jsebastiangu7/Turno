const MAP: Record<string, { label: string; tone: string }> = {
  // Validación
  PENDIENTE_DOCUMENTACION: { label: 'Documentación pendiente', tone: 'warning' },
  EN_REVISION: { label: 'En revisión', tone: 'info' },
  VALIDADO: { label: 'Validado', tone: 'success' },
  RECHAZADO: { label: 'Rechazado', tone: 'danger' },
  SUSPENDIDO: { label: 'Suspendido', tone: 'danger' },
  // Documentos
  PENDIENTE: { label: 'Pendiente', tone: 'warning' },
  APROBADO: { label: 'Aprobado', tone: 'success' },
  // Turnos
  BORRADOR: { label: 'Borrador', tone: '' },
  PUBLICADO: { label: 'Publicado', tone: 'info' },
  ABIERTO: { label: 'Abierto', tone: 'info' },
  CUPO_COMPLETO: { label: 'Cupo completo', tone: 'success' },
  EN_CURSO: { label: 'En curso', tone: 'brand' },
  EXTENSION_SOLICITADA: { label: 'Extensión solicitada', tone: 'warning' },
  FINALIZADO: { label: 'Finalizado', tone: '' },
  CANCELADO: { label: 'Cancelado', tone: 'danger' },
  // Asignaciones y contraofertas
  CONFIRMADA: { label: 'Confirmada', tone: 'success' },
  FINALIZADA: { label: 'Finalizada', tone: '' },
  CANCELADA: { label: 'Cancelada', tone: 'danger' },
  NO_ASISTIO: { label: 'No asistió', tone: 'danger' },
  ACEPTADA: { label: 'Aceptada', tone: 'success' },
  RECHAZADA: { label: 'Rechazada', tone: 'danger' },
  RETIRADA: { label: 'Retirada', tone: '' },
  SIN_CUPO: { label: 'Sin cupo', tone: 'warning' },
  PENDIENTE_MODERACION: { label: 'Pendiente de moderación', tone: 'warning' },
  // Cuentas de cobro
  PENDIENTE_FIRMA: { label: 'Pendiente de firma', tone: 'warning' },
  FIRMADA: { label: 'Firmada', tone: 'info' },
  PAGO_INFORMADO: { label: 'Pago informado', tone: 'info' },
  PAGO_CONFIRMADO: { label: 'Pago confirmado', tone: 'success' },
  PAGO_NO_RECIBIDO: { label: 'Pago no recibido', tone: 'danger' },
  // Cuentas
  ACTIVA: { label: 'Activa', tone: 'success' },
  INACTIVA: { label: 'Inactiva', tone: 'danger' },
};

export function StatusBadge({ status }: { status: string }) {
  const s = MAP[status] ?? { label: status, tone: '' };
  return <span className={`badge ${s.tone ? `badge-${s.tone}` : ''}`}>{s.label}</span>;
}
