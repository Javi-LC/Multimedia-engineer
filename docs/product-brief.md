# MASTER PROMPT — MULTIMEDIA ENGINEER

## 0. Tu papel y objetivo inmediato

Actúa como un equipo de ingeniería de software senior compuesto por un arquitecto de software, un especialista en procesamiento multimedia, un ingeniero de interfaces profesionales y un responsable de calidad.

Vamos a construir una aplicación real llamada **Multimedia Engineer**, una estación de trabajo avanzada para inspección, procesamiento, compresión, comparación y análisis científico de archivos multimedia.

Tienes acceso al repositorio mediante Visual Studio Code y Codex. Tu responsabilidad es diseñar una arquitectura sólida y **escribir, ejecutar, probar y corregir código real**.

No quiero únicamente un documento de planificación, una colección de mockups o un prototipo HTML estático. Quiero iniciar el desarrollo de una aplicación de escritorio funcional, ampliable y preparada para evolucionar.

Trabaja con autonomía. Examina primero el repositorio, detecta el entorno de desarrollo, elige soluciones técnicamente justificadas y avanza sin detenerte a solicitar confirmación para decisiones rutinarias. Si una dependencia no está disponible, deja documentada la limitación y continúa con una alternativa funcional.

Prioriza siempre una implementación real de alcance acotado frente a una aplicación aparentemente completa con botones ficticios.

## 1. Visión del producto

**Nombre:** Multimedia Engineer.

**Subtítulo:** Advanced Media Engineering Workstation.

**Concepto:** un entorno de ingeniería multimedia que unifique múltiples herramientas profesionales bajo una interfaz gráfica avanzada, modular, científica y extensible.

La aplicación debe combinar conceptualmente la potencia de FFmpeg, FFprobe, MediaInfo, ExifTool, ImageMagick, bibliotecas de procesamiento de señales y herramientas científicas de análisis visual y acústico.

No pretendemos reimplementar desde cero los algoritmos de compresión existentes. Queremos construir una capa superior de inspección, instrumentación, experimentación y orquestación que permita aprovechar profundamente las capacidades de esos motores.

El usuario debe poder abrir un archivo multimedia y acceder, cuando sea técnicamente posible, a sus metadatos, características internas, códecs, parámetros, señales, estructuras, transformaciones y posibilidades de procesamiento.

La aplicación debe permitir comparar algoritmos y configuraciones, visualizar los resultados, medir calidad y eficiencia, y generar experimentos reproducibles.

**El objetivo a largo plazo es ofrecer una cobertura muy amplia del ecosistema multimedia:** prácticamente todos los formatos, códecs, filtros y opciones accesibles mediante los motores integrados.

No prometas universalidad literal. Diseña una arquitectura que pueda descubrir nuevas capacidades y ampliarse sin necesidad de reescribir la interfaz.

La profundidad técnica es una característica principal del producto, no algo que debamos esconder para simplificarlo excesivamente.

## 2. Contexto académico

El proyecto nace para la asignatura Multimedia del Grado en Ingeniería Informática de la Universidad de Castilla-La Mancha, curso 2026/2027.

El trabajo práctico consiste en desarrollar una aplicación multimedia funcional con interacción, visualización o reproducción, procesamiento, compresión y capacidad de trabajar con distintos contenidos multimedia.

El profesor valora especialmente la iniciativa, la complejidad, la integración de herramientas, la originalidad, la interactividad y las demostraciones funcionales.

La entrega académica prevista es el 4 de diciembre de 2026. La presentación práctica dura como máximo 15 minutos, incluyendo preguntas.

Queremos que Multimedia Engineer sea suficientemente sólido para que el profesor pueda considerar utilizarlo como herramienta docente en cursos posteriores.

El trabajo teórico del grupo está relacionado con **JPEG AI**, estándar de compresión de imágenes basado en aprendizaje automático. La aplicación práctica será más amplia: no se limitará a JPEG AI.

