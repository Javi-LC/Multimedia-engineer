# Motores, dependencias y distribución

Las versiones exactas npm están fijadas en `package-lock.json`. Electron incluye Chromium y componentes de terceros; los avisos y licencias se conservan al empaquetar. React, Vite, Zod, react-resizable-panels y Lucide tienen sus licencias en sus paquetes; la iconografía Lucide está sujeta a ISC. Antes de una distribución pública hay que recopilar y revisar los avisos correspondientes a las versiones efectivas.

FFmpeg es un programa externo opcional, **no un binario redistribuido en Git ni en el paquete**. [FFmpeg explica las condiciones LGPL/GPL de las distintas compilaciones](https://ffmpeg.org/legal.html). No todas sus builds tienen la misma licencia ni los mismos componentes.

En esta validación se descargó la build Windows de [Gyan](https://www.gyan.dev/ffmpeg/builds/) enlazada desde la página de descargas de FFmpeg:

- `ffmpeg-9.0.2-essentials_build`
- SHA-256 del archivo 7z: `4705843ccaaf54257c16ad90f3e952ece33c17df964ecf7bfdbb0f49c7171077`
- Verificada contra el checksum publicado por el proveedor.
- Configuración observada con `--enable-gpl --enable-version3` y librerías adicionales.
- Binarios y sus archivos de licencia/origen permanecen en `tools/ffmpeg/` para uso local.

Para incluir motores en una futura distribución será necesario revisar esa build exacta, obligaciones de licencia, avisos, disponibilidad del código fuente y posibles requisitos de patentes según el uso y jurisdicción. El script de descarga local no cambia estas condiciones.

Los fixtures se generan matemáticamente por el proyecto (señales y filtros `lavfi`), sin contenido audiovisual de terceros. No se utilizan servicios remotos ni APIs de pago en el funcionamiento de la aplicación.
