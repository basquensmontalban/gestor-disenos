# Gestor de diseños

App interna del Taller: todas las obras, hechas y por hacer, con su foto, sus archivos, sus productos, sus costes y su estado.
Funciona en móvil, tableta y ordenador, también sin conexión, y se sincroniza con Google Drive.

- **El código** está en GitHub (es público, pero no contiene ningún dato vuestro).
- **Los datos, las fotos y los archivos** están en vuestro Drive, carpeta «Tienda», y solo se ven con vuestra cuenta de Google.

Versión 0.33.1 · fases 1 a 6 de la especificación (obras, productos y números, comprobación de archivos de impresión, muestras y registro de la calle, paquetes de tipos y exportación, y anuncios con su registro), más la conexión con la tienda online, la pestaña Web, la de Economía, la de Existencias, la de Proveedores y las fichas de escaneos ficha a ficha.

---

## Puesta en marcha (unos 10 minutos)

Se aprovecha lo que ya hicisteis para «Inventario de casa»: la misma cuenta de GitHub y el mismo proyecto de Google Cloud.

### Paso 1 · Subir la app a GitHub

1. Entra en [github.com](https://github.com) con tu cuenta (`basquensmontalban`).
2. Arriba a la derecha, pulsa **+** y luego **New repository**.
3. En **Repository name** escribe exactamente: `gestor-disenos`
4. Marca **Public**. No marques ninguna otra casilla.
5. Pulsa el botón verde **Create repository**.
6. En la página que aparece, pulsa el enlace **uploading an existing file**.
7. Abre en tu ordenador la carpeta `gestor-disenos` (la que sale al descomprimir el ZIP). Selecciona **todos los archivos de dentro** (Ctrl + A) y arrástralos a la página de GitHub. Arrastra los archivos, no la carpeta.
8. Espera a que termine la barra de subida. Deben aparecer 77 archivos. (`config.js` no va en el ZIP para no borrar el ID que ya pegasteis. Si algún día empezáis de cero en un repositorio vacío, pedídselo a Claude.)
9. Abajo, pulsa el botón verde **Commit changes**.
10. Arriba, pulsa **Settings** (el de la fila del repositorio, con una rueda dentada).
11. En el menú de la izquierda, pulsa **Pages**.
12. En **Branch**, cambia `None` por `main`, deja la carpeta en `/ (root)` y pulsa **Save**.
13. Espera 1 o 2 minutos. La app estará en:
    `https://basquensmontalban.github.io/gestor-disenos/`

Si la abres ahora, arriba pondrá «Sin configurar». Es normal: falta el paso 3.

### Paso 2 · Añadir la dirección en Google Cloud

Hazlo con la **cuenta de Google conjunta**, la misma del inventario.

1. Entra en [console.cloud.google.com](https://console.cloud.google.com).
2. Arriba, en el selector de proyectos, comprueba que está elegido el proyecto del inventario (`Inventario casa`).
3. Abre el menú ☰ (arriba a la izquierda) → **APIs y servicios** → **Credenciales**.
4. En la lista **IDs de cliente de OAuth 2.0**, pulsa sobre el nombre del cliente que creaste para el inventario.
5. Baja hasta **URIs de redireccionamiento autorizados** y pulsa **+ Agregar URI**.
6. Escribe exactamente esto, con la barra final:
   `https://basquensmontalban.github.io/gestor-disenos/`
7. No toques **Orígenes de JavaScript autorizados**: `https://basquensmontalban.github.io` ya vale para las dos apps.
8. Pulsa **Guardar** (abajo).
9. Sin salir de esa página, **copia el ID de cliente** (arriba a la derecha; termina en `.apps.googleusercontent.com`). Lo necesitas en el paso 3.

No hace falta activar nada más para empezar (el calendario pide un paso aparte, está en su apartado): la API de Google Drive ya está habilitada y la cuenta conjunta ya es usuaria de prueba.
Google puede tardar unos minutos en aplicar el cambio.

### Paso 3 · Poner el ID en la app

1. En GitHub, entra en el repositorio `gestor-disenos`.
2. Pulsa sobre el archivo `config.js`.
3. Pulsa el lápiz ✏️ (arriba a la derecha del archivo).
4. Sustituye `PEGA_AQUI_TU_ID.apps.googleusercontent.com` por el ID que copiaste. **Mantén las comillas** de los lados.
5. Pulsa **Commit changes** (botón verde) y otra vez **Commit changes** en la ventana que sale.
6. Espera 1 o 2 minutos.

### Paso 4 · Instalarla en cada aparato

Dirección: `https://basquensmontalban.github.io/gestor-disenos/`

- **Android**: ábrela en **Chrome** → menú ⋮ → **Instalar aplicación** (o *Añadir a pantalla de inicio*).
- **iPhone y iPad**: ábrela en **Safari** → botón Compartir → **Añadir a pantalla de inicio**.
- **Windows**: ábrela en **Chrome** o **Edge** → en la barra de direcciones, a la derecha, pulsa el icono de instalar (una pantalla con una flecha).
- **Mac**: en **Safari** → menú **Archivo** → **Añadir al Dock**. En Chrome, igual que en Windows.

**Accesos directos**: en Android y en el ordenador, al mantener pulsado (o con el botón derecho) el icono de la app salen tres accesos: **Nueva obra**, **Por ordenar** y **Apuntar pregunta**. En iPhone y iPad no existen; allí se usa el botón «+1» de las tarjetas.

### Paso 5 · Primer uso

1. Abre la app desde su icono y pulsa **Conectar con Google**. Elige la **cuenta conjunta**.
2. Google avisará de que *la app no está verificada*. Es normal, porque la habéis creado vosotros: pulsa **Configuración avanzada** → **Ir a …** y acepta el permiso.
3. En el **primer aparato**, la app pregunta **¿Quiénes sois?** Escribid los dos nombres tal como queréis que aparezcan como autores.
4. En los **demás aparatos**, tras conectar, la app pregunta **¿Quién eres?** y basta con tocar el nombre.
5. Ve a **Ajustes › Personas**, toca cada nombre y marca lo que corresponda: **Titular de la tienda** y **Restricciones por empleo público**. De esas dos marcas salen el IVA propuesto y los avisos. Si no marcáis nada, la app no avisa de nada.
6. En **Ajustes › Números**, pon la **tarifa por hora** y, en cada canal de venta, su comisión y su envío.

La app solo puede ver los archivos que crea ella misma en Drive. No ve el resto de vuestro Drive.

---

## Cómo se usa

### Diseños (pantalla principal)

- **Botón ＋**: obra nueva. Foto, nombre y tipo; con eso ya tiene código (`D001`, `C003`…).
- **Botón de la cámara**: foto directa a **«Por ordenar»**, sin elegir nada. Para el taller, con las manos sucias.
- **Con solo la foto ya vale**: si no pones nombre o tipo, se guarda en «Por ordenar» y la completas otro día.
- **Alta en serie**: en ＋, elige varias fotos, marca el tipo y activa **Una obra por foto**. Crea una obra por foto, marcadas «revisar» para ponerles nombre. Si prefieres rellenarlas una a una, toca **O rellenar una ficha por foto, de una en una** (ver «Fichas de escaneos»).
- **Por ordenar**: cada captura se convierte en obra, se añade a una obra que ya existe o se borra.
- **Revisar**: toca la franja «Revisar» para ver solo lo que tiene esa marca.
- **Buscador**: entiende sin tildes y con erratas. Busca en nombre, código, temática, notas y productos.
- **Filtros y orden** (botón del embudo): lo mío, autor, estado, destino, tienda o personal, temática, colección y etiqueta. En el ordenador, también la vista de tabla. Mientras haya un filtro puesto, una franja dice cuál es y cuántas obras se ven, con un botón para quitarlo. Los filtros se quitan solos al cerrar la app.
- **En el ordenador**: la ficha se abre a la derecha y la galería sigue a la vista. Se pueden arrastrar fotos a la galería y archivos a la ficha.

### Fichas de escaneos (ficha a ficha)

Para pasar a la app un montón de ilustraciones escaneadas, una ficha por imagen, sin salir de la misma ventana.

- **Cómo se abre**:
  - En el ordenador, arrastra **varias imágenes** (TIFF, PNG o JPG) sobre la galería. Si arrastras una sola foto, sale el alta rápida de siempre; un TIFF solo también abre este modo.
  - En cualquier aparato: botón **＋ › Varias escaneadas: ficha a ficha**, y elige las imágenes.
- **Cada imagen sale grande** con su tamaño en píxeles y su resolución (ppp). Al lado, la ficha: nombre, tipo, origen, autoría, estado, temáticas y tienda o personal. En **Más datos**: la fecha, una descripción interna y los campos del tipo (papel, medio, tamaño…).
- **El nombre** se propone a partir del nombre del archivo (`zorro_lector.tif` → «Zorro lector»). Los nombres de escáner o de cámara (`scan0002`, `IMG_2034`) no se usan. Sin nombre también se guarda: queda en «Revisar».
- **Guardar y siguiente** (o **Intro** en el nombre, o **Ctrl + Intro** desde cualquier campo, en el ordenador). La obra queda creada con su código y sale la imagen siguiente.
- **Lo que se repite se queda puesto** para la siguiente: tipo, origen, autoría, estado, tienda o personal, fecha y los campos del tipo. El nombre, las temáticas y la descripción empiezan vacíos en cada ficha (las temáticas de la anterior salen las primeras en las sugerencias).
- **Vender en la web**: enciéndelo para crear ya los productos de esa imagen. Marca qué se vende (lámina, camiseta, original…), su sección y su precio, y escribe la descripción para el cliente si la tienes. Es lo mismo que añadir el producto a mano en la ficha y marcar **Vender en la web**: el producto sale en la pestaña **Web** y en **Ajustes › Tienda online**. Productos, secciones y precios se quedan puestos para la siguiente imagen; las descripciones, no.
- **Qué se guarda de cada imagen**: una foto reducida (para la galería, el catálogo…) y, si no lo quitas en Más datos, **el archivo original a tamaño completo** como archivo «escaneo», con su comprobación de resolución. Si un TIFF no se puede enseñar, se guarda solo el original y la ficha se queda sin foto.
- **Otros botones**:
  - **Saltar**: la deja para el final.
  - **Va con D012**: añade la imagen a la obra que acabas de guardar (otra versión, un detalle, la página de atrás…).
  - **A otra obra…**: la añade a una obra que ya existe, con buscador.
  - **Papelera**: la quita de la lista sin guardarla. El archivo original sigue donde lo tenías.
  - **Crear las N que quedan sin rellenar**: una obra por imagen con lo que está puesto, marcadas «Revisar» para completarlas otro día. No crea productos para la web.
- **Se puede cerrar cuando quieras**: las imágenes que quedan esperan en el aparato (también si cierras la app) y Diseños enseña la franja **Escaneos por pasar a ficha** para seguir. Quedan solo en el aparato donde las soltaste hasta que tienen ficha.
- **Se pueden soltar más imágenes** encima de la ventana mientras está abierta: se añaden al final.
- **Escaneos muy grandes**: cada original se guarda en el aparato hasta que sube a Drive, igual que cualquier archivo. Con muchos TIFF enormes, mejor hacerlo en el ordenador.

### La ficha de una obra

- **No hay botón de guardar**: cada campo se guarda al salir de él.
- **Estado**: un toque lo pasa al paso siguiente. Los pasos dependen del tipo. Al lado, el **destino**: vendida, regalada, nuestra o descartada.
- **Datos del tipo**: lo que hace falta para repetir la pieza (barro, cocciones y esmalte en cerámica; madera y gubias en talla…). Todo es opcional.
- **Fotos**: se reducen solas a 1.600 px y las HEIC del iPhone pasan a JPG. También se puede elegir un TIFF: la app hace la foto y, en una obra, guarda el escaneo entero unido a ella (si no puede leerlo, lo deja en «Archivos» y dice por qué). Toca una foto para hacerla principal, etiquetarla o eliminarla. Los originales, en vuestro álbum de Google Fotos.
- **Archivos**: SVG, PNG de impresión, PDF, STL… Se guardan tal cual. El rol (vector, clara, oscura, ficha técnica…) se propone solo y se puede cambiar. Toca un archivo para ver su ficha.
- **Revisar**: márcalo cuando falte un dato. Lo que no se sabe se deja vacío.
- **Historial**: quién cambió qué, con «Recuperar el anterior».
- **Papelera**: la obra deja de verse pero se recupera desde Ajustes › Papelera.

### Tienda o personal

Una sola base de datos para los dos, y en cada obra una marca que dice qué se hace con ella:

- **Para la tienda**: la vais a vender. Se pone sola al encender **Vender en la web** en un producto.
- **Susceptible de tienda**: todavía no está incluida, pero podría ir.
- **Personal**: nunca irá a la tienda. No sale en la vista normal de Diseños, ni en Números, ni en el catálogo (salvo que lo pidáis), ni en la web.

Se elige en la ficha, en el alta rápida o en las fichas de escaneos. Es una sola marca, así que no se puede ser personal y susceptible a la vez. Sin marcar quiere decir «sin decidir».

- **Para verlas**: en Diseños, los botones **Para la tienda**, **Susceptibles de tienda** y **Personales**, debajo de los tipos. Se vuelve a la vista normal tocando otra vez el mismo botón.
- **Al buscar**, si alguna personal coincide, la app lo dice y se puede ver con un toque.
- Si marcas como personal o susceptible una obra que está en la web, la app pregunta antes de quitarla.
- Las personales sí van en la copia completa y en las copias de seguridad. No son privadas: las veis los dos.

### Productos (lo que se vende)

Es lo primero de la ficha de cada obra: camiseta, lámina, original, postal, serie con molde…

- **Añadir uno**: un toque en su nombre y ya está creado, **relleno con los datos del último que hicisteis de ese tipo** (precio, tejido, proveedor, calidad, canales, sección de la web…). La ficha dice de cuál salen. Con **Copiar de otro** se parte de uno distinto, de los valores de partida o de cero. No se copian el nombre de la versión, las existencias, las muestras ni la publicación. Tampoco lo que es único de un original: precio, medidas, horas.
- **Cada tipo tiene su ficha**: una camiseta pide prenda, tejido, colores y tallas; una lámina, papel, gramaje y medidas; un PDF, páginas y licencia. Se cambia en **Ajustes › Productos**.
- **El siguiente paso** sale en un botón, en la obra y en el producto: pedir una muestra, ha llegado, valorarla, ponerlo a la venta, vendida una, reponer. El estado avanza solo. Si no hace falta muestra, se salta con un toque.
- **Ponerlo a la venta** pide el precio si falta, lo marca para la web con su sección y dice qué queda por completar. Se puede deshacer.
- **Elegir proveedor**: enseña solo los que hacen ese producto, del más barato al más caro. Al tocar un precio se rellenan el proveedor, la calidad, el tamaño y el coste sin IVA.
- **Muestras**: las de ese producto, con su botón para pedir otra.
- **Repetir en otras obras**: crea el mismo producto en todas las que marquéis. También en Diseños, con el botón **Sin productos**.
- El código sale solo: código de la obra + tipo (`D001-CAM`).
- **IVA propuesto**: 10 % si es un original o pieza hecha a mano y su único autor es el titular de la tienda; 21 % en lo demás. Se puede cambiar. Está pendiente de confirmar con el gestor.
- **Margen**: se calcula solo, uno por cada canal donde se vende.
  `margen = precio sin IVA − material − horas × tarifa − comisión del canal − envío − reserva`
- **Vendida una**: resta 1 de la cantidad. Al llegar a 0, la obra pasa a destino «vendida».
- **Escalabilidad**: sale del método de producción (digital: muy alta; molde: media; serie a mano: baja; pieza única: ninguna).

### Variantes y fotos de un producto

En la ficha de cada producto:

- **Variantes**: en qué cambia (color, talla, tamaño, marco, papel…). Toca «+ Color», marca los que hay y escribe los que falten. Como mucho tres, que es lo que admiten las tiendas.
- **Precio y margen**: con variantes no hay precio general. Una tabla lleva el precio, el coste y el margen de cada combinación, y se quitan las que no hacéis. «Poner lo mismo a» rellena todas de una vez, o solo las de un tamaño, un papel o un color. Al añadir una opción nueva, la app le pone el precio de las demás si es el mismo en todas; si no, queda sin precio y lo pide antes de publicar. Al elegir un proveedor, su precio va a las del tamaño o la calidad que indica.
- **Fotos del producto**: las suyas, aparte de las del diseño, agrupadas por color. Se pueden añadir varias a la vez; si el nombre del archivo lleva el color, van solas a su sitio. Al tocar una se cambia de qué variante es o se pone la primera.
- **Existencias**: cuántas hay de cada variante. Al apuntar una venta, la app pregunta cuál.
- El siguiente producto de ese tipo sale con las mismas variantes y precios, sin las fotos ni las unidades.
- Qué se ofrece en cada tipo de producto: Ajustes → Productos → «En qué cambia». La lista de ejes: Ajustes → Menús y listas → «En qué cambian los productos».

En la web se elige la variante y cambian el precio y la foto. En el paquete de la tienda va una fila por variante, con su propio código (`D014-CAM-M-NEGRO`), y `LEEME.txt` dice qué fotos son de cada una. Si en un producto que ya está en Shopify cambiáis tallas o colores, Shopify borra esas variantes y las crea de nuevo.

### Imágenes por fase

Cada imagen de una ilustración lleva su fase: Lápiz, Línea, Acuarela, Foto con fachada, Foto del lugar o Línea vectorizada. Se llega con el botón de imágenes que hay al lado del buscador, en Diseños.

- **Clasificar**: la app mira cada imagen y propone su fase. Salen agrupadas; toca las que estén mal y elige la suya, varias a la vez. «Están bien» da por buenas las propuestas. El lápiz es lo que más conviene repasar.
- **Descargar todas las de una fase**: en un ZIP, con el código de cada diseño en el nombre (`D014_linea.tif`). Se puede bajar solo lo que aún no está vectorizado. `LEEME.txt` dice qué diseños no tienen esa fase.
- **Subir archivos, cada uno a su diseño**: elige todos los SVG (o los originales) juntos. Cada uno va a su diseño por el código del nombre o por llamarse igual que una imagen que ya esté. Antes de subir se ve la lista. No se sustituye nada.
- **Lámina para colorear**: al subir vectorizados, la app ofrece crearla en esos diseños. Parte de un A3 y de «Línea vectorizada».
- **De qué fase sale cada producto**: en la ficha del producto, el primer dato. Por ejemplo, la lámina de la línea y la camiseta de la acuarela. Los siguientes de ese tipo salen con la misma fase, y la web usa primero la foto de esa fase y no enseña los dibujos de las otras.
- **Fases nuevas**: Ajustes → Fases de las imágenes. Ahí se elige también qué tipos de obra las usan y si se guarda el original de los dibujos además de la foto reducida.

### Cambiar varios a la vez

Funciona en Diseños (galería y tabla), Números, Existencias, Materiales, Proveedores, Ventas, Gastos, Encargos, Muestras, Tiendas, Listas, los productos de un diseño, las variantes de un producto y la lista de la tienda online.

- **Ctrl** (Cmd en Mac) y clic: elige o quita de uno en uno.
- **Mayús** y clic: elige todos los que hay entre el último que tocaste y ese.
- **En el móvil**: mantén pulsado uno y después toca los demás. También vale el botón «Elegir varios» de arriba a la derecha.
- **Ctrl + A** elige todos los de la lista y **Esc** quita la selección. Puedes buscar o filtrar entre medias: lo elegido se conserva.

Abajo sale cuántos hay elegidos. Con **Editar** se abre la ficha común:

- Lo que coincide en todos sale con su valor. Lo que no, dice **VARIOS**, con los valores que hay y cuántos tienen cada uno.
- En temática, estilo, etiquetas, autores o canales, los que solo tienen algunos salen con «2 de 5». Al tocarlos se ponen en todos; al tocarlos otra vez, se quitan de todos.
- Lo que no toques se queda como está en cada uno.
- Nada se guarda hasta pulsar **Aplicar**, y después hay unos segundos para deshacerlo todo de una vez.
- Si eliges cosas de tipos distintos, solo salen las casillas que tienen todas.
- Desde varios diseños se llega a la ficha común de sus productos, y se puede crear el mismo producto en todos.
- En un producto con variantes, el precio y el coste se ponen en todas sus variantes.

En las listas con casillas, Mayús marca todas las que hay entre dos.

### Números

Tabla con todos los productos: precio, costes, margen por canal y escalabilidad. Se ordena tocando las cabeceras.
El botón de descarga guarda un CSV **interno** (lleva costes y márgenes: no es para subir a la tienda).

Las pestañas **Existencias**, **Muestras**, **Proveedores**, **Números**, **Economía**, **Calendario**, **Listas**, **Tiendas** y **Web** se pueden ocultar y cambiar de orden en cada aparato (Ajustes › Pestañas). En el móvil se ven las cuatro primeras y las demás están en **Más**.

### Descuentos y cambios de precio

En **Números › Descuentos** (también en Ajustes › Descuentos):

- **A qué**: a todo, a un tipo de artículo (todas las láminas, por ejemplo) o a productos sueltos. También se pone desde la ficha de un producto, en «Precio y margen», o eligiendo varios y pulsando Editar.
- **Cuánto**: en porcentaje o en euros, con redondeo si queréis.
- **Cuándo y dónde**: con fecha de inicio y de fin, y en todos los canales o solo en algunos. En las tiendas físicas solo se aplica si las elegís, porque allí el precio está acordado.
- Si a un producto le tocan varios, vale el más concreto: el suyo, luego el de su tipo y luego el general. No se suman. Con «Fuera de los descuentos generales», un producto solo tiene el suyo.
- El precio de la ficha no cambia: al acabar, todo vuelve a su precio. En la web sale el de antes tachado, y las ventas y los márgenes cuentan con el rebajado.
- Avisa si con el descuento se pierde dinero, y si en los 30 días anteriores hubo un precio más bajo: la ley (artículo 20 de la Ley 7/1996) pide que el precio tachado sea el más bajo de esos 30 días. Solo sabe los precios que se han apuntado en la app.
- **Los precios de Shopify, Etsy o LaTostadora no cambian solos.** El día que empieza y el último salen en el Calendario. Para Shopify, los productos quedan «Con cambios» y el archivo lleva los dos precios (`Price` y `Compare-at price`). En los productos bajo demanda el precio es del proveedor y hay que cambiarlo allí.

**Cambiar precios** sube o baja los de la lista (o los elegidos) en porcentaje o en euros, o calcula el precio que deja el margen que digáis en el canal que menos deja. Antes de aplicarlo se ve cómo queda cada uno, y se puede deshacer.

### La web en castellano, catalán e inglés

- Los textos de todas las páginas, el menú, los botones y las palabras más habituales de los productos ya vienen traducidos. Conviene que los repaséis: son una propuesta. En la web se cambia de idioma con **ES, CA, EN**, y al tocar un texto salen los tres.
- **Web › Idiomas** dice qué falta en cada uno. Si cambiáis el castellano de un texto, su traducción de fábrica deja de usarse y queda por traducir; si ya la habíais escrito vosotros, queda por repasar.
- **Palabras de los productos**: materiales, colores, cuidados… Se traducen una vez y valen para todos.
- Cada diseño tiene su descripción en los tres idiomas y, si hace falta, su nombre en catalán y en inglés.
- **En Shopify**, los idiomas van con su aplicación gratuita Translate & Adapt: se exportan de allí las traducciones en CSV, se abren en «Rellenar las traducciones de Shopify» (Web › Enviar a la tienda) y se importa el archivo que devuelve.

### Textos con Claude

En un diseño (Descripciones › Escribirlas con Claude), eligiendo varios y pulsando Editar, o en Web › Idiomas: se copia el encargo, se pega en un chat con Claude con la lámina de fotos que se descarga ahí mismo, y se pega aquí la respuesta. Antes de guardar se ve y se corrige todo, y se puede deshacer. No lleva precios, costes, notas ni nombres vuestros, pero sí la descripción interna. El tono se cambia ahí mismo y se guarda.

### Completar lo que falta

En **Diseños** sale cuántos datos faltan: precio, coste, foto, descripción en cada idioma, sección, medidas y peso. Al tocar uno, se rellenan seguidos con Intro.

### Buscar en todo y vistas guardadas

- **Buscar en todo**: con **Control + K** (Cmd + K en Mac) o la lupa de arriba, desde cualquier pestaña. Encuentra diseños, productos, proveedores, tiendas, ventas, gastos, encargos, listas, eventos, descuentos, muestras, materiales y ajustes, aunque falten tildes o haya una errata. También hace cosas: «nuevo diseño», «apuntar una venta», «nueva tarea»… Se mueve con las flechas y se abre con Intro.
- **Vistas guardadas**: en Diseños, al poner filtros sale «Guardar vista». Quedan arriba, a un toque, para los dos. Se ordenan arrastrando y se cambian en Ajustes › Vistas guardadas. Hay un filtro nuevo, «Publicación», para vistas como «Láminas sin publicar».

### Hoy

La app se abre en **Hoy**, la primera pestaña: lo que toca (con lo atrasado y los próximos siete días), lo que falta por cobrar, lo que hay que reponer, los tres pasos que tocan para abrir la tienda, los anuncios que hay que cambiar o quitar y las fichas por completar. Casi todo se resuelve ahí mismo: «Ya han pagado», «En marcha», «Hecho», «Atrasar». Arriba hay botones para apuntar una venta, un gasto, un evento, un diseño o una foto.

No guarda nada suyo: cada cosa sigue en su pestaña. Con el engranaje (o en Ajustes › Pantalla «Hoy») se elige qué apartados salen y se ordenan arrastrando. Ahí también se puede volver a abrir la app en Diseños. Todo eso es de cada aparato.

### Anuncios

La app **prepara** los anuncios y **apunta** lo publicado. Publicar lo hacéis vosotros en cada sitio: la app no entra en vuestras cuentas.

1. **Preparar anuncios**: eliges los productos y los sitios. También sale en la ficha de cada producto y al elegir varios diseños o productos.
2. Cada anuncio sale con su título, su texto, su precio y sus fotos, a la medida del sitio. El texto sale de la descripción del diseño y de los datos del producto, en castellano, catalán o inglés; nunca lleva costes ni notas. Mientras no lo cambies a mano, va al día con la ficha. «Escribirlo con Claude» copia un encargo y carga su respuesta.
3. En el ordenador, las fotos se descargan; en el móvil se comparten o se guardan. Para Instagram salen en vertical 4:5, enteras con borde blanco o recortadas.
4. Al publicarlo, toca **Ya está publicado**. Queda apuntado con su fecha, su precio y su enlace, y se abre el siguiente.

Después, la app avisa en Hoy y en la pestaña si hay que **quitar** un anuncio (se ha vendido, está en pausa…), **cambiarle el precio** o **mirar si sigue puesto** (cada dos meses, se cambia). Un anuncio se puede dejar para un día: sale en el Calendario. El registro se descarga en CSV.

En **Ajustes › Anuncios** se cambia todo de cada sitio (límites, cómo acaba el texto, canal de venta, forma de las fotos) y se añaden otros, como Etsy o Facebook.

**Antes de publicar en Vinted**: sus [normas del catálogo](https://www.vinted.es/catalog-rules) no permiten vender artículos hechos a mano para su venta; en la cuenta normal admiten un número reducido de piezas únicas, y en la cuenta Pro, ninguno. En **Wallapop**, las [condiciones](https://about.wallapop.com/condiciones-de-uso/) separan la cuenta personal de la profesional.

Límites de fábrica, consultados el 1 de enero de 2027. Instagram: [Metricool](https://metricool.com/instagram-limits/). Wallapop y Vinted: [Ruit](https://ruit.es/docs/que-se-envia-a-cada-marketplace/). Fotos de Milanuncios: [su ayuda](https://ayuda.milanuncios.com/hc/es/articles/12055305188498-No-se-publican-las-fotos-en-el-anuncio); sus letras son aproximadas.

### Existencias

Lo que hay, dónde está y cuánto vale. Tiene tres vistas: **Piezas**, **Materiales** e **Historial**.

- **Qué sale**: cada producto con cantidad. Los que son bajo demanda no llevan existencias. Abajo, **Obras sin contar** deja añadir de una vez los originales de las obras que aún no tienen productos.
- **Quedan pocas**: avisa con 2 unidades o menos (se cambia en Ajustes › Existencias). Cada producto puede tener su número. Las piezas únicas no avisan.
- **Tocar una pieza** abre su ficha: cuántas hay, cuántas están libres y cuántas se ofrecen en la web; vendida una, entran, salen, cambiar de sitio y recuento.
- **Lugares**: casa, feria, una tienda en depósito… Con **Cambiar de sitio** se mueven unidades. En **Lugares** se apaga «Se ofrece en la web» en los sitios cuyas piezas no están disponibles para un pedido.
- **Reservadas**: cuántas, para quién y hasta cuándo. Siguen siendo vuestras, pero no se ofrecen en la web. **Vendida** convierte la reserva en venta.
- **Historial**: cada entrada, venta, regalo, rotura, cambio de sitio y recuento, con fecha y persona. Se toca para corregirlo o eliminarlo, y la cantidad se recalcula sola. Las ventas se corrigen en su ficha de Economía. Cambiar la cantidad a mano en el producto apunta un recuento.
- **Datos** (arriba a la derecha):
  - **Exportar**: existencias, historial y materiales en CSV.
  - **Cargar**: el CSV del historial con cambios (o filas nuevas con la columna «Id» vacía), la hoja de existencias con la columna «Recuento» rellena, o una copia. Antes de aplicar nada se ve qué va a cambiar, se guarda una copia en el aparato y después se puede deshacer.
  - **Guardar una copia** y **Recuperar de una copia**: recupera solo las existencias y los materiales, sin tocar las obras, las ventas ni los gastos. Valen las copias automáticas de siempre.
- **Materiales**: cuánto queda de cada uno y a partir de qué cantidad avisar. **Comprado** suma la cantidad y, si quieres, apunta el gasto. Lo que falta sale en **Para comprar**, y se puede copiar la lista.

### Economía

Ventas, gastos y resultado, por año, trimestre o mes.

**Ventas**
- **Vendida una** (en el producto) apunta la venta con su precio, su canal y sus costes, y baja las existencias. Con «Ver la venta» se corrige lo que haga falta. En los productos bajo demanda el botón es **Apuntar una venta**.
- **Traer datos de la tienda** (pedidos) crea una venta por pedido y producto, con su fecha y lo cobrado: su parte del total del pedido, con envío y descuentos, menos lo devuelto. Repetir el archivo no las duplica; un pedido cancelado las quita. Si ya la habíais apuntado a mano, avisa y las junta.
- **＋ Venta** (en la pestaña) sirve para cualquier obra o para otra cosa sin ficha: un encargo, un taller…
- Al cambiar unidades, importe o canal se recalcula lo automático. Lo que escribáis a mano se respeta.
- **Eliminar o devuelta** repone las existencias.

**Gastos**
- **＋ Gasto**: concepto, importe, categoría, proveedor, IVA, quién lo pagó y foto del tique o la factura (va a Drive › Tienda › Gastos). **Repetir hoy** copia uno que se repite, como una cuota.
- **Se suman solos**, no hay que apuntarlos: lo que cuestan las muestras y las comisiones, envíos y producción bajo demanda de cada venta.
- El material de una pieza cuenta cuando apuntáis su compra, no al venderla. Por eso «Material» en una venta sirve para ver lo que os queda, pero no se suma a los gastos (se puede cambiar en cada venta).

**Resumen**: ingresos, gastos y resultado; gráfico mes a mes (tocad un mes para verlo solo); en qué se gasta, dónde y qué se vende más; IVA; el umbral de la tienda propia y lo vendido en cada plataforma. El botón de descarga guarda un CSV de lo que se está viendo. Es orientativo: no sustituye a la contabilidad.

#### Gastos por pagar

En un gasto, enciende **Falta pagarlo** y pon la fecha límite. Sale en el Calendario y arriba de Gastos hasta que pulses **Pagado**. En las cuentas entre los dos no cuenta hasta entonces.

#### Por cobrar, gastos fijos y cuentas entre los dos

- **Por cobrar**: ventas hechas cuyo dinero no ha llegado, por canal. En la ficha de la venta, **Falta cobrarla**, con la señal y la fecha prevista. Los canales con «Paga más tarde» (Ajustes › Canales de venta) entran así solos; LaTostadora ya viene marcada. **Cobradas todas** las da por cobradas de una vez.
- **Fijos**: gastos que se repiten (alquiler, dominio, gestoría…). Se apuntan solos en Gastos el día que toca. Si se elimina uno ya apuntado, no vuelve. Si cambia el precio, solo afecta a los siguientes.
- **Cuentas**: lo que ha puesto cada uno de su bolsillo, lo que ha cobrado y quién debe a quién. El reparto es al 50 % y se puede cambiar. Lo que paga la **Cuenta común** no entra. Para que un gasto cuente, tiene que decir quién lo pagó.

### Tiendas

El directorio de las tiendas físicas donde se venden vuestras cosas. **Nueva tienda** abre su ficha: solo hace falta el nombre.

- **Resumen**: la foto del puesto, las piezas que hay, lo que os deben, el sitio libre, los avisos y los botones para llamar, escribir o llegar.
- **Llevar**: elige productos y cantidades. En depósito cambian de sitio en Existencias, sin dejar de ser vuestros. Si no os quedaban suficientes, la app apunta las que faltan como recién hechas o recibidas. Después puedes copiar una nota de entrega.
- **Han vendido**: escribe lo vendido o, si has contado el estante, lo que queda. La app resta la comisión y lo deja en las cuentas pendientes, o como cobrado.
- **Nos piden**: un pedido con sus productos. Dice cuántos tenéis y cuántos faltan por hacer. **Entregar** lo lleva a la tienda, entero o por partes.
- **Traer de vuelta**: las piezas vuelven a su sitio habitual o al que digas.
- **Cuentas**: lo que os deben, lo cobrado y el alquiler del espacio.
- **Estadísticas**: lo que más y lo que menos se vende, lo que lleva tiempo parado, mes a mes y por tipo de producto.
- **Espacio y fotos**: cada balda, pared o perchero con sus medidas y lo que cabe. Las fotos van a Drive, en la carpeta «Tiendas».
- **Ficha**: situación, acuerdo, comisión, contacto, horario, datos de factura, condiciones y notas.

Hay tres formas de trabajar. **Depósito**: dejáis las piezas y os pagan lo que se vende menos la comisión. **Compra las piezas**: al llevarlas queda una venta sin cobrar, con el descuento de la ficha. **Pagamos el espacio**: lo vendido es vuestro y el alquiler cuenta como gasto.

Arriba, **Pedidos** suma lo que piden todas, **Por cobrar** dice quién debe qué y **Comparar** las pone una al lado de otra. Todo sale de Existencias y Economía: lo que apuntas en un sitio aparece en el otro. Las opciones de las fichas se cambian en Ajustes › **Tiendas físicas**.

### Calendario

Todo lo que tiene fecha, en una **Agenda** por días o por **Mes**.

- **Sale solo**: gastos fijos, cobros con fecha, pedidos de las tiendas, su próximo paso, el fin de su acuerdo y las reservas. Cada cosa tiene su botón para resolverla sin salir de ahí. Si la cambias de día, cambia también en su ficha.
- **Reponer**: cuando de un producto se han vendido tres unidades o más en 90 días, la app calcula qué día conviene reponer, con lo que queda y lo que tarda en llegar (Ajustes › Productos o la ficha del proveedor). Es aproximado. **En marcha** lo cambia por el día en que debería llegar.
- **Muestras y diseños**: las muestras pedidas salen el día que deberían llegar. El «Próximo paso» de un diseño sale si le pones fecha.
- **Ferias**: elige con cuánto tiempo hay que empezar a prepararla y saldrá otro recordatorio.
- **Campañas e impuestos**: apagados de inicio. Se encienden en Ajustes › Calendario. Los plazos de impuestos son orientativos.
- **Nuevo evento**: basta con el título y el día. Puede tener hora, repetirse, durar varios días, llevar aviso y estar ligado a un diseño, una tienda o un proveedor. Con **Hay que hacerlo** sigue en «Atrasado» hasta que lo marques.
- **Tipos, colores y avisos**: en Ajustes › Calendario.

#### Encargos a medida

En Calendario › **Encargos**: qué os han pedido, para quién, para cuándo, el precio y la señal. Lo demás (contacto, fotos, diseño) es opcional.

- Al pulsar **Entregar** se convierte en una venta de Economía, cobrada del todo o con lo que falte por cobrar. La señal entra en Economía ese día.
- **Días para hacerlo**: con la fecha de entrega, el calendario dice qué día hay que empezar. Lo que escribáis la primera vez vale para los siguientes del mismo tipo. También se cambia en Ajustes › Productos, y sirve para los pedidos de las tiendas cuando faltan piezas.

#### Conectarlo con Google Calendar (una sola vez)

1. Con la cuenta común, abre [Google Calendar en Google Cloud](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com), comprueba que arriba está el proyecto `Inventario casa` y pulsa **Habilitar**.
2. En la app, entra en **Ajustes › Calendario** y pulsa **Conectar**. Acepta el permiso nuevo.

La app crea un calendario aparte, «Tienda», y no ve el resto de la agenda. Los avisos los da Google en los móviles que tengan puesta la cuenta común en Google Calendar. No se comparte con las cuentas personales.

- Lo que escribas en «Tienda» desde Google llega a la app, y al revés.
- Si en Google mueves algo que sale solo, la app pregunta antes de cambiar el original. Los gastos fijos vuelven a su día.
- Si en Google borras algo que sale solo, deja de verse allí, pero sigue en la app.
- Se pone al día cuando alguien abre la app con conexión.
- En Ajustes › Calendario puedes quitar de Google los importes y los nombres de clientes.

### Listas

Apartados para apuntar lo que haga falta: tareas, ideas de productos, mejoras a productos, mejoras de la app y los que añadáis con **＋**. Cada uno tiene su descripción.

- **Apuntar**: escribe y pulsa Intro, una cosa tras otra. Si pegas varias líneas, cada una es un elemento; las que tienen margen quedan dentro de la anterior.
- **Niveles**: el **＋** de cada elemento añade dentro de él, sin límite.
- **Ordenar**: arrastra los seis puntos. Hacia la derecha entra en el de arriba; hacia la izquierda sale. En **Ordenar** se ordena por nombre, fecha o importancia, y se arrastran los apartados.
- **Al tocar un elemento**: importante, fecha, quién lo hace, enlaces, fotos y notas. Con fecha sale en el Calendario. Si se repite, al marcarlo pasa a la siguiente fecha y lo de dentro queda otra vez por hacer.
- **Convertir en diseño**: crea el diseño con el nombre, las notas y las fotos.
- **En la ficha de cada diseño**, el apartado «Listas» enseña lo que tiene enlazado y permite añadir más.
- **Copiar** guarda como texto lo que está sin hacer.

### Pasos para abrir la tienda

Al final de Listas, el plan entero en partes que se pliegan. La flecha del título lo pliega todo.

- **Ahora toca**: los tres primeros pasos sin hacer. Salen también en el Calendario, y en Google si está conectado.
- **Al marcar uno como hecho** entra el siguiente que ya se pueda hacer, con fecha contada desde ese día. El resto se vuelve a repartir.
- **Atrasar**: una, dos o cuatro semanas, tres meses u otro día. Todos los que dependen de él se mueven los mismos días. También pasa si lo cambias de día en el Calendario o lo mueves en Google y lo aceptas aquí.
- Si un paso se pasa de fecha y nadie lo marca, los que dependen de él también se van alejando.
- **Al tocar un paso**: qué incluye, notas, quién lo hace, para cuándo, cuánto se tarda y qué hace falta antes. Se pueden añadir pasos y quitar los que sobren.
- **Recalcular fechas** reparte otra vez lo que falta, desde hoy.
- Se quita del todo en Ajustes › Listas.

Las duraciones son una estimación para dos o tres horas a la semana. Lo legal y los precios se consultaron el 30 de diciembre de 2026: confirmadlo con la gestoría.

### Imágenes con y sin fondo

Arrastra las imágenes a la app, todas juntas o en un ZIP, desde cualquier pestaña. Cada una va sola a su diseño y queda clasificada. En el móvil: **Diseños › Imágenes por fase › Subir archivos**.

- **A qué diseño va**: por el código del nombre (`D004_…`), por un código anterior o por el nombre del diseño (`casitas-de-porto_…`). Las que no lo dicen se quedan en la lista: eliges el diseño o lo creas de un toque con el nombre del archivo.
- **Qué fase es**: por el nombre (lápiz, línea, acuarela, delineador…) y, si no lo dice, por el dibujo: con color es acuarela; sin color, línea o lápiz.
- **Si tiene fondo**: lo mira en la imagen. Si el nombre dice «sin fondo» pero lo tiene, avisa y no la guarda sola.
- **Para qué prendas vale**: la línea negra y el lápiz, para claras; la línea blanca, para oscuras; con relleno o acuarela, para cualquiera. Es una propuesta. Las opciones se cambian en Ajustes › Menús y listas › Para qué prendas.
- Al terminar sale lo que ha hecho, para corregirlo ahí mismo o deshacerlo todo.
- Solo se suben las nuevas. Las que ya estaban (mismo nombre y mismo peso) salen aparte, y puedes marcar una a una las que quieras subir otra vez. Las vistas de comprobación se quedan fuera.
- Las que no tienen fondo se guardan enteras, sin pasarlas a JPG. Las que subisteis antes de la 0.32 se corrigen solas, y un aviso ofrece quitar las fotos con fondo blanco que dejaron.

Dónde se ven: en la ficha del diseño, apartado **Fotos › Sin fondo**; en cada camiseta, sudadera o bolsa, como **Dibujo sin fondo para imprimir**; en el filtro **Dibujo sin fondo** de Diseños (tienen alguno, no tienen ninguno o les falta el de una fase); y en **Imágenes por fase**, para verlas, cambiarlas de golpe y descargarlas.

**Las que aún no tienen versión sin fondo**: en **Diseños › Imágenes por fase › Sin versión sin fondo**, toca la fase. Salen los diseños que tienen ese dibujo, pero todavía no sin fondo, y se bajan todos juntos en un ZIP o directamente a una carpeta del ordenador (Chrome o Edge). Cada archivo lleva el código, el nombre y la fase: `D004_casitas-de-porto_acuarela.jpg`. También se pueden filtrar en Diseños, con el filtro **Dibujo sin fondo**, y descargar los que se ven. Los personales no entran si no lo pides.

Para que pregunte siempre antes de guardar: Ajustes › Fases de las imágenes › **Guardar solas las que se reconocen**.

### Descargar escaneos

En la sección **Fotos** de la obra, al abrir una foto y en la ficha del archivo hay tres botones por escaneo:

- **Tamaño real**: el archivo original, tal cual.
- **600 ppp**: un JPG con el dibujo a su tamaño real y la resolución a 600 ppp. Un escaneo de 1.200 ppp queda a la mitad de píxeles por lado. Pesa 30 MB como mucho, para poder adjuntarlo. Si el escaneo ya es de 600 ppp o menos, no sale; si el archivo no dice su resolución, se toma como 1.200. También está al descargar todas las imágenes de una fase.
- **Recomendado**: un JPG a 300 ppp con los píxeles que pide el soporte más exigente de Comprobaciones (de fábrica, 3.600 × 4.800 para camiseta). No se amplía nunca y pesa 20 MB como mucho. El tamaño y el peso se cambian en Ajustes › Fotos y archivos.

### Comprobación de archivos de impresión

Se hace sola al subir un archivo de ilustración marcado como **«clara»**, **«oscura»** o **«escaneo»**. El resultado sale como una insignia junto al archivo («OK», «2 avisos»). Nunca impide subirlo.

- **Truco**: si el nombre del archivo ya lo dice (`zorro_oscura.png`, `hoja_escaneo.tif`), el rol se pone solo.
- **Archivos de impresión** («clara» y «oscura»):
  - Tamaño mínimo: 3.600 × 4.800 px para camiseta y sudadera; 2.480 × 3.508 px (A4 a 300 ppp) para lámina.
  - Fondo transparente, en prendas.
  - Perfil de color sRGB.
  - Porcentaje de píxeles semitransparentes: los bordes difuminados de las acuarelas se imprimen mal en prenda oscura.
- **Escaneos**: resolución mínima de 600 ppp.
- **Ficha del archivo** (tocando el archivo): vista previa **sobre claro y sobre oscuro**, con varios colores de prenda para probar. Ahí se cambia el rol y, en **Es para**, el producto al que pertenece (el tamaño mínimo cambia según sea camiseta o lámina).
- **TIFF**: la app trae su propio lector, así que también hace miniatura y comprueba los escaneos en TIFF. Lee lo habitual (8 o 16 bits, gris o RGB, sin comprimir, LZW, PackBits o Deflate). Si un TIFF es de otra clase (CMYK, en teselas), se sube igual y dice qué no ha podido leer.
- **Todo se ajusta** en Ajustes › Comprobaciones: cuándo se comprueba (siempre, solo con el botón o nunca), cada comprobación por separado, los tamaños mínimos y el umbral de semitransparencias. Al cambiar una regla, los avisos de todos los archivos se actualizan al momento.
- Si cambias el rol o el producto de un archivo ya subido, su nombre en Drive se pone al día en la siguiente sincronización.

### Muestras

Cada muestra es una prueba física de un producto concreto: la camiseta que pedís al proveedor, una placa de esmalte… Sustituye a la pestaña «Muestras» de la hoja de cálculo.

- **Dónde se apuntan**: en el producto (botón **Pedir una muestra**) o en la pestaña **Muestras** (botón **Nueva muestra**).
- **Viene rellena** con el proveedor, la producción y la prenda del producto, que pasa solo de «Borrador» a «Muestra pedida».
- **Al llegar**: botón **Ha llegado hoy** (si llegó otro día, cambia la fecha). Los días de entrega se calculan solos.
- **Valoración** del 1 al 5: impresión al recibir y tras 5 y 10 lavados. También el tallaje y la comparación con la camiseta serigrafiada. Lavados, tallaje y serigrafía solo salen en prendas; en cerámica, talla o costura hay una valoración general.
- **Fotos de la muestra**: con la cámara o de la galería. Van a la carpeta de la obra en Drive (`D001-CAM_zorro_muestra_01.jpg`), pero no se mezclan con las fotos de la obra.
- **Decisión**: aprobada, descartada o repetir prueba. Al aprobarla, el producto pasa solo a «Aprobada».
- **Pestaña Muestras**: todas, con filtros (pendientes de llegar, sin decidir, aprobadas…) y el **total gastado**. El botón de descarga guarda un CSV con las mismas columnas que la hoja.

### Proveedores

Una ficha por proveedor: qué hace, situación (por probar, probando, habitual, descartado), precios y calidades, envío, pedido mínimo, días que tarda, formas de pago, descuentos, cómo quiere los archivos, cambios y devoluciones, n.º de cliente, razón social, NIF, horario, redes, web, contacto, enlaces, valoración y notas.

- **Vuestras propias casillas**: «Añadir otra casilla a las fichas», al final de los datos de la empresa. Sale en todos los proveedores.

- **Precios**: uno por cada calidad y cantidad («100 postales de 350 g mate, 25 €»). La app calcula lo que sale cada unidad con el IVA y la parte del envío. **Copiar con otra cantidad** ahorra repetir lo demás.
- **Cargar**: abre un archivo de proveedores preparado por Claude. Antes de cargar se ve todo y se elige qué entra. A los que ya tienen ficha solo se les añade lo que falta: nunca se cambia lo escrito. Las dudas quedan en las notas y se puede deshacer.
- **Comparar**: tocad un producto (por ejemplo, Postales) y salen los precios de todos los proveedores, del más barato por unidad al más caro. Se puede elegir una cantidad.
- **IVA**: si un proveedor da los precios sin IVA, apagad «Sus precios llevan IVA» y se le suma el 21 % para comparar.
- **Se enlaza por el nombre** con las muestras, los gastos y los productos: la ficha enseña lo que le habéis pedido y lo que ha tardado de verdad. Al cambiarle el nombre, cambia también ahí.
- Los nombres que ya habíais escrito y no tienen ficha salen abajo, en **Sin ficha todavía**.

### Registro de la calle

Cada vez que alguien pregunta por una obra. Sustituye a la pestaña «Registro calle» de la hoja.

- **Un toque**: el botón **💬 +1** de cada tarjeta de la galería apunta la pregunta con la fecha y quién la apunta, sin abrir nada. El número que lleva es cuántas veces os han preguntado por esa obra.
- **Detalles, si hay tiempo**: el aviso que sale tiene el botón **Detalles** para añadir la reacción, quién (desconocido o conocido), el lugar y el precio que mencionó. Ahí también se borra una pregunta apuntada por error.
- **En la ficha de la obra**, sección **Calle**: el botón **+1 Me han preguntado** y la lista de preguntas.
- **Acceso directo «Apuntar pregunta»** (Android y ordenador): abre la lista de obras con su foto, las más preguntadas primero.
- **Orden «Las más preguntadas en la calle»** en Filtros y orden.
- **Ajustes › Importar y exportar › Registro de la calle**: cuántas preguntas hay por mes (para la hoja de seguimiento) y el CSV con todo.
- Si el botón de las tarjetas os estorba, se quita en Ajustes › Este aparato. La tarjeta sigue enseñando el número.

### Ajustes: menús y listas

Ajustes está repartido en secciones y tiene un buscador arriba: escribid «reserva» o «copia» y lleva al sitio.

En **Ajustes › Menús y listas** están todas las listas de opciones de la app. Lo que cambiéis vale para todos los aparatos.

- **Opciones** (destino, estado del producto, IVA, categorías de gasto, formas de pago…): se cambia el nombre, se añaden, se ordenan y se quitan. Al cambiar un nombre, cambia en todo lo que ya la usaba.
- **Quitar una opción en uso** solo la oculta: deja de ofrecerse y sigue donde estaba puesta. Las opciones de las que dependen los cálculos o la tienda se renombran u ocultan, pero no se eliminan.
- **Palabras que vais escribiendo** (etiquetas, temáticas, materiales…): al cambiar una, cambia en todas las obras. Si le ponéis el nombre de otra que ya existe, se juntan.
- **Estados y campos** de cada tipo de obra: también desde ahí, con «Añadir un campo».
- **Volver a las opciones de fábrica** está al final de cada lista.

### Ajustes: productos

En **Ajustes › Productos** está cada tipo de producto con lo suyo:

- **Con qué empieza uno nuevo**: con los datos del último, siempre con los valores de partida o vacío. Los valores de partida se escriben ahí, o se traen del último de un toque.
- **Quién lo hace**: qué busca la app en las fichas de proveedores.
- **Casillas**: nombre, orden, opciones, si se copian de uno a otro, quitar y añadir. Quitar una casilla no borra lo escrito.
- **Muestra**: si la app propone pedirla antes de vender.
- **Añadir, ordenar o quitar** tipos de producto en cada tipo de obra.
- **El estado avanza solo**: se puede apagar.

### Tipos de obra y paquetes

Cada tipo (Ilustración, Cerámica, Talla de madera, Costura, Vidrieras y Forja) tiene sus propios campos, estados y productos. Están en **Ajustes › Tipos de obra**.

- **Retocar un tipo**: toca su nombre. Puedes cambiar el nombre de los campos, las opciones de las listas y los estados, y ocultar los campos que no uséis. Lo que ya tiene datos no se borra nunca: una opción o un estado en uso se queda, y un campo oculto que tenga algo escrito sigue saliendo en esa obra con «(retirado)».
- **Volver al de fábrica**: deshace vuestros retoques en los seis tipos que trae la app.
- **Quitar el tipo**: solo se puede si ninguna obra lo usa.
- **Vidrieras** (códigos `V001`…): técnica emplomada o Tiffany, vidrios, patrón, plomo o cinta de cobre, estaño, pátina, grisalla y cocción. Se venden como pieza única, serie, encargo, lámina de la foto o patrón en PDF. La foto a contraluz se marca al tocar la foto, con la etiqueta **A contraluz**.
- **Forja** (códigos `F001`…): acero, fragua, técnicas, caldas, temple, revenido y acabado. Se venden como pieza única, serie o encargo.
- **Campos que dependen de otro**: en Vidrieras, los del plomo o la cinta salen al elegir la técnica; en Forja, los del temple y el mango salen en herramientas, hojas y utensilios. Lo que ya tiene algo escrito se ve siempre.
- **Tipo nuevo (bisutería, vidrio fundido…)**: pedidle a Claude un *paquete de tipo*. Es un archivo `.json`. En **Ajustes › Importar y exportar › Importar un archivo de Claude**, elegidlo o pegad el texto tal cual (aunque venga entre las marcas de código de Claude). La app enseña lo que añade o cambia antes de guardar, y no deja importarlo si tiene errores. Se guarda una copia en Drive › Tienda › Paquetes de tipos.
- **Actualizar un tipo** con un paquete nuevo: los campos que desaparezcan pero tengan datos se ocultan, no se borran.
- **Guardar como paquete**: descarga vuestro tipo retocado, por si queréis pasárselo a Claude para ampliarlo.

### Importar fichas preparadas con Claude

Si le pasáis a Claude fotos o una lista de obras, os puede preparar un archivo de *fichas*. Se importa con el mismo botón que un paquete. Antes de guardar se ve cada ficha con su casilla, y elegís cuáles entran.

- **Solo crea obras nuevas.** Si una ya existe con el mismo nombre y tipo, sale desmarcada como posible repetida.
- **Añadidos**: para completar una obra que ya tenéis, el archivo puede traer un *añadido* (por su código o su nombre). Solo rellena campos vacíos, añade texto a las notas y suma valores a las listas: nunca sobrescribe lo que teníais.
- **No se inventa nada.** Un autor, estado u opción que la app no conoce se deja vacío y se apunta como duda. Los datos que no encajan en ningún campo van a las Notas («Otros datos importados»). Si falta la fecha, se queda vacía.
- Cada obra importada lleva la marca **Pendiente de revisar (importada)** con sus dudas. La franja de arriba de Diseños las cuenta. En la ficha, cuando la hayáis repasado, pulsad **Ya está revisada**.
- Las fotos no vienen en el archivo: se añaden después desde la ficha.

### Catálogo

**Ajustes › Importar y exportar › Catálogo**. Una página por obra con su foto, sus datos y la tabla de productos.

- Elegís qué entra: todas menos las personales, solo las que son para la tienda, solo las susceptibles, todas, o solo las que tienen algo publicado; un tipo o todos; con precios o sin ellos; con costes o sin ellos (para enseñarlo fuera, dejad los costes quitados).
- **Crear en Google Docs**: lo deja como documento de Google en Drive › Tienda › Catálogos, listo para retocar, compartir o pasar a PDF.
- **Descargar para imprimir**: un archivo que se abre en el navegador. Desde ahí, Imprimir › Guardar como PDF.

### Web

La pestaña **Web** es vuestra web dentro del gestor, con los productos reales. Es privada: hace falta entrar con vuestra cuenta de Google y no la ve nadie de fuera.

- **Abrir la web**: se navega como una web normal. Con **Editar** encendido, tocad un texto o una foto para cambiarlos. Lo que está entre corchetes sale resaltado.
- **Català**: enseña la versión catalana. Lo que no tenga traducción se ve en castellano.
- **Lista**: todos los textos y fotos de la página, con lo pendiente primero.
- **Fotos**: del aparato, hechas al momento o copiadas de una de vuestras obras.
- **Productos**: salen solos los que tienen **Vender en la web**, en la sección elegida.
- **Encargos a medida** (página Ilustración): el cliente elige A3, A4 o A5, cuenta qué quiere y pide presupuesto. Hay que poner el precio de cada tamaño y las semanas. Los formularios son una muestra hasta que la web esté publicada: no envían nada.
- De cada texto se guardan las cinco versiones anteriores. Las fotos quitadas van a la papelera.

Los textos se guardan con el resto de los datos (`gestor.json`) y las fotos en Drive › Tienda › Web. Entran en las copias de seguridad y en la copia completa (ZIP). Recuperar una copia anterior a la versión 0.6.0 no borra la web.

### Tienda online

**Ajustes › Tienda online**. El gestor y la web comparten los productos: aquí se escriben los datos y de la tienda se leen las ventas, las existencias y lo publicado.

**Preparar un producto**: en la ficha del producto, marcad **Vender en la web** y elegid la sección. Se ve lo que falta y una vista previa.

**De aquí a la tienda**
- **Preparar** descarga un ZIP con los archivos para Shopify, las fotos con su nombre, `catalogo.json` (los mismos datos en formato propio) y `LEEME.txt` con los pasos.
- Los productos nuevos entran como borrador. Los cambios no tocan las existencias ni lo publicado.
- Nunca salen costes, márgenes, notas ni autores.
- Los productos bajo demanda se crean antes en Printful. Después se enlazan (abajo) y desde aquí solo se envían textos y sección.
- Cuando lo hayáis importado, pulsad **Sí, ya está subido**: así se sabe qué está al día y qué ha cambiado.
- Las fotos hay que arrastrarlas en Shopify: no se pueden meter en el CSV.

**De la tienda aquí**
- **Traer datos de la tienda** lee las exportaciones CSV de Shopify de *Productos* (existencias, publicado, precio) y de *Pedidos* (unidades vendidas).
- Si un precio o unas existencias no coinciden, elegís cuál vale. Repetir un archivo de pedidos no cuenta las ventas dos veces.

### Copia completa (ZIP)

**Ajustes › Importar y exportar › Copia completa (ZIP)**. Un solo archivo con todo, que no depende de Google:

- Los datos en JSON (se pueden volver a cargar en la app) y en CSV: obras, productos, muestras, registro de la calle, ventas, gastos y proveedores. Los CSV se abren con cualquier hoja de cálculo.
- Las fotos, en carpetas por tipo y obra (`Diseños/Ilustración/D001 Zorro/`).
- Si lo marcáis, también los archivos de impresión y adjuntos (PNG, TIFF, SVG, PDF…). Pueden pesar mucho.
- Un `LEEME.txt` que explica qué hay dentro.

Guardadla en un disco externo o en otra nube. Si pasa un mes sin hacerla, Diseños enseña un aviso con **Hacerla** y **Más tarde**.

### Avisos

Informan, pero nunca impiden guardar:

- Original físico de una persona con restricciones por empleo público marcado para vender.
- Producto publicado sin «Derechos cedidos» cuando el autor no es el titular.
- Vajilla o utensilio «sin comprobar» si es apto para alimentos.
- Pieza de costura publicada sin composición del tejido.
- Vidriera para vender que lleva plomo (o sin comprobar), y vidriera publicada sin apuntar el embalaje.
- Pieza de forja para vender con hoja o filo (o sin comprobar): normativa de armas blancas.

---

## Dónde está cada cosa en Drive

```
Tienda/
├── gestor.json                      (los datos)
├── Diseños/
│   ├── Ilustración/D001 Zorro/      (una carpeta por obra)
│   │   ├── D001_zorro_foto_01.jpg
│   │   ├── D001_zorro_clara_v01.png
│   │   └── D001_zorro_vector_v01.svg
│   ├── Cerámica/ …
│   └── _Por ordenar/                (capturas sin clasificar)
├── Web/                             (fotos de la web)
├── Gastos/                          (fotos de tiques y facturas)
├── Catálogos/                       (documentos de Google creados desde la app)
├── Paquetes de tipos/               (copia de cada paquete importado)
└── Copias de seguridad/
```

- Si cambias el nombre de una obra, su carpeta se renombra sola.
- **Sube siempre los archivos desde la app.** Lo que arrastres a estas carpetas desde la web de Drive no aparecerá en la app.
- El renombrado de archivos se puede apagar en Ajustes › Fotos y archivos.

## Sin conexión y con dos aparatos a la vez

- Todo se guarda en el aparato y funciona sin internet. Al volver la conexión, se sincroniza solo.
- Si los dos cambiáis **campos distintos** de la misma obra, se juntan los dos cambios.
- Si los dos cambiáis el **mismo campo corto**, se queda el cambio más reciente (el otro sigue en el Historial).
- Si los dos cambiáis el **mismo texto largo** (descripciones, notas), no se pierde ninguno: la ficha avisa y deja elegir uno o juntar los dos.
- Si los dos creáis una obra sin conexión y coincide el código, una de las dos recibe el número siguiente.
- Las fotos y archivos hechos sin conexión suben cuando la haya. Hasta entonces llevan el icono de una nube.
- Si los dos aparatos sincronizan **exactamente a la vez**, la app lo detecta y vuelve a juntar los cambios: no se pierde ninguno.
- Las preguntas de la calle apuntadas a la vez en los dos aparatos se suman: cada una es un registro aparte.

## Cada cuenta de Google, por separado

- Los datos de cada aparato son **de una cuenta**: se ve cuál en Ajustes › Cuenta de Google.
- **Cambiar de cuenta** (en el mismo sitio): lo de la cuenta de antes se guarda aparte en el aparato, con sus cambios sin subir, y se ve solo lo de la nueva. Al volver a la primera, vuelve lo suyo. Nunca se juntan.
- La reconexión automática no cambia de cuenta: si Google entra con otra, la app no sincroniza y pide **Conectar**.
- Lo apuntado antes de conectar por primera vez pasa a la primera cuenta con la que se conecte.
- **Buscar obras de otra cuenta**: enseña las que se mezclaron con versiones anteriores a la 0.7.1, para llevarlas a la papelera. Las que no tienen fotos ni archivos salen aparte, porque no se sabe de dónde son.

## Copias de seguridad

- **Automáticas** en Drive › Tienda › Copias de seguridad (cada día, cada 3 días o cada semana). Se guardan las últimas 30 y la primera de cada mes para siempre.
- Cada **aparato** guarda además una copia al día (las 7 últimas).
- **Guardar los datos en un archivo**: en Ajustes › Copias de seguridad.
- Las copias de Drive guardan los datos. Las fotos y los archivos siguen en Drive mientras no vaciéis la papelera.
- **Fuera de Google**: la copia completa (ZIP) lleva datos y fotos. Haced una al mes (la app os lo recuerda).

## Qué no hace todavía

Llegará en las fases siguientes:

- Generador de anuncios y publicaciones (Instagram, Wallapop, Vinted, Milanuncios…) con el registro de lo publicado.
- La ubicación de las piezas es de momento un texto con sugerencias, no un árbol de sitios.

## Actualizar la app

**Si ya tenías subida una versión anterior**: en el repositorio de GitHub, pulsa **Add file → Upload files**, arrastra **todos los archivos de la carpeta nueva** (son 77; `config.js` no está, así no pierdes el ID que pegaste) y pulsa **Commit changes**. Los archivos con el mismo nombre se sustituyen solos. Después, en cada aparato: Ajustes › Versión y actualizaciones › **Buscar actualización**.

Al cambiar archivos en GitHub por tu cuenta, hay que subir también el número de versión en dos sitios: `VERSION` en `version.js` y `VERSION` en `sw.js` (por ejemplo, `gd-v0.13.1`).
Los aparatos cogen la versión nueva la segunda vez que abren la app, o con Ajustes › Versión y actualizaciones › **Buscar actualización**.
Usad todos los aparatos con la misma versión: uno con una versión antigua no sube nada hasta actualizarse.

## Si algo falla

- **«Sin configurar»**: falta el ID en `config.js` (paso 3), o GitHub todavía no ha publicado el cambio (espera 2 minutos y recarga).
- **Error 400 `redirect_uri_mismatch` al conectar**: la dirección del paso 2.6 no coincide exactamente con la de la app. Revisa la barra final. Si la acabas de añadir, espera unos minutos.
- **Error 403 `access_denied`**: la cuenta con la que entras no está en *Usuarios de prueba* del proyecto de Google Cloud. Entra con la cuenta conjunta.
- **«Conectar» aparece a menudo**: Google pide renovar el permiso cada hora. Con *Reconectar al abrir la app* activado (Ajustes › Cuenta de Google) se hace solo.
- **Una foto HEIC no se convierte** (pasa en Chrome de Windows o Android con fotos enviadas desde un iPhone): la primera vez hace falta conexión para descargar el conversor. En el iPhone se evita con Ajustes › Cámara › Formatos › **Máxima compatibilidad**.
- **«Error» en la pastilla de arriba**: tócala para reintentar. El detalle sale en Ajustes › Cuenta de Google. Lo que hayáis cambiado no se pierde: queda pendiente y sube en la siguiente sincronización.
