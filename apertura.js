// Pasos para abrir la tienda: los datos y las fechas. Las pantallas están en pasos.js.
//   de fábrica { id, part, text, days (lo que cuesta), after (qué hace falta antes), how, subs, go (pestaña), url }
//   guardado en la colección «steps», con el mismo id: solo lo que se ha cambiado
//   { text, how, days, after, date (para cuándo), done (día), hidden, who, notes, ticks { sub: día }, extra [{ id, text }], off [sub], order, on (ya ha entrado en los que tocan), floor (no antes de este día: lo ha puesto alguien) }
// Cada paso tiene una fecha. Los tres primeros sin hacer salen en el Calendario; al mover uno se mueven igual todos los que dependen de él.
import * as st from './store.js';
import { crud } from './ledger.js';
import { addDays, daysBetween, isDay } from './calendar.js';

export const NOW = 3;                    // cuántos a la vez
const START = '2027-01-04';              // lunes en que empieza el plan de fábrica

export const PARTS = [
  ['papeles', 'Papeles y decisiones', 'Lo que hay que preguntar y firmar antes de vender nada.'],
  ['marca', 'Nombre y marca', 'Cómo se llama, cómo se ve y dónde se encuentra.'],
  ['disenos', 'Primera colección', 'Tres o cuatro diseños que ya están dibujados en digital.'],
  ['muestras', 'Muestras', 'Ver y lavar las prendas antes de poner el nombre en ellas. Entre 100 y 150 €.'],
  ['contenido', 'Fotos y redes', 'Lo que se enseña. Crecer lleva meses, por eso empieza pronto.'],
  ['a', 'Primera tienda: LaTostadora', 'Vender de verdad sin costes fijos, mientras se prepara lo demás.'],
  ['medir', 'Vender y decidir', 'Tres meses de ventas reales dicen si compensa la tienda propia.'],
  ['web', 'Textos de la tienda propia', 'Se escriben ahora y se montan al final.'],
  ['b', 'Tienda propia: Shopify y Printful', 'Solo si las ventas llegan al umbral. Aquí empiezan los costes fijos.'],
  ['despues', 'Después de abrir', 'Que funcione sola casi todo el tiempo.'],
  ['mas', 'Más colecciones y productos', 'Lo que se añade cuando lo primero ya rueda.'],
].map(([id, name, desc]) => ({ id, name, desc }));

