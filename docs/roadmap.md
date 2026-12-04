# Roadmap de funcionalidades

Propuesta del 9 de noviembre de 2026. Orientación: aprendizaje visual, docencia y experimentación reproducible. Los hitos siguientes son propuestas pendientes; el orden expresa prioridad y dependencias, no fechas comprometidas.

La herramienta debe permitir **ver un fenómeno, manipularlo, medirlo y explicar el resultado**. El aprendizaje visual será una parte central del producto desde los próximos incrementos. Cada laboratorio tendrá ejemplos concretos y explicaciones sobre lo que aparece en pantalla.

## Punto de partida

Ya existen inspección con FFprobe, detección de capacidades, operaciones curadas, visores de imagen/audio/vídeo, ondas de audio, comparación de imágenes RGB8 y barridos secuenciales de tasa–distorsión con informes JSON/CSV. El laboratorio experimental usa una referencia y hasta 24 configuraciones; las comparaciones incluyen MSE, MAE y PSNR. Los límites vigentes están en [README](../README.md), [laboratorio de imagen](image-laboratory.md) y [laboratorio experimental](rate-distortion-laboratory.md).

El primer incremento visual incorpora una práctica estructurada de cuantización y el microscopio de regiones nativas RGB8, con medidas y exportación por región. Su alcance y límites están en [aprendizaje visual](visual-learning.md). Los hitos 1 y 2 quedan parcialmente implementados; siguen pendientes las demás prácticas, histogramas, anotaciones persistentes, SSIM, gestión de color, reapertura de informes, corpus y repeticiones, métricas de audio/vídeo y ensayos subjetivos.

**Actualización del 10 de noviembre:** se incorpora la práctica de [crominancia](chroma-laboratory.md), con comparación 4:4:4/4:2:2/4:2:0, planos, lupas y cuadrícula de muestras calculadas. Se añade también [JPEG por bloques](jpeg-block-laboratory.md), con DCT 8×8, bases, cuantización de coeficientes y reconstrucción de ejemplos grises. Las tres prácticas comparten un selector y conservan su estado mientras Aprender permanece abierto. El guardado de proyectos y la extracción de coeficientes/tablas de archivos JPEG reales continúan pendientes.

**Actualización del 30 de noviembre:** la práctica de cuantización incorpora dithering ordenado. JPEG por bloques puede abrir el original sintético en Tasa–distorsión para ensayar codificaciones reales. El laboratorio de audio empieza con dos prácticas sintéticas interactivas de muestreo y cuantización.

La práctica inicial de vídeo muestra predicción por bloques, compensación, diferencias RGB8 y un corte sobre una secuencia sintética.

## Experiencia propuesta: Aprender y Experimentar

Dos vistas sobre los mismos instrumentos y motores:

- **Aprender:** objetivos breves, ejemplos incluidos, imágenes anotadas, pasos guiados, controles acotados, preguntas de predicción y explicación del resultado observado. Acceso opcional a fórmulas y detalle técnico.
- **Experimentar:** archivos propios, parámetros precisos, varias configuraciones, métricas, procedencia, gráficas e informes. Un ejemplo docente se puede abrir aquí conservando su configuración y origen.

Una lección seguirá este recorrido:

```text
Ejemplo original → predicción → cambiar un control → observar A/B y diferencias
                                                       ↓
Explicación sobre la imagen ← contrastar la hipótesis ← medir el cambio
```

Las explicaciones utilizarán diagramas, flechas, ampliaciones y resaltados vinculados al ejemplo. Los valores se actualizarán con la operación. La animación se podrá pausar y recorrer paso a paso; habrá alternativa de texto, navegación por teclado y paletas que no dependan solo del color.

## Orden recomendado

