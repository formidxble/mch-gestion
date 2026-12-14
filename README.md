# Gestión · Plataforma de Gestión Técnico-Pedagógica (antes SIG-UTP)

La Hoja de Google de la base se llama **Gestión-BD**. Por compatibilidad, las claves internas del navegador (`sigutp:`), las carpetas de Drive «SIG-UTP Respaldos» y «SIG-UTP Materiales» y el origen `SIG-UTP` de los registros conservan el nombre antiguo.

Colores institucionales del Colegio Marina de Chile (azul marino `#204070` y dorado `#f0c030`, tomados de colegiomarinadechile.cl).

Calendario multi-escala (año · semana · día · bloque), cobertura docente, horarios y espacios para la UTP.
Costo de operación: **$0** (GitHub Pages + Google Sheets + Google Apps Script).

## Cómo está armado

| Pieza | Dónde vive | Qué contiene |
|---|---|---|
| App (HTML/CSS/JS, sin compilación) | GitHub Pages (repositorio público) | Solo código. **Ningún dato del colegio.** |
| Base de datos | Una Google Sheet en el Drive del colegio | Una hoja por tabla, legible y editable a mano |
| API | Apps Script vinculado a esa planilla (`apps-script/Code.gs`) | Valida la sesión Google y el rol en cada petición |
| Copia local | `localStorage` de cada navegador | Guardado inmediato y uso sin conexión |

**Seguridad.** El repositorio es público, por eso los datos nunca se suben a él (`.gitignore` bloquea los `.xlsx`).
Cada petición lleva un ID token de Google que el servidor verifica con Google (firma, audiencia, vigencia, correo verificado)
y contrasta con la hoja `usuarios`. Roles: `admin` (todo), `editor` (eventos, ausencias, reemplazos, foco semanal), `lector`.
Todo texto se escapa al mostrarse, las celdas se guardan como texto (sin fórmulas inyectables) y la página tiene una
Content-Security-Policy estricta. Al importar la base de horarios **el RUT no se importa**.

## Un solo archivo de datos

Toda la plataforma se carga y se respalda con **un único libro**: `Gestion-BD_AAAA-MM-DD.xlsx`.
Tiene una hoja `LEEME`, nueve hojas de datos (`01_Semanas_Clases` … `09_Cumpleanos`, con las mismas columnas
que la planilla de Google) y hojas `VISTA_MES` con el calendario en grilla, solo de lectura.

- **Cargar:** *Ajustes → Actualizar / agregar a la base* (fusiona por id: agrega y actualiza, nunca borra; para reemplazar todo se carga el archivo en la Hoja de Google).
- **Respaldar / actualizar:** *Ajustes → Descargar base unificada*.
- Se puede editar en Excel respetando encabezados, la columna `id`, fechas `AAAA-MM-DD` y horas `HH:MM`.
- Las planillas antiguas (BD_AppSheet, Calendario Anual, Calendario Semanal) siguen aceptándose en
  *Agregar desde archivos originales*, pero ya no son necesarias.
- Contiene datos personales (incluye nombres de estudiantes en algunos bloques PIE): **nunca** lo subas al repositorio.

## Probarla ahora mismo (modo local, sin nube)

```bash
python3 -m http.server 8765
```

Abre `http://localhost:8765`, ve a **Ajustes → Actualizar / agregar a la base** y elige el libro unificado.
En modo local los datos quedan solo en ese navegador.

## Opción A (recomendada mientras no haya Google Cloud): app servida por Apps Script

No necesita Google Cloud ni ID de cliente: la app se abre desde una dirección de Apps Script, Google identifica a cada
persona con su cuenta del colegio y los datos van directo a la Hoja. La interfaz se sigue cargando desde GitHub Pages,
así que las mejoras que se publiquen aquí aparecen solas.

1. Abre la Hoja de la base → *Extensiones → Apps Script*.
2. En `Código.gs` borra el contenido y pega `apps-script/Code.gs`.
3. *+ → HTML*, nómbralo **`index`** (sin `.html`) y pega `apps-script/index.html`. Guarda.
4. Elige la función `instalar` y pulsa **Ejecutar** (acepta los permisos). Agrega las columnas de control y la pestaña
   `usuarios` contigo como `admin`.