// En el orden en que conviene hacerlos: es el que decide cuál entra después.
const F = [
  { id: 'titular', part: 'papeles', days: 14, text: 'Confirmar a nombre de quién va la primera tienda', how: 'Preguntadlo por escrito y guardad la respuesta. Hasta tenerla no se vende nada.', subs: ['Si quien dibuja puede ceder gratis los derechos de sus dibujos', 'Si puede cobrar derechos de autor de una plataforma, y si hay que comunicarlo', 'Si se pueden vender piezas originales suyas: acuarelas, vidrieras, tallas'] },
  { id: 'gestoria', part: 'papeles', days: 14, text: 'Consultar con una gestoría', how: 'Una sola consulta con todas las preguntas. Suele costar entre 0 y 60 €.', subs: ['Primera tienda en LaTostadora: a nombre de quién, cómo tributa y si hace falta alta', 'Contrato de cesión de derechos: si lo redactan o lo revisan', 'Epígrafes: 474.1 y 651.2 para la ropa, y si va el 861 para lo hecho a mano', 'Cuota de autónomos: si conviene la tarifa plana (en 2027, 80 € más el MEI, unos 90 € al mes)', 'Facturas de Shopify y Printful: registro intracomunitario y modelo 349', 'Facturas y Verifactu: Hacienda anunció que lo retrasa a octubre de 2028', 'IVA de las piezas de arte y del cuaderno para colorear', 'Vender en Wallapop, Vinted, Etsy o ferias: desde cuándo hace falta alta', 'Si la otra persona ayuda de vez en cuando, qué hay que hacer', 'Cuánto cobran al mes'] },
  { id: 'elegir', part: 'disenos', days: 7, text: 'Elegir los tres o cuatro primeros diseños', how: 'Los que más preguntan por la calle: está en Números, en el registro de la calle.', go: 'works', subs: ['Elegir los diseños', 'Encontrar el archivo de más calidad de cada uno, o el que se envió a serigrafía', 'Apuntarlos en Diseños como «Para la tienda»'] },
  { id: 'nombre', part: 'marca', days: 14, text: 'Pensar el nombre de la marca', how: 'Corto, fácil en castellano, en catalán y en inglés, y sin significado raro en ninguno.', subs: ['Diez candidatos', 'Quedarse con tres finalistas'] },
  { id: 'comprobar', part: 'marca', days: 7, after: ['nombre'], text: 'Comprobar que el nombre está libre', how: 'Mirarlo es gratis.', subs: ['Localizador de marcas de la OEPM', 'TMview, para el resto de Europa', 'Dominio .com y .es', 'Usuario libre en Instagram y TikTok'] },
  { id: 'preparar', part: 'disenos', days: 21, after: ['elegir'], text: 'Preparar los archivos para imprimir', how: 'La app comprueba el tamaño y el fondo al subirlos a cada diseño.', go: 'works', subs: ['3.600 × 4.800 píxeles o más', 'Fondo transparente', 'Versión para prenda clara', 'Versión para prenda oscura', 'Mirarlos a tamaño real y en pequeño, como en el móvil'] },
  { id: 'cesion', part: 'papeles', days: 7, after: ['titular', 'gestoria'], text: 'Firmar la cesión de derechos', how: 'Un contrato escrito entre quien dibuja y quien es titular. Lo previsto: gratuita y sin exclusiva.', subs: ['Contrato revisado por la gestoría', 'Lista de diseños que incluye', 'Firmado y guardado en Drive'] },
  { id: 'reservar', part: 'marca', days: 7, after: ['comprobar'], text: 'Comprar el dominio y reservar los usuarios', how: 'El dominio cuesta unos 10 o 15 € al año.', subs: ['Dominio', 'Instagram', 'TikTok', 'Correo de la marca'] },
  { id: 'pedir', part: 'muestras', days: 7, after: ['preparar'], text: 'Pedir las muestras', how: 'Apuntadlas en Muestras: saldrá en el Calendario cuándo llegan.', go: 'samples', subs: ['Los dos diseños más pedidos, en prenda clara y en prenda oscura', 'Los mismos en LaTostadora y en Printful', 'Una acuarela en prenda blanca', 'Dos prendas base: una estándar y una de algodón orgánico'] },
  { id: 'redes', part: 'contenido', days: 14, after: ['reservar'], text: 'Abrir Instagram y TikTok y empezar a publicar', how: 'Enseñar cómo se hacen las cosas, sin vender. Con una publicación a la semana basta para empezar.', subs: ['Cuentas de marca, con su foto y su descripción', 'Las tres primeras publicaciones', 'Grabar siempre que se cree algo'] },
  { id: 'identidad', part: 'marca', days: 21, after: ['comprobar'], text: 'Hacer el logo y elegir los colores', how: 'Tonos naturales (tierra, verdes y azules) y aspecto de artesanía, como en la pestaña Web.', go: 'web', subs: ['Logo a partir del propio trazo, en claro y en oscuro', 'Dos colores base y uno de acento', 'Una o dos letras', 'Descripción de 150 caracteres', 'La historia de la marca, en tres párrafos'] },
  { id: 'comparar', part: 'muestras', days: 14, after: ['pedir'], text: 'Recibir las muestras y compararlas', how: 'Al lado de una camiseta serigrafiada de las vuestras y con luz de día.', go: 'samples', subs: ['Color y tacto frente a la serigrafía', 'Medir las tallas y compararlas con la tabla', 'Enseñarlas a cinco o diez personas y apuntar qué pagarían', 'Repetir en DTFlex el diseño que peor salga'] },
  { id: 'lavar', part: 'muestras', days: 28, after: ['comparar'], text: 'Lavar las muestras diez veces', how: 'A 30 grados y del revés. Se pueden lavar con la ropa de casa.', go: 'samples', subs: ['Foto tras el primer lavado', 'Foto tras el quinto', 'Foto tras el décimo'] },
  { id: 'abrirA', part: 'a', days: 7, after: ['cesion', 'reservar'], text: 'Crear la tienda en LaTostadora', how: 'Abrirla es gratis. Leed cómo y cuándo pagan antes de poner los precios. En ropa el margen lo ponéis vosotros; en láminas y cuadros es el 10 % del precio.', url: 'https://ayuda.latostadora.com/es/support/solutions/folders/33000219929', subs: ['Leer las condiciones: cuánto pagan, retención y mínimo para cobrar', 'Cuenta a nombre de quien toque', 'Datos de cobro', 'Nombre, logo y descripción'] },
  { id: 'fotos', part: 'contenido', days: 14, after: ['comparar'], text: 'Hacer las fotos', how: 'Una sesión larga. Con un móvil reciente y luz de ventana basta.', subs: ['Cada producto sobre fondo liso', 'Dos o tres puestas, por diseño', 'Detalle de la impresión y del tejido', 'El original en papel junto a la camiseta', 'Subirlas a cada producto en Diseños'] },
  { id: 'subirA', part: 'a', days: 14, after: ['abrirA', 'comparar'], text: 'Subir los diseños y poner los precios', how: 'Margen previsto: entre 4 y 6 € por camiseta. Solo los que hayan salido bien en las muestras.', subs: ['Subir los diseños', 'Precio y margen de cada producto', 'Títulos y descripciones', 'Apuntar el enlace en cada producto de la app'] },
  { id: 'correo', part: 'contenido', days: 14, after: ['reservar', 'gestoria'], text: 'Preparar la lista de correo', how: 'La plataforma no os dice quién compra: la lista es vuestra. MailerLite y Brevo tienen plan gratuito.', subs: ['Formulario con permiso y política de privacidad', 'Correo de bienvenida', 'La dirección /hola del dominio, que lleve a Instagram y después a la tienda'] },
  { id: 'lanzarA', part: 'a', days: 7, after: ['subirA', 'fotos'], text: 'Abrir la tienda de LaTostadora', how: 'El primer día en que se puede comprar algo.', subs: ['Compra de prueba', 'Enlace en Instagram, en TikTok y en /hola', 'Contárselo a quienes preguntaban por la calle'] },
  { id: 'tarjetas', part: 'contenido', days: 14, after: ['identidad', 'correo'], text: 'Imprimir tarjetas con código QR', how: 'Entre 15 y 25 €. El QR lleva a /hola, así sirven siempre aunque cambie la tienda.', subs: ['Diseño', 'Probar el QR', 'Encargarlas', 'Llevarlas siempre encima'] },
  { id: 'proveedor', part: 'muestras', days: 7, after: ['lavar'], text: 'Elegir proveedor, prenda y técnica', how: 'Con las muestras lavadas delante. Printful es la opción prevista si pasa la prueba.', go: 'samples', subs: ['Decisión apuntada en cada muestra', 'Coste real en cada producto', 'Precio de venta (lo calculado: camiseta a 32 €, unos 8,86 € de margen)'] },
  { id: 'mes1', part: 'medir', days: 28, after: ['lanzarA'], text: 'Primer mes de ventas', how: 'Diez minutos cada domingo para apuntar las ventas en Economía.', go: 'eco', subs: ['Ventas de cada semana', 'Una novedad en la tienda', 'Preguntas de los compradores apuntadas'] },
  { id: 'banco', part: 'contenido', days: 42, after: ['fotos', 'redes'], text: 'Preparar treinta publicaciones', how: 'Dan para diez semanas, a tres por semana. Se programan una tarde cada quince días.', subs: ['Diez del proceso de dibujo', 'Diez de producto y prendas puestas', 'Cinco del papel a la camiseta', 'Cinco en la calle, con permiso de quien salga'] },
  { id: 'fichas', part: 'web', days: 14, after: ['proveedor'], text: 'Completar la ficha de cada producto', how: 'La app avisa de lo que falta en cada uno.', go: 'works', subs: ['Prenda, composición y gramaje', 'Cómo se lava', 'Tabla de medidas reales', 'Seguridad del producto: fabricante, dirección y avisos', 'La historia del dibujo'] },
  { id: 'mes2', part: 'medir', days: 28, after: ['mes1'], text: 'Segundo mes de ventas', how: 'Si a las ocho semanas hay menos de cinco ventas al mes, revisad precio, fotos y diseños.', go: 'eco', subs: ['Ventas de cada semana', 'Una novedad en la tienda', 'Qué se vende y qué no'] },
  { id: 'textos', part: 'web', days: 28, after: ['identidad'], text: 'Escribir los textos de la web', how: 'Se escriben en la pestaña Web.', go: 'web', subs: ['Inicio', 'Ilustración', 'Cerámica', 'Libro de fachadas: la historia de verdad y sus fotos', 'Regalos y packs', 'Proyectos a medida', 'Nosotros, proceso creativo y redes', 'Preguntas frecuentes'] },
  { id: 'encargos', part: 'web', days: 7, after: ['identidad'], text: 'Poner precio y plazo a los encargos', how: 'Ilustraciones a medida en A3, A4 y A5.', go: 'web', subs: ['Precio de cada tamaño', 'Cuánto tarda cada uno', 'Señal al encargar', 'Cuántos cambios se incluyen'] },
  { id: 'mes3', part: 'medir', days: 28, after: ['mes2'], text: 'Tercer mes de ventas', how: 'Economía dice cuántas unidades van cada mes y si llegan al umbral.', go: 'eco', subs: ['Ventas de cada semana', 'Una novedad en la tienda'] },
  { id: 'legales', part: 'web', days: 14, after: ['gestoria', 'proveedor'], text: 'Escribir los textos legales', how: 'Se parte de las plantillas de Shopify y los revisa la gestoría.', subs: ['Aviso legal', 'Privacidad y cookies', 'Condiciones de venta', 'Envíos', 'Devoluciones: 14 días, con formulario', 'Botón para desistir dentro de la web: norma europea en vigor desde el 19 de junio de 2026', 'Cambios de talla: quién los paga (Printful no los cubre)'] },
  { id: 'catalan', part: 'web', days: 14, after: ['textos', 'legales'], text: 'Pasar los textos al catalán y al inglés', how: 'La tienda sale en los tres idiomas desde el primer día. Las páginas ya vienen traducidas: falta repasarlas y las fichas, en Web › Idiomas.', go: 'web', subs: ['Páginas', 'Fichas de producto', 'Textos legales'] },
  { id: 'decidir', part: 'medir', days: 7, after: ['mes3'], text: 'Decidir si se abre la tienda propia', how: 'La regla que os pusisteis: 25 o 30 ventas al mes durante tres meses seguidos. Si crecen pero no llegan, atrasad este paso y sumad diseños. Si casi no hay ventas, cambiad producto, precio o canal antes de seguir.', go: 'eco', subs: ['Ventas de los tres meses', 'Cuentas: la tienda propia cuesta unos 155 € al mes con tarifa plana y unos 265 € sin ella', 'Decisión tomada entre los dos'] },
  { id: 'cierre', part: 'b', days: 7, after: ['decidir', 'cesion'], text: 'Cerrar los trámites con la gestoría', how: 'Dejar todo listo para darse de alta justo antes de abrir.', subs: ['Epígrafes y registro intracomunitario', 'Tarifa plana: se pide en el mismo momento del alta', 'Cómo se harán las facturas', 'Cesión de derechos al día con los diseños nuevos'] },
  { id: 'registro', part: 'b', days: 14, after: ['decidir'], text: 'Registrar la marca', how: 'En la web de la OEPM. Por internet, unos 128 € la primera clase y 83 € cada una de las siguientes. La respuesta tarda meses, pero no hay que esperarla para abrir.', url: 'https://www.oepm.es', subs: ['Clase 25, ropa', 'Decidir si también la 16, papel y láminas', 'Mirar otra vez que esté libre', 'Presentarla'] },
  { id: 'shopify', part: 'b', days: 21, after: ['decidir', 'textos'], text: 'Montar la tienda en Shopify', how: 'No abrir la cuenta hasta este paso: hay tres días gratis y tres meses a 1 €, y después unos 27 o 32 € al mes.', url: 'https://www.shopify.com/es', subs: ['Plan y dominio', 'Menú: Ilustración, Cerámica, Libro de fachadas, Regalos y packs, Proyectos a medida, Nosotros', 'Colores, letras y logo', 'Textos en castellano y en catalán', 'Textos legales y botón para desistir', 'Pedir a Claude la conexión con el gestor'] },
  { id: 'printful', part: 'b', days: 14, after: ['shopify', 'proveedor', 'fichas'], text: 'Conectar Printful y subir los productos', how: 'El paquete con textos, precios y fotos se prepara en Ajustes › Tienda online.', url: 'https://www.printful.com/es', subs: ['Conectar Printful con Shopify', 'Productos con fotos, tallas y precio con IVA', 'Envíos: incluido, o gratis desde dos prendas', 'Pagos: tarjeta y Bizum', 'Etiqueta y paquete con la marca'] },
  { id: 'pruebas', part: 'b', days: 14, after: ['printful', 'legales'], text: 'Hacer dos pedidos de prueba', how: 'Como si fuerais clientes, de principio a fin.', subs: ['Uno desde el móvil y otro desde el ordenador', 'Correos que recibe el cliente', 'Cómo llega el paquete', 'Probar una devolución'] },
  { id: 'alta', part: 'b', days: 7, after: ['cierre', 'pruebas'], text: 'Darse de alta en Hacienda y en autónomos', how: 'Antes de la primera venta y no antes: desde ese día se paga cuota. Hacedlo con la gestoría.', subs: ['Modelo 036 en Hacienda', 'Alta en la Seguridad Social, con la tarifa plana', 'Datos del titular en los textos legales'] },
  { id: 'abrirB', part: 'b', days: 7, after: ['alta', 'catalan'], text: 'Abrir la tienda propia', how: 'Quitar la contraseña de la tienda y contarlo.', subs: ['Quitar la contraseña', 'Primera compra de verdad', '/hola lleva a la tienda nueva', 'Correo a la lista', 'Publicación en Instagram y en TikTok'] },
  { id: 'rutina', part: 'despues', days: 28, after: ['abrirB'], text: 'Primer mes con la rutina semanal', how: 'Entre 30 y 45 minutos a la semana.', subs: ['Pedidos con problemas en Printful', 'Mensajes y devoluciones', 'Ventas y gastos en Economía', 'Publicaciones de la semana programadas'] },
  { id: 'trimestre', part: 'despues', days: 28, after: ['abrirB'], text: 'Preparar el primer trimestre de impuestos', how: 'Los presenta la gestoría. En Ajustes › Calendario se encienden los avisos de cada trimestre.', go: 'set', subs: ['Encender los avisos en Ajustes › Calendario', 'Facturas de Shopify, Printful y anuncios', 'Enviar a la gestoría el archivo de Economía', 'IVA (303) y pago de IRPF (130)'] },
  { id: 'packs', part: 'mas', days: 35, after: ['abrirB'], text: 'Preparar los regalos y packs', how: 'Para vender en Navidad tienen que estar listos a mediados de octubre.', go: 'works', subs: ['Bolas de Navidad en packs de 3, 6 y 12', 'Caja sorpresa', 'Cuántas se pueden hacer', 'Fotos', 'Encender la campaña en Ajustes › Calendario'] },
  { id: 'cuaderno', part: 'mas', days: 35, after: ['abrirB', 'gestoria'], text: 'Sacar los stickers y el cuaderno para colorear', how: 'El cuaderno usa las ilustraciones solo en línea.', go: 'works', subs: ['Ilustraciones en línea', 'Buscar imprenta o impresión bajo demanda', 'IVA del cuaderno y si cuenta como juguete', 'Muestra', 'Fichas y fotos'] },
  { id: 'cerrarA', part: 'despues', days: 56, after: ['rutina'], text: 'Decidir qué hacer con LaTostadora', how: 'Dos o tres meses con las dos abiertas. Si la propia funciona, se cierra la otra.', subs: ['Comparar ventas y margen', 'Avisar a los compradores', 'Cerrarla o dejarla'] },
  { id: 'acuarelas', part: 'mas', days: 28, after: ['rutina'], text: 'Preparar la segunda colección: acuarelas', how: 'Van bien en láminas y en prenda clara. En prenda oscura los bordes difuminados se imprimen mal.', go: 'works', subs: ['Elegir diez o quince y quedarse con tres o cuatro', 'Pedir precio de escaneado por obra y compararlo con un escáner de unos 109 €', 'Escanear a 600 ppp', 'Ajustar el color con el original delante', 'Muestra en lámina y en camiseta'] },
  { id: 'mano', part: 'mas', days: 28, after: ['rutina'], text: 'Añadir las piezas hechas a mano', how: 'Pocas y por temporadas: dan trabajo de embalar y enviar.', go: 'works', subs: ['Qué piezas y de quién es cada una', 'Precio: materiales, horas, embalaje, comisiones e IVA', 'Embalaje y transportista para lo frágil', 'Tazas y platos: no venderlos sin comprobar la norma de contacto con alimentos', 'Medidas, peso, cuidados y seguridad en cada ficha'] },
  { id: 'libro', part: 'mas', days: 42, after: ['rutina'], text: 'Poner a la venta el libro de fachadas', how: 'Con su página propia, que cuenta la historia mientras se baja.', go: 'web', subs: ['Cómo se imprime y cuánto cuesta', 'Texto y fotos de la historia', 'Ejemplar de prueba', 'IVA de los libros, con la gestoría', 'Ficha y precio'] },
  { id: 'suscripcion', part: 'mas', days: 28, after: ['cuaderno', 'cerrarA'], text: 'Probar el envío de dibujos para pintar', how: 'Es una idea todavía: probadla con poca gente antes de cobrarla.', subs: ['Cada cuánto y qué se envía', 'Por correo electrónico o postal', 'Probarlo un mes con diez personas', 'Decidir si se cobra'] },
];

