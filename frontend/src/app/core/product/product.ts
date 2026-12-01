export interface ProductModule {
  title: string;
  text: string;
}

export interface ProductStep {
  title: string;
  text: string;
}

export const product = {
  name: 'Nítido',
  category: 'Sistema para ópticas',
  madeIn: 'Hecho en México',
  tagline: 'Tu óptica, nítida de punta a punta.',
  lead: 'Pacientes, examen de la vista, ventas, laboratorio, inventario y facturación en un solo sistema. En la computadora del mostrador y en tu teléfono.',
  status: 'Muy pronto',
  facts: [
    { value: 'Web, iOS y Android', label: 'La misma cuenta en todos lados' },
    { value: 'CFDI 4.0', label: 'Factura desde la venta' },
    { value: 'Multisucursal', label: 'De una óptica a una cadena' },
    { value: 'WhatsApp', label: 'Avisos y recordatorios al paciente' },
  ],
  modulesTitle: 'Todo lo que pasa en tu óptica, en un solo lugar',
  modulesLead:
    'Deja la libreta, el Excel y el sistema que solo cobra. Nítido sigue al paciente desde que agenda hasta que regresa por su siguiente par.',
  modules: [
    {
      title: 'Pacientes y expediente',
      text: 'Historia clínica visual y todas sus graduaciones en orden, con cada par que se ha llevado.',
    },
    {
      title: 'Examen de la vista',
      text: 'Refracción, agudeza visual, queratometría y lentes de contacto. La receta sale lista para imprimir o enviar.',
    },
    {
      title: 'Agenda',
      text: 'Citas por optometrista y sucursal, con recordatorio por WhatsApp para que el paciente sí llegue.',
    },
    {
      title: 'Punto de venta',
      text: 'Armazón, micas y tratamientos en una sola nota. Cotizaciones, anticipos, apartados y abonos.',
    },
    {
      title: 'Órdenes de laboratorio',
      text: 'Cada trabajo con su estado: pedido, en laboratorio, biselado, listo y entregado. El paciente recibe el aviso.',
    },
    {
      title: 'Inventario',
      text: 'Armazones por marca, modelo, color y calibre; micas, lentes de contacto y accesorios. Con código de barras y traspasos entre sucursales.',
    },
    {
      title: 'Seguimiento de clientes',
      text: 'Revisión anual, reposición de lentes de contacto, garantías y cumpleaños. Nítido te dice a quién buscar hoy.',
    },
    {
      title: 'Caja y facturación',
      text: 'Cortes de caja, comisiones por vendedor y factura CFDI 4.0 sin volver a capturar la venta.',
    },
    {
      title: 'Sucursales y permisos',
      text: 'Dueño, optometrista, vendedor, caja y laboratorio: cada quien ve lo que le toca, en cada sucursal.',
    },
    {
      title: 'Reportes',
      text: 'Ventas, lo que más se vende, trabajos atrasados y saldos por cobrar, por día, sucursal o vendedor.',
    },
  ] satisfies ProductModule[],
  flowTitle: 'Del examen a la entrega, sin perder un trabajo',
  flowLead: 'Así se mueve un par de lentes dentro de Nítido.',
  flow: [
    { title: 'Cita', text: 'El paciente agenda y recibe su recordatorio.' },
    { title: 'Examen', text: 'El optometrista captura la graduación en su expediente.' },
    { title: 'Venta', text: 'Se arma la nota con armazón, micas y anticipo.' },
    { title: 'Laboratorio', text: 'La orden viaja con la receta y se sigue su estado.' },
    { title: 'Entrega', text: 'Se avisa al paciente, se liquida y queda su garantía.' },
    { title: 'Seguimiento', text: 'Al año, Nítido te recuerda invitarlo a su revisión.' },
  ] satisfies ProductStep[],
  nationalTitle: 'Hecho para ópticas de todo México',
  nationalLead: 'Desde una óptica de barrio hasta una cadena con sucursales en varios estados.',
  national: [
    'Precios en pesos, IVA y facturación CFDI 4.0 con los catálogos del SAT.',
    'Domicilios con los 32 estados y código postal; cada sucursal en su zona horaria.',
    'Datos de salud protegidos y aviso de privacidad conforme a la ley mexicana.',
    'Pagos en efectivo, tarjeta, transferencia y meses sin intereses.',
  ],
  devicesTitle: 'Lo mismo en el mostrador y en tu teléfono',
  devicesLead:
    'La web y la app de iOS y Android tienen las mismas pantallas y la misma información. Empieza una venta en la computadora y revisa el trabajo desde el celular.',
  closingTitle: 'Nítido está por llegar',
  closingLead:
    'Estamos construyendo el sistema más completo para ópticas en México. Muy pronto podrás crear tu cuenta.',
  seal: 'Un producto de',
  rights: 'Todos los derechos reservados.',
};