5. *Implementar → Nueva implementación → Aplicación web* · Ejecutar como: **Yo** · Quién tiene acceso:
   **Cualquier usuario de andaliensur.cl** (solo cuentas del colegio). Copia la URL `/exec`: esa es la dirección de la app.
6. Agrega a tus colegas en la pestaña `usuarios` (`correo | rol`). Quien no esté ahí ve un aviso y no recibe datos.

Se puede incrustar en el Google Sites del colegio. Al cambiar `Code.gs` o `index`: *Implementar → Administrar
implementaciones → Editar → Versión nueva* (misma URL).

## Opción B: app en GitHub Pages con ID de cliente de Google Cloud

La base vive en una **Hoja de cálculo de Google** con las mismas pestañas que la base unificada (`01_Semanas_Clases` …
`09_Cumpleanos`). La app la lee y escribe a través de un Apps Script vinculado a esa Hoja; también se puede editar a
mano o con otras herramientas: el backend detecta esos cambios (fecha de modificación del archivo) y las apps descargan
todo de nuevo. Siempre se puede descargar como .xlsx (*Archivo → Descargar*).

1. **Hoja.** Abre la Hoja de la base (o súbela: *Nuevo → Subir archivo* con la base unificada .xlsx y luego
   *Abrir con Hojas de cálculo de Google*). *Extensiones → Apps Script*, borra el contenido, pega `apps-script/Code.gs`,
   guarda, elige `instalar` y pulsa **Ejecutar** (acepta los permisos). Agrega a cada pestaña las columnas de control
   `_rev`, `_del`, `_por` (no las borres) y crea la pestaña `usuarios` contigo como `admin`.
2. **ID de cliente Google.** En <https://console.cloud.google.com> crea un proyecto → *APIs y servicios → Pantalla de
   consentimiento* tipo **Interno** (cuenta del colegio) → *Credenciales → Crear credenciales → ID de cliente de OAuth →
   Aplicación web*. En **Orígenes autorizados de JavaScript** agrega `https://formidxble.github.io`.
3. **Conecta el script con ese ID.** En Apps Script: *Configuración del proyecto → Propiedades de la secuencia de comandos* →
   edita `GOOGLE_CLIENT_ID` y pega el ID.
4. **Publica la API.** *Implementar → Nueva implementación → Aplicación web* · Ejecutar como: **Yo** · Quién tiene acceso:
   **Cualquier usuario**. Copia la URL que termina en `/exec`. ("Cualquier usuario" solo permite *llamar* a la API: sin un
   token válido de una cuenta autorizada responde error y no entrega datos.) Si la administración de Google Workspace del
   colegio no permite esa opción, hay que pedir que la habilite.
5. **Configura la app.** Edita `config.js` con `API_URL` (la URL `/exec`) y `GOOGLE_CLIENT_ID`. No son secretos.
6. **Usuarios.** Agrega filas en la pestaña `usuarios`: `correo | rol` (`admin`, `editor` o `lector`).

Al conectarse por primera vez, cada navegador **descarta lo que tenía en modo local** y descarga la Hoja (la Hoja manda).
Si editaste en modo local algo que no está en la Hoja, descarga antes la base unificada desde *Ajustes*.
Al cambiar `Code.gs` más adelante: *Implementar → Administrar implementaciones → Editar → Versión nueva* (misma URL).
Edición a mano en la Hoja: no cambies la columna `id` ni borres `_rev`; una fila nueva necesita un `id` que no se repita.
En `detalle`, las subsecciones se escriben `## E. Media` (una celda que empieza con `=` es una fórmula para Sheets).

## Uso diario

- **Ausencias:** un solo formulario *Registrar ausencia* (Hoy, Licencias y parte diario). Las **licencias** se resuelven
  completas en su ficha: *se cubre por bloques en Hoy*, *una persona todo el período* o *no requiere reemplazo*. La asignación
  bloque a bloque se hace solo en **Hoy**.