const S = () => st.S;
const max = (...l) => l.filter(Boolean).sort().pop() || '';
const sunday = (d) => addDays(d, (7 - new Date(d + 'T12:00:00Z').getUTCDay()) % 7);   // el domingo de esa semana
const db = crud('steps', () => ({}));
export const planOff = () => !!S().settings.planOff;

// Reparte una lista de pasos en el tiempo, como pasará de verdad: tres a la vez y, cuando uno acaba, entra el primero que se pueda hacer.
// known: lo ya hecho y su día. going: lo que está en marcha y para cuándo.
function lay(list, start, known = {}, going = {}) {
  const at = { ...known, ...going }, out = {}, left = [...list], ends = Object.values(going);
  for (let t = start, n = 0; left.length && n < 3000; n++) {
    let i = ends.filter((d) => d >= t).length < NOW ? left.findIndex((x) => x.after.every((a) => at[a] && at[a] < t)) : -1;
    const later = ends.filter((d) => d >= t).sort()[0];
    if (i < 0 && later) { t = addDays(later, 1); continue; }
    if (i < 0) i = 0;                    // no debería pasar: dos que se esperan el uno al otro
    const [x] = left.splice(i, 1), end = max(sunday(addDays(t, Math.max(1, x.days) - 1)), x.floor);
    out[x.id] = at[x.id] = end; ends.push(end);
  }
  return out;
}
const BASE = new Map(F.map((x, i) => [x.id, { how: '', subs: [], after: [], ...x, order: i + 1 }]));
let first = null;
const planned = (id) => (first = first || lay([...BASE.values()], START))[id] || '';

