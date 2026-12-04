# Aprender: crominancia

Incremento del 10 de noviembre de 2026. **Aprender → Crominancia** permite explorar cómo cambia una imagen al compartir muestras de color entre píxeles. Es un modelo didáctico calculado, con procedimiento definido, no la ejecución de un codificador ni la medición de un archivo comprimido.

## Práctica propuesta

1. Abre **Aprender** y elige **Crominancia**. En **Predecir**, escribe qué esperas que ocurra en las letras y los bordes de color.
2. Conserva **Bordes y texto de color** y comienza en **4:4:4**. La imagen generada mide 192 × 96 y debe reconstruirse exactamente: MSE cero y PSNR infinito.
3. Cambia a **4:2:2**, después a **4:2:0**. Relaciona referencia, reconstrucción, mapa de error y dimensiones de los planos. La resolución de la imagen RGB permanece fija; se reducen las muestras Cb y Cr.
4. Selecciona un punto en A, B o diferencias, o introduce sus coordenadas. Las lupas muestran el mismo recorte sin suavizado y el contorno señala el bloque que comparte crominancia. El punto inicial (97, 47) está en un borde del ejemplo.
5. Sigue el recorrido numérico de ese píxel: RGB original, RGB reconstruido, Y′ conservada y Cb/Cr antes y después de promediar. La cuadrícula de 4 × 2 muestra los valores realmente calculados de su entorno.
6. Prueba **Detalle en gris**. En este ejemplo, compartir crominancia neutra no introduce error en ninguno de los tres modos.
7. Prueba **Alternancia de color**. La mitad izquierda cambia entre columnas y la derecha entre filas. Compara qué detalle conserva 4:2:2 y cuál se pierde al pasar a 4:2:0.
8. En **Explicar**, contrasta los resultados con tu predicción. Las notas y los controles se mantienen al alternar entre Cuantización y Crominancia mientras permanezca abierto Aprender. Al salir de esa pestaña principal o cerrar la aplicación se pierde ese estado temporal; no hay proyectos guardados todavía.

La ganancia del error afecta solo al dibujo: `min(255, abs(B−A) × ganancia)`. No modifica la reconstrucción, las muestras ni las métricas. Cuadrículas, selección y contornos se dibujan en una capa independiente de los píxeles.

## Señales y matriz declaradas

Los ejemplos son patrones opacos RGB8 generados de forma determinista: barras de color, un borde, letras con glifos fijos, líneas de un píxel, una rampa gris y franjas. No dependen de fotografías, fuentes instaladas o rasterización de texto del sistema. Cada muestra RGB se trata como un valor de código no lineal R′, G′, B′.

Se utilizan los coeficientes de matriz Kr = 0,299, Kb = 0,114 y Kg = 1 − Kr − Kb. Se calcula un modelo **de rango completo y componentes flotantes**:

```text
Y′ = KrR′ + KgG′ + KbB′
Cb = (B′ − Y′) / (2 × (1 − Kb))
Cr = (R′ − Y′) / (2 × (1 − Kr))
```

Y′ ocupa nominalmente 0–255; Cb y Cr son diferencias con signo en −127,5…127,5, sin desplazamiento en el cálculo. Los grises neutros se representan exactamente como `[gris, 0, 0]`. El código contiene una protección numérica de los extremos teóricos de crominancia, sin cuantizar las componentes a enteros.

