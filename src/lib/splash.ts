// src/lib/splash.ts
// ============================================================
// Pantallas de arranque de iPhone (apple-touch-startup-image).
// Al abrir la app desde el ícono, iOS muestra primero esta imagen en lugar
// de una pantalla negra mientras llega la página. Las imágenes están en
// public/splash/ (una por tamaño de iPhone). iOS las lee al AÑADIR la app a
// inicio: hay que borrar el ícono y volver a añadirlo para verlas.
// ============================================================

// [ancho CSS, alto CSS, densidad de píxeles]
const TAMANOS: [number, number, number][] = [
  [440, 956, 3], // iPhone 16 Pro Max
  [430, 932, 3], // 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus
  [428, 926, 3], // 12 Pro Max / 13 Pro Max / 14 Plus
  [414, 896, 3], // XS Max / 11 Pro Max
  [414, 896, 2], // XR / 11
  [402, 874, 3], // 16 Pro
  [393, 852, 3], // 14 Pro / 15 / 15 Pro / 16
  [390, 844, 3], // 12 / 13 / 14
  [375, 812, 3], // X / XS / 11 Pro / 12 mini / 13 mini
  [375, 667, 2], // 8 / SE 2 y 3
]

export function startupImages(prefijo: 'cliente' | 'admin') {
  return TAMANOS.map(([w, h, d]) => ({
    url: `/splash/${prefijo}-${w * d}x${h * d}.png`,
    media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)`,
  }))
}
