import { bake, commons } from './atlas.mjs'

const maps = [
  [
    'brick_wall_001',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brick_wall_001/brick_wall_001_diffuse_1k.jpg',
    '6a1233ec0186703de830354d89f122991e61e67fb67e0846c7eaf6c5aefea902',
  ],
  [
    'concrete_tile_facade',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_tile_facade/concrete_tile_facade_diff_1k.jpg',
    '5ee9dbcaf3351b3d8193a5bd9e024adb484a078a60acf90eb240f7aaae1b53cd',
  ],
  [
    'corrugated_iron_02',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/corrugated_iron_02/corrugated_iron_02_diff_1k.jpg',
    '7a7b43099d015c1b08ebb175da5965caeae44b86de65a727b3fffa20a7c69a93',
  ],
  [
    'painted_concrete',
    'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_concrete/painted_concrete_diff_1k.jpg',
    'eac7181921fdafb99aa46be75b664b32387c203e11e11b69ef352ad2aaae1203',
  ],
]
await bake(
  'wall-materials',
  maps.map(([name, url, sha]) => ({
    name,
    url,
    sha,
    reference: [1024, 1024],
    points: [
      [0, 0],
      [1023, 0],
      [1023, 1023],
      [0, 1023],
    ],
  })),
)

await bake('neighborhood', [
  {
    name: 'acrovista',
    url: commons + '5/53/Seocho-dong_Acrovista_20181123_140840.jpg',
    sha: '4a892daacd904de738a5f23d725c3550065c760f8dc42407fdfd8e8088661241',
    reference: [315, 560],
    points: [
      [161, 234],
      [236, 249],
      [248, 346],
      [169, 337],
    ],
  },
  {
    name: 'seocho-street',
    url: commons + '2/2c/Seocho-dong%2C_Seoul.jpg',
    sha: '79210437acec44356e7f109a66337ee2bb3093edddc670ce5dcee5b43a12fe01',
    reference: [600, 450],
    points: [
      [139, 45],
      [207, 45],
      [207, 143],
      [139, 143],
    ],
  },
  {
    name: 'court',
    url: commons + 'c/c0/Supreme_Court_of_Korea_%282020%29.jpg',
    sha: '3a8d2be0e9cdd173af8d1337e42b514fea749999dcb1e9127bd1fd42cfe32cda',
    reference: [1600, 1099],
    points: [
      [678, 284],
      [900, 284],
      [900, 476],
      [678, 476],
    ],
  },
  {
    name: 'gt-east',
    url: commons + 'b/be/Seocho_Garak_Tower_East.jpg',
    sha: '2cd839769a25247c80ff366a850ad51be9453cc62af380dbeee55b882360a1cf',
    reference: [450, 600],
    points: [
      [171, 110],
      [270, 96],
      [268, 203],
      [164, 217],
    ],
  },
])
