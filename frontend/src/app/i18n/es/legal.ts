export interface LegalSection {
  title: string;
  paragraphs: string[];
  items?: string[];
  closing?: string;
}

const termsSections: LegalSection[] = [
  {
    title: '1. Quiénes somos y qué aceptas',
    paragraphs: [
      'Nítido es una plataforma de Zelunko operada por {{ name }}, con domicilio en {{ address }} (en adelante, "Nítido" o "nosotros"). Para cualquier duda sobre estos Términos y Condiciones escribe a {{ email }}.',
      'Estos Términos regulan el uso del sitio, del portal público, del sistema para ópticas y de las aplicaciones móviles de Nítido (en conjunto, el "Servicio"). Al crear una cuenta, marcar la casilla de aceptación o usar el Servicio, aceptas estos Términos y el Aviso de Privacidad. Si no estás de acuerdo, no uses el Servicio.',
      'Si aceptas en nombre de una óptica o de cualquier otra empresa, declaras que tienes facultades para obligarla, y en ese caso "tú" se refiere también a esa empresa.',
      'Aceptar por medios electrónicos, por ejemplo al marcar la casilla del registro, tiene la misma validez que tu firma autógrafa. Guardamos la fecha y la versión de los Términos que aceptaste, y ese registro sirve como prueba de tu aceptación.',
    ],
  },
  {
    title: '2. Definiciones',
    paragraphs: ['En estos Términos:'],
    items: [
      '"Portal" es el catálogo público donde cualquier persona busca ópticas, ve sus productos y los aparta.',
      '"Sistema" es el conjunto de herramientas para ópticas: pacientes, examen de la vista, agenda, punto de venta, órdenes de laboratorio, inventario, seguimiento de clientes, caja, facturación, sucursales y reportes.',
      '"Óptica" es la persona física o moral que contrata el Sistema y publica sus productos en el Portal, junto con su personal.',
      '"Cliente" es la persona que usa el Portal para consultar o apartar productos.',
      '"Apartado" es la solicitud que hace un Cliente para que una Óptica le reserve un producto en una sucursal, sin pago en línea.',
      '"Contenido" es toda la información, textos, fotos, precios, archivos y datos que un usuario captura o sube al Servicio.',
    ],
  },
  {
    title: '3. Qué es Nítido y qué no es',
    paragraphs: [
      'Nítido es una herramienta tecnológica. Ofrece a las Ópticas un sistema para administrar su operación y a las personas un Portal para encontrar ópticas y apartar productos.',
      'Nítido no es una óptica, no vende, no cobra, no envía ni entrega productos, y no presta servicios de optometría, oftalmología ni de salud de ningún tipo. Tampoco es parte de la relación entre la Óptica y sus Clientes o pacientes: cualquier compraventa, apartado, examen, receta, garantía, devolución, factura o servicio se celebra únicamente entre la Óptica y la persona que la contrata.',
      'Nítido no es agente, representante, socio, franquiciante ni empleador de ninguna Óptica, y ninguna Óptica puede presentarse como tal. Tampoco fabrica, importa ni distribuye los productos que se publican en el Portal.',
      'El orden en que aparecen las Ópticas y sus productos en el Portal depende de tu búsqueda y de datos como la ubicación y la existencia; no es una recomendación ni una calificación.',
    ],
  },
  {
    title: '4. Tu cuenta',
    paragraphs: [
      'Para apartar en el Portal o usar el Sistema necesitas una cuenta con un correo electrónico verificado. Debes ser mayor de 18 años y tener capacidad legal para obligarte.',
      'Te comprometes a dar información verdadera, completa y actualizada, a mantener en secreto tu contraseña y a no compartir tu cuenta. Todo lo que se haga desde tu cuenta se considera hecho por ti. Si crees que alguien entró sin tu permiso, cambia tu contraseña y avísanos de inmediato a {{ email }}.',
      'Las cuentas del personal de una Óptica las autoriza y administra el administrador de esa Óptica, que decide qué puede ver y hacer cada persona. La Óptica responde por los actos de su personal dentro del Servicio y por dar de baja los accesos de quien deja de trabajar con ella.',
    ],
  },
  {
    title: '5. Portal público y apartados',
    paragraphs: [
      'Los productos, fotos, descripciones, precios, promociones, existencias, horarios y domicilios que ves en el Portal los publica cada Óptica desde su propio inventario. Nítido no los revisa uno por uno ni garantiza que sean exactos, que estén completos o que sigan vigentes al momento en que llegues a la sucursal.',
      'Un Apartado es una solicitud, no una compra. No genera cobro en línea ni obliga a Nítido a nada. La Óptica puede confirmarlo o rechazarlo, y el Apartado vence solo si no se recoge dentro del plazo que fija cada Óptica. El precio final, la forma de pago, los anticipos, la entrega, las garantías, los cambios y las devoluciones los define y cumple la Óptica conforme a la ley.',
      'Nítido puede limitar el número de Apartados activos por cuenta y suspender las cuentas que aparten sin intención real de recoger.',
      'El chat y la cita para recoger un Apartado son un canal entre el Cliente y la Óptica. Nítido no participa en esas conversaciones ni responde por lo que ahí se diga, se ofrezca o se acuerde.',
      'Nítido no avala, certifica ni recomienda a ninguna Óptica, ni verifica sus permisos, su personal o la calidad de sus productos y servicios. Elegir una Óptica es tu decisión. Cualquier queja o reclamación por un producto o servicio debes presentarla directamente a la Óptica.',
    ],
  },
  {
    title: '6. Salud visual',
    paragraphs: [
      'El Sistema permite a las Ópticas registrar exámenes de la vista, graduaciones y recetas, pero no diagnostica, no receta y no sustituye el criterio de un profesional. Los exámenes, las graduaciones, las recetas y cualquier indicación de salud son responsabilidad exclusiva de la Óptica y de los profesionales que los realizan, quienes deben contar con el título, la cédula y los permisos que exige la ley.',
      'Los cálculos, formatos, recordatorios y sugerencias del Sistema son apoyos de captura. La Óptica debe revisar cada dato antes de usarlo, entregarlo al paciente o mandarlo al laboratorio. Nítido no responde por errores de graduación, de captura, de fabricación o de adaptación de lentes.',
      'El Sistema no es un dispositivo médico ni un sistema de expediente clínico electrónico certificado conforme a las normas oficiales mexicanas. Si la Óptica está obligada a llevar expedientes, registros o bitácoras conforme a la regulación sanitaria, cumplir esas normas, y conservar la información por los plazos que señalan, es su responsabilidad.',
      'Nada de lo que aparece en el Servicio es consejo médico, y el Servicio no sirve para atender urgencias. Si tienes un problema de la vista, acude con un profesional de la salud visual.',
    ],
  },
  {
    title: '7. Obligaciones de la Óptica',
    paragraphs: ['Al usar el Sistema, la Óptica se obliga a:'],
    items: [
      'Operar legalmente: contar con sus registros fiscales, avisos y permisos sanitarios, y con personal calificado para los servicios que ofrece.',
      'Publicar información verdadera y actualizada, y respetar frente a sus Clientes los precios, promociones y condiciones que anuncia, conforme a la Ley Federal de Protección al Consumidor.',
      'Atender los Apartados que confirma y responder directamente a sus Clientes y pacientes por ventas, garantías, devoluciones, facturas y servicios.',
      'Tener derecho a usar las fotos, marcas, logotipos y textos que sube al Servicio.',
      'Capturar correctamente su información. Los reportes, cortes de caja, comisiones, saldos y existencias se calculan con lo que la Óptica registra, y le corresponde revisarlos.',
      'Conservar por su cuenta la documentación que la ley le exige, incluidos expedientes, recetas firmadas y comprobantes fiscales.',
      'Cumplir la regulación sanitaria y de publicidad de los productos que ofrece, como lentes graduados y lentes de contacto, y contar con los avisos o permisos que esa publicidad requiera.',
      'Enviar recordatorios, avisos de seguimiento, felicitaciones o promociones solo a quienes aceptaron recibirlos. Esos mensajes los manda la Óptica, no Nítido, y le corresponde respetar a quien pide dejar de recibirlos y a quien está inscrito en el Registro Público para Evitar Publicidad.',
      'Responder como único patrón de su personal. Entre Nítido y el personal de la Óptica no existe relación laboral alguna.',
    ],
  },
  {
    title: '8. Datos personales de pacientes y clientes',
    paragraphs: [
      'Respecto de los datos de sus pacientes y clientes, incluidos los datos de graduación y salud visual, que la ley considera sensibles, la Óptica es la responsable del tratamiento y Nítido actúa como encargado: los trata únicamente para prestarle el Servicio y siguiendo sus instrucciones.',
      'Corresponde a la Óptica poner a disposición de sus pacientes y clientes su propio aviso de privacidad, obtener el consentimiento que exige la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (expreso y por escrito cuando se trate de datos sensibles), atender las solicitudes de acceso, rectificación, cancelación y oposición, y limitar el acceso de su personal a lo que cada quien necesita.',
      'Si la Óptica registra datos de menores de edad o de personas que no pueden decidir por sí mismas, le corresponde obtener el consentimiento de su padre, madre o tutor.',
      'La Óptica declara que tiene derecho a tratar todos los datos que captura o importa al Sistema, incluidas las listas de pacientes y clientes que traiga de otros sistemas.',
      'La Óptica autoriza a Nítido a apoyarse en proveedores, por ejemplo de alojamiento, respaldo, correo y mensajería, que tratan los datos por cuenta de Nítido y con obligaciones de confidencialidad.',
      'Si Nítido detecta una vulneración de seguridad que afecte de forma significativa los datos de una Óptica, le avisará sin demora injustificada con la información que tenga. Avisar a los pacientes y clientes afectados corresponde a la Óptica, como responsable.',
      'Nítido puede generar y usar información estadística y agregada sobre el uso del Servicio, que no identifica a ninguna persona ni a ninguna Óptica, para operar y mejorar el Servicio.',
      'Los datos de contacto que deja un Cliente al apartar se comparten con la Óptica a la que le apartó, que los usa bajo su propia responsabilidad.',
      'El tratamiento de los datos de las cuentas de la plataforma se explica en el Aviso de Privacidad de Nítido.',
    ],
  },
  {
    title: '9. Suscripción, precios y pagos',
    paragraphs: [
      'El uso del Portal por parte de los Clientes no tiene costo. El Sistema se ofrece a las Ópticas por suscripción, en los planes, periodos y precios que se muestran dentro del Sistema al momento de contratar. Los precios están en pesos mexicanos e incluyen IVA.',
      'Mientras Nítido se ofrezca sin costo o en periodo de prueba, no se hace ningún cargo. Antes de empezar a cobrar te avisaremos y tendrás que elegir un plan y registrar una forma de pago para conservar el acceso completo.',
      'La suscripción se renueva automáticamente al final de cada periodo, mensual o anual, con cargo a la forma de pago registrada, hasta que canceles la renovación. Puedes cancelarla cuando quieras desde el Sistema: no se harán más cobros y conservas el acceso completo hasta que termine el periodo ya pagado.',
      'Los pagos realizados no son reembolsables, ni total ni parcialmente, por periodos no utilizados, salvo cuando la ley disponga lo contrario. Al subir de plan se cobra la diferencia proporcional a los días que faltan del periodo; al bajar de plan, el cambio aplica desde la siguiente renovación.',
      'Si un cobro no se puede realizar o la suscripción vence, la cuenta de la Óptica puede quedar en modo de solo lectura hasta que se regularice el pago.',
      'Podemos cambiar los precios y el contenido de los planes. Te avisaremos por correo con al menos 30 días naturales de anticipación, y el cambio aplicará a partir de tu siguiente renovación. Si no estás de acuerdo, puedes cancelar antes de esa fecha.',
      'Los cobros los procesa un proveedor de pagos externo. Nítido no ve ni guarda los datos completos de tu tarjeta, y no responde por rechazos, retenciones o comisiones de tu banco o del proveedor de pagos.',
      'Si no reconoces un cargo, escríbenos a {{ email }} antes de disputarlo con tu banco, para aclararlo. Mientras una disputa o contracargo esté abierto, podemos suspender la cuenta.',
      'Si necesitas factura por tu suscripción, pídela con tus datos fiscales completos dentro del mismo mes en que pagaste. Pasado ese plazo, el pago puede haberse incluido en la factura global al público en general.',
    ],
  },
  {
    title: '10. Facturación electrónica y obligaciones fiscales',
    paragraphs: [
      'El Sistema permite a la Óptica emitir comprobantes fiscales (CFDI) a través de un proveedor autorizado de certificación. La Óptica es la única emisora y responsable de sus comprobantes: de sus datos fiscales y certificados, de los datos del receptor, de los conceptos, claves, impuestos e importes, de las cancelaciones y de cumplir sus obligaciones ante el SAT.',
      'Nítido no presta asesoría fiscal, contable ni legal, y no responde por multas, recargos, comprobantes rechazados o cancelados, ni por fallas o demoras del SAT o del proveedor de certificación.',
    ],
  },
  {
    title: '11. Uso permitido',
    paragraphs: ['Al usar el Servicio te comprometes a no:'],
    items: [
      'Usarlo para fines ilícitos, fraudulentos o que afecten derechos de terceros.',
      'Publicar información falsa o engañosa, productos que no tienes, o productos cuya venta esté prohibida o requiera un permiso que no tienes.',
      'Apartar productos sin intención real de recogerlos, o hacerte pasar por otra persona u óptica.',
      'Acosar, insultar o amenazar a otras personas en el chat o por cualquier otro medio del Servicio.',
      'Intentar entrar a cuentas, datos o sistemas que no te corresponden, ni probar o evadir las medidas de seguridad.',
      'Copiar, extraer o recolectar de forma masiva o automatizada la información del Portal o de otros usuarios.',
      'Descompilar, modificar, revender, rentar o sublicenciar el Servicio, o usarlo para construir un producto que compita con él.',
      'Introducir virus, código malicioso o cualquier cosa que sobrecargue o dañe el Servicio.',
    ],
    closing:
      'Podemos retirar Contenido y suspender o cancelar cuentas que incumplan esta sección, sin responsabilidad para Nítido.',
  },
  {
    title: '12. Tu Contenido',
    paragraphs: [
      'El Contenido es de quien lo sube. Para poder prestar el Servicio, nos das una licencia no exclusiva, gratuita y vigente mientras tengas tu cuenta para alojar, copiar, mostrar y transmitir tu Contenido; en el caso de lo que la Óptica decide publicar en el Portal, esa licencia incluye mostrarlo al público.',
      'Tú respondes por tu Contenido: declaras que es verdadero, que tienes los derechos y autorizaciones necesarios para usarlo y que no viola la ley ni derechos de terceros. Nítido no está obligado a revisarlo, pero puede retirarlo si recibe una queja o detecta un incumplimiento.',
    ],
  },
  {
    title: '13. Propiedad intelectual de Nítido',
    paragraphs: [
      'El Servicio, su código, su diseño, sus textos, y las marcas y logotipos Nítido y Zelunko son propiedad de {{ name }} o de sus licenciantes y están protegidos por la ley. Te damos una licencia limitada, personal, no exclusiva, intransferible y revocable para usar el Servicio conforme a estos Términos. No adquieres ningún otro derecho.',
      'Si nos mandas ideas o sugerencias, podemos usarlas libremente sin obligación de pagarte ni de reconocerte autoría.',
    ],
  },
  {
    title: '14. Servicios de terceros',
    paragraphs: [
      'El Servicio depende de proveedores externos, por ejemplo de alojamiento, procesamiento de pagos, correo electrónico, mensajería, certificación de comprobantes fiscales, mapas y tiendas de aplicaciones. Esos servicios se rigen por sus propios términos, y Nítido no responde por sus fallas, interrupciones, cambios o decisiones.',
      'Si descargas la aplicación desde una tienda de aplicaciones, como App Store o Google Play, estos Términos son un acuerdo entre tú y Nítido, no con la tienda. La tienda no está obligada a dar soporte ni mantenimiento a la aplicación y no responde por ella, y también debes cumplir las condiciones de uso de esa tienda.',
      'Los enlaces a sitios de terceros se dan solo como referencia; no controlamos ni respondemos por su contenido.',
    ],
  },
  {
    title: '15. Disponibilidad, cambios y respaldos',
    paragraphs: [
      'Trabajamos para que el Servicio esté disponible y funcione bien, pero se presta "tal cual" y "según disponibilidad". En la medida que la ley lo permita, no garantizamos que funcione sin interrupciones ni errores, que sea compatible con todos los equipos, ni que cubra todas las necesidades de tu negocio.',
      'Podemos hacer mantenimiento, y modificar, agregar o retirar funciones. Algunas funciones pueden ofrecerse en fase de prueba, con operación limitada, y pueden cambiar o desaparecer.',
      'Aplicamos medidas razonables de seguridad y respaldo, pero ningún sistema es infalible. Te recomendamos conservar por tu cuenta una copia de la información que sea crítica para tu operación.',
      'Damos soporte por correo en días y horas hábiles, sin tiempos de respuesta ni de solución garantizados, salvo que tu plan diga otra cosa.',
      'Si importas información de otro sistema o la capturas de forma masiva, te corresponde revisar que haya quedado completa y correcta.',
      'El Servicio requiere conexión a internet y equipos compatibles, que corren por tu cuenta.',
    ],
  },
  {
    title: '16. Límites de responsabilidad',
    paragraphs: ['En la máxima medida que permita la ley aplicable, Nítido no responde por:'],
    items: [
      'Los productos, servicios, precios, existencias, exámenes, recetas, garantías, cobros, facturas, actos u omisiones de las Ópticas y de su personal.',
      'El incumplimiento de las obligaciones sanitarias, fiscales, laborales, de protección al consumidor o de protección de datos personales que corresponden a las Ópticas.',
      'La conducta de los Clientes, incluidos los Apartados que no se recogen y la información que proporcionan.',
      'Lo que los usuarios acuerden o se digan entre sí, dentro o fuera del Servicio.',
      'Errores en la información capturada por los usuarios y decisiones tomadas con base en reportes, cálculos o avisos del Sistema.',
      'Avisos, recordatorios o correos que no lleguen, lleguen tarde o caigan en correo no deseado.',
      'Interrupciones, fallas o pérdidas de información causadas por terceros, por tu conexión o tus equipos, por accesos no autorizados derivados del descuido de tus credenciales, o por caso fortuito o fuerza mayor.',
      'Daños indirectos, perjuicios, lucro cesante, pérdida de ventas, de clientes, de datos o de reputación.',
    ],
    closing:
      'Si a pesar de lo anterior Nítido resultara responsable frente a ti, su responsabilidad total y acumulada se limita al monto que hayas pagado a Nítido por el Servicio en los 12 meses anteriores al hecho que originó la reclamación. Si no pagaste nada en ese periodo, Nítido solo responde por los daños directos causados por su dolo o mala fe. Nada en estos Términos limita la responsabilidad que por ley no se puede limitar, ni los derechos irrenunciables que la Ley Federal de Protección al Consumidor reconoce a los consumidores. Los precios del Servicio toman en cuenta este reparto de riesgos.',
  },
  {
    title: '17. Indemnización',
    paragraphs: [
      'Te obligas a sacar en paz y a salvo a Nítido, a {{ name }} y a sus socios, directivos, empleados y proveedores de cualquier reclamación, demanda, multa, daño, pérdida o gasto, incluidos honorarios razonables de abogados, que derive de tu Contenido, de tu uso del Servicio, del incumplimiento de estos Términos o de la ley, o de la violación de derechos de terceros.',
      'En el caso de las Ópticas, esto incluye las reclamaciones de sus clientes, pacientes, personal, proveedores y autoridades por sus productos, servicios, publicidad, exámenes, recetas, comprobantes fiscales y por el tratamiento de datos personales.',
    ],
  },
  {
    title: '18. Suspensión y terminación',
    paragraphs: [
      'Puedes dejar de usar el Servicio en cualquier momento. La Óptica puede cancelar la renovación de su suscripción desde el Sistema, y cualquier usuario puede pedir el cierre de su cuenta escribiendo a {{ email }}.',
      'Podemos suspender o cancelar tu cuenta, o limitar el Servicio, si incumples estos Términos, si hay adeudos, si detectamos fraude o un riesgo para otros usuarios o para el Servicio, o si una autoridad lo ordena. Cuando sea razonable, te avisaremos antes y te daremos oportunidad de corregir.',
      'Antes de cancelar, a la Óptica le corresponde descargar o copiar la información que necesite conservar. Al terminar la suscripción, la cuenta de la Óptica queda en modo de solo lectura. La información se conserva por el tiempo necesario para cumplir obligaciones legales y atender reclamaciones, y después puede eliminarse; la Óptica puede pedir antes su eliminación, salvo aquello que debamos conservar por ley.',
      'Las secciones que por su naturaleza deben seguir vigentes, como propiedad intelectual, límites de responsabilidad, indemnización y ley aplicable, sobreviven a la terminación.',
    ],
  },
  {
    title: '19. Comunicaciones',
    paragraphs: [
      'Aceptas recibir por correo electrónico y dentro del Servicio los avisos relacionados con tu cuenta, tus Apartados, tu suscripción y estos Términos, y que esos medios tienen plena validez. Es tu responsabilidad mantener tu correo actualizado y revisar tu bandeja, incluida la de correo no deseado.',
      'Las notificaciones para Nítido deben enviarse a {{ email }}.',
    ],
  },
  {
    title: '20. Cambios a estos Términos',
    paragraphs: [
      'Podemos modificar estos Términos. La versión vigente siempre estará publicada en esta página con su fecha de última actualización. Si el cambio es importante, te avisaremos por correo o dentro del Servicio antes de que entre en vigor.',
      'Si sigues usando el Servicio después de esa fecha, se entiende que aceptas la nueva versión. Si no estás de acuerdo, debes dejar de usar el Servicio y, en su caso, cancelar tu suscripción.',
    ],
  },
  {
    title: '21. Disposiciones generales',
    paragraphs: [
      'Estos Términos, junto con el Aviso de Privacidad y las condiciones del plan contratado, son el acuerdo completo entre tú y Nítido sobre el Servicio.',
      'Si alguna cláusula resulta inválida, las demás siguen vigentes. Que Nítido no exija el cumplimiento de una cláusula en algún momento no significa que renuncie a hacerlo después.',
      'No puedes ceder tus derechos u obligaciones sin autorización escrita de Nítido. Nítido puede cederlos a una empresa de su grupo o a quien adquiera el Servicio, avisándote.',
      'Ninguna de las partes responde por incumplimientos causados por caso fortuito o fuerza mayor.',
      'Estos Términos no crean entre tú y Nítido una sociedad, asociación, mandato, comisión ni relación laboral. Los títulos de las secciones solo sirven para ubicar el texto y no cambian su sentido.',
    ],
  },
  {
    title: '22. Ley aplicable y jurisdicción',
    paragraphs: [
      'Estos Términos se rigen por las leyes federales de los Estados Unidos Mexicanos. Antes de iniciar cualquier procedimiento, las partes procurarán resolver sus diferencias de buena fe, escribiendo a {{ email }}.',
      'Para la interpretación y cumplimiento de estos Términos, las partes se someten a los tribunales competentes de {{ jurisdiction }} y renuncian a cualquier otro fuero que pudiera corresponderles por su domicilio presente o futuro. Lo anterior no afecta la competencia de la Procuraduría Federal del Consumidor cuando se trate de consumidores.',
    ],
  },
  {
    title: '23. Contacto',
    paragraphs: [
      'Dudas, quejas o aclaraciones sobre el Servicio o sobre estos Términos: {{ email }}. Domicilio: {{ address }}.',
      'Las quejas sobre un producto, un Apartado, un examen o una factura de una Óptica deben dirigirse a esa Óptica, cuyos datos de contacto aparecen en su perfil del Portal.',
    ],
  },
];

export const legal = {
  eyebrow: 'Legal',
  draft: 'Versión en preparación.',
  terms: {
    title: 'Términos y Condiciones',
    updated: 'Última actualización: 3 de diciembre de 2026.',
    summary:
      'En corto: Nítido es la herramienta; la venta, el cobro, la entrega, los exámenes y las facturas los hace cada óptica y ella responde por ellos.',
    sections: termsSections,
  },
  privacy: {
    title: 'Aviso de Privacidad',
    body: '{{ name }}, con domicilio en {{ address }}, es responsable del tratamiento de los datos de las cuentas de la plataforma. Los datos de contacto de quien aparta y los datos de salud visual de los pacientes los registra cada óptica, que responde por ellos ante sus pacientes; Nítido los trata solo para prestarle el servicio. Para ejercer tus derechos ARCO escribe a {{ email }}.',
  },
};