| Hito                                          | Prioridad | Resultado para el usuario                                                  | Dependencia principal                       |
| --------------------------------------------- | --------- | -------------------------------------------------------------------------- | ------------------------------------------- |
| 1. Microscopio de imagen                      | Inmediata | Inspeccionar y explicar diferencias sobre píxeles reales                   | Comparación existente                       |
| 2. Academy visual inicial                     | Inmediata | Aprender cuantización, crominancia y compresión con ejemplos interactivos  | Hito 1; demostraciones didácticas acotadas  |
| 3. Proyectos y experimentos guardados         | Alta      | Cerrar, reabrir, repetir y compartir un estudio                            | Contratos e informes existentes             |
| 4. Métricas y condiciones de medida           | Alta      | Saber qué se mide y bajo qué transformaciones                              | Hito 1; dominios explícitos                 |
| 5. Experimentación sobre corpus               | Alta      | Comparar configuraciones sobre contenidos y repeticiones                   | Hitos 3 y 4                                 |
| 6. Más estándares de imagen                   | Media     | Contrastar familias de codificación con condiciones documentadas           | Hitos 4 y 5; motores detectados             |
| 7. Laboratorio visual de audio                | Media     | Relacionar muestras, espectro, sonido y compresión                         | Infraestructura de análisis; audio alineado |
| 8. Laboratorio visual de vídeo                | Media     | Relacionar fotogramas, movimiento, bitrate y error temporal                | Comparación de fotogramas y sincronización  |
| 9. Percepción, informes y docencia compartida | Evolutiva | Contrastar percepción y métricas; preparar clases y resultados publicables | Instrumentos de cada medio y proyectos      |

La distribución fiable en aulas, la accesibilidad y la estabilidad se trabajarán transversalmente. No es necesario completar audio o vídeo para entregar buenas prácticas de imagen.

## 1. Microscopio de imagen

- Zoom de píxeles nativos por regiones, con desplazamiento sincronizado A/B y diferencias; lectura por mosaicos acotados para imágenes grandes.
- Lupa que muestre el mismo detalle en referencia y candidato, cuadrícula opcional y coordenadas.
- Valores de referencia, candidato y diferencia por píxel; dominio y profundidad siempre visibles.
- Región de interés seleccionable: métricas de esa región separadas de las globales, con sus coordenadas en el informe.
- Mapas de error con leyenda, unidades y escala fija o automática indicada. Superposición de contornos y marcas explicativas.
- Canales RGB separados, histogramas y perfiles de intensidad sobre una línea.
- Marcadores y anotaciones para señalar un borde, degradado, textura o artefacto y guardar esa vista en el proyecto.

**Ejemplo:** ampliar las letras pequeñas de una imagen y señalar dónde JPEG introduce cambios alrededor de sus bordes.

**Criterio de finalización:** el píxel mostrado y su valor corresponden al mismo dominio utilizado para medir; la región y las coordenadas se pueden recuperar. Una vista reducida se distingue de una vista nativa.

## 2. Academy visual inicial

Cada práctica incluirá una imagen o señal propia generada, una pregunta inicial, un control principal, visualización antes/después, explicación localizada y una pequeña conclusión que el alumno pueda escribir y exportar. Primero se entregarán tres prácticas completas: cuantización, crominancia y artefactos JPEG.

| Práctica                    | Qué se vería                                                                                             | Qué se aprendería                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Profundidad y cuantización  | Un degradado, sus niveles disponibles, un perfil escalonado y bandas al reducir bits                     | Diferencia entre resolución espacial y precisión de las muestras                                |
| Crominancia                 | La misma escena separada en Y, Cb y Cr, sus cuadrículas de muestreo y un borde de color ampliado         | Qué cambia entre representaciones 4:4:4, 4:2:2 y 4:2:0 bajo un procedimiento declarado          |
| JPEG paso a paso            | Selección de un bloque 8×8, bases de la DCT, coeficientes, cuantización, reconstrucción y diferencias    | Cómo se descarta información y cómo aparecen bloques y oscilaciones junto a bordes              |
| Con pérdidas / sin pérdidas | Una pareja con igualdad de muestras y otra con diferencias, junto a sus tamaños                          | Diferenciar reversibilidad de la codificación, cambios previos de representación y tamaño final |
| Tasa–distorsión             | Seleccionar un punto del gráfico para ver su imagen y mapa de error; recorrido de varias configuraciones | Relacionar tamaño, error numérico y apariencia                                                  |
| Dithering                   | Degradado cuantizado con y sin un patrón de error distribuido, a igual número de niveles                 | Diferencia entre error numérico y apariencia; el coste de añadir variación                      |
| Entropía y redundancia      | Patrones repetidos frente a ruido; símbolos y códigos de un ejemplo pequeño de RLE o Huffman             | Por qué dos imágenes de las mismas dimensiones pueden comprimirse de manera diferente           |

Las etapas internas ilustrativas se identificarán como **modelo didáctico**. Si se explica un JPEG real, los coeficientes o tablas deberán extraerse de ese archivo con un adaptador verificable; no se atribuirán al codificador valores simulados. El ejemplo didáctico y la salida real podrán compararse indicando sus diferencias de procedimiento.

Las imágenes explicativas serán preferentemente diagramas SVG o dibujos Canvas derivados de los datos, con etiquetas y pasos seleccionables. Las ilustraciones estáticas servirán para orientar; el cálculo real alimentará las comparaciones y las métricas.

