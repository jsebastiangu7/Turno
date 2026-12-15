/**
 * Marca de Turnea: un pin de ubicación con un reloj adentro (turnos por horas, cerca de ti).
 * `tone="light"` para fondos oscuros.
 */
export function Logo({ tone = 'dark', size = 32, showName = true }: { tone?: 'dark' | 'light'; size?: number; showName?: boolean }) {
  return (
    <span className={`logo logo-${tone}`}>
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#076DF2" />
        <path d="M16 6.5a7.5 7.5 0 0 1 7.5 7.5c0 5.4-7.5 11.5-7.5 11.5S8.5 19.4 8.5 14A7.5 7.5 0 0 1 16 6.5z" fill="#fff" />
        <circle cx="16" cy="14" r="4" fill="#F28907" />
        <path d="M16 11.8V14l1.6 1" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      </svg>
      {showName && <span className="logo-name">Turnea</span>}
    </span>
  );
}
