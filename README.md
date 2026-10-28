# Multimedia Engineer

**Advanced Media Engineering Workstation** — aplicación de escritorio offline para inspeccionar y procesar contenido multimedia. Electron + React + TypeScript + Vite, Windows como primera plataforma.

## Estado del incremento 0.1

Fase 1 implementada y primer flujo acotado de Fase 2. Es software inicial funcional, no la visión completa del producto.

- Workspace oscuro con tres columnas y consola inferior redimensionables, distribución persistente, atajos y búsqueda de archivos/acciones (`Ctrl+K`).
- Importación por diálogo nativo (`Ctrl+O`), explorador, menú contextual y restauración de los archivos de la sesión.
- Inspección real con FFprobe: archivo, contenedor, flujos, capítulos, metadatos y árbol técnico filtrable. Exportación JSON. Errores legibles para archivos corruptos y motores ausentes.
- Detección de rutas/versiones de FFmpeg y FFprobe; catálogos reales de encoders, decoders, formatos y filtros. No se presume aceleración de hardware ni compatibilidad JPEG AI.
- Visor de imágenes con zoom; reproducción de audio/vídeo si Chromium admite el códec. Forma de onda min/max de los dos primeros canales calculada por FFmpeg, por bloques y a la frecuencia original. Admite grabaciones largas sin cargar todo el PCM en el navegador: comprobado con 52 minutos y un WAV de 608 MB. Incluye cancelación al cambiar de archivo, caché, redibujado al redimensionar y mensajes de error con reintento.
- Formularios generados desde esquemas tipados para cinco operaciones: FLAC, WAV PCM16, PNG, JPEG y vídeo H.264/MP4 **sin audio**. Se habilitan según el encoder y muxer detectados.
- Validación en el proceso principal, argumentos visibles, ejecución real fuera del renderer, progreso temporal cuando existe duración, cancelación, errores, importación del resultado y registro JSON local por ejecución.
- No sobrescribe originales ni destinos existentes. Publica el resultado desde un temporal del mismo directorio mediante enlace duro exclusivo; se necesita un sistema de archivos que admita enlaces duros (por ejemplo NTFS). Ante un destino incompatible falla y limpia su temporal.

## Arranque en Windows

Requisito: Node.js 24 LTS y npm. El proyecto usa `package-lock.json` para fijar las versiones.

```powershell
cd C:\Users\javiy\Documents\PROYECTOS\Multimedia-engineer
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Se usa `npm.cmd` para evitar depender de la política de scripts de PowerShell. `start` compila los cambios antes de abrir y elimina del proceso hijo el flag `ELECTRON_RUN_AS_NODE` que algunas consolas de IDE heredan. La primera instalación/ejecución de Electron descarga su runtime. No hace falta Python.

Desarrollo con recarga de React:

```powershell
npm.cmd run dev
```

Los cambios del proceso principal o preload requieren reiniciar `dev`. El servidor escucha exclusivamente en `127.0.0.1:5173`.

## Motores externos

La aplicación sigue abriendo sin FFmpeg/FFprobe: conserva los datos de archivo y explica qué falta. Para inspección y operaciones reales, instala ambos ejecutables desde una distribución enlazada por [FFmpeg](https://ffmpeg.org/download.html).

Opciones de detección, por orden: variables `ME_FFMPEG_PATH`/`ME_FFPROBE_PATH`, carpeta elegida en **Motores y capacidades → Configurar carpeta**, motores locales del proyecto (`tools/bin` o `tools/ffmpeg/<build>/bin`) y `PATH`. Se valida la identidad mediante `-version`.

Para una descarga local de la distribución Windows de Gyan, con comprobación SHA-256 y sin modificar el PATH:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-engines.ps1
```

`Bypass` afecta solo a ese proceso. El script conserva el archivo, su checksum y el origen en `tools/`, excluido de Git. También puedes descargar y extraer manualmente, y seleccionar la carpeta `bin` desde la aplicación. La versión descargada se descubre en tiempo de ejecución, no está supuesta en el código.

## Flujo de demostración

```powershell
npm.cmd run fixtures
npm.cmd start
```

