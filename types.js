// Tipos de obra de partida. Cada tipo es un «paquete»: estados, campos propios, soportes y roles de archivo.
// Los tipos nuevos (bisutería, vidrieras, forja…) se añadirán como paquetes con este mismo formato.
//
// Clases de campo (kind): text · long · number (con unit) · yesno · ynu (sí / no / sin comprobar)
//                         choice (options) · multi (options) · suggest (seed, aprende de lo escrito)

// when: { field, not } → el campo sale al rellenar ese otro campo, salvo con esos valores (y siempre si ya tiene algo escrito).
// warnIfSelling salta con «sin comprobar», o con los valores de warnWhen si los hay.

export const METHODS = {
  digital: { name: 'Digital o bajo demanda', scal: 'Muy alta' },
  molde: { name: 'Molde o colada', scal: 'Media' },
  serie: { name: 'Serie hecha a mano', scal: 'Baja' },
  unica: { name: 'Pieza única', scal: 'Ninguna' },
};
const same = (list) => list.map((x) => [x, x]);
export const SCAL_LEVELS = same(['Muy alta', 'Media', 'Baja', 'Ninguna']);

// Listas de fábrica: se cambian en Ajustes › Menús y listas (menus.js las modifica al arrancar).
export const VARIANT_STATES = same(['Borrador', 'Muestra pedida', 'Aprobada', 'Publicada', 'Pausada', 'Retirada']);
export const DESTS = [['', 'Sin decidir'], ['vendida', 'Vendida'], ['regalada', 'Regalada'], ['nuestra', 'Nuestra'], ['descartada', 'Descartada']];
// Qué se hace con cada obra. Es un solo dato: «personal» y «susceptible de tienda» no pueden ir a la vez.
// Las personales (no) no salen en la vista normal ni van nunca a la tienda.
export const SELL = [['si', 'Para la tienda'], ['quiza', 'Susceptible de tienda'], ['no', 'Personal']];
// En qué punto está cada imagen de un diseño (phases.js). La app reconoce sola las de fábrica.
export const PHASES = [['lapiz', 'Lápiz'], ['linea', 'Línea'], ['acuarela', 'Acuarela'], ['fachada', 'Foto con fachada'], ['lugar', 'Foto del lugar'], ['vector', 'Línea vectorizada']];
// Para qué prendas vale una imagen sin fondo (fondo.js).
export const WEARS = [['claras', 'Prendas claras'], ['oscuras', 'Prendas oscuras'], ['todas', 'Cualquier prenda']];
export const PHOTO_TAGS = [['', 'Sin etiqueta'], ['proceso', 'Proceso'], ['final', 'Pieza final'], ['contraluz', 'A contraluz'], ['mockup', 'Mockup']];
export const VATS = [[21, '21 %'], [10, '10 %'], [4, '4 %'], [0, '0 %']];
export const DECISIONS = [['aprobada', 'Aprobada'], ['descartada', 'Descartada'], ['repetir', 'Repetir prueba']];
export const FITS = [['pequena', 'Pequeña'], ['correcta', 'Correcta'], ['grande', 'Grande']];
export const VS = [['mejor', 'Mejor'], ['igual', 'Igual'], ['peor', 'Peor']];
export const ASK_WHO = [['desconocido', 'Desconocido'], ['conocido', 'Conocido']];
export const ASK_REACTIONS = [
  ['donde', 'Preguntó dónde comprarla'], ['precio', 'Pidió precio'], ['elogio', 'Elogió el dibujo'],
  ['comprar', 'Quiso comprarla allí mismo'], ['otra', 'Otra'],
];
export const EXPENSE_CATS = [
  ['material', 'Material y consumibles'], ['herramientas', 'Herramientas y máquinas'], ['produccion', 'Producción y proveedores'], ['envios', 'Envíos y embalaje'],
  ['ferias', 'Ferias y mercadillos'], ['publicidad', 'Publicidad'], ['web', 'Web y aplicaciones'], ['gestion', 'Autónomos, gestoría e impuestos'], ['muestras', 'Muestras'], ['otros', 'Otros'],
];
// Movimientos de existencias. dir: 1 entra, -1 sale.
export const MOVE_KINDS = [['inicial', 'Al empezar'], ['entrada', 'Hecho o recibido'], ['venta', 'Venta'], ['regalo', 'Regalo'], ['rotura', 'Rotura o pérdida'], ['uso', 'Uso propio'], ['devolucion', 'Devolución'], ['traslado', 'Cambio de sitio'], ['recuento', 'Recuento']];
export const MATERIAL_CATS = [['arcilla', 'Arcilla y esmaltes'], ['vidrio', 'Vidrio, plomo y estaño'], ['metal', 'Metal'], ['papel', 'Papel y tintas'], ['prenda', 'Prendas y tela'], ['embalaje', 'Embalaje'], ['etiquetas', 'Etiquetas y tarjetas'], ['consumible', 'Consumibles del taller'], ['otros', 'Otros']];
export const MATERIAL_UNITS = [['ud', 'ud.'], ['kg', 'kg'], ['g', 'g'], ['l', 'l'], ['ml', 'ml'], ['m', 'm'], ['m2', 'm²'], ['plancha', 'planchas'], ['hoja', 'hojas'], ['rollo', 'rollos'], ['caja', 'cajas'], ['paquete', 'paquetes']];
// Tipos de evento del calendario. Los de fábrica se rellenan solos o sirven para los escritos a mano.
export const JOB_STATES = [['nuevo', 'Por confirmar'], ['aceptado', 'Aceptado'], ['haciendo', 'Haciéndose'], ['listo', 'Listo'], ['entregado', 'Entregado'], ['anulado', 'Anulado']];
export const CAL_KINDS = [['pago', 'Pago'], ['cobro', 'Cobro'], ['pedido', 'Pedido de una tienda'], ['tienda', 'Tienda'], ['reserva', 'Reserva'], ['encargo', 'Encargo'], ['reponer', 'Reponer'], ['tarea', 'Tarea'], ['apertura', 'Abrir la tienda'], ['muestra', 'Muestra'], ['diseno', 'Diseño'], ['campana', 'Campaña'], ['anuncio', 'Anuncio'], ['impuesto', 'Impuestos'], ['feria', 'Feria o mercado'], ['otro', 'Otro']];
export const FIXED_EVERY = [[1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']];
export const SUPPLIER_STATES = [['mirar', 'Por probar'], ['probando', 'Probando'], ['habitual', 'Habitual'], ['descartado', 'Descartado']];
export const SUPPLIER_PAY = [['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia'], ['paypal', 'PayPal'], ['bizum', 'Bizum'], ['contra', 'Contra reembolso'], ['factura', 'Factura a 30 días']];
export const SUPPLIER_EXTRA = [];
export const OUTLET_STATES = [['mirar', 'Por visitar'], ['hablando', 'En conversación'], ['activa', 'Vendiendo'], ['pausa', 'En pausa'], ['cerrada', 'Ya no']];
export const OUTLET_DEALS = [['deposito', 'Depósito'], ['firme', 'Compra las piezas'], ['alquiler', 'Pagamos el espacio']];
export const OUTLET_KINDS = [['regalo', 'Regalo y decoración'], ['libreria', 'Librería o papelería'], ['artesania', 'Artesanía'], ['galeria', 'Galería o museo'], ['moda', 'Moda y complementos'], ['cafe', 'Cafetería o bar'], ['turismo', 'Turismo'], ['otra', 'Otra']];
export const OUTLET_SPACES = [['estanteria', 'Estantería'], ['mesa', 'Mesa o mostrador'], ['pared', 'Pared'], ['perchero', 'Perchero'], ['expositor', 'Expositor'], ['escaparate', 'Escaparate'], ['suelo', 'Suelo'], ['otro', 'Otro']];
export const OUTLET_EXTRA = [];
export const SUPPLIER_MAKES = ['Postales', 'Láminas', 'Pegatinas', 'Camisetas', 'Sudaderas', 'Bolsas de tela', 'Tazas impresas', 'Embalaje', 'Etiquetas', 'Arcilla y esmaltes', 'Vidrio y plomo', 'Metal', 'Madera', 'Tejidos e hilos', 'Envíos'];
// Canales en los que vendéis vosotros; los demás son plataformas (se puede cambiar en cada canal).
export const OWN_CHANNELS = ['Tienda propia', 'Feria', 'Venta directa'];
export const DEFAULT_CHANNELS = ['LaTostadora', 'Tienda propia', 'Etsy', 'Feria', 'Vinted', 'Wallapop', 'Venta directa'];
export const DEFAULT_TAGS = ['encargo', 'prueba', 'fallo', 'inspiracion'];

// Secciones del menú de la web. El «id» viaja a la tienda como etiqueta (sec-…): no lo cambiéis una vez abierta.
export const SHOP_SECTIONS = [
  { id: 'ilustracion-ropa', group: 'Ilustración', name: 'Ropa' },
  { id: 'ilustracion-complementos', group: 'Ilustración', name: 'Complementos' },
  { id: 'ilustracion-tazas', group: 'Ilustración', name: 'Tazas ilustradas' },
  { id: 'ilustracion-papel', group: 'Ilustración', name: 'Láminas y postales' },
  { id: 'ceramica-llevar', group: 'Cerámica', name: 'Para llevar' },
  { id: 'ceramica-casa', group: 'Cerámica', name: 'Casa' },
  { id: 'ceramica-mesa', group: 'Cerámica', name: 'Mesa y té' },
  { id: 'ceramica-navidad', group: 'Cerámica', name: 'Navidad' },
  { id: 'libro', group: 'Libro', name: 'Libro de fachadas' },
  { id: 'regalos-packs', group: 'Regalos y packs', name: 'Packs y cajas sorpresa' },
  { id: 'regalos-club', group: 'Regalos y packs', name: 'El Club' },
  { id: 'otras', group: 'Otras', name: 'Otras piezas hechas a mano' },
];

const HAND_SUPPORTS = [
  { code: 'ORI', name: 'Pieza única', method: 'unica', original: true, qty: 1 },
  { code: 'SER', name: 'Serie hecha a mano', method: 'serie', original: true },
];

export const BUILTIN_TYPES = {
  ilustracion: {
    id: 'ilustracion', name: 'Ilustración', short: 'Ilustración', icon: '🎨', letter: 'I',
    // La letra del código depende del origen: digital D, acuarela A, otro I.
    letterBy: { field: 'origen', map: { Digital: 'D', Acuarela: 'A', Otro: 'I' } },
    workStates: ['Idea', 'En proceso', 'Terminada', 'Escaneada', 'Limpia', 'Archivo maestro', 'Exportada'],
    workFields: [
      { id: 'origen', label: 'Origen', kind: 'choice', options: ['Digital', 'Acuarela', 'Otro'] },
      { id: 'medio', label: 'Medio', kind: 'suggest', seed: ['Acuarela', 'Tinta', 'Lápiz', 'Digital'] },
      { id: 'programa', label: 'Programa y pinceles (si es digital)', kind: 'text' },
      { id: 'papel', label: 'Papel (marca y gramaje)', kind: 'text' },
      { id: 'paleta', label: 'Paleta', kind: 'text' },
      { id: 'tamano', label: 'Tamaño del original', kind: 'text' },
      { id: 'dondeOriginal', label: 'Dónde está el original físico', kind: 'suggest', seed: [] },
      { id: 'ppp', label: 'Resolución del escaneo', kind: 'number', unit: 'ppp' },
      { id: 'vClara', label: 'Versión para prenda clara', kind: 'yesno' },
      { id: 'vOscura', label: 'Versión para prenda oscura', kind: 'yesno' },
      { id: 'vector', label: 'Vector', kind: 'yesno' },
      { id: 'aptaOscura', label: 'Apta para prenda oscura', kind: 'yesno' },
    ],
    variantFields: [
      { id: 'proveedor', label: 'Proveedor', kind: 'suggest', seed: ['Printful', 'LaTostadora', 'Gelato'] },
      { id: 'produccion', label: 'Producción', kind: 'suggest', seed: ['DTG', 'DTFlex', 'Bordado bajo demanda', 'Giclée', 'Serigrafía', 'Vinilo', 'Transfer', 'Pintura textil'] },
      { id: 'prenda', label: 'Prenda base (marca, modelo, gramaje, composición)', kind: 'text' },
      { id: 'colores', label: 'Colores', kind: 'text' },
      { id: 'tallas', label: 'Tallas', kind: 'text' },
      { id: 'tintas', label: 'Tintas, malla y emulsión (si lo estampáis vosotros)', kind: 'text' },
      { id: 'curado', label: 'Curado (temperatura y tiempo)', kind: 'text' },
    ],
    supports: [
      // print: tamaño mínimo del archivo de impresión en píxeles · garment: es una prenda (pide fondo transparente)
      { code: 'CAM', name: 'Camiseta', method: 'digital', onDemand: true, garment: true, print: [3600, 4800] },
      { code: 'SUD', name: 'Sudadera', method: 'digital', onDemand: true, garment: true, print: [3600, 4800] },
      { code: 'BOL', name: 'Bolsa', method: 'digital', onDemand: true, garment: true },
      { code: 'LAM', name: 'Lámina', method: 'digital', onDemand: true, print: [2480, 3508] },   // A4 a 300 ppp
      { code: 'COL', name: 'Lámina para colorear', method: 'digital', onDemand: true },
      { code: 'POS', name: 'Postal', method: 'digital', onDemand: true, print: [1240, 1748] },   // A6 a 300 ppp
      { code: 'TAZ', name: 'Taza', method: 'digital', onDemand: true },
      { code: 'PEG', name: 'Pegatina', method: 'digital', onDemand: true },
      { code: 'ORI', name: 'Original', method: 'unica', original: true, qty: 1 },
    ],
    materialSeed: ['Algodón', 'Algodón orgánico', 'Papel'],
    finishSeed: [],
    fileRoles: ['escaneo', 'maestro', 'clara', 'oscura', 'vector', 'mockup', 'ficha técnica'],
    printRoles: ['clara', 'oscura'],   // archivos de impresión: se les comprueba tamaño, transparencia y color
    scanRoles: ['escaneo'],            // escaneos: se les comprueba la resolución
  },

  ceramica: {
    id: 'ceramica', name: 'Cerámica', short: 'Cerámica', icon: '🏺', letter: 'C', handmade: true,
    workStates: ['Idea', 'Modelada', 'Secando', 'Bizcochada', 'Esmaltada', 'Terminada'],
    workFields: [
      { id: 'tecnica', label: 'Técnica', kind: 'choice', options: ['Torno', 'Planchas', 'Pellizco', 'Churros', 'Colada en molde'] },
      { id: 'pesoBola', label: 'Peso de la bola (torno)', kind: 'number', unit: 'g' },
      { id: 'pasta', label: 'Barro o pasta (marca, referencia, chamota)', kind: 'suggest', seed: ['Gres', 'Porcelana', 'Loza'] },
      { id: 'grosor', label: 'Grosor', kind: 'text' },
      { id: 'secado', label: 'Secado', kind: 'text' },
      { id: 'bizcocho', label: 'Cocción de bizcocho (temperatura o cono, curva, horno)', kind: 'text' },
      { id: 'coccionEsmalte', label: 'Cocción de esmalte (temperatura o cono, curva, horno)', kind: 'text' },
      { id: 'esmalte', label: 'Esmalte o engobe (receta o marca, capas, aplicación)', kind: 'long' },
      { id: 'contraccion', label: 'Contracción', kind: 'number', unit: '%' },
      { id: 'molde', label: 'Con molde', kind: 'yesno' },
    ],
    variantFields: [
      { id: 'medidas', label: 'Medidas', kind: 'text' },
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'g' },
      { id: 'fragil', label: 'Frágil', kind: 'yesno' },
      { id: 'alimentos', label: 'Apta para alimentos', kind: 'ynu', warnIfSelling: 'Vajilla sin comprobar si es apta para alimentos: no la vendáis hasta comprobarlo.' },
    ],
    supports: [...HAND_SUPPORTS, { code: 'MOL', name: 'Serie con molde', method: 'molde', original: true }],
    materialSeed: ['Gres', 'Porcelana', 'Loza'],
    finishSeed: ['Esmalte brillante', 'Esmalte mate', 'Engobe', 'Sin esmaltar'],
    fileRoles: ['STL', 'receta de esmalte', 'boceto', 'ficha técnica'],
  },

  talla: {
    id: 'talla', name: 'Talla de madera', short: 'Talla', icon: '🪵', letter: 'T', handmade: true,
    workStates: ['Idea', 'Desbastada', 'Tallada', 'Lijada', 'Acabada'],
    workFields: [
      { id: 'madera', label: 'Madera (especie)', kind: 'suggest', seed: ['Tilo', 'Nogal', 'Cerezo', 'Olivo', 'Haya', 'Pino'] },
      { id: 'procedencia', label: 'Procedencia', kind: 'text' },
      { id: 'secaVerde', label: 'Seca o verde', kind: 'choice', options: ['Seca', 'Verde'] },
      { id: 'veta', label: 'Veta', kind: 'text' },
      { id: 'tecnica', label: 'Técnica', kind: 'choice', options: ['Relieve', 'Bulto redondo', 'Utensilio'] },
      { id: 'gubias', label: 'Gubias (número y perfil)', kind: 'text' },
      { id: 'afilado', label: 'Afilado (piedras y ángulo)', kind: 'text' },
    ],
    variantFields: [
      { id: 'medidas', label: 'Medidas', kind: 'text' },
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'g' },
      { id: 'acabadoDetalle', label: 'Acabado: producto, capas y tiempos', kind: 'text' },
      { id: 'cuidados', label: 'Cuidados', kind: 'text' },
      { id: 'alimentos', label: 'Apta para alimentos (cucharas, tablas)', kind: 'ynu', warnIfSelling: 'Sin comprobar si es apta para alimentos.' },
    ],
    supports: HAND_SUPPORTS,
    materialSeed: ['Tilo', 'Nogal', 'Cerezo', 'Olivo', 'Haya', 'Pino'],
    finishSeed: ['Aceite', 'Cera', 'Barniz', 'Sin acabado'],
    fileRoles: ['boceto', 'plantilla', 'ficha técnica'],
  },

  costura: {
    id: 'costura', name: 'Costura', short: 'Costura', icon: '🧵', letter: 'S', handmade: true,
    workStates: ['Idea', 'Patronaje', 'Corte', 'Cosido', 'Acabados', 'Terminada'],
    workFields: [
      { id: 'subtipo', label: 'Qué es', kind: 'choice', options: ['Bordado', 'Patrón', 'Pieza cosida'] },
      { id: 'tecnica', label: 'Técnica', kind: 'choice', options: ['A máquina', 'A mano', 'Bordado a mano', 'Bordado a máquina'] },
      { id: 'tela', label: 'Tela (tipo y cuenta)', kind: 'text' },
      { id: 'hilos', label: 'Hilos (marca y color)', kind: 'text' },
      { id: 'agujas', label: 'Agujas', kind: 'text' },
      { id: 'bastidor', label: 'Bastidor', kind: 'text' },
      { id: 'pasoPatron', label: 'Cómo se pasó el patrón', kind: 'text' },
      { id: 'puntadas', label: 'Puntadas', kind: 'text' },
      { id: 'montaje', label: 'Montaje', kind: 'text' },
    ],
    variantFields: [
      { id: 'tejido', label: 'Tejido', kind: 'text' },
      { id: 'composicion', label: 'Composición', kind: 'text', warnIfPublishing: 'Falta la composición del tejido (hace falta para el etiquetado textil).' },
      { id: 'tallas', label: 'Tallas o medidas', kind: 'text' },
      { id: 'lavado', label: 'Cuidados de lavado', kind: 'text' },
    ],
    supports: [
      ...HAND_SUPPORTS,
      { code: 'PDF', name: 'Patrón en PDF', method: 'digital', onDemand: true },
      { code: 'PAP', name: 'Patrón en papel', method: 'serie' },
    ],
    materialSeed: ['Algodón', 'Lino', 'Lana'],
    finishSeed: [],
    fileRoles: ['patrón', 'boceto', 'ficha técnica'],
  },

  vidriera: {
    id: 'vidriera', name: 'Vidrieras', short: 'Vidrieras', icon: '🪟', letter: 'V', handmade: true, backlit: true,
    workStates: ['Idea', 'Patrón', 'Corte', 'Montaje', 'Soldadura', 'Pátina y limpieza', 'Terminada'],
    workFields: [
      { id: 'subtipo', label: 'Qué es', kind: 'choice', options: ['Panel', 'Colgante', 'Lámpara', 'Caja', 'Portavelas', 'Joya', 'Otro'] },
      { id: 'tecnica', label: 'Técnica', kind: 'choice', options: ['Emplomada', 'Tiffany (cinta de cobre)', 'Las dos'], hint: 'Al elegirla salen los campos del plomo o de la cinta' },
      { id: 'vidrios', label: 'Vidrios (fabricante, referencia, color y textura)', kind: 'long' },
      { id: 'piezas', label: 'Número de piezas', kind: 'number' },
      { id: 'patron', label: 'Patrón (de dónde sale, escala, numeración)', kind: 'text', hint: 'El archivo del patrón va en Archivos' },
      { id: 'corte', label: 'Corte y canteado (cortador, muela)', kind: 'text' },
      { id: 'perfil', label: 'Perfil de plomo (ancho y forma, H o U)', kind: 'text', when: { field: 'tecnica', not: ['Tiffany (cinta de cobre)'] } },
      { id: 'masilla', label: 'Masilla (receta o marca, secado)', kind: 'text', when: { field: 'tecnica', not: ['Tiffany (cinta de cobre)'] } },
      { id: 'cinta', label: 'Cinta de cobre (ancho y color del reverso)', kind: 'text', when: { field: 'tecnica', not: ['Emplomada'] } },
      { id: 'estano', label: 'Estaño (aleación)', kind: 'suggest', seed: ['60/40', '50/50', '63/37', 'Sin plomo'] },
      { id: 'fundente', label: 'Fundente', kind: 'suggest', seed: [] },
      { id: 'patina', label: 'Pátina', kind: 'suggest', seed: ['Negra', 'Cobre', 'Sin pátina'] },
      { id: 'grisalla', label: 'Grisalla o esmalte (marca, color, capas)', kind: 'text' },
      { id: 'coccion', label: 'Cocción de la pintura (temperatura, curva, horno)', kind: 'text' },
      { id: 'refuerzo', label: 'Refuerzos y marco', kind: 'text' },
      { id: 'cuelgue', label: 'Cómo se cuelga o se instala', kind: 'text' },
    ],
    variantFields: [
      { id: 'medidas', label: 'Medidas', kind: 'dims', unit: 'cm' },
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'g' },
      { id: 'fragil', label: 'Frágil', kind: 'yesno' },
      { id: 'embalaje', label: 'Embalaje y envío (protección, caja, seguro)', kind: 'text', warnIfPublishing: 'Es frágil: apuntad cómo se embala y se envía.' },
      { id: 'plomo', label: 'Lleva plomo (perfil o estaño)', kind: 'ynu', warnIfSelling: 'Lleva plomo: decidlo en la descripción (no es para alimentos ni para niños) y comprobad la normativa antes de venderla, sobre todo si es una joya.', warnWhen: ['si', 'unknown'] },
      { id: 'uso', label: 'Dónde puede estar', kind: 'choice', options: ['Interior', 'Exterior', 'Los dos'] },
      { id: 'cuidados', label: 'Cuidados', kind: 'text' },
    ],
    supports: [
      ...HAND_SUPPORTS,
      { code: 'ENC', name: 'Encargo a medida', method: 'unica', original: true },
      { code: 'LAM', name: 'Lámina de la foto', method: 'digital', onDemand: true },
      { code: 'PDF', name: 'Patrón en PDF', method: 'digital', onDemand: true },
    ],
    materialSeed: ['Vidrio y plomo', 'Vidrio y cobre'],
    finishSeed: ['Pátina negra', 'Pátina cobre', 'Estaño natural'],
    fileRoles: ['patrón', 'boceto', 'ficha técnica'],
  },

  forja: {
    id: 'forja', name: 'Forja', short: 'Forja', icon: '⚒️', letter: 'F', handmade: true,
    workStates: ['Idea', 'Material preparado', 'Forjada', 'Tratamiento térmico', 'Limpieza', 'Acabado', 'Terminada'],
    workFields: [
      { id: 'subtipo', label: 'Qué es', kind: 'choice', options: ['Herramienta', 'Cuchillo u hoja', 'Utensilio', 'Gancho o colgador', 'Herraje', 'Candelabro', 'Escultura o adorno', 'Otro'], hint: 'En herramientas, hojas y utensilios salen el temple y el mango' },
      { id: 'filo', label: 'Tiene hoja o filo', kind: 'ynu', warnIfSelling: 'Tiene hoja o puede tenerla: revisad la normativa de armas blancas antes de venderla.', warnWhen: ['si', 'unknown'] },
      { id: 'acero', label: 'Acero (tipo o referencia)', kind: 'suggest', seed: ['Acero dulce', 'C45', '5160', '1095', 'Reciclado'] },
      { id: 'partida', label: 'Material de partida (perfil, medidas, procedencia)', kind: 'text' },
      { id: 'pesoPartida', label: 'Peso de partida', kind: 'number', unit: 'g' },
      { id: 'fragua', label: 'Fragua', kind: 'choice', options: ['Carbón', 'Gas', 'Inducción'] },
      { id: 'combustible', label: 'Combustible y ajuste (tipo, presión, aire)', kind: 'text' },
      { id: 'tecnicas', label: 'Técnicas', kind: 'multi', options: ['Estirado', 'Recalcado', 'Torsión', 'Curvado', 'Punzonado', 'Corte en caliente', 'Soldadura a la calda', 'Soldadura eléctrica', 'Remachado', 'Cincelado'] },
      { id: 'tempForja', label: 'Temperatura o color de forja', kind: 'text' },
      { id: 'caldas', label: 'Caldas (número)', kind: 'number' },
      { id: 'utiles', label: 'Martillos, estampas y útiles', kind: 'text' },
      { id: 'normalizado', label: 'Normalizado (ciclos y temperatura)', kind: 'text', when: { field: 'subtipo', not: ['Gancho o colgador', 'Herraje', 'Candelabro', 'Escultura o adorno'] } },
      { id: 'temple', label: 'Temple: temperatura', kind: 'text', when: { field: 'subtipo', not: ['Gancho o colgador', 'Herraje', 'Candelabro', 'Escultura o adorno'] } },
      { id: 'medioTemple', label: 'Temple: medio', kind: 'suggest', seed: ['Aceite', 'Agua', 'Salmuera', 'Aire'], when: { field: 'subtipo', not: ['Gancho o colgador', 'Herraje', 'Candelabro', 'Escultura o adorno'] } },
      { id: 'revenido', label: 'Revenido (temperatura o color, y tiempo)', kind: 'text', when: { field: 'subtipo', not: ['Gancho o colgador', 'Herraje', 'Candelabro', 'Escultura o adorno'] } },
      { id: 'dureza', label: 'Dureza (HRC o prueba de lima)', kind: 'text', when: { field: 'subtipo', not: ['Gancho o colgador', 'Herraje', 'Candelabro', 'Escultura o adorno'] } },
      { id: 'mango', label: 'Mango (material y fijación)', kind: 'text', when: { field: 'subtipo', not: ['Gancho o colgador', 'Herraje', 'Candelabro', 'Escultura o adorno'] } },
      { id: 'limpieza', label: 'Limpieza (cepillo, decapado, lijado)', kind: 'text' },
    ],
    variantFields: [
      { id: 'medidas', label: 'Medidas', kind: 'dims', unit: 'cm' },
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'g' },
      { id: 'acabadoDetalle', label: 'Acabado: producto, capas y temperatura', kind: 'text' },
      { id: 'uso', label: 'Dónde puede estar', kind: 'choice', options: ['Interior', 'Exterior', 'Los dos'] },
      { id: 'carga', label: 'Peso que aguanta (ganchos y soportes)', kind: 'number', unit: 'kg', hint: 'Solo si lo habéis probado' },
      { id: 'fijacion', label: 'Cómo se fija (tornillos, tacos, clavos)', kind: 'text' },
      { id: 'alimentos', label: 'Apta para alimentos (utensilios)', kind: 'ynu', warnIfSelling: 'Sin comprobar si es apta para alimentos.' },
      { id: 'cuidados', label: 'Cuidados (óxido, aceite, cera)', kind: 'text' },
    ],
    supports: [...HAND_SUPPORTS, { code: 'ENC', name: 'Encargo a medida', method: 'unica', original: true }],
    materialSeed: ['Acero', 'Hierro', 'Acero reciclado'],
    finishSeed: ['Aceite quemado', 'Cera', 'Pavonado', 'Pintura', 'Sin acabado'],
    fileRoles: ['boceto', 'plantilla', 'ficha técnica'],
  },
};

