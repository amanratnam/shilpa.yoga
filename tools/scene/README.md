# The 3D setting

`build-scene.mjs` turns [Poly Haven](https://polyhaven.com) files (all CC0) into
the small versions in `public/models`. Download the 1K versions of these into one
folder, each in a subfolder of its own name:

- Skies (`.hdr`): `qwantani_dawn_puresky`, `kloofendal_48d_partly_cloudy_puresky`,
  `belfast_sunset_puresky`, `qwantani_night_puresky`
- Surfaces (glTF): `wood_floor_deck`, `beige_wall_001`
- Plants (glTF): `calathea_orbifolia_01`, `anthurium_botany_01`, `fern_02`,
  `pachira_aquatica_01`

Then run `node tools/scene/build-scene.mjs <folder>`.
