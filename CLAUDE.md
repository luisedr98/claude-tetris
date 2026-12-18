# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Idioma

Responde siempre en español en este repositorio: respuestas al usuario, explicaciones, mensajes de commit y textos de PR.

## Proyecto

Tetris en JavaScript vanilla sobre HTML5 Canvas. Sin dependencias, sin `package.json`, sin build, sin linter y sin tests. Los textos de la interfaz y el README están en español; mantén en español los textos que ve el usuario.

## Ejecutar

Cualquier servidor estático y luego abrir `http://localhost:8000`:

```bash
python3 -m http.server 8000
```

También funciona abrir `index.html` directamente.

## Arquitectura

Tres archivos: `index.html` (DOM + dos canvas + overlay), `style.css` y `game.js` (toda la lógica, script global con `'use strict'`, sin módulos).

Puntos clave de `game.js` que abarcan varias funciones:

- **El estado son variables `let` globales del módulo** (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `animId`…), todas reiniciadas en `init()`. `init()` es además el handler de reinicio.
- **El tablero** es una matriz `ROWS × COLS` con `0` o un índice de color 1–7. **Las formas de las piezas** en `PIECES` guardan su propio índice de tipo como valor de celda, así que cada celda sirve también como índice en `COLORS`; `merge()` copia esos valores directamente al tablero. Para añadir una pieza hay que agregarla en `PIECES` y en `COLORS` con el mismo índice y actualizar el `* 7` de `randomPiece()`.
- **`collide(shape, x, y)`** es la única fuente de verdad para el movimiento, la rotación (`tryRotate` prueba desplazamientos de 0, ±1 y ±2 columnas), la pieza fantasma (`ghostY`) y la detección de game over en `spawn()`. Se permiten celdas con `y < 0` (por encima del tablero).
- **Fijado de pieza**: `lockPiece()` → `merge()` → `clearLines()` (actualiza líneas, puntuación, nivel y `dropInterval`) → `spawn()`. La gravedad en `loop()`, `softDrop()` y `hardDrop()` terminan todas aquí.
- **El game loop** usa `requestAnimationFrame` con un acumulador de tiempo `dropAccum`. La pausa y el game over lo detienen con `cancelAnimationFrame(animId)`; al reanudar se reinicia `lastTime` y se vuelve a llamar a `loop()`.
- **El renderizado** redibuja todo en cada frame en `draw()`; la vista previa de la siguiente pieza (`drawNext`) solo se redibuja en `spawn()`. Las actualizaciones del HUD en el DOM pasan por `updateHUD()`.

Si cambias `COLS`, `ROWS` o `BLOCK`, actualiza también `width`/`height` del `<canvas id="board">` en `index.html` (`COLS*BLOCK` × `ROWS*BLOCK`).
