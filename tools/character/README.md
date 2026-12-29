# The 3D guide

`build-yogini.mjs` generates `public/models/yogini.glb` for desktops and, with
`--low`, `yogini-lite.glb` for phones. They ship as they are; you only need this
to change her proportions, outfit, hair or face. The face is sculpted in
`headSdf`, from simple rounded forms.

Put these files from [makehumancommunity/makehuman](https://github.com/makehumancommunity/makehuman)
(`makehuman/data/`, released CC0 1.0) in one folder:

- `3dobjs/base.obj`, `rigs/default.mhskel`, `rigs/default_weights.mhw`
- `targets/macrodetails/`: `caucasian-`, `asian-` and `african-female-young.target`,
  `universal-female-young-averagemuscle-averageweight.target` and `…-minweight.target`
- `targets/macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target`

Then run `node tools/character/build-yogini.mjs <folder>`.

Poses live in `components/journey/engine/poses.ts`, and the order they play in
is `components/journey/engine/flows.ts`. The stills in `public/images/guide`
are renders of the same model.
