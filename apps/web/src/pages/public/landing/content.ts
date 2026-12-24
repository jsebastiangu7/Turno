/** Textos de la landing. Los precios Profesional y Agencia están pendientes de confirmación comercial. */

export const STATS = [
  { value: '$0', label: 'hasta 2 eventos al mes' },
  { value: '0 %', label: 'comisión sobre los pagos' },
  { value: 'Sin límite', label: 'de cupos por evento' },
  { value: '1 km', label: 'de radio inicial, y crece solo' },
];

/** Cada fila enfrenta un problema con la forma en que Turnea lo resuelve. */
export const COMPARISON = [
  {
    without: 'Grupos de WhatsApp con cientos de mensajes y nadie confirma.',
    with: 'Un turno publicado con cupos que se llenan sin sobreasignar.',
  },
  {
    without: 'No sabes quién va a llegar ni si tiene sus documentos al día.',
    with: 'Documentos revisados por el equipo de Turnea antes de aceptar turnos.',
  },
  {
    without: 'Personas que viven a dos horas del evento y llegan tarde.',
    with: 'Candidatos ordenados por distancia al lugar del turno.',
  },
  {
    without: 'Hojas de cálculo para tallas, alergias y asistencia.',
    with: 'Tallas, alergias, llegada y salida en el mismo panel.',
  },
];

export const STEPS = [
  {
    title: 'Registra tu empresa',
    text: 'Datos de la empresa y documentos. Mientras validamos puedes preparar turnos como borrador.',
  },
  { title: 'Publica el turno', text: 'Define cupos, pago fijo o negociable, aptitudes, dotación y alimentación.' },
  { title: 'Recibe y coordina', text: 'Las personas cercanas aceptan o te contraofertan. Tú decides y sigues el día en vivo.' },
];

export const PERSON_POINTS = [
  { icon: 'pin', text: 'Turnos cerca de tu casa, ordenados por distancia.' },
  { icon: 'cash', text: 'Pago, horario y lo que te entregan, antes de aceptar.' },
  { icon: 'chat', text: 'Propón tu tarifa en los turnos negociables.' },
  { icon: 'shield', text: 'Tu ubicación exacta nunca se muestra a la empresa.' },
];

export const STUDENT_POINTS = [
  {
    title: 'Tú manejas tu tiempo',
    text: 'Aceptas solo los turnos que encajan con tu horario de clases: noches, fines de semana o vacaciones.',
  },
  {
    title: 'Cerca de donde estés',
    text: 'Registra la ubicación de tu casa o de tu universidad y ve primero los turnos más cercanos.',
  },
  {
    title: 'Experiencia para tu hoja de vida',
    text: 'Eventos, servicio, logística: cada turno terminado queda en tu historial.',
  },
];

export const SECTORS = [
  ['Eventos', 'Activaciones de marca', 'Ferias', 'Restaurantes', 'Hoteles', 'Logística'],
  ['Bodegas e inventarios', 'Atención al cliente', 'Aseo y mantenimiento', 'Montajes', 'Temporadas'],
];

export const PLANS = [
  { name: 'Gratis', price: '$0', events: '2 eventos al mes', support: 'Soporte por correo', cta: 'Empezar gratis' },
  { name: 'Básico', price: '$60.000', events: '5 eventos al mes', support: 'Soporte por correo', cta: 'Elegir Básico' },
  {
    name: 'Profesional',
    price: '$150.000',
    events: '15 eventos al mes',
    support: 'Soporte por WhatsApp',
    cta: 'Elegir Profesional',
    hot: true,
  },
  { name: 'Agencia', price: '$350.000', events: '40 eventos al mes', support: 'Soporte prioritario', cta: 'Elegir Agencia' },
];

export const FAQS = [
  [
    '¿Puedo usar Turnea si estoy estudiando?',
    'Sí. Turnea es ideal para universitarios: tú decides qué turnos tomar según tu horario de clases. Solo necesitas ser mayor de edad.',
  ],
  [
    '¿Turnea contrata a las personas?',
    'No. Turnea es un puente: no es empleador ni Empresa de Servicios Temporales. La relación y el pago son directos entre la empresa y la persona.',
  ],
  [
    '¿Qué cuenta como un evento?',
    'Una publicación con su fecha, lugar y todos los cupos que necesites. Si el evento dura varios días, cada jornada cuenta aparte.',
  ],
  ['¿Hay límite de cupos?', 'No, en ningún plan. Todos los planes tienen las mismas funciones; cambian los eventos al mes y el soporte.'],
  ['¿Cuánto le cuesta a una persona?', 'Nada. Registrarse, postularse y trabajar es gratis, y Turnea nunca descuenta del pago.'],
  ['¿Quién le paga a la persona?', 'La empresa, directamente. Por eso pedimos el RUT vigente en el perfil de la persona.'],
  [
    '¿Si cancelo un turno lo pierdo?',
    'Puedes volver a tomarlo después de unos segundos si aún hay cupo. Las cancelaciones quedan en tu historial.',
  ],
  ['¿Necesito instalar algo?', 'No. Turnea funciona desde el navegador del celular o del computador.'],
];

/** Menú: dos públicos, cada uno con sus grupos de enlaces. */
export interface MenuAudience {
  id: 'empresas' | 'personas';
  label: string;
  groups: { title: string; links: { label: string; href: string }[] }[];
  cta: { title: string; text: string; label: string; to: string };
}
export const MENU: MenuAudience[] = [
  {
    id: 'empresas',
    label: 'Empresas',
    groups: [
      {
        title: 'Funciones',
        links: [
          { label: 'Cupos sin sobreasignar', href: '#cupos' },
          { label: 'Contraofertas', href: '#contraofertas' },
          { label: 'Asistencia en vivo', href: '#asistencia' },
          { label: 'Cuenta de cobro', href: '#cuenta-de-cobro' },
        ],
      },
      {
        title: 'Conoce Turnea',
        links: [
          { label: 'Cómo funciona', href: '#como' },
          { label: 'Antes y después', href: '#antes-y-despues' },
          { label: 'Sectores', href: '#sectores' },
          { label: 'Precios', href: '#precios' },
        ],
      },
    ],
    cta: {
      title: 'Tus dos primeros eventos del mes son gratis',
      text: 'Pagas por eventos, no por persona.',
      label: 'Registrar mi empresa',
      to: '/registro/empresa',
    },
  },
  {
    id: 'personas',
    label: 'Personas',
    groups: [
      {
        title: 'Para ti',
        links: [
          { label: 'Turnos cerca de ti', href: '#personas' },
          { label: 'Universitarios', href: '#universitarios' },
          { label: 'Propón tu tarifa', href: '#contraofertas' },
        ],
      },
      {
        title: 'Antes de empezar',
        links: [
          { label: 'Cuánto cuesta', href: '#precios' },
          { label: 'Preguntas frecuentes', href: '#preguntas' },
        ],
      },
    ],
    cta: {
      title: 'Crear tu perfil no cuesta nada',
      text: 'Turnos por horas, en los días que tú eliges.',
      label: 'Crear mi perfil',
      to: '/registro/persona',
    },
  },
];