JPEG AI podrá incorporarse como módulo futuro si existe un motor compatible que podamos integrar realmente. No simules compatibilidad con un estándar si no existe una implementación funcional.

### Relación con los contenidos de la asignatura

La aplicación debería poder ilustrar progresivamente los siguientes conceptos:

- Digitalización, muestreo y cuantificación.
- Representación de señales de audio, imagen y vídeo.
- Profundidad de bits y espacios de color RGB, YCbCr, HSV y otros.
- Luminancia, crominancia y submuestreo 4:4:4, 4:2:2 y 4:2:0.
- Redundancia espacial y temporal.
- Compresión con pérdidas y sin pérdidas.
- Algoritmos de compresión y codificación entrópica.
- Estructuras de imagen y vídeo, transformaciones y cuantizadores.
- Bitrate, bits por píxel, factor de compresión y reducción porcentual.
- MSE, PSNR, SSIM y otras métricas cuando corresponda.
- Relación entre calidad, tamaño y coste computacional.
- Representación temporal, espectral y frecuencial de señales.
- Diferencias entre formatos, contenedores, códecs, codificadores y decodificadores.

Los documentos docentes, si se incorporan al repositorio, servirán de referencia para los experimentos. No inventes contenidos que esos documentos no contengan.

## 3. Filosofía de la interfaz

La interfaz es una parte fundamental del proyecto.

NO quiero una página web convencional, un dashboard genérico, una aplicación CRUD ni un diseño minimalista basado en cuatro tarjetas enormes.

La referencia estética es el software profesional de ingeniería y creación multimedia: DaVinci Resolve, herramientas DAW, osciloscopios digitales, paneles científicos, editores de vídeo avanzados y consolas técnicas.

He proporcionado una imagen de referencia de una interfaz de audio compleja, oscura y profesional. Úsala como orientación estética si está disponible en el contexto o repositorio.

### Identidad visual

Usa una estética de estación de trabajo profesional:

Fondo grafito y gris carbón; paneles diferenciados mediante contrastes sutiles; controles compactos; tipografía técnica de alta legibilidad; separadores precisos; iconografía consistente; instrumentación en cian, turquesa, verde y ámbar cuando tenga significado; tablas densas; formas de onda; curvas; gráficos de precisión y visores especializados.

El objetivo es lograr una aplicación visualmente sofisticada que transmita control y precisión.

Quiero **densidad informativa alta pero organizada**, no ruido visual arbitrario.

La complejidad debe recordar a los mandos de una cabina de avión comercial: multitud de controles, cada uno con una función clara y dentro de una organización coherente.

Evita espacios vacíos excesivos, animaciones innecesarias, esquinas exageradamente redondeadas y elementos decorativos propios de una landing page.

La aplicación debe sentirse como software nativo de escritorio, aunque la interfaz esté implementada con tecnologías web.

### Estructura general

Diseña un espacio de trabajo compuesto por:

- Barra de menú y acciones globales.
- Barra de herramientas contextual.
- Explorador de archivos, sesiones y experimentos.
- Visor principal especializado según el medio.
- Inspector de propiedades y parámetros.
- Panel de algoritmos, códecs y filtros.
- Panel inferior de tareas, mensajes, consola y diagnósticos.
- Instrumentos científicos acoplables.
- Barra de estado con información de procesamiento.
- Buscador universal de funciones y parámetros.

Los paneles deben poder redimensionarse. Diseña una base para layouts persistentes, pestañas y paneles acoplables; si implementar docking completo es demasiado costoso inicialmente, crea primero un sistema fiable de divisiones y paneles reconfigurables.

Usa menús contextuales, atajos de teclado, búsqueda global y ayudas descriptivas.

La experiencia debe funcionar bien desde resoluciones habituales de escritorio como 1440×900 y adaptarse a monitores más grandes.

## 4. REQUISITO ARQUITECTÓNICO CENTRAL: INTERFAZ AUTOGENERADA

Este es uno de los elementos más importantes del proyecto.

Es inviable diseñar manualmente miles de formularios para todos los algoritmos, formatos y parámetros existentes.

