# Aprendizaje visual y microscopio

Incremento del 9 de noviembre de 2026: primera práctica de **Aprender** y exploración de regiones nativas en **Laboratorio de imagen**. Son dos instrumentos complementarios: un modelo didáctico calculado y el análisis de archivos reales.

El 10 de noviembre se incorpora **Aprender → Crominancia**, con selección de prácticas en el mismo panel. Permite comparar 4:4:4, 4:2:2 y 4:2:0, separar Y′/Cb/Cr y seguir los píxeles que comparten color. Consulta su [guía y metodología](chroma-laboratory.md).

También se incorpora **Aprender → JPEG por bloques**: DCT 8×8, bases, matrices de coeficientes y cuantización, reconstrucción y métricas locales/globales calculadas. La [guía de JPEG por bloques](jpeg-block-laboratory.md) distingue este modelo gris del procesamiento de un archivo JPEG real. Las tres prácticas conservan sus controles y notas mientras Aprender permanece abierto.

## Aprender: cuantización

La práctica funciona sin importar archivos ni tener FFmpeg instalado. Genera una imagen RGB8 opaca de 256 × 48: en cada columna x, R = G = B = x. Todas las filas repiten la misma rampa. El tamaño espacial permanece fijo al cambiar la precisión.

1. Abre **Aprender**. En **Predecir**, escribe qué esperas que suceda al reducir los niveles.
2. Mueve **Bits por canal** entre 1 y 8. Las vistas original, reconstruida y error se calculan con las mismas muestras que las métricas.
3. Activa **Con dithering** manteniendo los mismos bits. Haz clic en la imagen para elegir una columna y una fila. El perfil sigue esa fila y el recorrido muestra la reconstrucción del píxel. **Muestra seleccionada** permite elegir la columna con teclado.
4. Consulta la paleta y los escalones del perfil. **Ganancia del error** amplifica solo el dibujo, no la imagen reconstruida ni sus medidas.
5. Vuelve a 8 bits para comprobar la igualdad. En **Explicar**, contrasta la observación con tu predicción y escribe una conclusión.

Los controles y las notas se conservan al cambiar de práctica o pestaña durante la sesión.

### Modelo declarado

Este incremento elige un cuantizador uniforme con extremos incluidos, no una implementación completa de JPEG ni una simulación del tamaño de archivo:

```text
L = 2^b
k = round(A × (L − 1) / 255)
q_ideal = 255 × k / (L − 1)
B = round(q_ideal)
```

A es un código entero entre 0 y 255; k identifica un nivel. El nivel ideal puede ser fraccionario. La reconstrucción B se redondea para dibujar y medir muestras RGB8 enteras. La explicación muestra ambos valores cuando corresponde. Todas las decisiones y métricas se refieren a este modelo.

El modo ordenado suma a A un sesgo `((T + 0,5) / 16 − 0,5) × 255 / (L − 1)` antes de calcular k y limita k a `[0, L − 1]`. T procede de una matriz Bayer 4×4 que se repite por posición. Así aparecen patrones espaciales entre niveles vecinos conservando el mismo conjunto de niveles. El MSE puede aumentar aunque las bandas sean menos visibles.

MSE, MAE y PSNR recorren los tres canales de los 12 288 píxeles. PSNR usa pico 255 y se representa como infinito cuando MSE es cero. Se registra también el máximo error y los píxeles distintos. Los tres canales tienen el mismo error. Con dithering, los errores pueden variar entre filas.

Casos de comprobación de la rampa sin dithering: con un bit, 0–127 reconstruyen a 0 y 128–255 a 255; MSE = 5397,5, MAE = 63,5 y máximo error 127. Con ocho bits, las 256 entradas se conservan exactamente en los dos modos, MSE = 0 y PSNR es infinito.

Los buffers y el canvas siguen siendo RGB8 aunque el modelo utilice menos niveles. No se genera un archivo comprimido ni se atribuye un ahorro real de bytes a reducir b. El ejemplo opera sobre valores de código, sin luz lineal, gestión de perfiles ni modelo perceptual. La pantalla también condiciona la apariencia de las bandas.

