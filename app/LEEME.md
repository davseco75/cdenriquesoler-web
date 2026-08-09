# App de la afición · CD Enrique Soler

PWA instalable en `/app/`. Vive dentro de la web del club y **lee los mismos
`data/*.json` que la web**: no tiene datos propios.

> Esto es lo importante: **no hay nada que actualizar aquí**. Cambias el JSON de
> la web, y la app cambia sola en cuanto el aficionado la vuelve a abrir.

## De dónde saca cada cosa

| En la app | Sale de |
|---|---|
| Próximo partido, cuenta atrás, calendario, clasificación | `data/partidos.json` |
| Plantilla, fichas de jugador, líderes, comparador, cuerpo técnico | `data/plantilla.json` |
| Noticias | `data/noticias.json` |
| Crónicas (dentro de la ficha de cada partido) | `data/cronicas.json` |
| Cantera (17 equipos) | `data/cantera.json` |
| Categorías y años de nacimiento | `data/categorias.json` |
| Abonos, Bizum, Fila 0, WhatsApp | `data/apoyo.json` |
| Tienda | `data/tienda.json` |
| Fotos de jugador | `jugadores/` |
| Galería y fotos de noticias | `galeria/` |

## Cosas que conviene saber

- **Las noticias usan la foto de acción, no el cartel.** De
  `galeria/renovacion-mario-gamez.jpg` la app deduce
  `galeria/mario-gamez-accion.jpg`, porque los carteles son verticales y se
  recortan mal en una tarjeta ancha. Si no existe la de acción, cae al cartel
  solo. El cartel sí se usa a pantalla completa al abrir la noticia.
- **Jugador sin foto** → sale un monograma con sus iniciales sobre azul marino.
  No se rompe nada. Pendientes de retrato: Tomás, Wasim, Javi, y de todo:
  Jose Navas, Christian Olivares, Ednilson Andrade.
- **Jugador sin `pj`** → la app lo marca como «NUEVO» y no inventa promedios.
- **Partido sin `hora`** → muestra «s/h» y, al añadirlo al calendario, lo mete
  como evento de día completo. Nunca inventa una hora que luego suene mal.
- **Primer equipo**: la app detecta «nuestro» equipo buscando `enrique soler`
  en el nombre, así que funciona con «Melilla Ciudad del Deporte Enrique Soler».

## Al tocar el código de la app

Dos cosas, siempre las dos:

1. Subir el `?v=N` de `app.css` / `app.js` en `index.html`.
2. Subir `CACHE` en `app/sw.js` (`ces-fan-vN`).

Si no, quien la tenga instalada seguirá viendo la versión anterior.

## Estrategias del service worker (a propósito distintas)

- **html/css/js de la app** → red primero. Un cambio de diseño llega siempre.
- **`data/*.json`** → red primero con respaldo en caché. Calendario fresco,
  pero se ve sin cobertura.
- **imágenes** → caché primero. Nombres estables y pesadas.

Además la app guarda una copia de los JSON en `localStorage`
(`ces.datos.v1`), **fusionando** en vez de reemplazar: una carga a medias por
mala cobertura no puede dejar la app medio vacía.

## Probar en local

```bash
python3 -m http.server 3456 --directory /Users/davidaserraf/cdenriquesoler-web
```

Y abrir <http://localhost:3456/app/>. Al cambiar ficheros, limpiar service
worker y cachés antes de recargar.

## Publicar

Va con la web: commit + Push desde GitHub Desktop y Netlify la publica en
1-2 minutos en `cdenriquesoler.com/app/`. Ya tiene reglas propias en
`netlify.toml` (su sw sin caché, y `noindex` para no duplicar contenido de
`primer-equipo.html` en Google).
