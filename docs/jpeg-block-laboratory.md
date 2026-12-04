# Aprender: JPEG por bloques

Incremento del 10 de noviembre de 2026. **Aprender → JPEG por bloques** explica una cadena de transformación y cuantización de muestras grises, inspirada en las etapas DCT de JPEG. Trabaja con imágenes sintéticas de 128 × 64 y bloques 8 × 8. Las imágenes, tablas, bases y métricas proceden de ese cálculo.

La práctica calcula su propia transformación y cuantización sobre ejemplos sintéticos. **Probar PNG y JPEG reales** lleva el original que ves en A a Tasa–distorsión como un PNG RGB8, con un barrido inicial de dos configuraciones PNG y dos JPEG. Los resultados de ese barrido usan el codificador de FFmpeg y los parámetros del formulario. El factor didáctico tiene su propia escala.

## Práctica guiada

1. En **Observar**, elige Borde, Degradado o Textura fina y escribe una predicción. Compara A, B y diferencias; la cuadrícula divide la escena en bloques de 8 × 8.
2. Desactiva **Aplicar cuantización JPEG**. La DCT y su inversa recuperan los códigos RGB8 de estos ejemplos al redondear: MSE cero y PSNR infinito. No se muestran contadores de enteros cuantizados en esta ruta.
3. En **Transformar**, selecciona un bloque haciendo clic en A/B/error o usando columna y fila de bloque. Las coordenadas se cuentan desde cero. El bloque inicial (7, 3) ocupa los píxeles (56, 24) a (63, 31) y cruza el borde vertical x = 61.
4. Selecciona un coeficiente de la matriz, con clic o teclado. La columna u corresponde a frecuencia horizontal y la fila v a vertical; su base muestra el patrón espacial asociado. Un coeficiente combina información del bloque entero, no de un píxel individual.
5. En **Cuantizar**, activa la cuantización y varía su factor entre 0,25 y 4, en pasos de 0,25. Sigue F → F/Q → entero n → n×Q para el coeficiente elegido. Consulta también las matrices Q, n y F̂.
6. En **Reconstruir**, relaciona el bloque reconstruido y su error con la medida global. Compara varios factores y registra el resultado observado; no presupongas que cada paso tendrá un cambio monotónico de MSE.
7. Examina el recorrido zigzag si quieres seguir el orden de las frecuencias. Contar coeficientes o ceros no proporciona el tamaño de un archivo.
8. Escribe una explicación. Predicción, explicación y controles se conservan durante la sesión.

**Ganancia del error JPEG** amplifica únicamente la vista `min(255, |B−A| × ganancia)`. No cambia el candidato ni sus métricas. Cuadrícula y selección son superposiciones SVG separadas de los píxeles de las imágenes.

## Muestras y transformación

Los tres ejemplos son patrones deterministas generados a partir de códigos grises de 8 bits. Se presentan en RGB8 repitiendo el mismo gris en R, G y B. Hay un solo canal independiente, sin transformación de color, submuestreo de crominancia, alfa, perfiles ICC ni HDR.

Cada muestra A[y,x] se centra restando 128. Se usa una DCT-II bidimensional ortonormal, separable, con y/x como coordenadas espaciales y v/u como frecuencias:

```text
a(k) = 1/√8 si k = 0; a(k) = 1/2 en otro caso
M[k,x] = a(k) × cos(π(2x+1)k/16)
C[y,x] = A[y,x] − 128
F = M × C × Mᵀ
```

