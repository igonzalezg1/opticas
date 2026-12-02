export const today = {
  branch: 'Sucursal',
  retry: 'Reintentar',
  quick: {
    label: 'Accesos rápidos',
    newSale: 'Nueva venta',
    newPatient: 'Nuevo paciente',
    newAppointment: 'Nueva cita',
  },
  attention: {
    title: 'Requiere tu atención',
    allClear: 'Todo al día',
    allClearBody: 'No hay nada pendiente en esta sucursal por ahora.',
    reservations: {
      one: 'apartado por confirmar',
      other: 'apartados por confirmar',
    },
    reservationsHint: 'Confirma o rechaza para liberar las piezas.',
    labOverdue: {
      one: 'trabajo atrasado',
      other: 'trabajos atrasados',
    },
    labOverdueHint: 'Ya pasó la fecha prometida al paciente.',
    labReady: {
      one: 'trabajo listo para entregar',
      other: 'trabajos listos para entregar',
    },
    labReadyHint: 'Avísale al paciente que puede pasar.',
    followUpsOverdue: {
      one: 'seguimiento vencido',
      other: 'seguimientos vencidos',
    },
    followUpsOverdueHint: 'Gente a la que ya tocaba escribirle.',
    followUpsToday: {
      one: 'seguimiento para hoy',
      other: 'seguimientos para hoy',
    },
    followUpsTodayHint: 'Revisiones, reposiciones y avisos de hoy.',
    restock: {
      one: 'producto por resurtir',
      other: 'productos por resurtir',
    },
    restockItem: '{{ name }} ({{ available }} de {{ min }})',
    cashClosed: 'La caja está cerrada',
    cashClosedHint: 'Ábrela para registrar cobros del día.',
    open: 'Abrir',
  },
  cash: {
    open: 'Caja abierta desde las {{ time }}',
    manage: 'Ver caja',
  },
  appointments: {
    title: 'Citas de hoy',
    empty: 'No hay citas hoy.',
    emptyAction: 'Agendar una cita',
    next: 'Siguiente',
    seeAgenda: 'Ver agenda',
    more: {
      one: 'y {{ count }} cita más en la agenda',
      other: 'y {{ count }} citas más en la agenda',
    },
  },
  sales: {
    title: 'Ventas de hoy',
    count: { one: 'venta', other: 'ventas' },
    collected: 'Cobrado hoy',
    none: 'Aún no hay ventas hoy.',
    action: 'Ver ventas',
  },
};