// ── Los pasos ──────────────────────────────────────────────
const build = (id) => { const b = BASE.get(id), r = S().steps[id]; return r?.del ? (b ? { ...b, hidden: true, date: planned(id) } : null) : !b && !r ? null : { text: '', how: '', days: 7, after: [], subs: [], who: [], notes: '', ticks: {}, extra: [], off: [], done: '', floor: '', part: 'mas', ...(b || {}), ...(r || {}), id, own: !b, date: r?.date || planned(id) }; };
const everyStep = () => [...new Set([...BASE.keys(), ...Object.keys(S().steps)])].map(build).filter(Boolean).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
export const allSteps = () => everyStep().filter((x) => !x.hidden);
export const hiddenSteps = () => everyStep().filter((x) => x.hidden);
export const getStep = (id) => { const x = build(id); return x && !x.hidden ? x : null; };
function put(id, patch) {
  const old = S().steps[id];
  if (!old || old.del) { const t = st.stamp(); S().steps[id] = { id, c: t, u: t, by: st.me(), ...patch }; st.commit(); } else db.update(id, patch);
}
export const subsOf = (x) => [...x.subs.map((text, i) => ({ id: 's' + i, text })), ...x.extra].filter((s) => !x.off.includes(s.id)).map((s) => ({ ...s, done: x.ticks[s.id] || '' }));
export const updateStep = (id, patch) => put(id, patch);
export const tick = (id, sub, on) => { const t = { ...getStep(id).ticks }; if (on) t[sub] = st.ymd(); else delete t[sub]; put(id, { ticks: t }); };
export const addSub = (id, text) => put(id, { extra: [...getStep(id).extra, { id: st.uid(), text }] });
export function dropSub(id, sub) { const x = getStep(id), was = { extra: x.extra, off: x.off }; put(id, x.extra.some((s) => s.id === sub) ? { extra: x.extra.filter((s) => s.id !== sub) } : { off: [...x.off, sub] }); return () => put(id, was); }

