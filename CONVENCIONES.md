<!-- CONVENCIONES.md -->
# Convenciones del proyecto

## 1. Primera línea de cada archivo de código = su ruta

Todo archivo de código que se cree o se modifique debe empezar con un
comentario que indique su ruta relativa a la raíz del proyecto.

```ts
// src/services/disponibilidad.ts
```

- Va en la **primera línea**, antes de cualquier otra cosa (incluido `'use client'`
  y `'use server'`: los comentarios no rompen esas directivas).
- Usa el estilo de comentario del lenguaje: `//` en `.ts`, `.tsx`, `.js`, `.mjs`;
  `--` en `.sql`; `#` en `.py`/`.env`/`.yml`; `<!-- -->` en `.md`/`.html`.
- Excepción: los archivos `.json` y `.webmanifest` no admiten comentarios; ahí no se pone.
- Si el archivo se mueve o se renombra, se actualiza ese comentario.
- Rutas con paréntesis o corchetes se escriben tal cual:
  `// src/app/(public)/reserva-confirmada/[citaId]/page.tsx`

## 2. Entrega de cambios

Al entregar cambios se envían **solo los archivos modificados o nuevos**,
cada uno con su ruta (sin ZIP con todo el proyecto).
