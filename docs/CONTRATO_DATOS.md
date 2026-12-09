# Contrato de datos de la web · temporada 2026-27

Este documento lo comparten Claude y Codex. Dice qué datos hay, de dónde salen y quién toca qué.
No se publica en la web (está en `.assetsignore`).

## De dónde salen los datos

```
FEB (baloncestoenvivo.feb.es)
  └─ CONTROL TOTAL/00_SISTEMA/scripts/liga_feb.py      descarga calendario y box scores del grupo D-A
       └─ CONTROL TOTAL/00_SISTEMA/scripts/web_datos_feb.py   escribe data/*.json de esta web
```

`web_datos_feb.py` se ejecuta en el Mac del club. **Los archivos marcados como «generado» no se
editan a mano**: la siguiente ejecución los sobrescribe. Si hace falta cambiar algo de ellos, se
cambia el generador.

| Archivo | Origen | Lo leen |
|---|---|---|
| `data/partidos.json` | **generado** | index.html, primer-equipo.html, equipo/, app/ |
| `data/boxscores.json` | **generado** | (nuevo) ficha de partido |
| `data/estadisticas.json` | **generado** | (nuevo) estadísticas del primer equipo, líderes |
| `data/plantilla.json` | a mano + generado | primer-equipo.html, equipo/, app/ |
| `data/liga.json` | **generado** | liga.html (todos los partidos del grupo, clasificación con forma/casa/fuera) |
| `data/fotos.json` | **generado** | index, partido, cronica, galeria (solo fotos aprobadas) |
| `data/cronicas.json` | generado + a mano | cronica.html, primer-equipo, partido (las `auto: true` se rehacen solas) |
| `data/noticias.json` | generado + a mano | index, primer-equipo, app (las `auto: true` salen de las crónicas) |
| `data/noticias.json`, `cronicas.json` | a mano | index, primer-equipo, cronica.html, app/ |
| `data/cantera.json`, `categorias.json`, `tienda.json`, `apoyo.json` | a mano | varias |

En `plantilla.json` el generador **solo** escribe `pj`, `ppg`, `rpg`, `apg`, `statsDetalle` y
`temporadaStats`. Ficha, foto, posición, trayectoria y `num` (dorsal) son de la web.

## partidos.json (generado)

Mismo formato que ya usaban las páginas, con campos nuevos. Nada que existía ha cambiado de nombre.

```jsonc
{
  "temporada": "2026-27", "grupo": "Grupo D-A", "competicion": "Tercera FEB",
  "actualizado": "2026-12-08T22:50",           // NUEVO: cuándo se generó
  "partidos": [{
    "id": 1,                                    // orden en nuestro calendario (1..24)
    "idFeb": "2536492",                         // NUEVO: id del partido en la FEB (clave de boxscores.json)
    "jornada": 2,
    "fecha": "10/10/2026", "hora": "18:00",     // de la ficha oficial de la FEB
    "local": "Melilla Ciudad del Deporte Enrique Soler", "visitante": "La Cartonera Lucentina · Coto · Lucena",
    "pabellon": "Pabellón Guillermo García Pezzi",
    "localidad": "Melilla",                     // NUEVO
    "estado": "jugado",                         // "jugado" | "pendiente"
    "resultado": { "local": 104, "visitante": 54 },   // null si pendiente
    "cuartos": [[34, 9], [18, 14], [26, 20], [26, 11]], // NUEVO: [local, visitante] por cuarto (y prórrogas)
    "boxscore": true,                           // NUEVO: hay estadística en boxscores.json
    "casa": true                                // NUEVO: jugamos en casa
  }],
  "clasificacion": [{
    "pos": 5, "equipo": "…", "pj": 9, "g": 5, "p": 4, "pts": 14,
    "pf": 751, "pc": 658, "dif": 93,            // NUEVOS
    "zona": "normal", "local": true             // local = true solo en nuestra fila
  }]
}
```

Jornadas 1 y 14: descansamos (no hay partido nuestro).
Clasificación: puntos FEB (2 victoria, 1 derrota); empate → enfrentamientos directos, luego diferencia.

## boxscores.json (generado)

