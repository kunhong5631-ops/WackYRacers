# Tile pictures

Drop a picture named after the tile into this folder (`<tileKind>.png`, `.webp`, `.jpg` or `.svg`)
and the board, the track key and the vote cards use it automatically. A square image with a
transparent background works best (about 256 × 256).

`mystery.png` is the mystery box on every map without its own version (see below). It, `jetStream`, `kelp`, `bubble`, `clam`, `jellyfish`, `geyser`,
`chest` and `turtle` are the new hand-drawn icons. The other pictures were
cut out of the reference map art. Replace any of them by saving a new file with the same name.

Tiles that still show a placeholder (no picture yet):

| Map | File names |
|---|---|
| Zero-G Asteroid Belt | `starShard.png` |
| Avalanche Ridge | `blizzard.png` |

Every tile's file name is its key in `TILE_INFO` (src/shared/maps.ts).
Rock, star and arrow are drawn by the game itself.

The Zero-G Asteroid Belt pictures are the new hand-drawn icons, not cut-outs from the reference art.
So are the Avalanche Ridge pictures, except `scree`, which is still a cut-out,
and the Chaos Kitchen Counter pictures, except `honey` and `toaster`.
On Clockwork Carnival, `pie`, `trapdoor`, `toll` and `prize` are still cut-outs; on Magma Foundry, `steam`, `minecart` and `goldVein` are.

To give one map its own version of a mystery box picture, add the map's id: `mystery-asteroid.png` is the space map's mystery box,
and `-avalanche`, `-kitchen`, `-carnival` and `-foundry` do the same for the glacier, kitchen, carnival and magma maps.

Preview your pictures on every board at http://localhost:5173/?gallery (dev server only).
