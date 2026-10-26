"""Rebuild committed app icons using only the Python standard library (not a runtime requirement)."""
import struct
import zlib
from pathlib import Path

root = Path(__file__).resolve().parent.parent
size = 256
bars = [(48, 100, 55), (80, 72, 111), (112, 45, 165), (144, 84, 87), (176, 62, 131), (208, 108, 39)]
pixels = bytearray()
for y in range(size):
    pixels.append(0)
    for x in range(size):
        color = (23, 33, 41, 255)
        if x < 4 or y < 4 or x >= size-4 or y >= size-4:
            color = (53, 91, 105, 255)
        if any(abs(x - center) <= 5 and top <= y < top + height for center, top, height in bars):
            color = (67, 201, 218, 255)
        pixels.extend(color)

def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(pixels)) + chunk(b'IEND', b'')
(root / 'build').mkdir(exist_ok=True)
(root / 'src/renderer/public').mkdir(exist_ok=True)
(root / 'src/renderer/public/icon.png').write_bytes(png)
ico = struct.pack('<HHH', 0, 1, 1) + struct.pack('<BBBBHHII', 0, 0, 0, 0, 1, 32, len(png), 22) + png
(root / 'build/icon.ico').write_bytes(ico)