- **Hoy · Actividades del día:** una sola lista (sin separar mañana y tarde), por sección y luego por hora.
- **Reemplazo contratado como candidato:** mientras dura una licencia con *una persona todo el período*, quien
  reemplaza toma el horario de la persona con licencia: aparece para cubrir donde ella habría estado disponible (por
  ejemplo, su curso sin clases o PIE en aula de recursos) y queda ocupada donde ella tenía clases. Su chip dice «x <nombre>».
- **Hoy:** cada bloque sin docente muestra quién puede cubrir, por prioridad: verde = PIE que ya está en ese curso; amarillo =
  PIE del curso en aula de recursos; celeste = convivencia; rojo = docente cuyo curso no tiene clases o PIE del curso en
  horas no lectivas o con otro curso. Quien solo está en horas no lectivas no se sugiere (se puede escribir con «Otro nombre…»).
  Asignar a la PIE que ya está en el curso no da aviso de «ocupada».
  *Generar parte de las 08:00* arma el texto y la tabla para Gmail o WhatsApp.
- **Semana:** dos barras a lo ancho de los cinco días, como el PDF. Orden de las burbujas de cada día:
  - *Información* (bajo la fecha, sin barra): **información** (rojo pálido: plazos, feriados, cambios de horario) y
    **¡Feliz cumpleaños!** (naranja). La fila solo aparece si la semana tiene algo.
  - *Actividades estudiantes:* actividades con estudiantes (azul).
  - *Actividades funcionarios:* 1) actividades **UTP** (amarillo), **PIE** (rosado) y **Colegio** (verde: convivencia, ACLE y
    dirección), por hora, 2) **consejo de profesores** y **reuniones lineales** (una burbuja cada uno, con las del calendario y
    las fijas), 3) **reuniones de departamento** del día, 4) **trabajo colaborativo PIE** (rosado), 5) **externas** (gris,
    siempre al final del día).
  - *Reuniones fijas que cambian una semana:* un consejo o una reunión lineal del calendario es **la** reunión de ese día: se
    muestra como burbuja propia con su título y sus líneas (detalle por horario), y la reunión fija del mismo tipo no se repite.
    Para cambiar cualquier reunión fija solo un día, tócala en la Semana → *Cambiar solo el …*: se abre un evento con su título,
    horario y sala para editar el título y agregar líneas (queda vinculado en `origen` = `Reunión fija · <id>`). *Cambiar todas las
    semanas* (solo administración) edita la matriz fija. Dentro de las burbujas fijas el título no repite el nombre de la burbuja.
  - *Acciones pendientes (Hoy, equipo):* botón con lo que hay que resolver: reemplazos sin cubrir de los próximos 10 días hábiles,
    solicitudes por responder, actividades de las próximas dos semanas que chocan en un espacio, docentes/PIE sin correo (no pueden
    entrar) y los avisos del modo revisión agrupados. Cada ítem lleva al lugar donde se corrige.
  - *Correo en vez de código:* en la planilla, donde va una persona (`func_id` de ausencias, bloques y cumpleaños, `participantes_ids`
    de la matriz, `func_id` de `usuarios`) se puede escribir su correo institucional; al abrir la plataforma el servidor lo cambia por el
    código de la ficha (F01…), buscándolo en la columna `email` de 04_Funcionarios. Un correo que no está en la nómina queda como error
    en el modo revisión.
  - *Ausencias escritas a mano en 03_Ausencias_Reemplazos:* basta con `fecha` (desde), `hasta` (vacío = un día), `func_id` (correo o
    código), `jornada` (mañana, tarde o ambas) y `tipo` (licencia, administrativo o medio administrativo). El servidor completa `id`,
    `nombre` y los formatos (acepta 15/12/2026). Los reemplazos se asignan en la app como siempre.
  - *Vigencia de las actividades fijas (talleres, reforzamientos, reuniones, usos de espacio):* cada una tiene `desde` y `hasta`
    (vacíos = siempre) y `sin` (fechas en que no se hace). En la Semana o el Calendario (con *Rutina* activa), tocar una actividad
    fija → *Quitar solo esta semana* (la saca solo ese día) o *Terminar desde este día* (le pone fecha de término: deja de hacerse
    desde ese día y las semanas anteriores la conservan). *Eliminar* desde ahí propone ese mismo día como fecha. En
    *Actividades permanentes*, *Eliminar* (con hoy como fecha propuesta) pregunta: *Desde esa fecha en adelante*
    (queda con `hasta` y las semanas anteriores la siguen mostrando) o *Todas las semanas* (se borra también hacia atrás). Las
    que ya terminaron siguen en la lista de *Actividades permanentes*, en gris y con «Terminó …» (*Solo vigentes* las oculta); en
    Semana y Calendario aparecen solo hasta su término. *Horario semanal* muestra la matriz como horario de lunes a viernes (cada
    actividad en su franja, coloreada por categoría; las que se cruzan se reparten el ancho y el día se ensancha si hace falta). Necesita el Apps Script republicado (columnas nuevas de la matriz).
  - *Talleres y reforzamientos:* al final del día, en dos sub-filas (reforzamiento, violeta; talleres, celeste) alineadas entre días.
  Las barras de sección son finas y discretas; mandan los días de la semana. Ya no hay franja de foco / consejo /
  reunión lineal. Los talleres se nombran sin la palabra "Taller" ("Ajedrez - 2° ciclo").
  Cada evento tiene **una sola sección** (`seccion`): INFO (Información), ESTUDIANTES, UTP, PIE, COLEGIO o EXTERNA. Ya no
  hay marca de *nota especial* ni *área*: al abrir la plataforma (con permiso de edición) los eventos antiguos se traducen
  solos y se guardan así en la Hoja: nota especial → Información; títulos con «feriado» o «plazo» sin marca → Información;
  funcionarios por área (UTP → UTP, PIE → PIE, convivencia / ACLE / dirección → Colegio); externas → Externa; estudiantes
  sigue igual. Los eventos ya no guardan `especial`, `area`, `jornada` (sale de la hora del evento o de sus líneas) ni `responsable`:
  la Hoja `02_Eventos_Calendario` queda con id, fecha, titulo, hora, mensual, seccion, detalle, cursos, espacio_id y origen. Dentro de cada sección, las actividades **sin horario van
  primero** y luego por hora.
