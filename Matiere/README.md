# Matière

Unreal-style material graph editor in the browser: build procedural PBR textures with nodes, preview them on 3D shapes (or your own mesh), and export every map.

**[▶ Run it](https://antoinefortin.github.io/Aideas/Matiere/)** — or just download `index.html` and open it; it's one self-contained file (three.js included), no server, no network.

- ~90 nodes: tileable noises (Perlin, Voronoi…), patterns (bricks, hexagons, tile sampler, scratches, wood, marble, weave), math, colour ramps, blend modes, filters (normal from height, AO, curvature, blur, slope blur), UV warps, and a Custom GLSL node.
- Import your own textures (drop or paste on the graph) and meshes (.glb / .gltf / .obj).
- Export Base Color, Normal (DirectX / OpenGL), ORM, Roughness, Metallic, AO, 16-bit Height, Emissive, Opacity up to 4096², as a ZIP — optionally with a Python script that builds the material in Unreal Engine 5.
- Starter templates: Old Bricks, Rusty Metal Plate, Marble Tiles, Lava Rock, Wood Planks.

Every node runs as a GPU pass (WebGL2), so edits update live. All generators tile seamlessly.
