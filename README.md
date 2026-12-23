# TOBI Technologies

Static website for [tobi-technologies.com](https://tobi-technologies.com/). Run a local HTTP server from the repository root so the browser can fetch the point data.

```sh
python3 -m http.server 8734 --bind 127.0.0.1
```

Open [the local preview](http://127.0.0.1:8734/). No build step or external runtime dependencies are required.

## Hero animation

The profile assembles from particles on first load. All four shapes use the same point renderer, including when stationary. The four selectors show the human profile, earbud, ring and AI chip. Selecting a shape stops automatic cycling. The play button starts it again. With reduced motion enabled, visitors can switch shapes without animation.

`points.js` uploads `assets/points.bin` to WebGL 2 once and interpolates between two sets of surface samples in one draw call. It requests frames only during visible transitions. The canvas is capped at 1200 pixels per side. A static portrait loads only if WebGL 2 or the data file is unavailable, or if the browser reports data saver mode.

The binary contains four consecutive sets of 24,576 points in selector order. Each little-endian 32-bit word stores X in bits 0–9, Y in bits 10–19, depth in bits 20–25 and brightness in bits 26–31. Coordinates and brightness are normalized to [0, 1]. Depth is centered at 0.5. Samples are sorted by corresponding spatial partitions so that nearby points travel together. Only the visible surface samples are needed at runtime.
