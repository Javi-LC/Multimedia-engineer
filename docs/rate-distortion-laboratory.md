# Laboratorio de tasa–distorsión

Este incremento permite comparar configuraciones de codificación sobre una misma imagen, con medidas reales de tamaño y error de reconstrucción. Abre **Tasa–distorsión**, elige una referencia inspeccionada y activa las series disponibles en tu compilación de FFmpeg. Cada punto se codifica y mide de forma secuencial; no se generan curvas de ejemplo ni valores simulados.

## Una práctica reproducible

1. Importa un PNG RGB opaco de calidad conocida. Conviene incluir gradientes, bordes de color, texto y textura. Conserva el original; el patrón sintético generado por las pruebas es una comprobación funcional, no un corpus representativo.
2. Activa PNG con esfuerzos `0,6,9` y JPEG con cuantizadores `3,12,25`. Si libwebp está disponible, añade WebP con pérdidas con calidades `30,60,90` y WebP sin pérdidas con esfuerzos `0,4,6`. Introduce puntos enteros explícitos, separados por comas; el máximo total es 24 configuraciones.
3. Pulsa **Ejecutar barrido…** y elige una carpeta mediante el diálogo nativo. La aplicación crea un subdirectorio nuevo para las salidas y el informe. Los archivos existentes se conservan.
4. Observa los puntos medidos y selecciona un caso en la gráfica o tabla. **Comparar A/B** abre el visor de barrido y diferencias con la pareja concreta. El análisis visual se calcula al pulsar **Calcular métricas**.
5. Exporta JSON para conservar toda la procedencia y CSV para trabajar con los datos tabulares. Conserva también los archivos codificados y la versión exacta de los motores.

Pregunta docente: ¿cuánto disminuye el tamaño al admitir más error? ¿Cambiar el esfuerzo de una codificación reversible cambia MSE? ¿El mismo MSE produce los mismos artefactos en bordes de color, texto y gradientes? Formula la hipótesis antes de ejecutar y describe tanto los resultados que la apoyan como los que no.

Los números de calidad JPEG y WebP tienen significados y direcciones diferentes. En JPEG un cuantizador menor suele priorizar fidelidad; en WebP con pérdidas una calidad mayor suele priorizar fidelidad. PNG y WebP sin pérdidas exponen esfuerzo de compresión, no una escala de fidelidad. Las opciones restantes usan los valores predeterminados declarados por cada adaptador y quedan registradas por caso. No se busca una equivalencia numérica entre escalas.

## Qué se observa y qué se calcula

- **Observado:** bytes del archivo completo; versión y ruta de los motores; dimensiones, códec y formato de píxel leídos por FFprobe; tiempo de pared del proceso de codificación. El tiempo incluye arranque de proceso y E/S, y excluye inspección, hashes y métricas.
- **Calculado:** MSE, MAE, PSNR, máximos y píxeles distintos en RGB8; bits por píxel, reducción frente al archivo de referencia y relación A/B. Las fórmulas y el dominio están documentados en [laboratorio de imagen](image-laboratory.md).
- **Desconocido/no evaluado:** calidad perceptual, conservación de alfa/ICC/HDR, consumo energético, memoria máxima del motor y rendimiento estadístico del codificador.

La gráfica relaciona bits por píxel del archivo completo con el error RGB8. Esto es una exploración empírica de tasa–distorsión para estos archivos y adaptadores. Incluye cabeceras y metadatos: no representa una tasa ideal del estándar. El eje de tamaño permite escala lineal desde cero o logarítmica de base 10 para distinguir valores pequeños cuando una salida grande domina el rango; esta última admite solo tamaños positivos y no incluye cero. El eje de error permanece lineal. La tabla conserva valores exactos suficientes para auditar el gráfico; cada punto corresponde a un caso medido, sin interpolación ni clasificación universal de códecs. MSE cero permanece en el gráfico de MSE. PSNR infinito no se sustituye por un número finito: se identifica aparte cuando se usa ese eje. En JSON se representa como `null` junto a MSE cero; CSV usa `Infinity` para ese caso de igualdad.

