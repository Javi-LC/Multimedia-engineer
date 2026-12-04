# Arquitectura y decisiones

## Límites

```text
React / instrumentos / paneles
          │ Bridge tipado: IDs + opciones, sin Node ni comandos
Preload aislado (contextBridge, canales cerrados)
          │ IPC con validación del emisor y del payload
Electron main
  ├── capacidades: localización + introspección tolerante
  ├── adaptador FFprobe: JSON validado → Asset
  ├── operaciones: esquemas curados → validación → argv
  ├── ejecución: spawn sin shell, timeout, cancelación, temporales
  ├── media://asset/<uuid>: streaming por rangos de archivos autorizados
  └── almacenamiento: workspace versionado + registros de ejecución
          │
FFprobe / FFmpeg en procesos independientes
```

El renderer no tiene acceso general al disco, a `spawn` ni a IPC arbitrario. Los archivos se registran mediante el diálogo nativo o restauración del workspace local. Las operaciones reciben un ID de asset; el destino se elige en main. Hay aislamiento de contexto, sandbox, CSP, denegación de nuevas ventanas/navegación y permisos. Desarrollo admite el preámbulo de Vite solo en loopback; producción carga recursos compilados.

## Registro y esquemas

`capabilities/registry.ts` localiza herramientas y descubre catálogos con `-encoders`, `-decoders`, `-formats` y `-filters`. Los parsers ignoran banners/filas desconocidas y advierten si no pueden interpretar un catálogo. Las pruebas incluyen dos y tres columnas de flags de filtros porque FFmpeg 9 cambió esa salida. No es una API estable ni se asume que lo sea.

`OptionSchema` contempla booleanos, enteros, decimales, racionales, enumeraciones, cadenas, rutas, máscaras y listas, con origen/categoría/estado/requisitos. El primer renderer y validador ejecutan únicamente los tipos usados por estos adaptadores: booleano, número y enumeración. Los tipos futuros se rechazan, no se interpolan. Añadir un motor exigirá un adaptador, capacidades y esquemas validados, no acceso genérico al shell.

Contenedor, encoder y representación de señal son decisiones separadas. Las operaciones declaran encoder/muxer y explican el dominio de conversión. El catálogo detectado habilita las operaciones curadas. La validación se repite en main; la previsualización nunca se ejecuta como texto.

## Estado y trabajo

- Assets: mapa en main, hechos del sistema de archivos y respuesta FFprobe separada. Tipo de medio inferido, no presentado como metadato almacenado.
- Layout: grupos con IDs estables, límites mínimos, teclado y almacenamiento local. Paneles e instrumentos no modifican assets.
- Operación: opciones en el componente de procesamiento, independientes del layout. Reiniciadas al cambiar de asset; no se guardan todavía como preset.
- Tareas: estados running/completed/failed/cancelled; progreso a partir de `out_time_us`, o indeterminado si no hay duración. Solo una tarea activa. Historial JSON por ejecución.
- Salidas: staging en directorio hermano del destino y publicación mediante enlace duro exclusivo. No se sobreescribe. Cancelación/fallo eliminan únicamente el temporal creado por la tarea. Al cerrar la app se cancela y se espera la limpieza.

El runner verifica tamaño/fecha del input antes de empezar. No es un sistema de snapshots inmutables ni un sandbox para binarios nativos; solo se deben configurar motores de confianza. Los protocolos de red de FFmpeg/FFprobe están deshabilitados para las entradas de esta versión.

## Ondas de audio

El renderer solicita la envolvente mediante `assets:waveform` con ID de asset e ID de petición. `WaveformService` valida disponibilidad, filtros y firma de tamaño/fecha, gestiona cancelación y conserva hasta seis resultados en memoria. Cerrar el visor o cambiar de selección cancela el análisis anterior; cerrar la app termina los análisis pendientes.

FFmpeg convierte a PCM flotante a la frecuencia original y selecciona, sin downmix, los dos primeros canales. `asetnsamples` agrupa muestras sin rellenar de ceros el último bloque; `astats` emite min/max por canal y número de muestras; `ametadata` imprime esas estadísticas al pipe. No se transmiten ni se acumulan muestras PCM en Node o React. Se valida cada bloque y, si hay demasiados, se compactan conservando extremos y cuentas de muestras. Las posiciones temporales se calculan con esas cuentas, no con una duración aproximada del contenedor. El proceso tiene timeout, salida acotada y cancelación; los errores del parser también terminan el proceso.

