# Map backdrops (optional)

Each board's scenery is drawn by `src/client/components/Scenery.tsx`. To use your own painting
instead, save a **track-free** 16:9 image here named after the map (`asteroid.png`, `avalanche.png`,
`kitchen.png`, `reef.png`, `carnival.png`, `foundry.png` or `classic.png`, about 1600 × 900).
The game draws the track, tiles and labels on top of it. The track's path is in `src/client/mapArt.ts`.