La inversa utiliza la transpuesta de la misma matriz ortonormal. No hay pérdida deliberada de información en ese cambio de representación, aunque las operaciones flotantes tienen error numérico. La normalización y el par directo/inverso se contrastan con [la definición de DCT bidimensional](https://www.mathworks.com/help/images/ref/dct2.html) y [su inversa](https://www.mathworks.com/help/images/ref/idct2.html).

El centrado, la transformación por bloques, la cuantización y el recorrido se contextualizan en [T.81, anexo A, sección A.3](https://www.w3.org/Graphics/JPEG/itu-t81.pdf). Esta práctica elige una tabla y un redondeo propios dentro del procedimiento descrito abajo; no declara conformidad de un codificador o decodificador completo.

### DC y AC

DC es el coeficiente F[0,0], asociado a una base constante. Con esta normalización:

```text
F[0,0] = 8 × (media de A − 128)
```

Por tanto, el número DC no es directamente el gris medio. Los otros 63 coeficientes son AC y describen variaciones espaciales. El bloque inicial tiene cinco columnas a gris 35 y tres a gris 220: su media es 104,375 y su DC ideal es −189.

## Cuantización declarada

Se calcula una tabla didáctica propia a partir del factor s:

```text
Q[v,u] = clamp(round(s × (8 + 4(u+v))), 1, 255)
n[v,u] = nearest_away_from_zero(F[v,u] / Q[v,u])
F̂[v,u] = n[v,u] × Q[v,u]
```

`nearest_away_from_zero` redondea al entero más cercano; un empate exacto se aleja de cero. Por ejemplo, con paso Q = 2, los coeficientes F = +1 y F = −1 producen cocientes +0,5 y −0,5, y enteros n = +1 y n = −1 respectivamente. Esto identifica el tratamiento de signos y empates y evita depender del comportamiento asimétrico de `Math.round` con mitades negativas.

La tabla da pasos mayores a las frecuencias más altas según una regla simple, no una estimación de percepción. Para s = 1, Q[0,0] = 8, Q[0,1] = 12 y Q[7,7] = 64. Para s = 4, esos pasos son 32, 48 y 255, este último limitado por el máximo declarado. El factor no equivale a un porcentaje de calidad ni al cuantizador de FFmpeg o de otro programa.

Ejemplo: el DC inicial −189 con s = 4 usa Q = 32; se convierte en n = −6 y se recupera como F̂ = −192. Se ha modificado la componente constante. El resto de coeficientes también interviene en la reconstrucción final; ese cálculo no describe por sí solo el error de cada píxel.

Con cuantización desactivada, F̂ = F. `quantized` y los contadores de enteros son `null`; no se rellenan con ceros ficticios. Este bypass didáctico no es una modalidad de archivo JPEG ni una afirmación de compresión sin pérdidas.

## Inversa y métricas

Se reconstruye el bloque completo con `Mᵀ × F̂ × M`, se suma 128 y se redondea y limita cada resultado a 0–255. No se aplica un reescalado automático del contraste. Los valores anteriores al redondeo se conservan en el modelo para distinguirlos de los códigos mostrados.

La imagen B concatena esos bloques en sus coordenadas originales. MSE, MAE, PSNR, máximos y píxeles distintos usan los mismos códigos RGB8 dibujados. En gris replicado, el error medio de los tres canales coincide con el del canal independiente. Se mantienen las [fórmulas del laboratorio de imagen](image-laboratory.md), con pico 255 y PSNR infinito si MSE es cero.

Las métricas globales cubren los 8192 píxeles de la escena. Las locales cubren solo las 64 posiciones del bloque seleccionado y están etiquetadas aparte. MSE/PSNR no son por sí solos una evaluación de calidad percibida.

El recuento de enteros no nulos se refiere a 128 bloques × 64 coeficientes del canal gris. La DCT mantiene el número de elementos; la cuantización puede introducir ceros que una codificación posterior podría aprovechar. Aquí no se calcula esa codificación ni se infieren bytes o relaciones de compresión.

## Cómo interpretar matrices, bases y zigzag

- **Matrices F, Q, n y F̂:** misma orientación v/u y selección común. Los números se redondean solo para mostrarlos. La escala de color se calcula por matriz, con mínimo visual 1; su límite no se presenta como una medida de energía. Cian indica positivo y ámbar negativo.
- **Base DCT:** patrón ortonormal de energía unitaria asociado a (u,v). Se dibuja como gris `clamp(round(128 + 127 × base/0,25))`, con escala fija ±0,25. DC tiene valor de base +0,125. Es una visualización con signo, no los niveles de la imagen reconstruida.
- **Selección:** elige la base que se explica; no elimina las otras 63 contribuciones ni cambia la reconstrucción.
- **Zigzag:** lista las 64 posiciones de frecuencia, con DC en la posición cero para su presentación. En JPEG real, DC tiene tratamiento diferencial separado antes de la codificación de entropía. Esta lista no representa los bytes codificados de un archivo.

Los bordes, el detalle fino y las variaciones suaves permiten observar efectos distintos. Una diferencia de error al cambiar Q depende de la señal, los pasos, el redondeo y el recorte; no se establece un orden universal de calidad para cada incremento del factor.

## Alcance

El ejemplo no necesita FFmpeg ni archivos importados. El cálculo de la interfaz queda acotado a 128 × 64 y las funciones de imagen aceptan únicamente dimensiones múltiplos de ocho y hasta 16 384 píxeles. No se rellenan bloques parciales en este incremento.

No se implementan lectura de JPEG, extracción de tablas, conversión de color, crominancia, predicción DC, RLE, Huffman, codificación aritmética, marcadores o escritura de archivos. Los algoritmos y redondeos de un motor real pueden diferir. Los instrumentos existentes de conversión y comparación sirven para medir esos resultados reales por separado.

Guardar proyectos, exportar una práctica completa e incorporar fuentes reales al recorrido docente siguen siendo ampliaciones pendientes.
