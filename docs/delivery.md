# Entrega práctica de Multimedia Engineer

## Alcance comprobado

El [brief del proyecto](product-brief.md) recoge los objetivos de la práctica y un máximo de 15 minutos para la presentación, incluidas las preguntas. Los materiales locales de la asignatura incluyen teoría y ejercicios. La rúbrica oficial de la práctica, el canal de entrega y sus ficheros obligatorios quedan por contrastar con el Campus Virtual.

| Criterio recogido en el brief     | Evidencia verificable                                                                                                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aplicación multimedia funcional   | Estación de trabajo Electron con explorador, visor, inspector y operaciones sobre archivos reales.                                                   |
| Varios tipos de medios            | Importación e inspección de imagen, audio y vídeo. Previsualización, reproducción y forma de onda según los motores y códecs disponibles.            |
| Interacción y visualización       | Barrido A/B, mapa de diferencias, microscopio RGB y cinco prácticas interactivas con controles sobre la señal.                                       |
| Procesamiento y compresión        | Conversión real con FFmpeg a PNG, JPEG, WebP, FLAC, WAV PCM16 y H.264/MP4 de vídeo.                                                                  |
| Integración y profundidad técnica | Registro de capacidades, formularios tipados, experimentos con exportación de resultados y modelos de cuantización, submuestreo, DCT, audio y vídeo. |
| Demostración funcional            | Recorridos automatizados en Electron con medios generados. Consulta el [registro de validación](validation.md).                                      |

El [brief](product-brief.md) también describe una visión a largo plazo. El [README](../README.md#scope-and-limits) delimita la versión entregada.

## Arranque

1. Extrae el código en Windows x64, instala Node.js 24 LTS y abre PowerShell en la carpeta del proyecto.
2. Ejecuta `npm.cmd ci`. Para la demostración, instala FFmpeg y FFprobe siguiendo el [README](../README.md#run-locally). Ambos motores deben estar disponibles también para el paso de generación de medios.
3. Ejecuta `npm.cmd run demo`. Compila, genera archivos sintéticos y abre el visor con el material ya importado en un perfil de demostración. `npm.cmd start` abre la sesión habitual.

## Demostración de 12 minutos y 3 minutos para preguntas

1. **Inspección y reproducción · 2 min.** Abre el clip y el WAV generados. Reproduce ambos medios y relaciona el inspector con la envolvente estéreo, la duración y la frecuencia de muestreo.
2. **Procesamiento · 2 min.** Convierte el PNG de la demo a JPEG con un nombre nuevo. Enseña los argumentos, el estado de la tarea y la salida importada.
3. **Comparación · 3 min.** Selecciona PNG y JPEG. Mueve el barrido, activa el mapa de error y amplía una región. Explica la diferencia entre resolución de la vista, muestras RGB medidas y tamaño de los archivos.
4. **Prácticas · 3 min.** Abre JPEG por bloques, selecciona un coeficiente y cambia el factor. Usa **Probar PNG y JPEG reales**. Si queda tiempo, muestra el corte de escena en la práctica de vídeo.
5. **Experimento y cierre · 2 min.** Compara dos configuraciones de PNG y JPEG y enseña el informe generado. Explica el dominio RGB8 de las medidas.

Ejecútalo previamente para disponer de un barrido terminado. Los archivos creados bajo la demo son sintéticos y se pueden regenerar.

## Archivos para la entrega

- ZIP de código fuente con el lockfile, las pruebas, el README y estas instrucciones.
- Ejecutable de Windows si la plataforma lo pide. Usa la carpeta completa de `npm.cmd run package` y configura FFmpeg/FFprobe por separado. El código fuente es reproducible con las instrucciones anteriores.
- Cualquier memoria, vídeo o trabajo teórico que exija el Campus Virtual se presenta según su propia consigna. La documentación de esta aplicación cubre la práctica.
