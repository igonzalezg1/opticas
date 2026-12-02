export const shared = {
  calendarGrid: {
    appointments: { one: '{{ count }} cita', other: '{{ count }} citas' },
  },
  comingSoon: {
    title: 'Muy pronto',
    text: 'Esta sección llegará en una próxima versión.',
  },
  conektaCard: {
    simulated: {
      note: 'Modo de prueba: todavía no hay pasarela de pago, así que no se cobra nada.',
      number: 'Número de tarjeta',
      hint: 'Usa 4242 4242 4242 4242 para un pago aprobado o 4000 0000 0000 0002 para simular un rechazo.',
      pay: 'Pagar (prueba)',
    },
    loadError: 'No pudimos cargar el formulario de pago. Revisa tu conexión e intenta de nuevo.',
    loading: 'Cargando pago seguro de Conekta…',
  },
  select: { placeholder: 'Elegir' },
  spine3d: {
    instructions: 'Arrastra de lado a lado para girarla; toca una vértebra para elegirla.',
    views: { back: 'Atrás', oblique: 'Oblicua', side: 'Lado', front: 'Frente' },
  },
  zelunkoSeal: {
    ariaLabel: 'Un producto de Zelunko (se abre en otra pestaña)',
    before: 'Un producto de',
  },
};