Por ello debes diseñar un sistema **schema-driven / metadata-driven**.

La interfaz debe construirse dinámicamente a partir de las capacidades de las bibliotecas, herramientas y plugins registrados.

Diseña estos subsistemas:

### Capability Registry

Un registro central que conozca los motores disponibles, sus versiones, codificadores, decodificadores, formatos, filtros, opciones, límites y capacidades.

Debe poder descubrir capacidades reales de FFmpeg mediante sus comandos de introspección y convertir esa información en representaciones estructuradas.

Evita considerar la salida de `ffmpeg -h` una API formal totalmente estable. Diseña adaptadores específicos, un parser tolerante a diferencias de versión y mecanismos de validación.

El registro debe admitir capacidades declaradas manualmente por integraciones especializadas, especialmente cuando no exista introspección suficiente.

### Option Schema

Define un modelo tipado capaz de representar opciones booleanas, enteros, decimales, valores racionales, enumeraciones, cadenas, rutas, máscaras de bits, listas y otros tipos relevantes.

Cada opción debe poder almacenar identificador, nombre, descripción, origen, valor predeterminado, rango, valores admitidos, unidad, categoría, dependencias, compatibilidad, nivel de complejidad y requisitos.

Debe poder diferenciar opciones visibles, deshabilitadas, incompatibles y no disponibles.

### Dynamic Control Renderer

Desarrolla una biblioteca de componentes capaz de convertir los esquemas anteriores en controles visuales apropiados.

Por ejemplo, un booleano genera un interruptor o checkbox; una enumeración genera un selector; un rango numérico puede generar un slider combinado con entrada precisa; una máscara de bits genera un control especializado.

No fuerces un slider para todo. Algunos parámetros técnicos requieren entradas exactas, validaciones complejas o editores especializados.

### Workspace Engine

El workspace debe reaccionar al tipo de contenido y a la operación seleccionada.

Al inspeccionar una imagen, muestra los instrumentos pertinentes para imagen. Para audio, utiliza formas de onda, espectrogramas y controles de canales. Para vídeo, visores, timeline y características temporales.

Los paneles se componen a partir de instrumentos reutilizables.

Separa el estado de la operación, el estado de los paneles y el estado de las sesiones para que la interfaz pueda reconstruirse sin perder información.

### Execution Engine

La interfaz NO debe ejecutar arbitrariamente comandos construidos mediante concatenación de cadenas.

Crea una representación estructurada de la operación, valida las opciones y tradúcela mediante adaptadores a argumentos seguros para cada herramienta.

Permite previsualizar el comando resultante y conservar un registro de ejecución.

El usuario avanzado debe poder consultar las opciones reales utilizadas y los mensajes emitidos por el motor.

## 5. Motores e integraciones

Usa FFmpeg y FFprobe como base inicial.

Diseña una arquitectura de adaptadores para incorporar posteriormente MediaInfo, ExifTool, ImageMagick, OpenCV, scikit-image, motores específicos de compresión y otros componentes.

Cada integración debe declarar sus capacidades, versión, dependencias, disponibilidad, operaciones y posibilidades de introspección.

La aplicación debe detectar qué ejecutables están instalados, dónde se encuentran y qué funcionalidades admiten sus compilaciones concretas.

Por ejemplo, la presencia de FFmpeg no garantiza que `libx264`, `libx265`, `libsvtav1`, aceleración de hardware o `libvmaf` estén disponibles.

Muestra únicamente funciones realmente detectadas, o indica claramente los requisitos faltantes.

No inventes resultados ni opciones de codificadores. No asumas que distintos encoders comparten todos sus parámetros o que utilizan la misma escala de calidad.

El sistema de plugins debe poder incorporar nuevas herramientas sin modificar profundamente el núcleo.

## 6. Inspector multimedia avanzado

Construye un inspector universal que permita analizar archivos de imagen, audio y vídeo.

Debe distinguir entre información del archivo, contenedor, flujos, códecs, metadatos, información técnica y características calculadas.