- **Hito vs. detalle:** un mismo evento se ve distinto según la vista. *SIMCE II° medio* es un bloque en el mensual y, en la
  semana, el PDF y el parte diario, despliega su `detalle`. En la ficha del evento, *Detalles* tiene filas de **hora · curso · actividad ·
  lugar** y **subsecciones** (p. ej. una por ciclo) que se separan con una línea sutil. El curso se elige de una lista
  (cursos si la sección es Estudiantes; ciclos si es UTP, PIE, Colegio o Externa) o se escribe; el lugar, de la lista de
  espacios o escrito. ▲ ▼ mueven la línea o la subsección. Si un lugar está ocupado a esa hora (otra actividad, clase,
  actividad fija o reserva) o un curso tiene ese día una evaluación (prueba, control, ensayo, SIMCE…), aparece en
  *Cosas por resolver*. Al guardar, `cursos` se arma con los cursos de las líneas y la jornada sale del horario. Si cada curso tiene su horario,
  se deja vacío el *Horario* general y la primera línea de la burbuja no muestra hora.
  Las actividades que solo existen en la semana tienen `mensual = NO`.
- **Semana:** numeración por Semana de Clases oficial (los recesos no cuentan), foco, consejo y reunión lineal editables,
  eventos arrastrables entre días y entre Mañana/Tarde, matriz permanente al pie, boletín del viernes.
  **Modo edición** (botón en la cabecera): cada actividad muestra controles de un clic para moverla de día (◀ ▶), cambiarla
  de jornada, editarla o eliminarla (con *Deshacer*), y marca en amarillo los posibles duplicados del mismo día.
  **PDF carta** descarga el calendario semanal en tamaño carta apaisado para adjuntar al correo.
  **Cumpleaños de la semana**: se agregan con nombre, día y mes (hoja `09_Cumpleanos`), y salen en el boletín y el PDF.
- **Calendario mensual:** cada evento usa **el mismo color que en la Semana** (el de su sección: información roja, estudiantes azul, UTP amarillo, PIE rosado, Colegio verde, externa gris, al final del día); el filtro por sección solo filtra. Solo actividades específicas, con su hora (si solo está en el detalle, el rango con
  "varios horarios"). La rutina semanal se puede mostrar opcionalmente con *Mostrar rutina semanal*.
