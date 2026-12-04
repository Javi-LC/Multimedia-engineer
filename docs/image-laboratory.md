# Laboratorio de imagen

El laboratorio compara dos imágenes importadas para estudiar el compromiso entre tamaño de archivo y error de reconstrucción. Selecciona una referencia A y un candidato B en **Laboratorio de imagen**, y pulsa **Calcular métricas**. Para explorar un códec, convierte primero la referencia desde **Procesamiento** y elige el resultado importado como candidato.

Para ejecutar varias configuraciones automáticamente y comparar sus medidas en una gráfica, utiliza el [laboratorio de tasa–distorsión](rate-distortion-laboratory.md). Cada caso medido puede abrirse en este visor para inspeccionar sus artefactos.

Una práctica inicial consiste en comparar un PNG RGB opaco con JPEG, WebP con pérdidas y WebP sin pérdidas. Cambia un parámetro cada vez y exporta el informe de cada comparación. El cuantizador JPEG y la calidad WebP usan escalas distintas; sus números no constituyen condiciones de calidad equivalentes. Compara tamaños y errores medidos.

## DNG / RAW

El selector admite `.dng`. Su compatibilidad depende del decodificador TIFF/DNG del FFmpeg instalado; no se garantiza toda variante DNG. El visor genera una vista previa PNG RGB8 de hasta 1600 píxeles por lado en un directorio temporal que se elimina al finalizar. El original no se modifica. Las métricas y el microscopio siguen usando el original decodificado a resolución nativa, no esa vista previa.

El revelado RAW de FFmpeg no equivale al de una aplicación fotográfica calibrada: brillo y color pueden diferir. Los informes advierten que se evalúa RGB8, no los valores Bayer del sensor. La reducción de tamaño frente a un DNG incluye cambios de representación y metadatos, no solo compresión. Se mantienen los límites de píxeles y tamaño indicados abajo.

Prueba opcional con un archivo privado local: establece `ME_TEST_DNG` a su ruta y ejecuta `npm.cmd run test:dng`. Comprueba la vista previa en Electron y la identidad RGB8 al comparar el DNG consigo mismo. No se incluye la fotografía en el repositorio.

## Dominio y métricas

Ambos archivos se decodifican con la misma instalación de FFmpeg al primer fotograma del primer flujo de vídeo, sin autorrotación y sin redimensionar, a RGB de 8 bits por canal (`rgb24`). Las dimensiones deben coincidir. Las métricas recorren todos los píxeles a resolución nativa. El límite de este incremento es 16 777 216 píxeles por imagen y 512 MiB por archivo; el análisis admite cancelación.

Para N píxeles y tres canales, con diferencias `d = A - B`:

- **MSE**: `sum(d²) / (3N)`, en niveles de código al cuadrado. Menor significa menos error cuadrático en este dominio.
- **MAE**: `sum(abs(d)) / (3N)`, en niveles de código.
- **PSNR**: `10 log10(255² / MSE)`, en dB. Si MSE es cero, el visor muestra infinito y el informe JSON guarda `null`, acompañado de MSE cero. JSON no representa infinito como número.
- **Error máximo**: máximo de `abs(d)` entre todos los canales y píxeles.
- **Píxeles distintos**: número de posiciones donde cambia al menos un canal RGB.

Se muestran además errores independientes R, G y B. PSNR se calcula a partir del MSE global de todos los canales, no promediando los PSNR de cada canal.

Los tamaños observados son los archivos completos, incluidos sus contenedores y metadatos. Los valores derivados son:

- **Relación de tamaños A/B**: bytes de A / bytes de B. Depende de cómo esté codificada la referencia; no es una relación universal respecto a datos sin comprimir.
- **Reducción frente a A**: `100 × (1 - bytesB / bytesA)`. Un valor negativo indica que B ocupa más.
- **Bits por píxel de B**: `8 × bytesB / N`, incluyendo la sobrecarga del archivo completo. No equivale a profundidad de bits ni a bitrate temporal.

## Visualización

Las vistas se generan a partir de las mismas muestras RGB que se miden, con un máximo de 768 píxeles en el lado mayor y muestreo por vecino más próximo. El barrido A/B permite situar la frontera entre ambas imágenes. El mapa de diferencias representa `min(255, abs(A-B) × ganancia)` por canal. La ganancia solo cambia el dibujo; no modifica las métricas.

Las vistas reducidas pueden omitir detalles pequeños y producir aliasing. Para decidir sobre una configuración, combina la observación visual con las métricas a resolución nativa y conserva el informe. Un mapa negro a una escala reducida no demuestra igualdad: consulta MSE y píxeles distintos.

El **Microscopio** complementa esta vista con regiones de hasta 128 × 128 píxeles nativos del mismo análisis, sin submuestrear el recorte. Permite coordenadas, lectura RGB por píxel, métricas regionales y un informe JSON independiente. Consulta [aprendizaje visual y microscopio](visual-learning.md) para el uso, la conservación de muestras y sus límites.

## Interpretación y límites

- Es un análisis de valores de código RGB8, no de luz lineal ni una evaluación perceptual. PSNR no predice por sí solo la calidad percibida. No se presenta un umbral universal de calidad.
- El alfa queda excluido. El laboratorio no mide conservación de transparencia, RGB oculto, profundidad original, metadatos o perfiles ICC. Una igualdad RGB8 no demuestra que los archivos o todas sus propiedades sean idénticos.
- La conversión a RGB8 puede cuantificar datos de mayor profundidad. La conversión YCbCr/RGB y su rango/matriz también influyen en el error. Los datos de color observados y las advertencias quedan en el informe; no se supone un perfil ausente.
- No se hace gestión ICC ni adaptación HDR. No se comparan animaciones completas, audio ni vídeo temporal.
- La coincidencia de dimensiones no prueba alineación, contenido común ni que B derive de A. Una referencia ya degradada limita las conclusiones sobre calidad.
- Las métricas cubren el proceso completo de decodificación y normalización, además de la codificación. No atribuyas automáticamente todo el error al estándar de compresión.
- No se calcula SSIM en este incremento.

## Informes y repetibilidad

**Exportar informe** abre un diálogo nativo para guardar un JSON nuevo. El informe procede del resultado calculado en el proceso principal; el renderer envía únicamente su identificador. El destino debe ser nuevo, para proteger archivos existentes.

El informe contiene versión de esquema y aplicación, fechas, SHA-256 de ambos archivos, tamaños, datos técnicos observados, versión/ruta de FFmpeg, argumentos de decodificación, métricas, fórmulas de dominio y advertencias. Las vistas RGB no se exportan. Los comandos pueden contener rutas locales: revisa el informe antes de compartirlo.

Los hashes identifican los archivos medidos, pero no incluyen sus bytes. Conserva los archivos originales y la versión del motor para repetir el análisis. Se verifican tamaño y fecha de modificación antes y después de leer y decodificar; no es una captura inmutable frente a modificaciones simultáneas que restauren esos datos. Los resultados recientes se conservan en memoria de forma acotada; exporta antes de cerrar o ejecutar muchas comparaciones.

## Fuentes técnicas

- [MathWorks: definición de PSNR y valor pico según el dominio](https://www.mathworks.com/help/images/ref/psnr.html).
- [MathWorks: métricas de calidad y límites perceptuales de MSE/PSNR](https://www.mathworks.com/help/images/image-quality-metrics.html).
- [FFmpeg: selección de flujos, formatos de píxel y autorrotación](https://www.ffmpeg.org/ffmpeg.html).
- [FFmpeg: adaptador libwebp y significado de sus opciones](https://www.ffmpeg.org/ffmpeg-codecs.html#libwebp).
