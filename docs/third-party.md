# Motores, dependencias y distribución

Las versiones exactas npm están fijadas en `package-lock.json`. Las dependencias directas de la interfaz React, React DOM, react-resizable-panels y Zod declaran MIT. Lucide declara ISC. Electron declara MIT e incluye Chromium y otros componentes. El paquete Windows generado conserva `LICENSE.electron.txt` y `LICENSES.chromium.html`. La revisión del lockfile encontró licencias adicionales entre las dependencias transitivas y de desarrollo. Para una distribución pública del ejecutable hay que consolidar los avisos aplicables a todos los componentes incluidos.

El repositorio carece de una licencia del proyecto. La decisión sobre los permisos para el código propio corresponde a su autor antes de publicar un snapshot.

FFmpeg es un programa externo opcional, **no un binario redistribuido en Git ni en el paquete**. [FFmpeg explica las condiciones LGPL/GPL de las distintas compilaciones](https://ffmpeg.org/legal.html). No todas sus builds tienen la misma licencia ni los mismos componentes.

En esta validación se descargó la build Windows de [Gyan](https://www.gyan.dev/ffmpeg/builds/) enlazada desde la página de descargas de FFmpeg:

- `ffmpeg-9.0.2-essentials_build`
- SHA-256 del archivo 7z: `4705843ccaaf54257c16ad90f3e952ece33c17df964ecf7bfdbb0f49c7171077`
- Verificada contra el checksum publicado por el proveedor.
- Configuración observada con `--enable-gpl --enable-version3` y librerías adicionales.
- Binarios y sus archivos de licencia/origen permanecen en `tools/ffmpeg/` para uso local.

Para incluir motores en una futura distribución será necesario revisar esa build exacta, obligaciones de licencia, avisos, disponibilidad del código fuente y posibles requisitos de patentes según el uso y jurisdicción. El script de descarga local no cambia estas condiciones.

Los fixtures se generan matemáticamente por el proyecto con señales propias y filtros `lavfi`. Las capturas y la animación del README se hicieron con esos medios o con patrones sintéticos de las pruebas, desde Electron. La cabecera SVG es propia y `scripts/create-icon.py` reproduce los dos iconos de aplicación byte a byte. El funcionamiento de la aplicación es local.
