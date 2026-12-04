# Validación de Multimedia Engineer 0.1

## Cierre de la versión · 4 de diciembre de 2026

Entorno de las pruebas: Windows x64, Node 24.19.0, npm 11.17.0, Electron 45.0.0 y FFmpeg/FFprobe 9.0.2 Essentials.

`npm.cmd start` y `npm.cmd run demo` abrieron una ventana operativa. El perfil de la demo conservó sus tres referencias mientras se restauraba.

| Comprobación                        | Resultado                                                                                                                                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instalación limpia con `npm.cmd ci` | Correcta con el lockfile de la entrega. Electron descargó su runtime en el primer uso.                                                                                                                           |
| TypeScript, formato y compilación   | Correctos.                                                                                                                                                                                                       |
| Vitest                              | 92 pruebas en 22 archivos, con los motores reales y sin omisiones.                                                                                                                                               |
| Playwright sobre Electron           | 13 pruebas de la suite principal. Incluye importación, reproducción, operaciones, experimentos, exportación, restauración de la sesión y las cinco prácticas.                                                    |
| DNG opcional                        | 1 prueba con un DNG Bayer sintético local. Vista previa y comparación consigo mismo con MSE cero y PSNR infinito.                                                                                                |
| Paquete Windows                     | Generación correcta y 1 prueba sobre el ejecutable. Arranca sin motores, muestra su estado, acepta una carpeta externa y vuelve a inspeccionar y dibujar la onda. Se ejecutó en este equipo con la build actual. |
| Capturas y documentación            | Chromium en Electron a 1440 × 900 y 1100 × 720 píxeles de contenido. README comprobado en Chromium con todos los recursos y enlaces locales.                                                                     |
| Auditoría de dependencias npm       | 0 avisos con `--omit=dev`. El análisis completo reportó 7 entradas, 6 moderadas y 1 alta, en la cadena de empaquetado.                                                                                           |

- Se verificó que el zoom permite desplazarse hasta ambos extremos de una imagen. Los controles de ampliación tienen nombre accesible y la vista ampliada admite foco por teclado.
- La restauración del workspace guarda el estado al finalizar la carga. Así evita reemplazar en disco la lista completa por una lista parcial durante el arranque.
- Se actualizaron `cross-spawn` a 7.1.2 y `tar` a 7.5.24 dentro de los rangos declarados de las herramientas. El aviso crítico desapareció. Los restantes siguen en dependencias de desarrollo y empaquetado. Se conserva el empaquetador comprobado para esta entrega.
- La build Windows es una carpeta ejecutable sin firma y requiere motores externos para el procesamiento. El apartado histórico sobre Device Guard describe una build anterior.
- Las capturas públicas se tomaron con patrones sintéticos. Los perfiles de prueba, las salidas temporales y los binarios externos quedan fuera del código entregable.

## Registros de incrementos anteriores

Fecha: 26 de octubre de 2026. Windows x64, Node 24.19.0, Electron 45.0.0, React 19.3.1, Vite 8.3.5, TypeScript 7.0.2 y FFmpeg/FFprobe 9.0.2 Essentials (Gyan).

## Aprender: JPEG por bloques — 10 de noviembre de 2026

Validación en Windows x64, sobre ejemplos grises generados. La práctica no requiere archivos ni motores externos. El paquete distribuible no se ha regenerado ni validado en este incremento.

- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` y `npm run format:check`: correctos.
- **86 pruebas unitarias/de integración y 10 pruebas gráficas en Electron pasan, sin omisiones.** Las integraciones existentes utilizan FFmpeg/FFprobe reales, disponibles en este entorno.
- DCT ortonormal contrastada con bloque constante, impulso, bases, energía y transformación inversa; orientación u/v y DC = 8 × (media − 128) comprobadas. Cuantización contrastada con valores y empates de ambos signos; tabla propia y límites verificados.
- Reconstrucción RGB8 exacta sin cuantización en los tres ejemplos. Con cuantización, se contrastan reconstrucción, conteos de coeficientes, métricas globales y locales, coordenadas, validación de buffers y límites de imagen.
- En Electron: cada muestra de error se contrasta con los canvases A/B y el MSE se recalcula independientemente. La ganancia y la cuadrícula no alteran las muestras reconstruidas ni la medida.
- Selección de bloque desde la imagen, coordenadas de borde e índices inválidos; lupa 8×8 contrastada con su ubicación global. Coeficiente seleccionado contrastado con una DCT calculada mediante doble suma independiente del modelo de producción; Q, entero y valor recuperado verificados.
- Bases horizontal, vertical y DC contrastadas sobre sus píxeles; selección por flechas, rechazo de factor inválido y recuperación posterior. Notas y controles se conservan al alternar prácticas. Ningún error de página en el flujo.
- Los nueve flujos gráficos anteriores siguen pasando, incluidos los laboratorios de crominancia, cuantización, microscopio y comparación, los experimentos reales y el arranque Vite.

Capturas reales revisadas: `artifacts/jpeg-blocks-desktop.png`, `artifacts/jpeg-coefficients-desktop.png` y `artifacts/jpeg-coefficient-flow-desktop.png`. La [guía de JPEG por bloques](jpeg-block-laboratory.md) declara normalización, tabla propia, redondeo y escala visual de matrices/bases. Este modelo no lee ni escribe JPEG y no mide bytes comprimidos o calidad perceptual. No hay importación de fuentes a la práctica, gestión de color o proyectos persistentes.

## Aprender: crominancia — 10 de noviembre de 2026

Validación en Windows x64 con los motores externos locales. La práctica nueva funciona con ejemplos generados en el renderer, sin necesitar FFmpeg ni archivos importados. El paquete distribuible no se ha regenerado ni validado.

- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` y `npm run format:check`: correctos.
- **75 pruebas unitarias/de integración y 9 pruebas gráficas en Electron pasan, sin omisiones.** Las integraciones existentes usan FFmpeg/FFprobe reales; no faltaron motores en este entorno.
- Matriz de rango completo contrastada con primarios analíticos, neutros y conversión inversa de combinaciones RGB8. Recorte final, validación y límites de dimensiones/modos/buffers comprobados.
- Media de crominancia 2×2 contrastada con un bloque de primarios y blanco. Bloques parciales de un ejemplo 3×3 contrastados con sus muestras reales: conteo 17/27 respecto a 4:4:4, sin rellenar con ceros.
- Reconstrucción exacta de los tres ejemplos en 4:4:4 y de los grises en los tres modos. En las franjas de igual Y′, 4:2:2 conserva los cambios entre filas de la mitad derecha y 4:2:0 los combina. Se comprueba la igualdad de los planos Y′ entre modos.
- MSE, MAE, máximos, píxeles distintos y errores RGB por canal contrastados recorriendo independientemente los buffers reconstruidos.
- En Electron: cada muestra del mapa de error comparada con los canvases A/B; MSE contrastado con esos valores y ganancia amplificada sin modificar la medida. Los planos Cb/Cr tienen dimensiones reales 192×96, 96×96 o 96×48; Y′ mantiene sus muestras y tamaño.
- Recuentos de componentes, coordenadas y bloque elegido comprobados; entrada inválida oculta el detalle y muestra error. Se prueba el cambio reversible de modo/ejemplo, grises sin error y conservación de notas y controles al alternar entre prácticas.
- Los ocho flujos gráficos anteriores siguen pasando: cuantización, microscopio, comparación, tasa–distorsión, importación, procesamiento, ondas y desarrollo Vite con optimización forzada.

Capturas reales: `artifacts/chroma-academy-desktop.png` y `artifacts/chroma-sampling-desktop.png`. La revisión visual comprueba los ejemplos, planos, lupas y cuadrícula con valores calculados. Metodología en [chroma-laboratory.md](chroma-laboratory.md). Es una matriz y filtro didácticos identificados, no una medida de compresión o ejecución de JPEG. No hay importación de imágenes a esta práctica, gestión ICC/HDR, prueba perceptual ni proyectos persistentes.

## Aprendizaje visual y microscopio — 9 de noviembre de 2026

Windows x64 con Node 24.19.0 y FFmpeg/FFprobe 9.0.2 Essentials. Se incorporan la primera práctica de Aprender y la exploración de regiones nativas RGB8 del análisis manual. El paquete distribuible no se ha regenerado ni validado.

- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` y `npm run format:check`: correctos.
- **67 pruebas unitarias/de integración y 8 pruebas gráficas en Electron pasan, sin omisiones.**
- Cuantizador uniforme con extremos definidos: un bit produce MSE 5397,5, MAE 63,5 y error máximo 127 en la rampa concreta; ocho bits conservan todos sus valores y producen PSNR infinito serializable. Se contrastan buffers, niveles, redondeo y métricas.
- Práctica gráfica: cada muestra de las imágenes de un bit y ocho bits comprobada en el canvas; mapa de error verificado, ganancia sin cambios en MSE, selección por teclado e imagen/gráfico, coordenadas SVG bajo ajuste de aspecto y conservación de notas entre pasos.
- Región nativa comprobada con PNG generados de 1024 píxeles de ancho: un cambio de un píxel omitido por la vista de 768 muestras sigue presente en los buffers nativos y produce las métricas exactas de su región. Se contrastan los bytes RGB, límites, bordes y ausencia de redimensionado implícito.
- Entradas regionales inválidas, coordenadas fraccionarias/negativas, dimensiones excesivas, campos adicionales y rutas rechazadas. Se verifica la retirada de la pareja nativa al iniciar otro análisis o cerrar, y la conservación deliberada de las muestras históricas aunque se elimine la fuente.
- Microscopio gráfico: coordenadas, valores RGB y diferencia firmada del píxel conocido, selección por flechas, cuadrícula independiente de los píxeles, ganancia y región de borde. El clic de la vista general se contrasta con las coordenadas reales del evento del navegador y el ajuste por márgenes, teniendo en cuenta la cuantización del puntero con escala de pantalla Windows 125 %.
- Informe regional contrastado con coordenadas y medidas independientes, huellas y dominio RGB24; no incluye buffers. Se comprueba protección de sobrescritura y retirada del microscopio al cambiar de pareja.
- Los flujos anteriores de importación, procesamiento, audio, vídeo, tasa–distorsión, persistencia del layout y arranque de desarrollo siguen pasando.

Capturas revisadas: `artifacts/quantization-academy-desktop.png`, `artifacts/quantization-academy-detail-desktop.png`, `artifacts/native-microscope-desktop.png` y `artifacts/native-microscope-metrics-desktop.png`. La metodología está en [visual-learning.md](visual-learning.md). La práctica es un ejemplo sintético identificado, no una medida de tamaño comprimido. El microscopio trabaja con muestras RGB8 del análisis existente; no evalúa alfa, ICC ni HDR. No se ha medido rendimiento sostenido en el límite de memoria. Crominancia, JPEG por bloques y proyectos guardados siguen pendientes.

## Laboratorio de tasa–distorsión — 9 de noviembre de 2026

Windows x64 con Node 24.19.0 y FFmpeg/FFprobe 9.0.2 Essentials. La compilación incorpora barridos de imagen con parámetros explícitos, cola secuencial, resultados reales, comparación visual de cada candidato y exportación JSON/CSV. No se ha regenerado ni validado un paquete distribuible.

- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` y `npm run format:check`: correctos.
- **55 pruebas unitarias/de integración y 6 pruebas gráficas en Electron pasan, sin omisiones.**
- Barrido real de PNG y JPEG sobre patrones RGB opacos generados: error RGB8 nulo para PNG y positivo para JPEG; hashes de referencia/salidas verificados, parámetros normalizados, versiones de ambos motores y tiempo real del proceso registrados. Las pruebas WebP existentes continúan pasando con ambos modos reales.
- Validación completa antes de iniciar: dimensiones, límites, disponibilidad de operaciones/capacidades, rangos, puntos duplicados y carga estructurada sin rutas del renderer. Un último caso inválido no crea una cola parcial.
- Cola secuencial comprobada por estados: solo un caso codificando/midiendo. Cancelación de un proceso de codificación activo, limpieza de staging, informe cancelado y reutilización del servicio.
- Colisión de destino durante la codificación: conserva el archivo previo, registra el fallo y continúa con los siguientes casos. Cambio de referencia entre casos: conserva las medidas anteriores y detiene los casos restantes.
- Persistencia automática en `report.json` contrastada con el resultado en memoria, sin muestras RGB. Exportaciones con parámetros, SHA-256 y métricas; rechazo de sobrescritura y cancelación de carpeta comprobados desde la interfaz. CSV conserva comillas/saltos de línea, valores ausentes, reducciones negativas y PSNR infinito sin convertir errores en ceros.
- Gráfica contrastada con los valores calculados en escalas lineal y logarítmica de tamaño. PSNR infinito fuera del eje finito; selección por teclado y acceso A/B con los IDs exactos. Navegar conserva resultados y cancelar otro barrido no altera los informes completados.
- Corregido el arranque de desarrollo con dependencia compartida descubierta tarde por Vite: preoptimización explícita de Zod. La prueba de desarrollo fuerza la optimización para verificar el inicio sin depender de una caché caliente.