- **Semana:** ordenada como la planilla del colegio, en filas: *Actividades estudiantes*, *Actividades funcionarios*
  (incluye las reuniones fijas), *Talleres y reforzamientos*, *Reuniones y acciones externas* y *Cumpleaños*.
  Los eventos sin sección se ubican automáticamente según su origen y título; se corrige arrastrándolos o en *Modo edición*.
- **Eventos:** el formulario pide actividad, fecha, horario, sección (como botones), si aparece en el mensual y *Detalles*.
  Los cursos y el espacio que antes tenían campo propio pasan a una línea de *Detalles* al abrir el evento.
- **Limpieza (Ajustes):** *Revisar y unir repetidos* une un hito del mensual con la actividad semanal del mismo día y
  nombre: queda el hito (con su nombre) y recibe la hora y el detalle de la semana.
- **PDF carta:** siempre una sola hoja carta apaisada, con las mismas barras y burbujas que la vista Semana. Pensado para
  imprimir: las burbujas llevan solo el borde de color (sin relleno) y el interlineado es más amplio. Tipografía Outfit
  incrustada (Helvetica si no carga); licencia en `vendor/OFL-Outfit.txt`.
- **Cumpleaños:** hoja `09_Cumpleanos` (nombre, día y mes). Se cargan con los listados de docentes y asistentes del
  Mineduc (.csv) en *Agregar desde archivos originales*; del listado **no se guarda el RUN ni el año de nacimiento**. Si una semana viene muy cargada, achica la letra, acorta los
  detalles y, como último recurso, indica "+N más" en la celda.
- **Calendario:** marzo a diciembre; cada evento es independiente y se arrastra entre días. En celular: mantener pulsado y arrastrar.
- **Horarios:** Ciclo → Curso, por docente/PIE, y sábana comparativa. Muestra alertas de eventos del curso y ausencias de la semana.
- **Espacios:** por edificio, con capacidad, encargado, ocupación por bloque y aviso de choques al reservar.
- **Página web del colegio:** en cada evento, *Publicar en la página web del colegio* marca la columna `web` de
  `02_Eventos_Calendario` con `SI` (vacío o `NO` = no se publica). Un script aparte lee la base y lleva a la web las filas con
  `web` = `SI` y `_del` vacío; puede usar `fecha`, `hora`, `titulo`, `detalle` (líneas «hora · curso · actividad · lugar»;
  «== Título» abre una subsección) y `seccion`. Necesita el Apps Script republicado (columna nueva).
- **Varios cursos o ciclos por línea:** en *Detalles*, el botón **+** junto a «Curso o ciclo» abre casillas por ciclo
  (ciclo completo o cursos sueltos; con secciones de funcionarios, solo ciclos). Se guardan separados por coma
  («1° BÁSICO A, 2° BÁSICO B») y cuentan para los avisos de lugar y evaluaciones. También se puede escribir a mano.
- **Horarios de los cursos:** en el editor de eventos, el enlace *Horarios de los cursos* (bajo Horario) abre una ventana
  encima, sin cerrar el editor, con el horario de cada curso el día de la actividad: una tabla por ciclo (pestañas), bloques
  en filas y cursos en columnas, con asignatura y docente. Se resaltan los bloques que cruzan la hora de la actividad y se
  marcan los cursos sin clases. Esc o clic fuera cierra solo la ventana.
- **Ajustes:** CRUD de funcionarios, cursos, espacios, matriz fija y semanas lectivas; cargar/descargar la base unificada.
  - *Funcionarios:* lista con nombre, estamento, departamento, ciclo, correo y licencia vigente; clic en un encabezado
    ordena (otro clic invierte, un tercero vuelve al orden por apellido). **Estamento** (`Docente`, `Asistente`, `Gestión`) y
    **ciclo** (`Primer Ciclo`, `Segundo Ciclo`, `E.Media`) admiten varios valores, guardados separados por coma. Junto al buscador,
    *Enviar correo* abre Gmail con todos los listados que tienen correo y no están con licencia, en copia oculta. Las horas
    (contrato, lectivas, no lectivas) siguen en la ficha pero no en la lista. El equipo PIE se reconoce por departamento o cargo.