1. Importar `fixtures/generated/Señal estéreo — 440 Hz.wav`. Es una señal sintética estéreo de ocho segundos, con portadoras distintas en cada canal y un armónico, generada por el proyecto.
2. Reproducir y observar la envolvente. Consultar 48 000 Hz, dos canales y PCM16 en el inspector; alternar a la vista técnica.
3. Abrir **Procesamiento**, seleccionar FLAC y variar el esfuerzo. Revisar los argumentos y pulsar **Procesar…**. Elegir un nombre nuevo.
4. Ver estado, tiempo y tamaño en **Tareas**; pulsar el nombre de la tarea para ver el registro. El resultado aparece en el explorador.
5. Importar el patrón PNG y el vídeo MP4 generados. Probar JPEG y H.264 respectivamente. Este último adaptador **omite audio y otros flujos**, como advierte el formulario.
6. Revisar el catálogo de motores y exportar una inspección JSON.

## Comprobaciones

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run package
npm.cmd run test:package
```

Vitest cubre introspección tolerante a versiones, valores y comandos, límites/cancelación de procesos, rangos HTTP, inspección real, conversiones, rechazo de sobrescritura y limpieza. La prueba FLAC compara **cada byte PCM** con el WAV de entrada tras decodificar. Los tests de integración se omiten explícitamente si faltan los motores; en el entorno de desarrollo se ejecutaron con FFmpeg/FFprobe 9.0.2.

Playwright arranca **Electron real**, sustituye únicamente los diálogos nativos dentro del proceso de prueba, importa archivos generados, comprueba aislamiento de Node, waveform/reproducción, controles dinámicos y conversión desde la UI. Usa un perfil temporal y toma capturas en `artifacts/`. No hay un puente de pruebas expuesto por la aplicación.

`npm run package` genera una carpeta Windows en `release/win-unpacked`, sin instalar nada en el sistema. Conserva la carpeta completa para ejecutar `Multimedia Engineer.exe`. Los motores externos **no se incluyen**: configura su carpeta al abrir el ejecutable. No es todavía un instalador firmado. `test:package` comprueba ese ejecutable por separado.

**Limitación verificada en este equipo:** Device Guard bloquea el último ejecutable empaquetado con código 4551, incluso tras añadir PROYECTOS a las exclusiones de Defender. No se modificó esa política. `npm.cmd start` y `npm.cmd run dev` sí arrancan la aplicación y están comprobados. El paquete generado no se presenta como ejecutable validado para este equipo; su distribución requiere resolver la aceptación por la política de Windows. Ambos ejecutables inspeccionados (paquete y runtime npm) figuraban como `NotSigned`, por lo que no se atribuye el bloqueo únicamente a la ausencia de firma.

## Datos y límites actuales

La sesión se almacena en `app.getPath('userData')/workspace.json`, la distribución en el almacenamiento local del renderer y cada ejecución en `userData/history/<uuid>.json`. El workspace recuerda rutas, no copia los medios. El historial de la pestaña Tareas corresponde al arranque actual; sus registros JSON anteriores permanecen en disco. `ME_USER_DATA` permite usar un perfil de prueba aislado.

- Solo una conversión simultánea; no hay todavía cola ni barridos experimentales.
- Los esquemas de operaciones son curados. La introspección enumera capacidades, pero **no convierte automáticamente toda la ayuda de FFmpeg en controles ejecutables**. No hay modo experto general aún.
- Se procesa el primer flujo pertinente/primer fotograma. Cada formulario explica las pérdidas de profundidad, color, transparencia o pistas posibles. Un encoder sin pérdidas no implica que toda conversión lo sea.
- La forma de onda representa extremos por bloque del PCM decodificado, a la frecuencia original y sin downmix. Para más de dos canales se muestran expresamente los dos primeros. Los valores de `astats` tienen la precisión textual emitida por FFmpeg; no sustituyen métricas de calidad. El análisis necesita FFmpeg con `aformat`, `asetnsamples`, `astats`, `ametadata` y, para surround, `pan`; tiene timeout de diez minutos y límites de salida. La reproducción sigue dependiendo de los códecs de Chromium.
- No se calculan todavía PSNR, MSE, SSIM ni comparaciones científicas. No hay valores simulados.
- Docking completo, sesiones múltiples nombradas, cola, Experiment Runner, Academy y otros motores corresponden a incrementos siguientes.
- Windows es la plataforma comprobada. Los adaptadores usan APIs portables, pero Linux/macOS aún requieren validación.

Consulta [arquitectura](docs/architecture.md), [validación](docs/validation.md) y [motores/licencias](docs/third-party.md).
