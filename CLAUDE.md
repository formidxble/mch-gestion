# Gestión (antes SIG-UTP) · Guía para agentes

App de gestión escolar del Colegio Marina de Chile: calendario, Semana, Hoy, ausencias y coberturas, parte diario,
horarios, funcionarios y matriz. El detalle de funciones está en `README.md`; el historial de decisiones de
diciembre 2026 en `docs/traspaso-diciembre-2026.md`.

## Arquitectura
- **Página estática** (HTML/CSS/JS sin compilación), publicada con GitHub Pages desde `main`.
  Repositorio `formidxble/mch-gestion` (antes `utp-C`: GitHub redirige el repo, pero **no** la web de Pages).
  URL de Pages: `https://formidxble.github.io/mch-gestion/`; `apps-script/index.html` carga la interfaz desde ahí.
- **Servidor:** Google Apps Script `apps-script/Code.gs`, vinculado a la planilla «Gestión-BD»
  (ID `18G7XKc5rfJYTVpZD4AOObVcXYrkpp-P_UabbJlSv1AE`). Cada vez que cambia `Code.gs` hay que republicarlo a mano
  (Implementar → Administrar implementaciones → Versión nueva); el agente no tiene acceso al despliegue.
- **Archivos clave:** `js/app.js` (interfaz), `js/logic.js` (reglas: candidatos, ciclos, secciones), `js/pdf.js`
  (PDF semanal), `js/store.js` (guardado y sincronización), `js/docente.js` (vista docente), `css/app.css`, `sw.js`.

## Reglas de trabajo
- Trabajar en la rama `claude/charming-gates-p5eymh`. Publicar en `main` **solo con aprobación** del usuario.
- Antes de publicar: `git fetch` y unir `origin/main` a la rama (el usuario también sube cambios directo a `main`),
  y luego `git push origin HEAD:main` solo si es fast-forward.
- En cada cambio, subir la versión de caché en `sw.js` (`const V = 'sigutp-vNN'`). Si hay conflicto: la mayor + 1.
- Todo en español: interfaz y mensajes de commit.
- Las claves internas `sigutp:`, las carpetas de Drive «SIG-UTP …» y el origen `SIG-UTP` se mantienen.
- Repositorio público: nunca subir datos del colegio (`.xlsx`, `.csv`, `real/`, etc.).

## Datos (base v2, ya migrada en la planilla real)
- Funcionarios con `nombres` y `apellidos`; columnas `ciclo` y `web`.
- Ciclos: `E-Parvularia`, `Primer-Ciclo`, `Segundo-Ciclo`, `E-Media`.
- Las personas se identifican por email (ya no por códigos F).

## Decisiones de diseño que no se deben deshacer
- Secciones: INFO, ESTUDIANTES, UTP, PIE, COLEGIO, EXTERNA. Reuniones de Colegio en verde en Semana y PDF.
- Nombres se muestran como «Nombre Apellido».
- **Hoy:** una sola lista ordenada por sección y hora (sin separar mañana/tarde); sin hora → «Todo el día».
- Eventos sueltos (INFO, ESTUDIANTES, UTP, PIE, COLEGIO, EXTERNA): la sección/área define principalmente el color
  de la tarjeta (y la fila en modo por secciones); cada evento va en su propia tarjeta con su título arriba y su
  hora/detalles debajo. Solo las reuniones fijas de la matriz se agrupan por tipo manteniendo título de subgrupo.
- **Semana:** incluye el tick «Orden cronológico» (`sigutp:sem-crono` en `localStorage`) para mostrar todos los
  eventos del día en orden cronológico sin las barras «Actividades estudiantes», «Actividades funcionarios» ni
  «Talleres y reforzamientos» (aplica también al PDF carta y al boletín).
- Parte diario incluye el grupo «ACTIVIDADES DEL DÍA».
- Editor de actividades: «Horarios de los cursos» muestra el horario de cada curso en la fecha de la actividad
  (no un resumen del día); cada línea del detalle admite varios cursos o ciclos.
- Reemplazo contratado por licencia hereda el horario del titular y aparece disponible donde este lo estaría.
- Hora en tarjetas: se oculta solo si repite exactamente la del detalle; se conserva la hora de término (rango) y
  la de una reunión fija cambiada solo un día.

## Pendientes
- Decidir si los nombres de ciclo se muestran sin guion en pantalla.
- Pruebas de `tests/` desactualizadas respecto al formato v2; solo `tests/guardado.test.js` pasa (12 revisiones).
- Conectar el calendario de evaluaciones cuando el usuario lo entregue.
- Cargar horarios de entrada y salida de asistentes cuando llegue el archivo.
- Google Tasks: no empezado, requiere confirmación. Reglas: no crear/modificar/borrar tareas reales sin
  confirmación; nunca crear tareas solo por abrir un enlace; validar todo lo que llegue por URL; sin datos
  sensibles de estudiantes ni funcionarios.

## Cómo probar
- `python3 -m http.server 8765` desde la raíz.
- Playwright + Chromium, revisando vista de teléfono (390 px) y escritorio. En el Mac del usuario está instalado en
  `~/node_modules` (fuera de iCloud a propósito); `require('playwright')` lo encuentra desde la repo. No instalar
  `node_modules` dentro de la carpeta del proyecto.
- Datos de prueba: `real/base.xlsx` y `real/vivas2.json` (este último en formato antiguo). La carpeta `real/` no
  está en el repositorio y debe obtenerse aparte (o descargar la base desde la planilla).