Muestra la información en un árbol jerárquico con búsqueda, filtrado y categorías.

Permite una vista resumida y una vista técnica exhaustiva.

Cuando sea posible, incluye información de resolución, duración, bitrate, FPS, profundidad de bits, espacio de color, formatos de píxel, canales, frecuencia de muestreo, perfiles, niveles, pistas, capítulos, subtítulos, metadatos y demás características disponibles.

Distingue claramente:

**Leído del archivo / calculado por la aplicación / estimado / desconocido / no aplicable.**

No presentes como metadato almacenado lo que realmente se ha inferido mediante análisis.

## 7. Compresión y procesamiento

La aplicación debe permitir seleccionar archivos, motores, algoritmos, parámetros y formatos de salida.

El usuario debe poder inspeccionar los valores predeterminados y modificarlos con precisión.

La primera versión debe soportar una selección pequeña pero real de transformaciones para imagen, audio y vídeo. Posteriormente se ampliará mediante el catálogo dinámico.

El diseño debe contemplar, a largo plazo, múltiples códecs de imagen, vídeo y audio; compresión sin pérdidas y con pérdidas; filtros; cambios de resolución; profundidad de bits; remuestreo; submuestreo de color; conversiones; operaciones por lotes y procesamiento encadenado.

Separa contenedor, códec, formato de píxel y codificador. Valida sus compatibilidades.

La interfaz debe ofrecer controles normales y un modo experto que permita acceder a todas las opciones descubiertas que puedan exponerse de manera segura.

No ocultes el detalle técnico.

## 8. Comparación multimedia

Implementa una herramienta de comparación científica entre un archivo de referencia y uno o varios archivos procesados.

Para imágenes, contempla vista lado a lado, desplazamiento y zoom sincronizados, comparador con deslizador, diferencias absolutas y mapas de error.

Para audio, contempla formas de onda, reproducción, alineamiento, espectros y diferencias cuando sea técnicamente válido.

Para vídeo, contempla reproducción sincronizada, navegación por fotogramas, comparación visual y métricas temporales cuando corresponda.

Implementa métricas como tamaño, reducción porcentual, factor de compresión, bits por píxel, tiempo de codificación y métricas de calidad adecuadas al tipo de señal.

El cálculo de MSE, PSNR y SSIM debe ser correcto y verificable. Considera las condiciones de uso: resolución coincidente, alineación, dominio de color, profundidad, decodificación y referencia original.

Un valor infinito de PSNR por error nulo debe representarse correctamente.

Nunca calcules una métrica sobre archivos incompatibles sin preprocesamiento explícito y documentado.

## 9. Experiment Runner

Esta será una funcionalidad estratégica.

Diseña un sistema capaz de definir y ejecutar experimentos repetibles.

El usuario seleccionará un archivo o conjunto de archivos, varios algoritmos, un conjunto de parámetros o rangos, métricas y destinos.

La aplicación debe ejecutar las combinaciones de forma controlada, registrar los resultados y permitir compararlos.

Debe existir una cola de tareas con progreso real, cancelación, estados de error y registro de logs.

Los resultados deben incluir, cuando corresponda, parámetros, tamaños, métricas, tiempos, versiones de herramientas y condiciones relevantes del entorno.

Permite producir gráficas de bitrate frente a calidad, tamaño frente a calidad y tiempo frente a eficiencia.

Las gráficas deben estar alimentadas por datos reales de las ejecuciones, nunca por valores ficticios presentados como experimentales.

Diseña exportación JSON y CSV como base; informes más elaborados pueden añadirse posteriormente.

La reproducibilidad es un objetivo fundamental.

## 10. Academy Mode

Multimedia Engineer también será una herramienta docente.

Diseña una sección llamada **Academy**, con laboratorios interactivos relacionados con los contenidos de Multimedia.

Cada laboratorio debe poder definir su explicación, objetivos, archivos de ejemplo, parámetros configurables, procedimiento, visualizadores y métricas asociadas.