**Criterio de finalización:** un alumno puede predecir, modificar, observar y explicar un efecto sin leer una pared de texto. La explicación coincide con el ejemplo activo y distingue demostración, dato observado y resultado calculado.

## 3. Proyectos y experimentos guardados

- Proyectos con nombre, notas, hipótesis, referencias y resultados asociados.
- Abrir informes anteriores en la interfaz y restaurar sus gráficas y vistas.
- Localizar archivos movidos y verificar su SHA-256 antes de asociarlos al estudio.
- Guardar y duplicar planes, presets y condiciones de medida.
- Cola persistente con pausa entre casos y reanudación validada. Un proceso interrumpido se registra como tal; no se presenta como una tarea que siguió ejecutándose.
- Paquete de intercambio con manifiesto y opción explícita de incluir archivos; modo de exportación que omita rutas privadas.

**Criterio de finalización:** cerrar y reabrir conserva un estudio; cambiar un archivo se detecta y no altera silenciosamente sus resultados históricos.

## 4. Métricas y condiciones de medida

- SSIM con implementación contrastada, variante identificada y parámetros registrados: dominio, escala, ventana, constantes y tratamiento de bordes. Referencia: [trabajo e implementación de los autores](https://ece.uwaterloo.ca/~z70wang/research/ssim/).
- Distribución de errores y mapas locales para localizar defectos que una media global oculta.
- Comparación explícita de muestras RGB, componentes de luminancia/crominancia y, cuando se implemente, luz lineal. Los resultados de distintos dominios permanecen diferenciados.
- Tratamiento de transparencia y alfa; separar comparación de canales de comparación de composiciones sobre un fondo definido.
- Gestión de perfiles de color y mayor profundidad de bits como ampliaciones verificadas; HDR necesita su propia metodología y visualización.
- Registro visible de las transformaciones aplicadas, sin redimensionado, remuestreo o alineación implícitos.

**Criterio de finalización:** cada métrica tiene definición, unidades, parámetros y pruebas de referencia. Una transformación necesaria es explícita y queda en el informe.

## 5. Experimentación sobre corpus

- Conjuntos de imágenes por contenido: fotografías, texto, ilustraciones, gradientes y ruido. Identidad, procedencia y condiciones de uso registradas.
- Barridos de varias opciones con previsualización del número total de casos y límites de recursos.
- Repeticiones, calentamiento configurable, orden aleatorizado con semilla y registro de condiciones del equipo.
- Separar codificación, decodificación y análisis; mostrar medidas individuales antes de agregarlas.
- Dispersión, mediana y variabilidad por contenido; documentar cómo se calculan los intervalos y evitar tratar repeticiones de una misma imagen como imágenes independientes.
- Gráficas tamaño–error, tiempo–tamaño y tiempo–error; selección de puntos y filtros por contenido.
- Frontera de Pareto para identificar compromisos entre objetivos, sin proclamar un ganador universal.
- Comparación a tamaño objetivo o fidelidad objetivo, con tolerancia explícita. BD-rate quedaría para un incremento posterior con curvas compatibles, solapamiento y método de interpolación documentados.

**Criterio de finalización:** se puede repetir un plan sobre un corpus y consultar resultados por archivo, configuración y repetición, sin ocultar fallos ni mezclar métodos de agregación.

## 6. Más estándares de imagen

- Evaluar AVIF mediante un adaptador compatible con las herramientas instaladas; [libavif](https://github.com/AOMediaCodec/libavif) es una implementación candidata.
- Evaluar JPEG XL con un adaptador específico; [libjxl](https://github.com/libjxl/libjxl) es su implementación de referencia.
- Incorporar JPEG 2000 cuando exista una vía de codificación y decodificación comprobada.
- Exponer muestreo de crominancia, profundidad, calidad y esfuerzo donde el adaptador los admita, con compatibilidades y límites.
- Separar estándar, implementación, versión, contenedor y parámetros en tablas e informes.
- Preparar configuraciones comparables y registrar conversiones previas. Ninguna escala de calidad se equipara numéricamente con otra.

**Criterio de finalización:** cada integración codifica, reinspecciona y compara ejemplos reales; las opciones se habilitan según capacidades detectadas. Los resultados se describen para esa implementación y configuración. No se promete soporte por la mera presencia de FFmpeg y no se afirma soporte JPEG AI.

## 7. Laboratorio visual de audio

- Espectrograma, espectro FFT, selección de fragmentos y formas de onda sincronizadas.
- Vistas de muestras y cuantización: cambiar frecuencia o bits y observar los efectos; ejemplos de aliasing y dithering.
- Audio de referencia, candidato y residuo para señales compatibles. La ganancia de escucha del residuo será explícita y no modificará las métricas.
- Alineación de duración, canales, frecuencia y retardo del codificador antes de comparar; cualquier compensación se registra.
- Error y SNR bajo condiciones definidas; comprobación de igualdad PCM para rutas reversibles.
- Adaptadores de AAC, Opus o MP3, sujetos a capacidades detectadas, junto a FLAC y PCM existentes.
- Experimento ciego ABX con orden registrado y resultados de la sesión, sin presentar una puntuación numérica como prueba de audibilidad.

**Criterio de finalización:** comparación alineada y auditable sobre señales generadas conocidas, con errores visibles y reproducción consistente del fragmento seleccionado.

## 8. Laboratorio visual de vídeo

- Decodificación y comparación sincronizada por fotograma y marcas temporales; no depender de dos reproductores que puedan avanzar de forma distinta.
- Timeline con tamaño de paquetes, tipo de fotograma cuando esté disponible y calidad medida a lo largo del tiempo.
- Demostración visual de predicción intra/inter, referencias y GOP. Un diagrama didáctico no se presentará como los vectores reales de un archivo.
- Distinguir bitrate objetivo de bitrate observado; estudiar picos y cambios de escena.
- PSNR/SSIM por fotograma y resúmenes temporales con método de agregación identificado.
- Evaluar VMAF cuando exista una integración validada, conservando modelo, versión y condiciones. Fuente: [proyecto oficial de Netflix](https://github.com/Netflix/vmaf).
- Ampliar H.264 con HEVC, VP9 y AV1 según los motores disponibles. Incorporar selección y conservación explícita de pistas de audio.

**Criterio de finalización:** el par de fotogramas y el intervalo temporal medidos son conocidos; un fallo de sincronización no se convierte en una supuesta diferencia entre códecs.

## 9. Percepción, informes y docencia compartida

- Comparaciones de imagen a ciegas por pares, con orden aleatorio y condiciones de visualización anotadas.
- Contrastar preferencias con métricas, conservando resultados individuales y tamaño de la muestra; las preferencias de una clase no se generalizan automáticamente a toda población.
- Exportar gráficas SVG/PNG, tablas, imágenes anotadas y regiones de interés con sus pies explicativos.
- Informe imprimible con hipótesis, procedimiento, resultados, límites y versiones; exportaciones para notebooks y documentos académicos.
- Fichas de prácticas: objetivos, ejemplos, pasos, preguntas y espacio de respuesta; guía docente separada de la actividad del alumno.
- Paquetes de clase que puedan abrirse sin conexión; controles de presentación y vistas guardadas para explicar un detalle.

**Criterio de finalización:** otra persona puede abrir una práctica, identificar sus fuentes, recorrer los ejemplos y recuperar las condiciones del experimento.

## Trabajo transversal

- Instrumentos extensibles y formularios a partir de esquemas tipados, conservando límites entre main, preload y renderer.
- Comprobaciones de capacidades por compilación, diagnósticos legibles y ausencia de datos ficticios.
- Análisis pesados en procesos o workers apropiados; límites de memoria, cancelación y progreso observado.
- Accesibilidad de mapas, controles y gráficas; navegación por teclado, tablas equivalentes y movimiento reducido.
- Pruebas con medios generados y contrastes independientes de métricas; validación gráfica de las prácticas.
- Empaquetado Windows verificable para el aula; resolver la aceptación por la política del equipo, recuperación de proyectos y diagnóstico de motores. Revisar las licencias de la compilación exacta antes de redistribuir herramientas externas.
- Aumentar cobertura de plataformas después de estabilizar el flujo Windows.

## Primer bloque de desarrollo propuesto

1. **Implementado:** lupa sincronizada de píxeles nativos y selección de región con coordenadas, métricas y exportación JSON.
2. **Implementado:** primera práctica visual de cuantización: degradado, niveles, perfil de señal y mapa de error conectados a un único control.
3. **Implementado:** prácticas visuales de Crominancia y JPEG por bloques, con separación entre modelo docente y codificación real indicada.
4. **Pendiente:** guardar y reabrir la práctica y sus resultados como proyecto.

Este bloque entrega una experiencia visual utilizable pronto y una base para ampliar después métricas, corpus y estándares. No implica implementar todos los hitos de una vez.