El concepto de asignación de muestras a niveles y reconstrucciones puede consultarse en [MathWorks: cuantización de imágenes](https://www.mathworks.com/help/images/ref/imquantize.html); la elección concreta de extremos y redondeos de esta práctica está definida arriba. Para PSNR, véase [definición y elección del pico](https://www.mathworks.com/help/images/ref/psnr.html).

## Microscopio de regiones nativas

Primero importa y compara dos imágenes en **Laboratorio de imagen**. Tras calcular, el microscopio aparece debajo del visor general. La vista general sigue limitada a 768 muestras por lado; la lupa obtiene un recorte de las matrices RGB8 completas utilizadas en ese mismo análisis.

- Haz clic en el contenido de la vista general para centrar la lupa o introduce **Centro X** y **Centro Y**. Los márgenes de ajuste del visor no cuentan como imagen.
- Las coordenadas empiezan en (0, 0), en la esquina superior izquierda. Un clic en una vista reducida selecciona la coordenada nativa de la muestra mostrada; para un píxel omitido por esa vista utiliza los campos numéricos.
- **Lado de la región** permite 8, 16, 32, 64 o 128 píxeles. Al acercarse a un borde, el rectángulo se desplaza para quedar dentro de la imagen. Si la imagen es menor que ese lado, se muestra su dimensión disponible; las coordenadas y dimensiones efectivas están visibles.
- Las tres vistas muestran referencia, candidato y diferencia con el mismo recorte. El ajuste conserva proporciones y no reduce las muestras por debajo de 1×. También hay ampliación explícita 4×, 8× y 16× y desplazamiento sincronizado.
- Clic o flechas seleccionan un píxel en las tres lupas. Se leen los RGB de A y B, la diferencia firmada B − A y su valor absoluto.
- Cuadrícula y selección se dibujan en una capa aparte. La ganancia modifica únicamente el mapa `min(255, |A−B| × ganancia)`.

Las métricas **de región** se calculan sobre todos los canales y píxeles del rectángulo mostrado. Se distinguen del resumen global; un error local puede ser alto aunque el promedio de toda la imagen sea pequeño. El informe incluye coordenadas, dimensiones y número de muestras para evitar mezclar ambos resultados.

### Muestras y recursos

El proceso principal conserva únicamente la última pareja de matrices nativas de una comparación manual. Bajo el límite actual de 16 777 216 píxeles por imagen, son hasta 96 MiB de RGB para la pareja. Los informes históricos permanecen ligeros y las vistas previas mantienen su tamaño acotado. El renderer solicita solo regiones de hasta 128 × 128, no las matrices completas; cambiar de región no ejecuta otra decodificación.

La región representa las muestras del análisis identificado. Si después se modifica o elimina el archivo, los valores conservados no cambian: repite la comparación para analizar el estado actual. Un nuevo cálculo retira la pareja anterior; cerrar la aplicación también la libera. No hay persistencia de matrices ni de selecciones al reiniciar.

Los píxeles son nativos en sus coordenadas espaciales, **normalizados a RGB8**; no se afirma que conserven la profundidad o representación originales. Se mantienen los límites del [laboratorio de imagen](image-laboratory.md): primer fotograma, sin autorrotación, redimensionado, alfa, gestión ICC ni evaluación HDR. RGB8 idéntico no demuestra identidad del archivo o conservación de todas sus propiedades.

### Exportación de región

**Exportar región JSON** abre un diálogo nativo para crear un archivo nuevo. Main vuelve a validar y medir la región a partir de las muestras conservadas; el renderer transmite solo el identificador de comparación y el rectángulo. El informe contiene:

- Tipo y versión de esquema, versión de aplicación y fecha de exportación.
- Identificador y fecha de la comparación original, motor y huellas SHA-256 de los archivos medidos.
- Datos técnicos observados durante aquel análisis, coordenadas, dimensiones, dominio, pico y métricas regionales.
- Método, comandos y advertencias de la comparación, indicando que se aplica a una región histórica del análisis.

No contiene buffers de píxeles ni sobrescribe archivos existentes. Las rutas de los comandos pueden ser privadas: revisa el informe antes de compartirlo. El informe global y el de región son documentos distintos.

## Próximas prácticas

Crominancia y JPEG por bloques se incorporan en las entregas del 10 de noviembre descritas arriba. Proyectos guardados y uso de fuentes importadas en las prácticas siguen pendientes. Los histogramas, perfiles de imagen importada y anotaciones persistentes del microscopio también pertenecen a incrementos posteriores.