// Rol propuesto para un archivo adjunto según su extensión.
export function guessRole(filename, type) {
  const ext = String(filename).split('.').pop().toLowerCase();
  const roles = type?.fileRoles || [];
  const has = (r) => roles.includes(r);
  // Si el nombre del archivo ya dice qué es («zorro_oscura_v02.png»), se usa eso.
  const plain = (x) => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = plain(filename).split(/[^a-z0-9]+/);
  const named = roles.find((r) => plain(r).split(/[^a-z0-9]+/).every((w) => words.includes(w)));
  if (named) return named;
  if (ext === 'svg' || ext === 'ai' || ext === 'eps') return has('vector') ? 'vector' : 'boceto';
  if (ext === 'stl' || ext === '3mf' || ext === 'obj') return 'STL';
  if (ext === 'pdf') return has('patrón') && !has('ficha técnica') ? 'patrón' : 'ficha técnica';
  if (ext === 'tif' || ext === 'tiff') return has('escaneo') ? 'escaneo' : 'archivo';
  if (ext === 'psd' || ext === 'afphoto' || ext === 'afdesign' || ext === 'procreate' || ext === 'kra') return has('maestro') ? 'maestro' : 'archivo';
  return 'archivo';
}

// ── Productos ──────────────────────────────────────────────
// Casillas que puede llevar un producto, además de las del tipo de obra (variantFields). «material» y «finish» son de todos.
const OWN_PRINT = ['DTG', 'DTFlex', 'Bordado bajo demanda', 'Giclée', 'Digital', 'Offset', 'Sublimación'];
export const PRODUCT_FIELDS = {
  proveedor: { label: 'Proveedor', kind: 'suggest', seed: [] },
  produccion: { label: 'Cómo se imprime', kind: 'suggest', seed: [] },
  medidas: { label: 'Tamaño', kind: 'suggest', seed: [] },
  gramaje: { label: 'Gramaje', kind: 'number', unit: 'g/m²' },
  composicion: { label: 'Composición', kind: 'suggest', seed: ['100 % algodón', '100 % algodón orgánico', '80 % algodón, 20 % poliéster'] },
  zona: { label: 'Dónde va el dibujo', kind: 'suggest', seed: ['Pecho', 'Pecho izquierdo', 'Espalda', 'Pecho y espalda'] },
  tamDibujo: { label: 'Tamaño del dibujo', kind: 'suggest', seed: ['30 × 40 cm', '20 × 25 cm', '10 × 10 cm'] },
  corte: { label: 'Corte', kind: 'suggest', seed: ['Unisex', 'Mujer', 'Niño', 'Ancho'] },
  lavado: { label: 'Cuidados de lavado', kind: 'suggest', seed: ['Del revés, a 30 °C, sin secadora'] },
  asas: { label: 'Asas', kind: 'suggest', seed: ['Largas', 'Cortas'] },
  borde: { label: 'Margen blanco', kind: 'suggest', seed: ['Sin margen', '1 cm', '2 cm'] },
  marco: { label: 'Con marco', kind: 'yesno' },
  firmada: { label: 'Firmada', kind: 'yesno' },
  certificado: { label: 'Con certificado de autenticidad', kind: 'yesno' },
  caras: { label: 'Caras impresas', kind: 'choice', options: ['Una', 'Dos'] },
  sobre: { label: 'Con sobre', kind: 'yesno' },
  capacidad: { label: 'Capacidad', kind: 'suggest', seed: ['325 ml', '440 ml'] },
  lavavajillas: { label: 'Apta para lavavajillas y microondas', kind: 'ynu' },
  forma: { label: 'Forma del corte', kind: 'suggest', seed: ['Silueta', 'Redonda', 'Rectangular', 'Hoja con varias'] },
  exterior: { label: 'Aguanta en exterior', kind: 'yesno' },
  formato: { label: 'Formato del archivo', kind: 'suggest', seed: ['PDF', 'PDF y SVG'] },
  paginas: { label: 'Páginas', kind: 'number' },
  idioma: { label: 'Idioma', kind: 'suggest', seed: ['Castellano', 'Catalán', 'Inglés', 'Castellano y catalán'] },
  peso: { label: 'Peso', kind: 'number', unit: 'g' },
  embalaje: { label: 'Cómo se envía', kind: 'suggest', seed: ['Sobre rígido', 'Tubo', 'Caja'] },
  cuidados: { label: 'Cuidados', kind: 'text' },
};
// Cada tipo de producto, por su código (o «tipo de obra:código» si allí es distinto):
//   fields   sus casillas, en orden · makes  lo que hacen sus proveedores (Proveedores › Qué hace)
//   quality  dónde se apunta la calidad del proveedor elegido · sample  se pide una muestra antes de venderlo
//   single   lo que es de cada pieza y no se copia de un producto a otro
// Los que no están aquí llevan las casillas de su tipo de obra. Todo se cambia en Ajustes › Productos.
const f = (id, label, more) => ({ id, label, ...more });
const TEE = (base) => ({ sample: true, quality: 'prenda', fields: ['proveedor', f('prenda', base), f('material', 'Tejido', { seed: ['Algodón', 'Algodón orgánico', 'Mezcla con poliéster'] }), 'composicion', 'corte', 'colores', 'tallas', f('produccion', 'Estampación', { seed: ['DTG', 'DTFlex', 'Bordado bajo demanda', 'Serigrafía', 'Vinilo', 'Transfer', 'Pintura textil'] }), 'zona', 'tamDibujo', 'lavado',
  f('tintas', 'Tintas, malla y emulsión', { when: { field: 'produccion', not: OWN_PRINT } }), f('curado', 'Curado (temperatura y tiempo)', { when: { field: 'produccion', not: OWN_PRINT } })] });
