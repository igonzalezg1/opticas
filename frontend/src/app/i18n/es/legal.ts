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
    title: '8. Datos personales de pacientes y clientes (acuerdo de encargo)',
    paragraphs: [
      'Respecto de los datos de sus pacientes y clientes, incluidos los datos de graduación y salud visual, que la ley considera sensibles, la Óptica es la responsable del tratamiento y Nítido actúa como encargado. Esta sección es el acuerdo de encargo entre la Óptica y Nítido para efectos de la Ley Federal de Protección de Datos Personales en Posesión de los Particulares, y aplica mientras Nítido conserve datos de la Óptica.',
      'Nítido trata esos datos únicamente para prestarle el Servicio a la Óptica y conforme a sus instrucciones, que son estos Términos y lo que la Óptica hace y configura dentro del Sistema. No los usa para fines propios, no los vende, no los transfiere a terceros y no los comparte con otras Ópticas, salvo que la Óptica lo instruya o que una autoridad competente lo ordene; en ese último caso avisará antes a la Óptica, si la ley lo permite.',
      'Nítido guarda confidencialidad sobre esos datos, también después de terminada la relación. Solo tiene acceso el personal que lo necesita para operar el Servicio y dar soporte, obligado a la misma confidencialidad, y no consulta los datos de pacientes salvo para atender una solicitud de soporte de la Óptica, corregir una falla o cumplir una obligación legal.',
      'Nítido aplica medidas de seguridad administrativas, técnicas y físicas para proteger esos datos, entre ellas: conexiones cifradas, cifrado adicional de la información que viaja entre el Sistema y sus aplicaciones, contraseñas guardadas de forma no legible, separación de los datos de cada Óptica, acceso por cuenta y por rol, y respaldos diarios.',
      'La Óptica autoriza a Nítido a apoyarse en proveedores, por ejemplo de alojamiento, respaldo, correo y mensajería, que tratan los datos por cuenta de Nítido, solo para prestar el Servicio y con obligaciones de confidencialidad y seguridad. Algunos pueden estar fuera de México. Nítido responde frente a la Óptica por lo que esos proveedores hagan con los datos, y entrega la lista vigente a la Óptica que la pida a {{ email }}.',
      'Corresponde a la Óptica poner a disposición de sus pacientes y clientes su propio aviso de privacidad, obtener el consentimiento que exige la ley (expreso y por escrito cuando se trate de datos sensibles), atender las solicitudes de acceso, rectificación, cancelación y oposición, y limitar el acceso de su personal a lo que cada quien necesita. Si un paciente o cliente dirige su solicitud a Nítido, Nítido la remitirá a la Óptica y la apoyará, dentro de lo que el Sistema permite, para atenderla.',
      'Nítido publica en su sitio una plantilla de aviso de privacidad para pacientes. Es un apoyo, no asesoría legal: a la Óptica le corresponde completarla, adaptarla a su operación y revisarla con su asesor.',
      'Si la Óptica registra datos de menores de edad o de personas que no pueden decidir por sí mismas, le corresponde obtener el consentimiento de su padre, madre o tutor.',
      'La Óptica declara que tiene derecho a tratar todos los datos que captura o importa al Sistema, incluidas las listas de pacientes y clientes que traiga de otros sistemas.',
      'Si Nítido detecta una vulneración de seguridad que afecte de forma significativa los datos de una Óptica, le avisará sin demora injustificada al correo de su cuenta, con lo que sepa en ese momento: qué pasó, qué datos resultaron afectados y qué medidas se tomaron. Avisar a los pacientes y clientes afectados corresponde a la Óptica, como responsable.',
      'El dueño de la Óptica puede descargar en cualquier momento, desde su cuenta, una copia de sus datos en un formato de uso común, también cuando la suscripción ya terminó y la cuenta está en modo de solo lectura. Si no puede hacerlo, puede pedirla a {{ email }} y Nítido se la entregará dentro de los 30 días naturales siguientes. Nítido conserva los datos, sin usarlos para nada más, por lo menos 90 días naturales después de terminada la suscripción. Pasado ese plazo puede eliminarlos, y antes de hacerlo avisará a la Óptica al correo de su cuenta con al menos 30 días naturales de anticipación. La Óptica puede pedir que se eliminen antes. Lo que quede en respaldos se elimina conforme al ciclo normal de esos respaldos, y Nítido puede conservar bloqueado lo que la ley le obligue a guardar.',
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
      'Si necesitas factura por tu suscripción, pídela a {{ email }} con tus datos fiscales completos dentro del mismo mes en que pagaste. Pasado ese plazo, el pago puede haberse incluido en la factura global al público en general.',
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
      'Puedes dejar de usar el Servicio en cualquier momento. La Óptica puede cancelar la renovación de su suscripción desde el Sistema, y cualquier usuario puede eliminar su cuenta desde el Sistema, en la sección de su cuenta, o pedirlo escribiendo a {{ email }}. Al eliminar una cuenta del personal se borran su correo y su teléfono, y su nombre se conserva en los registros que hizo, porque forman parte del expediente de la Óptica. Cuando quien elimina su cuenta es el único dueño de la Óptica, la Óptica se cierra: su personal pierde el acceso, se cancela la renovación y sus datos se eliminan dentro de los 30 días naturales siguientes, por lo que debe descargar antes su copia.',
      'Podemos suspender o cancelar tu cuenta, o limitar el Servicio, si incumples estos Términos, si hay adeudos, si detectamos fraude o un riesgo para otros usuarios o para el Servicio, o si una autoridad lo ordena. Cuando sea razonable, te avisaremos antes y te daremos oportunidad de corregir.',
      'Al terminar la suscripción, la cuenta de la Óptica queda en modo de solo lectura: puede seguir consultando su información, pero no capturar. La copia de sus datos, el tiempo que se conservan y su eliminación se rigen por la sección 8. Conservar los expedientes, recetas y comprobantes por los plazos que marca la ley sigue siendo obligación de la Óptica, por lo que le conviene descargar su copia antes de dejar el Servicio.',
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

const privacySections: LegalSection[] = [
  {
    title: '1. Quién es el responsable',
    paragraphs: [
      '{{ name }}, con domicilio en {{ address }}, opera Nítido, una plataforma de Zelunko, y es responsable del tratamiento de los datos personales que se describen en este Aviso (en adelante, "Nítido" o "nosotros"). Para cualquier asunto de privacidad escribe a {{ email }}.',
      'Este Aviso aplica a las personas que tienen una cuenta en Nítido o que visitan el sitio. Las "Ópticas" son los negocios que contratan el sistema de Nítido; "Sistema", "Portal" y "Servicio" tienen el significado que les dan los Términos y Condiciones.',
    ],
  },
  {
    title: '2. Qué datos tratamos como responsables',
    paragraphs: ['De quienes tienen una cuenta o nos contactan, tratamos:'],
    items: [
      'Datos de identificación y contacto: nombre, correo electrónico y teléfono.',
      'Datos de la cuenta: contraseña (guardada de forma cifrada, no legible), la óptica a la que perteneces y tu rol, si eres parte del personal de una, y la fecha y versión de los Términos y del Aviso que aceptaste.',
      'De quienes usan el Portal: los productos que apartas, la sucursal elegida, tus citas para recoger y los mensajes que intercambias con la óptica en el chat del apartado.',
      'El estado y la ciudad que eliges al buscar ópticas. No pedimos la ubicación exacta de tu dispositivo.',
      'Probador virtual: usa la cámara de tu dispositivo para dibujar los lentes sobre tu cara. La imagen se procesa en tu propio dispositivo: no se envía a Nítido ni a la óptica, no se guarda y no se usa para identificarte.',
      'Datos de facturación de quien contrata un plan: nombre o razón social, RFC, régimen fiscal, código postal y uso del comprobante, cuando pides factura.',
      'Datos de pago: los captura y procesa directamente el proveedor de pagos. Nosotros solo recibimos una referencia del cobro, el tipo de tarjeta y sus últimos cuatro dígitos; no vemos ni guardamos el número completo ni el código de seguridad.',
      'Datos técnicos y de uso: dirección IP, tipo de dispositivo y navegador, fechas y horas de acceso, y registros de las acciones hechas en la cuenta, para seguridad y soporte.',
      'Lo que nos escribes cuando pides soporte o haces una aclaración.',
    ],
    closing:
      'Como responsables no pedimos datos personales sensibles a quienes tienen una cuenta. No uses los campos libres ni el soporte para mandarnos datos sensibles tuyos.',
  },
  {
    title: '3. Datos que las Ópticas registran en el Sistema',
    paragraphs: [
      'Las Ópticas capturan en el Sistema datos de sus pacientes y clientes, entre ellos graduaciones, exámenes de la vista, recetas y la firma con la que aceptan el aviso de privacidad de la Óptica, que la ley considera sensibles. Respecto de esos datos, la Óptica es la responsable y Nítido actúa como encargado: los guarda y los procesa únicamente para prestarle el Servicio, conforme a sus instrucciones y a los Términos y Condiciones.',
      'Nítido no usa esos datos para fines propios, no los vende y no los comparte con otras Ópticas. El aviso de privacidad que les aplica es el de la Óptica, y es ella quien debe obtener el consentimiento y atender las solicitudes de sus titulares.',
      'Si eres paciente o cliente de una Óptica y quieres acceder a tus datos, corregirlos o pedir que se eliminen, dirígete a la Óptica que te atiende. Si nos escribes a nosotros, remitiremos tu solicitud a esa Óptica.',
    ],
  },
  {
    title: '4. Para qué usamos tus datos',
    paragraphs: ['Finalidades primarias, necesarias para darte el Servicio:'],
    items: [
      'Crear tu cuenta, verificar tu correo, identificarte y mantener tu sesión.',
      'Si usas el Portal: registrar tus apartados, avisarte de su estado y ponerte en contacto con la óptica a la que le apartaste.',
      'Si eres parte de una óptica: darte acceso al Sistema según los permisos que te asignó su administrador.',
      'Cobrar la suscripción, emitir comprobantes fiscales y atender aclaraciones de pago.',
      'Enviarte los avisos del Servicio: códigos de verificación, cambios en tu cuenta, tu plan o los textos legales, y avisos de seguridad.',
      'Dar soporte, y prevenir y detectar fraudes, abusos y fallas de seguridad.',
      'Cumplir obligaciones legales y fiscales, y atender requerimientos de autoridades.',
    ],
    closing:
      'Finalidades secundarias, que no son necesarias para darte el Servicio: enviarte novedades y mejoras de Nítido, y elaborar estadísticas de uso que no te identifican. Si no quieres que usemos tus datos para las finalidades secundarias, escríbenos a {{ email }} en cualquier momento; negarte no afecta tu cuenta ni el Servicio.',
  },
  {
    title: '5. Con quién compartimos tus datos',
    paragraphs: [
      'Nos apoyamos en proveedores que tratan datos por nuestra cuenta y siguiendo nuestras instrucciones (encargados): alojamiento y respaldo, envío de correo, procesamiento de pagos y certificación de comprobantes fiscales. Algunos pueden estar fuera de México; en todos los casos les exigimos confidencialidad y medidas de seguridad.',
      'Cuando apartas un producto, compartimos con la óptica a la que le apartaste tu nombre, tu correo, tu teléfono, lo que apartaste y los mensajes del chat, porque es necesario para atender tu apartado. Esa óptica los trata bajo su propia responsabilidad y su propio aviso de privacidad; solo la óptica a la que le apartas recibe tus datos, no las demás.',
      'Si eres parte del personal de una óptica, el administrador de esa óptica puede ver los datos de tu cuenta y tu actividad dentro del Sistema.',
      'Fuera de lo anterior, solo transferimos datos sin pedir tu consentimiento en los casos que la ley permite: a autoridades competentes cuando lo ordenan o la ley lo exige, y para ejercer o defender un derecho en un procedimiento.',
      'Si en el futuro Nítido cambia de dueño o se integra a una sociedad, los datos pasarán al nuevo responsable para seguir prestando el Servicio con las mismas finalidades, y te avisaremos. Si no estás de acuerdo con esa transferencia, puedes oponerte escribiendo a {{ email }}.',
      'No vendemos ni rentamos datos personales, y no los usamos para publicidad de terceros.',
    ],
  },
  {
    title: '6. Tus derechos ARCO y cómo ejercerlos',
    paragraphs: [
      'Puedes acceder a tus datos, rectificarlos si son inexactos, pedir su cancelación u oponerte a su tratamiento (derechos ARCO). También puedes revocar el consentimiento que nos diste y limitar el uso o la divulgación de tus datos.',
      'Para hacerlo, manda un correo a {{ email }} con:',
    ],
    items: [
      'Tu nombre completo y el correo de tu cuenta, para poder responderte.',
      'Una copia de tu identificación oficial o, si actúas por otra persona, el documento que acredite tu representación.',
      'Qué derecho quieres ejercer y sobre qué datos, de forma clara.',
      'Si pides una rectificación, el dato correcto y el documento que lo respalde.',
    ],
    closing:
      'Te responderemos en un máximo de 20 días hábiles desde que recibamos tu solicitud completa y, si procede, la haremos efectiva en los 15 días hábiles siguientes. Si falta información, te la pediremos dentro de los primeros 5 días hábiles. El trámite es gratuito. Hay datos que no podemos eliminar de inmediato porque la ley nos obliga a conservarlos, por ejemplo los fiscales; en ese caso se bloquean y se eliminan al vencer el plazo. Revocar tu consentimiento o cancelar datos necesarios para el Servicio puede implicar el cierre de tu cuenta.',
  },
  {
    title: '7. Cuánto tiempo conservamos los datos',
    paragraphs: [
      'Conservamos los datos de tu cuenta mientras esté activa. Al cerrarla, los eliminamos o los volvemos anónimos, salvo los que debamos conservar para cumplir obligaciones legales o fiscales o para atender reclamaciones, por el plazo que señale la ley.',
      'Los datos que una Óptica registró en el Sistema se conservan conforme a los Términos y Condiciones y a las instrucciones de esa Óptica.',
    ],
  },
  {
    title: '8. Cómo protegemos los datos',
    paragraphs: [
      'Aplicamos medidas administrativas, técnicas y físicas razonables para proteger los datos: conexiones cifradas, contraseñas guardadas de forma no legible, acceso por cuenta y por rol, y respaldos. Ningún sistema es infalible; si ocurre una vulneración de seguridad que afecte de forma significativa tus derechos, te avisaremos sin demora para que puedas tomar medidas.',
      'Tú también ayudas: usa una contraseña que no uses en otro sitio, no compartas tu cuenta y cierra sesión en equipos compartidos.',
    ],
  },
  {
    title: '9. Cookies y tecnologías similares',
    paragraphs: [
      'Nítido guarda en tu navegador o en tu dispositivo solo lo necesario para funcionar: tu sesión y tus preferencias, como el tema o el idioma. No usamos cookies de publicidad ni herramientas de terceros para rastrearte entre sitios.',
      'Puedes borrar esos datos desde la configuración de tu navegador o desinstalando la aplicación; al hacerlo se cerrará tu sesión.',
    ],
  },
  {
    title: '10. Menores de edad',
    paragraphs: [
      'Las cuentas de Nítido son para mayores de 18 años. No recabamos a sabiendas datos de menores como responsables. Si crees que un menor abrió una cuenta, escríbenos a {{ email }} para eliminarla.',
      'Los datos de menores que una Óptica registra como parte de su atención los trata esa Óptica, con el consentimiento de su padre, madre o tutor.',
    ],
  },
  {
    title: '11. Cambios a este Aviso',
    paragraphs: [
      'Podemos actualizar este Aviso. La versión vigente siempre estará publicada en esta página con su fecha de última actualización. Si el cambio es importante, por ejemplo una nueva finalidad o una nueva transferencia, te avisaremos por correo o dentro del Servicio antes de que entre en vigor.',
    ],
  },
  {
    title: '12. Dudas y quejas',
    paragraphs: [
      'Si tienes dudas sobre este Aviso o sobre cómo tratamos tus datos, escribe a {{ email }}.',
      'Si consideras que tu derecho a la protección de datos personales fue vulnerado, puedes acudir ante la autoridad competente en la materia, que actualmente es la Secretaría Anticorrupción y Buen Gobierno.',
    ],
  },
];

const patientNoticeSections: LegalSection[] = [
  {
    title: 'Cómo usar esta plantilla',
    paragraphs: [
      'Esta plantilla es un apoyo para las ópticas que usan Nítido. Copia el texto, sustituye lo que está entre corchetes con los datos de tu óptica, quita lo que no aplique y agrega lo que falte. Nítido no presta asesoría legal: revísala con tu asesor antes de usarla.',
      'Dale a conocer el aviso a cada paciente antes de capturar sus datos: impreso en el mostrador, en tu sitio o por mensaje. La graduación y la salud visual son datos sensibles, y para tratarlos la ley pide consentimiento expreso y por escrito, con firma autógrafa, firma electrónica u otro mecanismo de autenticación. El paciente puede firmar en la pantalla al darlo de alta o al editar sus datos: el Sistema guarda su firma junto con el texto que aceptó y la fecha. Si firma en papel, conserva la hoja.',
      'Si el paciente es menor de edad o no puede decidir por sí mismo, firma su padre, madre o tutor.',
    ],
  },
  {
    title: 'Aviso de privacidad de [NOMBRE DE LA ÓPTICA]',
    paragraphs: [
      '[NOMBRE O RAZÓN SOCIAL DE LA ÓPTICA], con domicilio en [DOMICILIO COMPLETO], es responsable del tratamiento de tus datos personales. Para cualquier asunto de privacidad puedes escribir a [CORREO] o llamar al [TELÉFONO].',
    ],
  },
  {
    title: '1. Qué datos recabamos',
    paragraphs: ['Para atenderte recabamos:'],
    items: [
      'Datos de identificación y contacto: nombre, fecha de nacimiento, teléfono, correo electrónico y domicilio.',
      'Datos fiscales, si pides factura: nombre o razón social, RFC, régimen fiscal, código postal y uso del comprobante.',
      'Tu historial de compras, apartados, pagos y trabajos de laboratorio.',
      'Datos personales sensibles: antecedentes de salud relacionados con tu vista (por ejemplo diabetes o hipertensión), los resultados de tu examen de la vista, tu graduación y tus recetas.',
    ],
    closing:
      'Si nos das datos de otra persona, por ejemplo de un familiar, declaras que tienes su autorización.',
  },
  {
    title: '2. Para qué los usamos',
    paragraphs: ['Finalidades primarias, necesarias para atenderte:'],
    items: [
      'Hacer tu examen de la vista, determinar tu graduación y llevar tu historial.',
      'Elaborar, ajustar y entregar tus lentes, lo que incluye mandar tu graduación al laboratorio que los fabrica.',
      'Registrar tus compras, apartados, pagos, garantías y devoluciones, y emitir tus comprobantes.',
      'Agendar tus citas y avisarte cuando tu trabajo esté listo.',
      'Cumplir las obligaciones legales y sanitarias que nos aplican.',
    ],
    closing:
      'Finalidades secundarias, que no son necesarias para atenderte: enviarte recordatorios de revisión, promociones y felicitaciones por WhatsApp, teléfono o correo. Si no quieres que usemos tus datos para esto, dínoslo al firmar o después por cualquiera de nuestros medios de contacto; negarte no afecta tu atención. [ ] No autorizo el uso de mis datos para las finalidades secundarias.',
  },
  {
    title: '3. Con quién los compartimos',
    paragraphs: [
      'Compartimos tu graduación y los datos necesarios de tu pedido con el laboratorio óptico que fabrica tus lentes, y usamos proveedores de tecnología que guardan y procesan la información por nuestra cuenta, entre ellos Nítido, el sistema con el que administramos la óptica. Todos están obligados a guardar confidencialidad y a usar los datos solo para darnos ese servicio.',
      'Fuera de lo anterior, no transferimos tus datos a terceros sin tu consentimiento, salvo en los casos que la ley permite, como los requerimientos de una autoridad competente.',
    ],
  },
  {
    title: '4. Tus derechos ARCO',
    paragraphs: [
      'Puedes acceder a tus datos, rectificarlos si son inexactos, pedir su cancelación u oponerte a su tratamiento. También puedes revocar tu consentimiento y limitar el uso o la divulgación de tus datos.',
      'Para hacerlo, presenta tu solicitud en [CORREO] o en nuestro domicilio, con tu nombre completo, una copia de tu identificación oficial (o el documento que acredite a tu representante), el derecho que quieres ejercer y los datos a los que se refiere. Te responderemos en un máximo de 20 días hábiles y, si procede, la haremos efectiva en los 15 días hábiles siguientes. El trámite es gratuito.',
      'Hay datos que no podemos eliminar de inmediato porque la ley nos obliga a conservarlos, como los fiscales y los de tu expediente. Para dejar de recibir publicidad también puedes inscribirte en el Registro Público para Evitar Publicidad de la Profeco.',
    ],
  },
  {
    title: '5. Cuánto tiempo los conservamos',
    paragraphs: [
      'Conservamos tus datos mientras seas nuestro paciente y, después, por [PLAZO, por ejemplo 5 años desde tu última visita] o por el tiempo que la ley exija. Al vencer ese plazo los eliminamos.',
    ],
  },
  {
    title: '6. Cambios a este aviso',
    paragraphs: [
      'Podemos actualizar este aviso. La versión vigente estará disponible en [LUGAR: mostrador, sitio web o red social de la óptica].',
      'Si consideras que tu derecho a la protección de datos personales fue vulnerado, puedes acudir ante la Secretaría Anticorrupción y Buen Gobierno.',
      'Última actualización: [FECHA].',
    ],
  },
  {
    title: '7. Consentimiento',
    paragraphs: [
      'Leí este aviso de privacidad y otorgo mi consentimiento expreso para que [NOMBRE DE LA ÓPTICA] trate mis datos personales, incluidos los datos sensibles de mi salud visual, para las finalidades señaladas.',
      'Nombre y firma del titular (o de su padre, madre o tutor): ______________________________',
      'Fecha: ____________________',
    ],
  },
];

export const legal = {
  eyebrow: 'Legal',
  terms: {
    title: 'Términos y Condiciones',
    updated: 'Última actualización: 4 de diciembre de 2026.',
    sections: termsSections,
  },
  privacy: {
    title: 'Aviso de Privacidad',
    updated: 'Última actualización: 4 de diciembre de 2026.',
    sections: privacySections,
  },
  patientNotice: {
    title: 'Plantilla de aviso de privacidad para pacientes',
    updated: 'Plantilla para ópticas. Última actualización: 4 de diciembre de 2026.',
    sections: patientNoticeSections,
  },
};
