# Validación del incremento 0.1

Fecha: 26 de octubre de 2026. Windows x64, Node 24.19.0, Electron 45.0.0, React 19.3.1, Vite 8.3.5, TypeScript 7.0.2 y FFmpeg/FFprobe 9.0.2 Essentials (Gyan).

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

Sin ensayo prolongado de rendimiento, archivos de horas o decenas de gigabytes, cobertura de todos los formatos, auditoría exhaustiva de seguridad ni validación Linux/macOS. El paquete no está firmado ni incluye FFmpeg. Comparación científica, métricas de calidad, cola persistente, Experiment Runner y Academy no están implementados todavía.

El workflow de GitHub está incluido; estos resultados locales no implican que Actions haya finalizado. La validación del paquete está separada porque depende también de la política de ejecución del equipo.