## Planeación (en Hoy y carta Gantt)

En **Hoy**, la tarjeta *Planeación de la semana* lista las tareas de la semana del día elegido (y las atrasadas), con un círculo para marcarlas hechas (con *Deshacer*) y el botón **Carta Gantt** (`#plan`), que muestra los proyectos agrupados por área del PME (Gestión Pedagógica, Liderazgo, Convivencia,
Gestión de Recursos) y sus tareas como barras sobre las **semanas de clases** (los recesos no cuentan).

- **Datos:** hojas `10_Proyectos` y `11_Tareas` del libro unificado (tablas `proyectos` y `tareas` en la planilla).
  Una tarea va de `inicio` a `fin` (AAAA-MM-DD); con `hito = SI` es un día clave y se dibuja como rombo.
  `estado` = PENDIENTE, EN_CURSO o HECHA. `duracion_min` y `agendada` sirven para reservar tiempo en el calendario.
  `evento_id` la liga a un evento del calendario.
- **Hitos del calendario:** la franja superior cuenta, por semana, los eventos de la sección *Información*
  (plazos, cierres). No hay que copiarlos a la Gantt.
- **Filtros:** año, semestre, área y responsable (el responsable elegido también filtra la tarjeta de Hoy).
- **Años sin semanas cargadas** (p. ej. 2027 antes del calendario oficial) usan un año base provisional y lo avisan.
- **Permisos:** `admin` y `editor` crean y editan; `lector` (p. ej. el resto del equipo directivo) solo ve.
- **Privacidad:** esta base la ve el equipo directivo. Las notas privadas no van aquí.

Las tareas se pueden agregar o cambiar también directamente en la Hoja (a mano o con otra herramienta): la app detecta el
cambio y descarga todo, como con las demás pestañas. En una Hoja ya instalada, ejecuta `instalar()` una vez más para crear
las pestañas `10_Proyectos` y `11_Tareas`.

## Límites y pendientes conocidos

- El backend se probó con un simulador local de Apps Script (`tests/`), **no** contra un despliegue real de Google: haz una
  prueba con dos cuentas tras el paso 8.
- Los lectores del Calendario Anual y del Calendario Semanal se verificaron con los archivos reales 2026 del colegio.
  Ambos son planillas de formato libre: revisa el resultado tras importar. En el semanal, las semanas 1–12 (una celda de texto
  por día) se separan por líneas y pueden quedar partidas de forma imperfecta.
- El anual y el semanal repiten algunos hitos con redacción distinta (p. ej. "SIMCE 2° MEDIO" / "SIMCE II° MEDIO"): quedan
  como dos eventos; el campo *Tipo de evento* indica el origen ("Calendario anual" / "Calendario semanal").
- Importar el Calendario Semanal **reemplaza** los Talleres ACLE y Reforzamientos de la matriz permanente por los de la
  semana más reciente del archivo (las reuniones fijas no se tocan). La sección de cumpleaños no se importa.
- Incrustada en Google Sites, algunos navegadores bloquean el inicio de sesión de Google dentro de iframes; en ese caso
  usa un enlace que abra la app en pestaña propia.
- Ediciones manuales en la planilla: una fila a la vez y sin tocar la columna `id` (la función `onEdit` las propaga).
- Dos personas editando **la misma fila** a la vez: gana la última en guardar. Filas distintas nunca se pisan.
- No implementado aún: sincronización con Google Calendar, envío automático de correos/WhatsApp.
- `vendor/jspdf.min.js` es jsPDF 4.2.1 (npm). El PDF usa la tipografía estándar Helvetica: los emojis se omiten.
- `vendor/xlsx.min.js` es SheetJS 0.20.3 (copia de npm `@e965/xlsx`); puedes reemplazarlo por el oficial de cdn.sheetjs.com.

## Pruebas