// Lo que hace falta antes. Si uno de esos pasos se ha quitado, cuenta lo que hacía falta para él.
function needsIn(m, x, seen = new Set()) {
  const out = new Set();
  for (const a of x.after) { if (seen.has(a)) continue; seen.add(a); const y = m.get(a); if (!y) continue; if (y.hidden) needsIn(m, y, seen).forEach((k) => out.add(k)); else out.add(a); }
  return [...out];
}
// Todo calculado de una vez: pasos, dependencias, fechas como se enseñan y cuáles tocan ahora.
export function view() {
  const every = everyStep(), m = new Map(every.map((x) => [x.id, x])), list = every.filter((x) => !x.hidden), today = st.ymd();
  const needs = new Map(list.map((x) => [x.id, needsIn(m, x)])), open = list.filter((x) => !x.done);
  const deep = new Map(), up = (id, path = new Set()) => { if (deep.has(id)) return deep.get(id); const s = new Set(); path.add(id); for (const a of needs.get(id) || []) if (!path.has(a)) { s.add(a); up(a, path).forEach((k) => s.add(k)); } path.delete(id); deep.set(id, s); return s; };
  const ready = (x) => needs.get(x.id).every((a) => m.get(a).done), now = open.filter((x) => x.on && ready(x)).slice(0, NOW);   // quien ya ha entrado no sale
  for (const x of open) if (now.length < NOW && !now.includes(x) && ready(x)) now.push(x);
  for (const x of open) if (now.length < NOW && !now.includes(x)) now.push(x);
  now.sort((a, b) => a.order - b.order);
  const active = new Set(now.map((x) => x.id)), late = new Map();
  // Cuánto va tarde cada uno: el que toca, si ya ha pasado su día; el que aún no ha entrado, si no da tiempo a acabarlo.
  for (const x of open) late.set(x.id, Math.max(0, daysBetween(x.date, active.has(x.id) && ready(x) ? today : sunday(addDays(today, x.days - 1)))));
  const at = new Map();
  for (const x of list) { const mine = active.has(x.id) && ready(x) ? 0 : late.get(x.id) || 0; at.set(x.id, x.done || addDays(x.date, Math.max(mine, ...[...up(x.id)].map((a) => late.get(a) || 0)))); }
  const down = (id) => open.filter((x) => x.id !== id && up(x.id).has(id));
  return { list, open, now, active, at, ready, needs: (id) => needs.get(id) || [], down, today };
}
// Guarda cómo estaba lo que se va a tocar, para deshacer.
function keep(ids) { const was = ids.map((id) => { const x = build(id), r = S().steps[id]; return [id, { done: x.done || '', date: r?.date || '', floor: r?.floor || '', hidden: !!x.hidden, on: !!r?.on }]; }); return () => was.forEach(([id, p]) => put(id, p)); }