Captura real revisada: `artifacts/rate-distortion-desktop.png`. La práctica y los límites están en [rate-distortion-laboratory.md](rate-distortion-laboratory.md). El barrido admite una referencia y hasta 24 casos de imagen; no hay corpus múltiple, repeticiones estadísticas, recarga de informes en la interfaz ni reanudación tras cerrar. No se han validado tiempos como benchmark, rendimiento en los límites máximos, SSIM ni métricas de audio/vídeo.

## Laboratorio académico de imagen — 9 de noviembre de 2026

Windows x64 mediante Node 24.19.0 y los motores locales FFmpeg/FFprobe 9.0.2 Essentials. El laboratorio compara muestras RGB24 reales y mantiene las métricas visibles al desplazarse por el visor. No se ha generado ni validado un nuevo paquete distribuible en este incremento.

- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` y `npm run format:check`: correctos.
- **45 pruebas unitarias/de integración y 5 pruebas gráficas en Electron pasan, sin omisiones.**
- Métricas contrastadas con errores analíticos conocidos y con cada muestra RGB de imágenes generadas; casos de igualdad exacta, PSNR infinito serializable y máxima diferencia.
- PNG/JPEG reales: hashes SHA-256 verificados, dimensiones y muestras comprobadas, errores positivos para JPEG y rechazo de dimensiones distintas, inspecciones desactualizadas y tamaño decodificado incompatible.
- WebP real desde los adaptadores de procesamiento: RGB idéntico para el modo sin pérdidas en un patrón opaco; RGB distinto para el modo con pérdidas. Ambos resultados reinspeccionados como WebP.
- Cancelación, exclusión de trabajos simultáneos, requisitos de motores y capacidades, límites de píxeles/archivo/salida y generación de vistas por muestreo.
- Flujo gráfico: selección A/B, identidad, JPEG, zoom por muestras, mapa de diferencias con ganancia, métricas visibles, cambio de pareja sin resultados obsoletos e informe exportado desde main sin vistas. Se prueban rechazo de sobrescritura y cancelación del diálogo de exportación.
- Las pruebas existentes de audio, vídeo, importación, procesamiento, desarrollo y persistencia de distribución siguen pasando.

Captura real: `artifacts/image-comparison-desktop.png`. La metodología, las fórmulas y los límites están en [image-laboratory.md](image-laboratory.md). El análisis cubre RGB8 del primer fotograma, no alfa, ICC, HDR, SSIM ni secuencias temporales. No se ha medido rendimiento sostenido en el límite máximo de recursos ni calidad perceptual con observadores.

## Corrección de ondas — 28 de octubre de 2026

El visor anterior omitía el cálculo si el archivo superaba 32 MiB o cinco minutos. Se reprodujo el fallo en un test gráfico con un FLAC de 306 segundos y un WAV de 49,9 MB: el test fallaba antes de conectar el nuevo visor y pasa tras la corrección.

El análisis actual usa FFmpeg por bloques a la frecuencia original, sin pasar PCM completo al navegador. Se comprobaron los dos archivos reales de la sesión, M4A/AAC y WAV/PCM16, ambos de **3165,888 segundos, 48 kHz y dos canales**. El WAV ocupa **607 850 574 bytes**. Ambos produjeron 1600 bloques con amplitud real y un resultado de aproximadamente 111 KB. En una ejecución local se midieron 10,7 segundos para el M4A y 3,4 segundos para el WAV; son medidas puntuales de este equipo.

La comprobación gráfica con el M4A real confirmó píxeles de onda dibujados, escala temporal completa, salto a 15 segundos y avance de reproducción. La captura privada permanece en `artifacts/real-audio-waveform.png` y no se sube al repositorio.

Validación de esta corrección: **32 pruebas unitarias/de integración y 4 pruebas gráficas pasan**, sin omisiones. También pasan TypeScript, compilación y formato. Las pruebas nuevas cubren igualdad de picos con PCM conocido, canales surround sin downmix, precisión del último bloque, compacción acotada, caché, cancelación, errores/reintento, redibujado, archivos largos y archivos grandes. `npm start` recompila antes de arrancar y limpia el flag heredado `ELECTRON_RUN_AS_NODE` en su proceso hijo.

El paquete Windows no se ha vuelto a generar ni a comprobar en esta corrección; para usarla hay que arrancar desde el proyecto con `npm.cmd start`.

## Resultado del incremento inicial — 26 de octubre

| Comprobación                                | Resultado                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| TypeScript estricto y formato               | Sin errores                                                                       |
| Vitest, unitarias e integración             | 24 pruebas pasan, ninguna omitida                                                 |
| Playwright sobre el proyecto                | 3 pruebas pasan, ninguna omitida                                                  |
| Compilación de producción                   | Correcta                                                                          |
| Empaquetado Windows x64                     | Carpeta `release/win-unpacked` generada                                           |
| Último ejecutable empaquetado               | **Bloqueado por Device Guard, código 4551**                                       |
| Arranque con Electron npm y desarrollo Vite | Comprobado                                                                        |
| npm audit de dependencias de producción     | 0 vulnerabilidades conocidas reportadas; no equivale a una auditoría de seguridad |

El test separado `npm run test:package` había pasado con builds anteriores, incluida la configuración de motores sin PATH. Tras la última reconstrucción, el sistema denegó el arranque del paquete. Se repitió después de que el usuario excluyera PROYECTOS de Defender y se obtuvo el mismo bloqueo:

```text
Multimedia Engineer.exe ha sido bloqueado por la directiva de Device Guard de su organización.
Process exited with code 4551.
```

No se desactivó ni se intentó eludir esa política. La inspección Authenticode devuelve `NotSigned` tanto para el paquete como para el runtime Electron npm que sí funciona; no se ha demostrado que la falta de firma por sí sola explique la diferencia. **La vía validada de uso es `npm.cmd start` desde el proyecto.** El paquete queda generado, con esta limitación de distribución pendiente.

## Flujos comprobados

- Importación mediante el puente de producción, sustituyendo solo la respuesta del diálogo nativo en el test. Rutas con espacios y Unicode.
- WAV PCM16 estéreo: 48 kHz, duración y canales reales; reproducción y duración del elemento de audio; forma de onda min/max calculada.
- Ejes de amplitud por canal; extrema probados con señales positivas, negativas, vacías y muy cortas. No se inyecta artificialmente el cero.
- PNG generado: dimensiones reconocidas en el visor. Vídeo H.264: reproducción, búsqueda a un segundo y avance temporal real.
- Archivo corrupto: error visible sin caída.
- Formulario FLAC: cambio de compresión a 8, argumentos actualizados, ejecución, estado completado e importación del resultado.
- FLAC sin remuestreo: tras decodificar a PCM16, igualdad byte a byte con todas las muestras del WAV original.
- WAV remuestreado: 44 100 Hz, PCM16 y duración verificados.
- PNG, JPEG y H.264: codificación real y reinspección de los códecs de salida.
- Cancelación, fallo, protección de originales/destinos existentes y limpieza de temporales.
- Timeout, límites de salida y argumentos con metacaracteres sin shell.
- Exportación JSON, redimensionado por teclado y restauración de archivos/distribución al reiniciar.
- Renderer sin `window.require`; preload limitado y desarrollo Vite comprobado.

Catálogo observado: **219 encoders, 538 decoders, 527 filtros, 422 identificadores de formato**. No son todas operaciones ejecutables desde la interfaz.

Las capturas reales están en `artifacts/phase1-desktop.png`, `processing-desktop.png`, `image-desktop.png` y `video-desktop.png`. `packaged-desktop.png` procede de la última prueba de paquete que sí pasó, anterior al bloqueo de la reconstrucción final. Los artefactos locales se regeneran y no se suben a Git.

## Límites

Sin ensayo prolongado de rendimiento, archivos de horas o decenas de gigabytes, cobertura de todos los formatos, auditoría exhaustiva de seguridad ni validación Linux/macOS. El paquete no está firmado ni incluye FFmpeg. En aquel incremento inicial no estaban implementados el laboratorio de comparación, la cola persistente, Experiment Runner ni Academy. Los laboratorios de imagen y tasa–distorsión, con su primera práctica guiada, se incorporan en los incrementos documentados arriba; la cola general persistente y Academy ampliado siguen pendientes.

El workflow de GitHub está incluido; estos resultados locales no implican que Actions haya finalizado. La validación del paquete está separada porque depende también de la política de ejecución del equipo.