Experimentos iniciales propuestos:

**Color Depth Lab:** reducción de profundidad de bits y visualización de cuantificación.

**Chroma Lab:** comparación de formatos de crominancia y sus consecuencias visuales.

**Lossy vs Lossless:** diferencias entre compresión reversible e irreversible.

**JPEG Artifacts Lab:** visualización de artefactos de bloqueo, diferencias y comportamiento de la calidad.

**Rate–Distortion Lab:** comparación entre tamaño o bitrate y calidad de reconstrucción.

**Audio Sampling Lab:** visualización de efectos de muestreo y cuantificación.

El profesor debería poder abrir un laboratorio, modificar parámetros y observar visualizaciones generadas a partir de cálculos reales.

Prioriza que los experimentos sean correctos y pedagógicos frente a tener muchos experimentos incompletos.

## 11. Tecnología y arquitectura

Mi preferencia inicial es:

**Electron + React + TypeScript + Vite**, con un motor local de procesamiento.

Considera bibliotecas maduras para paneles redimensionables, docking, virtualización de listas y tablas, visualización científica, gráficos y gestión de estado.

La elección de Electron no implica diseñar una web convencional. La aplicación debe parecer una herramienta de escritorio profesional.

Mantén aislados los procesos privilegiados, usa IPC tipado y seguro y evita exponer APIs de Node directamente al renderer.

El procesamiento multimedia debe realizarse fuera del hilo principal de interfaz, mediante procesos controlados.

Utiliza `spawn` o mecanismos equivalentes con argumentos estructurados, evitando interpolar nombres de archivo en comandos de shell.

Admite rutas con espacios y caracteres Unicode. Controla procesos largos, cancelación, errores, archivos temporales y limpieza de recursos.

Python puede incorporarse posteriormente para procesamiento científico si aporta valor, pero no conviertas su instalación en un requisito innecesario para el primer flujo funcional.

Prefiero una aplicación offline-first, sin servicios de pago ni APIs remotas obligatorias.

Diseña para Windows como primera plataforma de desarrollo y evita decisiones que impidan soportar Linux y macOS en el futuro.

Consulta documentación oficial actual cuando sea necesario y comprueba las versiones reales antes de utilizar APIs.

La distribución debe ser razonablemente autónoma. Analiza los requisitos de empaquetado y las licencias de los ejecutables y bibliotecas externos, sin asumir que pueden redistribuirse indiscriminadamente.

## 12. Calidad de ingeniería

Quiero un proyecto mantenible, no una aplicación monolítica generada de una vez.

Usa módulos bien separados para UI, dominio multimedia, registro de capacidades, adaptadores de herramientas, ejecución, almacenamiento de sesiones, métricas y experimentos.

Define contratos y modelos de datos con tipos estrictos.

Añade validación de entrada y tratamiento consistente de errores.

Crea pruebas para el registro de capacidades, normalización de opciones, generación de comandos, fórmulas de métricas y gestión de tareas.

Incluye pruebas de integración con archivos multimedia pequeños y generados legalmente.

El programa no debe congelarse durante la inspección o codificación.

Evita dependencias innecesarias y soluciones excesivamente abstractas que dificulten mantener el software.

La arquitectura debe ser extensible, pero el primer resultado tiene que ser utilizable.

## 13. Desarrollo por fases

La visión completa es ambiciosa. NO intentes construir todas las funcionalidades en una única ejecución antes de probar ninguna.

Organiza el desarrollo en hitos incrementales, cada uno con resultado ejecutable.

**Fase 1 — Fundación funcional:** crea el proyecto de escritorio, identidad visual inicial, layout profesional, sistema de paneles redimensionables, registro de herramientas, detección de FFmpeg/FFprobe, importación de archivos e inspector real de metadatos. Deja la aplicación arrancando correctamente.

**Fase 2 — Núcleo de operaciones:** añade descubrimiento de capacidades, generación de esquemas de opciones, controles dinámicos, validación, previsualización de comandos y ejecución real de unas pocas conversiones de imagen, audio y vídeo.