// Mueve un paso, y con él, los mismos días, todos los que dependen de él.
export function moveStep(id, date) {
  const v = view(), l = v.down(id), undo = keep([id, ...l.map((x) => x.id)]), n = daysBetween(v.at.get(id), date);
  if (!n) return { undo, moved: 0, date };
  put(id, { date, floor: n > 0 ? date : '' });
  for (const x of l) put(x.id, { date: addDays(v.at.get(x.id), n), ...(x.floor ? { floor: addDays(x.floor, n) } : {}) });
  return { undo, moved: l.length, date };
}
// Atrasar cuenta desde su día o, si ya ha pasado, desde hoy.
export function delayStep(id, days) { const v = view(); return moveStep(id, addDays(max(v.at.get(id), v.today), days)); }

// Tras acabar o quitar algo: entran los siguientes, con fecha contada desde hoy, y se vuelve a repartir lo que aún no ha entrado.
function settle(before, fresh = false) {
  const v = view(), t = v.today, going = {}, next = [], from = v.list.some((x) => x.done === t) ? addDays(t, 1) : t;
  for (const x of v.now) {
    if (!v.ready(x)) continue;
    const isNew = !before.has(x.id), date = isNew || fresh ? max(sunday(addDays(from, x.days - 1)), x.floor) : x.date;
    put(x.id, { date, on: true }); going[x.id] = max(date, t); if (isNew) next.push(x.id);
  }
  const done = Object.fromEntries(v.list.filter((x) => x.done).map((x) => [x.id, x.done])), rest = v.open.filter((x) => !going[x.id]).map((x) => ({ ...x, after: v.needs(x.id) }));
  const at = lay(rest, from, done, going);
  for (const x of rest) put(x.id, { date: at[x.id] });
  return next.map(getStep);
}
const entered = (v) => new Set(v.now.filter(v.ready).map((x) => x.id));
export function finish(id, on) {
  const v = view(), undo = keep([...new Set([id, ...v.open.map((x) => x.id)])]), before = entered(v);
  if (on) put(id, { done: v.today, on: false });
  else { const d = build(id).date; put(id, { done: '', on: true, date: d < v.today ? sunday(addDays(v.today, 6)) : d }); before.add(id); }
  return { undo, next: settle(before) };
}
export function removeStep(id) { const v = view(), undo = keep(v.open.map((x) => x.id).concat(v.open.some((x) => x.id === id) ? [] : id)), before = entered(v); put(id, { hidden: true, on: false }); settle(before); return undo; }
export function bringBack() { const before = entered(view()); hiddenSteps().forEach((x) => put(x.id, { hidden: false })); settle(before); }
// Vuelve a repartir todo lo que falta, contando desde hoy y olvidando lo que se había atrasado a mano.
export function relay() { const v = view(), undo = keep(v.open.map((x) => x.id)); for (const x of v.open) if (x.floor) put(x.id, { floor: '' }); settle(entered(v), true); return undo; }
// Un paso nuevo va al final de su parte y, si no se dice otra cosa, después del último que hay en ella.
export function addStep(part, text) {
  const v = view(), l = v.list.filter((x) => x.part === part), prev = l[l.length - 1], after = v.list.filter((x) => x.order > (prev?.order || 0))[0];
  const id = st.uid(), from = max(v.today, prev && v.at.get(prev.id));
  put(id, { part, text, days: 7, after: prev && !prev.done ? [prev.id] : [], order: prev ? (after ? (prev.order + after.order) / 2 : prev.order + 1) : 1000, date: sunday(addDays(from, 7)) });
  return id;
}
export function setDays(id, n) { const v = view(), x = getStep(id), d = n - x.days; put(id, { days: n }); return moveStep(id, max(addDays(v.at.get(id), d), v.today)); }
// Los que pueden ir antes que este: cualquiera que no dependa ya de él.
export const canPrecede = (id) => { const v = view(), no = new Set([id, ...v.down(id).map((x) => x.id)]); return v.list.filter((x) => !no.has(x.id)); };
export const partOf = (id) => PARTS.find((p) => p.id === id) || PARTS[PARTS.length - 1];
export const goals = () => { const v = view(); return [['lanzarA', 'Primera tienda'], ['abrirB', 'Tienda propia']].map(([id, name]) => ({ name, x: v.list.find((y) => y.id === id), date: v.at.get(id) })).filter((g) => g.x); };
// Lo que sale en el Calendario: los tres que tocan.
export const dueSteps = () => { if (planOff()) return []; const v = view(); return v.now.map((x) => ({ ...x, date: v.at.get(x.id), moves: v.down(x.id).length, ready: v.ready(x) })).filter((x) => isDay(x.date)); };