```jsonc
{ "actualizado": "…", "partidos": { "<idFeb>": {
    "idFeb": "2536492", "jornada": 2, "cuartos": [[34, 9], …],
    "local":     { "nombre": "…", "pts": 104, "nuestro": true,  "jugadores": [JUGADOR, …] },
    "visitante": { "nombre": "…", "pts": 54,  "nuestro": false, "jugadores": [JUGADOR, …] }
}}}
// JUGADOR = { dorsal, nombre, titular, min, pts, t2:[anotados,intentados], t3:[…], tl:[…],
//             ro, rd, reb, ast, rob, per, tap, fc, val, mm }
```

## estadisticas.json (generado)

```jsonc
{ "actualizado": "…", "fuente": "FEB · baloncestoenvivo.feb.es",
  "equipo": { "pos", "pj", "g", "p", "pf", "pc", "ppg", "oppg",
              "ritmo", "ortg", "drtg", "net", "efg", "t3p", "ftp",   // avanzadas (liga_feb)
              "ultimos5": ["P","G","G","P","G"] },                    // del más antiguo al más reciente
  "jugadores": [{ "nombre", "dorsal", "pj", "titular", "mpg", "ppg", "rpg", "apg", "spg", "bpg", "topg",
                  "valpg", "mas_menos", "tot": {pts,reb,ast,rob,tap,val},
                  "t2", "t3", "tl", "tc", "t2p", "t3p", "tlp", "tcp",       // [anotados,intentados] y %
                  "log": [{ "j", "idFeb", "rival", "casa", "min", "pts", "reb", "ast", "val" }] }],
  "lideres": { "pts"|"reb"|"ast"|"val"|"rob"|"tap"|"t3p": [{ "nombre", "equipo", "nuestro", "valor", "pj", "detalle"? }] }
}
```

`jugadores` incluye a quien ha jugado aunque no esté en la plantilla (p. ej. vinculados de la cantera).
Líderes: mínimo la mitad de los partidos de su equipo; triples, además, 2 intentos por partido.

## Reglas para quien toque las páginas

- No duplicar datos: las páginas leen `data/*.json`; nada de escribir resultados o plantilla en el HTML.
- Nombre del primer equipo: **Melilla Ciudad del Deporte Enrique Soler**. «CD Enrique Soler» es el club.
- Plantilla 2026-27 (dorsal): 1 Farid Chekri, 4 Ednilson Andrade, 7 Faris Chekri, 9 Wasim El Otmani,
  10 Sergio Curbelo, 12 Tomás Liberatore, 13 Javi Bosch, 15 Manuel Crujeiras, 18 Miracle Bamadu,
  43 Juan Martín, 55 Mario Gámez. Demba Sheriff, Álvaro Bonnemaison, Jose Navas y Christian Olivares
  ya no están: no deben salir en ningún sitio.
- Al tocar la app (`app/`): subir `?v=N` en `app/index.html` y `CACHE` en `app/sw.js`. En la web,
  subir `CACHE_NAME` de `sw.js` si cambian css/js propios.
- Datos que no tengamos se marcan PENDIENTE; no se inventan.
- La web la ven menores: sin datos personales (NIF, teléfonos de particulares, fechas de nacimiento).

## Fotos (desde 09/12/2026)

- **Retratos** del Media Day 2026-27 en `jugadores/2026-27/<dorsal>.jpg|webp` (medio cuerpo, 800×1000) y
  `<dorsal>-entero.jpg|webp` (cuerpo entero). `plantilla.json` → `foto` y `fotoEntera`.
- **Fotos de partido**: `fotos.json` solo publica las que estén en
  `CONTROL TOTAL/00_SISTEMA/config/web_fotos_aprobadas.json` (revisadas a mano: acción de juego y
  jugadores del primer equipo; **nunca animadoras ni público infantil**). De los álbumes sin revisar
  solo se enlaza el álbum de Flickr. Para añadir fotos de un partido nuevo: mirar las hojas de contactos
  del gabinete y apuntar sus números en ese archivo.
- **Portada**: `galeria/2026-27/*.jpg|webp` (6 fotos de acción aprobadas).
- El Media Day no se publica como galería (en la foto de grupo aparece un vinculado que podría ser menor).

## Páginas nuevas (09/12/2026)

- `liga.html` — resultados por jornada, clasificación completa y líderes del grupo.
- `jugador.html?d=<dorsal>` — perfil de jugador (Codex).
- `partido.html` — ampliada con protagonistas, comparativa de equipos, fotos y enlace a la crónica.