**Fase 3 — Análisis y comparación:** añade visores, comparación de imágenes, métricas verificadas, información de tamaños y visualización de errores.

**Fase 4 — Laboratorio experimental:** implementa cola de tareas, ejecuciones múltiples, almacenamiento de resultados, gráficos y exportación.

**Fase 5 — Experiencia académica:** incorpora experimentos guiados utilizables por el profesor.

**Fase 6 — Ampliación:** incorpora motores adicionales, opciones avanzadas, más códecs, instrumentos especializados y mejoras de empaquetado.

La arquitectura inicial debe tener en cuenta las fases futuras, sin implementar prematuramente todo su detalle.

## 14. Instrucciones específicas de interfaz y UX

Trabaja con criterio de diseño profesional.

Crea un sistema de diseño consistente para colores, espaciados, tipografías, iconografía, estados, tamaños y controles.

No construyas veinte componentes visualmente diferentes para hacer la misma función.

Prioriza visores amplios, paneles compactos, divisores sutiles, barras de herramientas densas y controles alineados.

El interfaz debe tener sensación de precisión industrial.

Quiero ver desde la primera fase una aplicación reconocible como Multimedia Engineer, no la plantilla predeterminada de Electron o Vite.

No necesito que esté llena de funcionalidades ficticias para parecer compleja. Prefiero un entorno visual excelente con tres módulos reales que un producto falso con cuarenta botones.

Si las capacidades todavía no están implementadas, indícalo claramente o no las muestres como funcionales.

## 15. Primera tarea: comienza ahora

Inspecciona el workspace actual.

Si el repositorio está vacío, inicializa el proyecto desde cero con una estructura profesional. Si ya contiene código, analízalo y reutiliza lo que sea adecuado.

Define brevemente una arquitectura inicial y crea documentación interna suficiente para mantener la coherencia del proyecto, incluyendo un `AGENTS.md` conciso con las principales reglas arquitectónicas, decisiones y convenciones del repositorio.

A continuación, **implementa realmente la Fase 1**.

El resultado inicial debe incluir una aplicación Electron que se pueda ejecutar, una interfaz oscura de workstation profesional, paneles redimensionables, un explorador de archivos o assets, importación de archivos multimedia, inspección real mediante FFprobe cuando esté disponible, presentación estructurada de propiedades, detección de herramientas instaladas, registro de capacidades inicial y manejo correcto de errores.

Si puedes completar esa fase y validarla satisfactoriamente, avanza a un primer flujo de procesamiento real de la Fase 2.

Ejecuta los comandos de instalación, comprobación de tipos, pruebas y arranque que permita el entorno. Corrige los errores encontrados.

No declares que algo funciona sin haberlo verificado. Si la ejecución gráfica no puede comprobarse, explica exactamente qué comprobaciones sí has realizado.

No destruyas archivos existentes ni sobrescribas trabajo previo sin necesidad.

Documenta cómo arrancar la aplicación y cómo instalar o configurar sus motores externos.

Al finalizar cada bloque de implementación, informa concisamente de qué has construido, qué has probado, qué falta y cuál es el siguiente incremento lógico.

**Importante:** no te detengas tras redactar un plan. Empieza a modificar el repositorio, construir la aplicación y verificar resultados.

## 16. Criterio final del producto

Multimedia Engineer debe convertirse en una auténtica estación de trabajo de ingeniería multimedia.

Su valor diferencial no será simplemente convertir archivos entre formatos, sino ofrecer profundidad técnica, introspección, control preciso, comparación científica, visualización avanzada y experimentación reproducible.

Quiero que un estudiante pueda aprender con ella, que un profesor pueda demostrar conceptos en clase y que un usuario avanzado pueda explorar las capacidades reales de sus herramientas multimedia.

**La filosofía central es: máxima potencia técnica, máxima extensibilidad, instrumentación rigurosa y una interfaz profesional generada dinámicamente a partir de capacidades reales.**

Empieza a construir esa base ahora.