Estos coeficientes y la construcción de diferencias de color se fundamentan en [ITU-R BT.601-7, apartados 2.5.1 y 2.5.2](https://www.itu.int/rec/R-REC-BT.601-7-201103-I/en). La práctica no implementa toda esa recomendación: no aplica su codificación digital de estudio, sus filtros ni sus requisitos temporales. Como contraste, [MathWorks rgb2ycbcr](https://www.mathworks.com/help/images/ref/rgb2ycbcr.html) documenta una conversión digital de rango limitado; sus códigos no son directamente los números de este modelo.

**Y′ es luma de códigos RGB, no una medida de luminancia física.** No se aplica una función de transferencia, gestión de perfiles ICC ni una conversión a luz lineal. Los nombres de las componentes no implican caracterización colorimétrica de la pantalla.

## Reducción y reconstrucción

El origen de los bloques es (0, 0), arriba a la izquierda. Cada componente de crominancia se reduce calculando la media aritmética de su bloque, sin redondeo intermedio. El plano Y′ se conserva completo.

| Modo  | Bloque de píxeles que comparte Cb/Cr | Dimensión de cada plano Cb/Cr en el ejemplo |
| ----- | ------------------------------------ | ------------------------------------------- |
| 4:4:4 | 1 × 1                                | 192 × 96                                    |
| 4:2:2 | 2 × 1                                | 96 × 96                                     |
| 4:2:0 | 2 × 2                                | 96 × 48                                     |

La reconstrucción repite cada media sobre su bloque original, como retención por vecino más próximo. Con la Y′ individual de cada píxel se invierte la matriz:

```text
R′ = Y′ + 2 × (1 − Kr) × Cr
B′ = Y′ + 2 × (1 − Kb) × Cb
G′ = (Y′ − KrR′ − KbB′) / Kg
```

Solo el RGB final se redondea y limita a 0–255. Esos enteros alimentan las imágenes y las métricas. Conservar el plano Y′ no garantiza que la luma recalculada desde el RGB8 final sea idéntica, debido al redondeo y a posibles valores fuera de gama que requieren recorte.

La media por bloques y su posición son decisiones didácticas concretas. Otros filtros, interpolaciones o ubicaciones de muestras pueden producir resultados distintos con la misma etiqueta de submuestreo; no se atribuye este resultado a todos los codificadores 4:2:0 o 4:2:2.

El modelo también valida dimensiones impares: usa `ceil(ancho/pasoX)` y `ceil(alto/pasoY)` y los bloques de borde promedian solo sus muestras existentes, sin rellenar con ceros. Los ejemplos de la interfaz tienen dimensiones pares; las proporciones nominales no se generalizan sin recalcular a imágenes impares.

## Qué muestran las vistas

- **A y B:** RGB8 original y reconstruido. El mapa muestra errores absolutos RGB, no una evaluación perceptual.
- **Y′:** el plano completo se dibuja redondeado en gris 0–255.
- **Cb y Cr:** cada plano reducido se dibuja como gris `clamp(round(componente + 128))`. Gris 128 representa cero. Es una visualización de valores con signo, no el color de la imagen ni la precisión interna del cálculo.
- **Lupas:** regiones idénticas de 16 × 8 píxeles de A y B, ampliadas sin suavizado. El contorno conserva las coordenadas y extensión del bloque seleccionado.
- **Cuadrícula:** ocho posiciones Y′ de una ventana 4 × 2 y las muestras Cb/Cr que las cubren; cada rectángulo muestra un valor calculado y el número de píxeles que comparte esa muestra.

La alternancia utiliza dos colores de Y′ analítica idéntica, 113,97: RGB `(210, 60, 140)` y `(79, 131, 118)`. Permite estudiar detalle cromático sin introducir una variación de luma entre esos dos colores en la matriz declarada. La mitad derecha cambia de color entre filas: 4:2:2 la conserva y 4:2:0 promedia esas filas en este procedimiento.

## Métricas y conteos

MSE, MAE, PSNR, error máximo y píxeles distintos se calculan sobre todos los enteros RGB8 mostrados de A y B, con tres canales y pico 255. Se mantienen las definiciones del [laboratorio de imagen](image-laboratory.md); no se miden directamente errores entre los planos de diferentes dimensiones. PSNR infinito corresponde a MSE cero y se guarda como `null` en el contrato serializable.

El recuento de muestras es Y′ + Cb + Cr:

| Modo  | Y′     | Cb     | Cr     | Total  | Respecto a 4:4:4 |
| ----- | ------ | ------ | ------ | ------ | ---------------- |
| 4:4:4 | 18 432 | 18 432 | 18 432 | 55 296 | 100 %            |
| 4:2:2 | 18 432 | 9 216  | 9 216  | 36 864 | 66,67 %          |
| 4:2:0 | 18 432 | 4 608  | 4 608  | 27 648 | 50 %             |

Son **muestras de componentes del modelo**, no bytes, bits por píxel, bitrate o relación de compresión de un archivo. No se genera un fichero codificado. La memoria de las matrices flotantes y las vistas tampoco equivale a esos porcentajes de almacenamiento comprimido.

## Alcance y límites

La práctica no necesita FFmpeg, red ni archivos importados. El cálculo del ejemplo está acotado a 192 × 96 y las funciones de modelo rechazan entradas mayores de 1 048 576 píxeles. Las fórmulas, valores de código, recorte, fase y filtros elegidos delimitan las conclusiones. No se evalúan alfa, HDR, perfiles, rendimiento de codificadores ni calidad percibida.

No se ejecutan las etapas de JPEG ni se extraen componentes de un archivo real en este incremento. La práctica separada de [JPEG por bloques](jpeg-block-laboratory.md) explica la DCT y la cuantización de ejemplos grises. El uso de fuentes importadas en Academy y el guardado de proyectos corresponden a siguientes entregas.
