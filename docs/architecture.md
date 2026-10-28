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

1. Comparación de imágenes con dominio RGB definido, dimensiones/profundidad validadas, diferencia absoluta y métricas MSE/PSNR/SSIM con tests analíticos.
2. Cola persistente, identidades/hash de entradas, presets y barridos experimentales con resultados JSON/CSV y gráficos de ejecuciones reales.
3. Academy basado en los mismos motores y métricas; empezar por cuantificación y artefactos JPEG.
4. Introspección detallada de opciones por encoder con parsers versionados y filtros de seguridad, más adaptadores y empaquetado/distribución por plataforma.

Referencias: [seguridad de Electron](https://www.electronjs.org/docs/latest/tutorial/security), [protocolos](https://www.electronjs.org/docs/latest/api/protocol), [FFprobe](https://ffmpeg.org/ffprobe.html), [FFmpeg](https://ffmpeg.org/ffmpeg.html).