El tiempo es una única observación por caso. El orden, las cachés, la carga del sistema, el almacenamiento, la compilación, el número de hilos y el arranque del motor afectan a las medidas. No hay calentamiento, repeticiones, intervalos de confianza ni aislamiento de otras aplicaciones; no presentes estos tiempos como un benchmark controlado. Durante el barrido se impiden otras conversiones desde la aplicación.

## Dominio de comparación y factores de confusión

Cada candidato deriva de la misma referencia importada, usando el primer fotograma sin autorrotación ni redimensionado. El análisis compara todos los píxeles nativos tras decodificar ambas imágenes a `rgb24` con el mismo FFmpeg. Se aplican los límites de 16 777 216 píxeles y 512 MiB por imagen del laboratorio de imagen.

El error incluye todo el proceso: decodificación de la fuente, conversiones de color/profundidad, submuestreo, codificación y decodificación del resultado. Los adaptadores JPEG y WebP con pérdidas usan YCbCr 4:2:0 de 8 bits. PNG usa RGBA8 y WebP sin pérdidas BGRA8 antes de codificar. Estos caminos tienen condiciones distintas; no se atribuye automáticamente todo el error al estándar. Los argumentos y formatos observados de cada salida permiten conocer esas condiciones.

No se aplica gestión de perfiles ICC ni conversión a luz lineal. Se excluye alfa; una fuente transparente o de mayor profundidad requiere especial cautela. Un archivo ya comprimido con pérdidas limita las conclusiones de fidelidad; RGB8 idéntico solo demuestra igualdad en el dominio medido. Usa [las advertencias del laboratorio de imagen](image-laboratory.md#interpretación-y-límites) para interpretar cada caso.

## Ejecución, persistencia y cancelación

El proceso principal valida el plan completo antes de elegir destino; el renderer transmite identificadores y opciones estructuradas. Solo se habilitan operaciones con encoder/muxer detectados y se exigen las capacidades del análisis. Hay un único barrido activo, con ejecución secuencial y estados explícitos: en cola, codificando, midiendo, completado, fallido y cancelado. El progreso cuenta casos terminados; no estima porcentajes internos de codificación de una imagen.

Se verifica la identidad de la referencia al comenzar y entre casos. Un cambio detectado detiene el barrido para evitar mezclar referencias en una misma comparación. Los hashes y comprobaciones de archivo mejoran la trazabilidad, pero no son una captura inmutable frente a escrituras simultáneas. Trabaja con archivos estables.

Un fallo de un candidato queda registrado; las salidas medidas anteriormente se conservan. Cancelar interrumpe el trabajo activo y deja los casos pendientes cancelados. Los temporales se limpian; se conservan los resultados completos ya publicados. Cerrar la aplicación también solicita cancelación y espera la limpieza.

`report.json` se guarda automáticamente en la carpeta del experimento, con actualizaciones entre casos y al terminar. Contiene parámetros normalizados, comandos, mensajes del motor, tiempos, métricas, hashes y advertencias. Un error de escritura se muestra; no se declara persistencia correcta si ha fallado. El informe no incluye las muestras RGB de las vistas. Los resultados recientes permanecen accesibles en la sesión (hasta ocho barridos); navegar a otra pestaña no cancela el trabajo. Este incremento no recarga informes en la interfaz al reiniciar ni reanuda una cola interrumpida. Los JSON y las salidas permanecen en disco.

La exportación pide un archivo nuevo, sin sobrescritura, y serializa el informe del proceso principal. JSON conserva la estructura completa, incluidos los resultados parciales y errores. CSV es un formato tabular de intercambio; conserva identidad y configuración por caso, con campos vacíos cuando no hay medida. No usa cero para representar un fallo. Los campos textuales se protegen frente a interpretación de fórmulas por hojas de cálculo. Las rutas locales y mensajes de las herramientas pueden contener datos privados: revisa el informe antes de compartirlo.

## Fuentes

- [FFmpeg, adaptador libwebp y sus escalas de calidad y esfuerzo](https://ffmpeg.org/ffmpeg-codecs.html#libwebp). La documentación incluida con la compilación instalada permite contrastar sus opciones concretas.
- [FFmpeg, selección de flujos, formatos de píxel y autorrotación](https://ffmpeg.org/ffmpeg.html).
- [MathWorks, definición de PSNR y elección del valor pico](https://www.mathworks.com/help/images/ref/psnr.html).