`Waveform.tsx` muestra carga/error/reintento y dibuja un canvas adaptado a su tamaño con `ResizeObserver`. Los canales tienen ejes independientes y una escala común que crece cuando el PCM flotante supera ±1. Una señal constante o silenciosa dibuja una línea visible sin inventar amplitud.

## Próximos incrementos

1. Reabrir informes experimentales y sesiones nombradas; ampliar a corpus y repeticiones con estadística antes de presentar benchmarks.
2. Cola general persistente y reanudable, presets y análisis temporal de audio/vídeo; SSIM con dominio y definición verificados.
3. Conectar las prácticas visuales con fuentes importadas y resultados de motores reales, conservando la distinción entre modelos docentes y codificación observada.
4. Introspección detallada de opciones por encoder con parsers versionados y filtros de seguridad, más adaptadores y empaquetado/distribución por plataforma.

Referencias: [seguridad de Electron](https://www.electronjs.org/docs/latest/tutorial/security), [protocolos](https://www.electronjs.org/docs/latest/api/protocol), [FFprobe](https://ffmpeg.org/ffprobe.html), [FFmpeg](https://ffmpeg.org/ffmpeg.html).

## Comparación de imagen

`shared/comparison.ts` define la petición validada y los contratos serializables. El preload expone tres métodos específicos: calcular por IDs de archivos y petición, cancelar por petición y exportar por ID de resultado. El emisor IPC y el payload se validan en main. El renderer no envía rutas, comandos ni métricas para exportar.

`ComparisonService` limita la concurrencia y retiene un número acotado de informes en memoria. El adaptador comprueba los archivos antes/después de medir, calcula sus SHA-256 y ejecuta decodificaciones RGB24 mediante procesos sin shell, con timeout, cancelación y salida binaria acotada. Las métricas recorren la resolución nativa y ceden periódicamente al bucle de eventos. El catálogo detectado debe ofrecer las capacidades necesarias. La salida de vista previa es RGB en base64 muestreado por vecino más próximo; el canvas del renderer utiliza esos mismos valores, sin una segunda decodificación de imágenes por Chromium.

La comparación manual conserva además una única pareja de buffers RGB24 nativos, capturados directamente del mismo cálculo; se retira al iniciar otro análisis o cerrar. Son hasta 96 MiB bajo el límite actual. `comparison:region` valida identificador y rectángulo de hasta 128 × 128 y entrega solo el recorte y sus métricas. No vuelve a leer o decodificar el archivo ni envía matrices completas al renderer. La exportación de región recalcula desde esas muestras y conserva su comparación de origen; excluye los buffers y usa creación exclusiva. `PixelMicroscope` dibuja lupas coordinadas y mantiene las capas de selección/cuadrícula separadas de sus píxeles. La selección del visor general descuenta sus márgenes y utiliza la misma correspondencia de muestras que el adaptador.

El resultado distingue metadatos observados, métricas calculadas y límites metodológicos. PSNR infinito se serializa como `null` cuando MSE es cero. El informe exportado desde main excluye las vistas y usa creación exclusiva para evitar sobrescritura. Las comparaciones manuales permanecen en memoria; los barridos guardan los informes descritos a continuación. Véase [metodología](image-laboratory.md).

## Experimentos de imagen

`shared/experiments.ts` define planes acotados y contratos serializables. Los valores explícitos del barrido se validan en el formulario; main vuelve a validar cada configuración mediante los esquemas de operaciones y las capacidades detectadas antes de abrir el diálogo de carpeta. Los métodos del preload son iniciar por ID/opciones, cancelar por ID y exportar por ID/formato. Una reserva durante el diálogo evita iniciar otra conversión mientras se elige destino.

`ExperimentService` ejecuta un caso cada vez y notifica cambios para el snapshot. La referencia se verifica mediante tamaño/fecha y SHA-256 al inicio y entre casos; se detiene el barrido si cambia. Cada caso conserva valores normalizados, encoder, argumentos, log, tiempo real de proceso y comparación RGB8 sin vistas. Las operaciones experimentales fijan ausencia de autorrotación y límites de píxeles/archivo, con cancelación y timeout. Las salidas se publican por enlace exclusivo desde staging y se inspeccionan antes de medir; su importación conserva el ID utilizado en el informe.

Cada experimento crea un subdirectorio nuevo en la carpeta elegida por el usuario. `report.json` se actualiza mediante temporal y rename entre casos y al finalizar. Los errores de escritura quedan visibles; los casos terminados se conservan al cancelar. El motor retiene ocho informes recientes en memoria y no recarga ni reanuda trabajos al reiniciar. `storage/experiment-export.ts` serializa CSV por caso, incluidos fallos sin métricas inventadas y textos protegidos frente a fórmulas de hoja de cálculo. La exportación por diálogo usa creación exclusiva.

`ExperimentLab` mantiene controles y selección separados del layout; los trabajos e informes proceden del proceso principal, por lo que navegar no cancela la cola. El SVG representa únicamente casos completados, con selección por clic/teclado y tabla equivalente. PSNR infinito se indica fuera del eje finito; el eje MSE conserva los casos de error cero. Los resultados elegidos abren el instrumento A/B con sus IDs exactos. Véase [metodología experimental](rate-distortion-laboratory.md).

## Primera práctica visual

`shared/quantization.ts` implementa un modelo puro, determinista y acotado de cuantización uniforme de una rampa RGB8 generada. Declara índice, nivel ideal y reconstrucción entera; genera las muestras que utilizan imágenes, gráfica y métricas. Solo importa tipos de comparación y no necesita Node, Electron ni FFmpeg.

`QuantizationLab` ofrece los pasos Predecir/Observar/Explicar en la pestaña Aprender. Los cambios de bits, ganancia y muestra actualizan vistas y explicaciones; la ganancia afecta exclusivamente al mapa de error. La selección del gráfico transforma coordenadas de pantalla a su viewBox. Las notas son estado temporal de la práctica, independiente del layout; no se afirma persistencia de proyectos. El modelo se identifica en la interfaz y no se presenta como el comportamiento interno de un codificador real. Véase [metodología visual](visual-learning.md).

`LearningWorkspace` organiza Cuantización, Crominancia y JPEG por bloques como instrumentos del panel Aprender. Los tres se mantienen montados mientras permanece abierto ese panel, con el instrumento inactivo oculto, para conservar notas y controles entre prácticas. La selección de práctica está separada del layout y de los assets; salir de Aprender retira esos estados temporales. La búsqueda global abre cada práctica concreta.

`shared/chroma.ts` define una matriz de rango completo con coeficientes BT.601, medias flotantes de Cb/Cr en bloques 1×1, 2×1 o 2×2, reconstrucción por réplica y métricas sobre el RGB8 redondeado y limitado final. Conserva Y′ como plano, valida dimensiones/buffers/modos y cuenta las muestras de borde reales. Los ejemplos son deterministas, incluidos los glifos y las franjas de igual Y′. `ChromaLab` dibuja esas muestras, planos reducidos, lupas y cuadrícula de agrupación; sus contornos usan una capa SVG separada. No necesita permisos, Node, IPC o motores externos. La ganancia cambia solo la vista. El método y sus límites están en [crominancia](chroma-laboratory.md).

`shared/jpeg-blocks.ts` implementa DCT-II ortonormal separable 8×8, centrado de muestras grises, cuantización con tabla didáctica propia y empate alejado de cero, inversa y métricas RGB8. Conserva coeficientes flotantes y enteros por separado; sin cuantización, los enteros y sus contadores son nulos. Los ejemplos deterministas tienen 128×64 muestras; el modelo acepta hasta 16 384 píxeles en bloques completos. `JpegBlockLab` dibuja matrices y bases, selecciona bloques y frecuencias por clic/teclado y separa métricas locales/globales. La cuadrícula usa SVG, la ganancia afecta solo al mapa de error. No hay nuevos canales IPC, dependencias, lectura o escritura de JPEG. Véase [metodología por bloques](jpeg-block-laboratory.md).