```bash
python3 -m http.server 8765 &            # app en modo local
node tests/mock-backend.js &             # simulador de Apps Script en :8766
node tests/features.test.js BD.xlsx /tmp # arrastre, importación, choques, base unificada (BD = planilla original BD_AppSheet)
node tests/sync.test.js BD.xlsx          # multiusuario, roles y seguridad
node tests/plan.test.js Base_Unificada.xlsx  # Planeación: carga, roles y cambios externos (requiere el simulador)
python3 tests/static-cors.py 8767 &      # sitio estático con CORS (como GitHub Pages)
node tests/gas.test.js BD.xlsx /tmp      # opción A: app servida por Apps Script
node tests/semana.test.js Base_Unificada.xlsx /tmp  # modo edición, cumpleaños y PDF
node tests/calendario.test.js Base_Unificada.xlsx /tmp  # mensual, formulario, repetidos y PDF de 1 hoja (44 semanas)
node tests/reglas.test.js Base_Unificada.xlsx    # candidatos a reemplazo y PIE del curso
node tests/permisos.test.js Base_Unificada.xlsx  # solicitud de administrativo con material y aprobación
node tests/docente.test.js Base_Unificada.xlsx   # vista docente en el servidor (reservas, solicitudes, archivos)
```
(requieren Playwright).

## Vista para docentes y asistentes

Cada funcionario con correo en la nómina (columna `email` de `04_Funcionarios`) entra como **docente**; también se puede dar el rol en la hoja `usuarios`
(`email`, `rol` = `docente`, `func_id` = su ficha). Ve solo **Mi día**, **Mi semana**, **Pedir espacio** y **Permisos**:
- **Permisos:** pide día o ½ día administrativo u otro permiso. La app lista cada bloque de clases que deja y pide el material
  de cada uno (indicaciones, un archivo de hasta 10 MB o un enlace). Los archivos quedan en la carpeta de Drive «SIG-UTP Materiales»,
  junto a la Hoja, compartidos con el dominio del colegio. UTP ve las solicitudes en **Hoy** y **Licencias**; al aprobar se registra
  la ausencia y el material queda como nota de cada bloque (lo ve quien reemplaza). Tabla `14_Solicitudes`.
  *Requiere volver a publicar el Apps Script (nueva versión) para que el servidor acepte solicitudes y archivos.*
- El servidor no le envía planeación interna, correos ni horas de contrato; de las ausencias solo recibe los reemplazos que le tocan, sin motivo.
- Solo puede escribir **sus propias reservas** de espacios (el servidor fuerza su ficha y rechaza dobles reservas y fechas pasadas).
- Los espacios que se pueden pedir se marcan con `reservable = SI` (Ajustes → Espacios → «Se puede reservar»).
- Al entrar, un docente ve directamente **Mi día** (también la primera vez, aunque su rol llegue después de sincronizar).
- Administración la abre desde **Ajustes → Vista docente** (selector «Ver como» y botón *Abrir vista docente*). Ahí también se puede
  marcar *Abrir la app en la vista docente en este dispositivo*, para quien administra y además hace clases.

## Espacios: orden del recorrido

En **Horarios → Espacios → Ordenar** se arrastran los espacios (o con flechas) para dejarlos en el orden en que se recorre cada
edificio, y se anota una **ubicación** corta («2° piso, pasillo norte»). Ese orden se usa en todas las listas y en *Pedir espacio*
(columnas `orden` y `ubicacion` de `05_Espacios_Edificios`).

## Modo revisión de datos (oculto)

Tocar **5 veces el escudo** (arriba a la izquierda) abre la revisión de datos: lista errores (fichas o cursos inexistentes, fechas
inválidas), cosas por revisar (actividades guardadas como clase, cruces de horario, cursos sin profesor jefe, ausencias sin ficha,
duplicados) y datos por completar (correos, cargos, erratas). Cada aviso tiene **Corregir** (abre el registro) e **Ignorar**
(se recuerda en ese dispositivo). Solo para quien puede editar.

## Registro de ingresos
Cada visita (primera petición tras 30 min sin actividad) agrega una fila a la pestaña `accesos` de la Hoja (fecha_hora, email, rol, func_id, vía). La administración la ve en **Configuración → Datos y conexión → Ingresos a la plataforma**. Tras actualizar `Code.gs`, ejecuta `instalar()` una vez para crear la pestaña (también se crea sola al primer ingreso).