export const PRODUCT_KINDS = {
  CAM: { ...TEE('Prenda (marca, modelo y gramaje)'), makes: ['Camisetas'] },
  SUD: { ...TEE('Prenda (marca, modelo y gramaje)'), makes: ['Sudaderas'] },
  BOL: { sample: true, quality: 'prenda', makes: ['Bolsas de tela'], fields: ['proveedor', f('prenda', 'Bolsa (marca, modelo y gramaje)'), f('material', 'Tejido', { seed: ['Algodón', 'Algodón orgánico', 'Mezcla con poliéster'] }), 'composicion', 'medidas', 'asas', 'colores', f('produccion', 'Estampación', { seed: ['DTG', 'DTFlex', 'Serigrafía', 'Bordado bajo demanda'] }), 'tamDibujo', 'lavado'] },
  LAM: { sample: true, quality: 'material', makes: ['Láminas'], fields: ['proveedor', f('medidas', 'Tamaño', { seed: ['A5', 'A4', 'A3', '30 × 40 cm', '50 × 70 cm'] }), f('material', 'Papel', { seed: ['Algodón', 'Estucado mate', 'Verjurado', 'Reciclado'] }), 'gramaje', f('produccion', 'Impresión', { seed: ['Giclée', 'Digital', 'Offset', 'Risografía'] }), f('finish', 'Acabado', { seed: ['Mate', 'Satinado', 'Brillo'] }), 'borde', 'marco', 'firmada', 'embalaje', 'peso'] },
  COL: { sample: true, quality: 'material', makes: ['Láminas'], base: { phase: 'vector', fields: { medidas: 'A3 (29,7 × 42 cm)' } }, fields: ['proveedor', f('medidas', 'Tamaño', { seed: ['A3 (29,7 × 42 cm)', 'A4 (21 × 29,7 cm)'] }), f('material', 'Papel', { seed: ['Offset', 'Dibujo', 'Acuarela', 'Cartulina'] }), 'gramaje', f('produccion', 'Impresión', { seed: ['Digital', 'Offset'] }), 'borde', 'embalaje', 'peso'] },
  POS: { sample: true, quality: 'material', makes: ['Postales'], fields: ['proveedor', f('medidas', 'Tamaño', { seed: ['A6', '10 × 15 cm', 'Cuadrada, 14 × 14 cm'] }), f('material', 'Papel', { seed: ['Estucado', 'Offset', 'Verjurado', 'Reciclado'] }), 'gramaje', f('finish', 'Acabado', { seed: ['Sin plastificar', 'Mate', 'Brillo'] }), 'caras', 'sobre'] },
  TAZ: { sample: true, quality: 'material', makes: ['Tazas impresas'], fields: ['proveedor', f('material', 'Taza', { seed: ['Cerámica blanca', 'Metal esmaltado'] }), 'capacidad', 'colores', f('produccion', 'Impresión', { seed: ['Sublimación'] }), 'lavavajillas', 'embalaje', 'peso'] },
  PEG: { sample: true, quality: 'material', makes: ['Pegatinas'], fields: ['proveedor', f('medidas', 'Tamaño', { seed: ['5 cm', '7,5 cm', '10 cm'] }), f('material', 'Material', { seed: ['Vinilo blanco', 'Vinilo transparente', 'Papel'] }), f('finish', 'Acabado', { seed: ['Mate', 'Brillo'] }), 'forma', 'exterior'] },
  PDF: { makes: [], fields: ['formato', f('medidas', 'Tamaño al imprimirlo', { seed: ['A4', 'A3'] }), 'paginas', 'idioma'] },
  'ilustracion:ORI': { makes: [], fields: [f('medidas', 'Medidas'), f('material', 'Papel o soporte', { seed: ['Papel de acuarela', 'Cartulina', 'Lienzo'] }), 'marco', 'firmada', 'certificado', 'embalaje', 'peso'] },
  'costura:PAP': { makes: [], fields: ['tallas', f('medidas', 'Tamaño'), f('material', 'Papel', { seed: [] }), 'paginas', 'idioma'] },
};
export const TYPE_MAKES = { ceramica: ['Arcilla y esmaltes', 'Cerámica por encargo'], talla: ['Madera', 'Tallas de madera'], costura: ['Tejidos e hilos', 'Bordado y costura'], vidriera: ['Vidrio y plomo', 'Vidrieras'], forja: ['Metal', 'Forja'] };
// En qué cambia un producto (menú «axes») y lo que se ofrece en cada tipo. Se cambia en Ajustes › Productos.
export const AXES = [['color', 'Color'], ['talla', 'Talla'], ['tamano', 'Tamaño'], ['acabado', 'Acabado'], ['marco', 'Marco'], ['papel', 'Papel'], ['material', 'Material'], ['corte', 'Corte'], ['idioma', 'Idioma']];
const TALLAS = { id: 'talla', values: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] }, color = (...values) => ({ id: 'color', values }), tamano = (...values) => ({ id: 'tamano', values });
export const KIND_AXES = {
  CAM: [color('Blanco', 'Negro', 'Crudo', 'Gris', 'Azul marino', 'Rojo', 'Verde botella'), TALLAS], SUD: [color('Blanco', 'Negro', 'Crudo', 'Gris', 'Azul marino'), TALLAS],
  BOL: [color('Crudo', 'Blanco', 'Negro')], LAM: [tamano('A5', 'A4', 'A3', '30 × 40 cm', '50 × 70 cm'), { id: 'marco', values: ['Sin marco', 'Con marco'] }, { id: 'papel', values: ['Algodón', 'Estucado mate'] }],
  COL: [tamano('A3', 'A4'), { id: 'papel', values: ['Dibujo', 'Acuarela'] }], POS: [tamano('A6', '10 × 15 cm')], TAZ: [color('Blanco', 'Negro'), tamano('325 ml', '440 ml')], PEG: [tamano('5 cm', '7,5 cm', '10 cm'), { id: 'acabado', values: ['Mate', 'Brillo'] }],
  PDF: [tamano('A4', 'A3'), { id: 'idioma', values: ['Castellano', 'Catalán'] }], 'costura:PAP': [TALLAS],
};
export const SINGLE_DATA = ['price', 'costMat', 'hours', 'medidas', 'peso'];   // en una pieza única, cada una tiene los suyos
