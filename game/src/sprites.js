// Pixel-art sprites, drawn in code from string maps and baked once to offscreen
// canvases. Each character in a map names a colour in the sprite's palette;
// '.' is transparent. The bake scale keeps every pixel crisp (no smoothing).
//
// Art direction (enhanced pass): 3-4 tones per material, feather/wood/plaid
// separations drawn as darker pixels, warm rim light ('o') on the sun side
// (the low sun sits to the right), and a rich dark-brown outline baked around
// each silhouette. Canvas sizes are unchanged from the first pass so the
// renderer anchors and collision boxes stay exactly as tuned.

const TURKEY_PALETTE = {
  K: '#2e1c12', // ink outline
  D: '#3f2716', // deep shade: feather separations
  T: '#6b4226', // tail feather, dark
  t: '#a9713f', // tail feather, light
  G: '#e8d5a3', // tail feather tip
  B: '#8a5a33', // body
  b: '#c98a4b', // body light (shoulder, breast scallops, belly)
  W: '#5d3a1e', // wing (darker than the body so it reads as its own shape)
  w: '#3f2716', // wing separations
  H: '#93a7ba', // head (a real turkey's blue-grey)
  R: '#d94f3d', // wattle and snood
  Y: '#e8a33c', // beak
  y: '#c9822e', // beak shade
  E: '#ffffff', // eye white
  P: '#1c1410', // pupil
  L: '#d98a3c', // legs
  l: '#b06c2a', // leg shade
  o: '#f2b56b', // warm rim light on the sun side
};

// Side view, facing right: layered tail fan with cream tips and dark
// separations, scalloped breast, blue-grey head with snood and wattle.
const TURKEY_RUN_A = [
  '...G...G...G',
  '..GTG.GTG.GTG',
  '.GTtTGTtTGTtTG',
  'GTtDTtDTtDTtDTG.....HH',
  'TtDTtDTtDTtDTtT....HHHH',
  'TtDTtDTtDTtDTtT...HHHEPHR',
  '.TtDTtDTtDTtDT....HHHHHRYY',
  '.TtDTtDTtDTtDT...HHHRRRy',
  '..TtDTtDTtDTt....HHRR',
  '..TtDTtDTtDT....HHH',
  '....BBBBBBBBBBBBHH',
  '..BBBBBBBBBBbbbbbb',
  '.BBBBBBBBBBBBBBBBBo',
  '.BbWWWWWWWWWWWWBBo',
  '.BWWwWWwWWwWWWWBBo',
  '..BbBbBbBbBbBbBb',
  '..BBbBBbBBbBBbBB',
  '.....Ll........Ll',
];

const TURKEY_RUN_B = [
  '...G...G...G',
  '..GTG.GTG.GTG',
  '.GTtTGTtTGTtTG',
  'GTtDTtDTtDTtDTG.....HH',
  'TtDTtDTtDTtDTtT....HHHH',
  'TtDTtDTtDTtDTtT...HHHEPHR',
  '.TtDTtDTtDTtDT....HHHHHRYY',
  '.TtDTtDTtDTtDT...HHHRRRy',
  '..TtDTtDTtDTt....HHRR',
  '..TtDTtDTtDT....HHH',
  '....BBBBBBBBBBBBHH',
  '..BBBBBBBBBBbbbbbb',
  '.BBBBBBBBBBBBBBBBBo',
  '.BbWWWwWWwWWwWWBBo',
  '.BWWWWwWWwWWwWWBBo',
  '..BbBbBbBbBbBbBb',
  '..BBbBBbBBbBBbBB',
  '.......Ll....Ll',
];

// Airborne: wing lifted over the back, legs tucked trailing.
const TURKEY_JUMP = [
  '...G...G...G',
  '..GTG.GTG.GTG',
  '.GTtTGTtTGTtTG',
  'GTtDTtDTtDTtDTG.....HH',
  'TtDTtDTtDTtDTtT....HHHH',
  'TtDTtDTtDTtDTtT...HHHEPHR',
  '.TtDTtDTtDTtDT....HHHHHRYY',
  '.TtDTtDTtDTtDT...HHHRRRy',
  '..TtDTtDTtDTt....HHRR',
  '..TtDTtDTtDWWWW.HHH',
  '....BBBBBWWwWWwWHH',
  '..BBBBBBBBWwWWwWW',
  '.BBBBBBBBBBBBBBBBBo',
  '.BBBBBBBBBBBBBBBBBo',
  '.BBBBBBBBBBBBBBBBBo',
  '.BbBbBbBbBbBbBbBBo',
  '..BBbBBbBBbBBbBB',
  '.........LLLL',
];

// Ducking low under a knife: head tucked forward and down, body flattened.
const TURKEY_DUCK = [
  '...G...G...G',
  '..GTG.GTG.GTG',
  '.GTtTGTtTGTtTG',
  'GTtDTtDTtDTtDTG',
  'TtDTtDTtDTtDTtT',
  'TtDTtDTtDTtDTtT',
  '.TtDTtDTtDTtDT',
  '.TtDTtDTtDTtDT........HH',
  '..TtDTtDTtDTt......HHHH',
  '..TtDTtDTtDT.....HHHEPHR',
  '...BBBBBBBB.....HHHHHRYY',
  '..BBBBBBBBBBBBHHHRRRyy',
  '.BBBBBBBBBBBBBBBBBo',
  '.BbWWWWWWWWWWWWBBo',
  '.BWWwWWwWWwWWWWBBo',
  '..BbBbBbBbBbBbBb',
  '..BBbBBbBBbBBbBB',
  '.....Ll........Ll',
];

const FARMER_PALETTE = {
  K: '#2e1c12',
  S: '#e8c15a', // straw hat
  s: '#c99a3c', // hat shade
  b: '#8a5a33', // hat band, boot sole
  F: '#e8b48a', // face
  f: '#c98f5f', // face shade, nose
  m: '#8a5a3c', // mouth
  R: '#b0402f', // plaid shirt
  r: '#8a3226', // plaid shade
  q: '#d96a4f', // plaid light
  D: '#4a6b8a', // denim overalls
  d: '#3a5670', // denim shade, pocket
  e: '#6b8aad', // denim light
  B: '#4a3421', // boots
  N: '#7a4a26', // net hoop and handle
  n: '#d9c39a', // net mesh
  Y: '#e8a33c', // overall buttons
  E: '#ffffff',
  P: '#1c1410',
};

// Running right, net raised: plaid shirt, overall straps with buttons,
// hoop net with a checker mesh. Two leg positions.
const FARMER_RUN_A = [
  '.....SSSSSS......NNN..',
  '...SSSSSSSSSS...NnnnN.',
  '..SbbbbbbbbbbS.Nn.n.nN',
  '.....FFFFFF....N.n.n.N',
  '....fFFEPFF....Nn.n.nN',
  '....FFFFFFf.....NnnnN.',
  '.....Fmmf........NNN..',
  '...RDRRRDRR.....N.....',
  '..RqRqRqRqRRR..N......',
  '..RrYDDDYrR..FN.......',
  '...DDdddDD............',
  '...DDD.DDD............',
  '...DD...DD............',
  '..DD.....DD...........',
  '..BB......BB..........',
];

const FARMER_RUN_B = [
  '.....SSSSSS......NNN..',
  '...SSSSSSSSSS...NnnnN.',
  '..SbbbbbbbbbbS.Nn.n.nN',
  '.....FFFFFF....N.n.n.N',
  '....fFFEPFF....Nn.n.nN',
  '....FFFFFFf.....NnnnN.',
  '.....Fmmf........NNN..',
  '...RDRRRDRR.....N.....',
  '..RqRqRqRqRRR..N......',
  '..RrYDDDYrR..FN.......',
  '...DDdddDD............',
  '....DDDDD.............',
  '.....DDD..............',
  '....DD.DD.............',
  '...BB...BB............',
];

// Standing proud, net over one shoulder: the end-screen pose.
const FARMER_PROUD = [
  '.....SSSSSS......NNN..',
  '...SSSSSSSSSS...NnnnN.',
  '..SbbbbbbbbbbS.Nn.n.nN',
  '.....FFFFFF....N.n.n.N',
  '....fFFEPFF....Nn.n.nN',
  '....FFFFFFf.....NnnnN.',
  '.....Fmmf........NNN..',
  '...RDRRRDRR.....N.....',
  '..RqRqRqRqRRR..N......',
  '..RrYDDDYrR..FN.......',
  '...DDdddDD............',
  '...DDD.DDD............',
  '...DD...DD............',
  '...DD...DD............',
  '..BBB...BBB...........',
];

const WOOD_PALETTE = {
  K: '#2e1c12',
  W: '#9a6b3f',
  w: '#7a5230',
  L: '#b5854f',
};

// Fence panel: capped posts, two rails with grain streaks and nail heads.
const FENCE = [
  'WL..WL..WL..WL..',
  'WW..WW..WW..WW..',
  'WKWWWKWWWKWWWKWW',
  'WLLwLLLwLLLwLLLW',
  'WW..WW..WW..WW..',
  'Ww..WW..Ww..WW..',
  'WKWWWKWWWKWWWKWW',
  'WLLwLLLwLLLwLLLW',
  'WW..WW..WW..WW..',
  'WW..Ww..WW..Ww..',
  'WW..WW..WW..WW..',
  'Ww..WW..WW..WW..',
  'WW..WW..Ww..WW..',
  'WW..WW..WW..WW..',
  'ww..ww..ww..ww..',
  'ww..ww..ww..ww..',
];

const PUMPKIN_PALETTE = {
  K: '#2e1c12',
  O: '#e8743b',
  o: '#c95a2a',
  H: '#f2a541',
  S: '#5d7a3a',
  s: '#48602c',
};

// Ribbed pumpkin: alternating ridge tones, sun-side highlight, curly stem.
const PUMPKIN = [
  '.....Ss.....',
  '....SSsS....',
  '..OOOOOOOO..',
  '.OoOoOoOHOo.',
  'OoOoOoOoOHOo',
  'OoOoOoOoOHOo',
  'OoOoOoOoOHOo',
  '.OoOoOoOHOo.',
  '..OOOOOOOO..',
  '...oooooo...',
];

// Crate: solid planks, diagonal brace, two stacked-crate seams, corner nails.
const CRATES = [
  'WWWWWWWWWWWWWWWWWWW',
  'WKLLLLLLLLLLLLLLLKW',
  'WLwLLLLLLLLLLLLLwLW',
  'WLLwLLLLLLLLLLLwLLW',
  'WLLLwLLLLLLLLLwLLLW',
  'WLLLLwLLLLLLLwLLLLW',
  'WLwwwwwwwwwwwwwwwLW',
  'WLLLLLwLLLLLwLLLLLW',
  'WLLLLLLwLKLwLLLLLLW',
  'WLLLLLLLLwLLLLLLLLW',
  'WLLLLLLwLKLwLLLLLLW',
  'WLLLLLLwLLLwLLLLLLW',
  'WLwwwwwwwwwwwwwwwLW',
  'WLLLLwLLLLLLLwLLLLW',
  'WLLLwLLLLLLLLLwLLLW',
  'WLLwLLLLLLLLLLLwLLW',
  'WLwLLLLLLLLLLLLLwLW',
  'WKLLLLLLLLLLLLLLLKW',
  'WWWWWWWWWWWWWWWWWWW',
];

const OVEN_PALETTE = {
  K: '#241a20',
  S: '#5a5f6b', // steel
  s: '#434854', // steel shade
  L: '#8a8f9a', // steel light
  F: '#ff8a3c', // flame
  f: '#ffb37d', // flame light
  Y: '#ffd98a', // flame core
  R: '#d94f3d', // knob red
  r: '#a83a2c', // knob shade
  C: '#2e2a30', // chimney dark
};

// Oven: riveted steel, handled door, tongued flames, capped chimney.
const OVEN = [
  '..........CCCC..........',
  '...........CC...........',
  '...........CC...........',
  '..........CCCC..........',
  '.SSSSSSSSSSSSSSSSSSSSSS.',
  '.SLLLLLLLLLLLLLLLLLLLLS.',
  '.S.KKKKKKKKKKKKKKKKKK.S.',
  '.S.KFFFFFFFFFFFFFFFFK.S.',
  '.S.KFfFFYfFFFfFYFFFFK.S.',
  '.S.KFFfFFFFYFFfFFFFFK.S.',
  '.S.KFFFFFFFFFFFFFFFFK.S.',
  '.S.KKKKKKKKKKKKKKKKKK.S.',
  '.S..LLLLLLLLLLLLLLLL..S.',
  '.S..Rr.....Rr.....Rr..S.',
  '.S....................S.',
  '.SssssssssssssssssssssS.',
  '.SSSSSSSSSSSSSSSSSSSSSS.',
  '..SS................SS..',
  '..ss................ss..',
];

const KNIFE_PALETTE = {
  K: '#2e1c12',
  B: '#d9dee6', // blade
  b: '#aab2bf', // blade shade
  W: '#ffffff', // blade shine
  H: '#7a4a26', // handle
  h: '#5d3820',
  L: '#d9c39a', // rivets
};

// Carving knife: shine stripe along the blade, riveted wooden handle.
const KNIFE = [
  'WWBBBBBBBBBHHH..',
  'BBBBBBBBBBBLHHH.',
  '.bbbbbbbbbbhhh..',
  '..bbbbbbbbb.....',
];

const HAY_PALETTE = {
  K: '#2e1c12',
  S: '#e8c15a',
  s: '#c99a3c',
  D: '#a87c2e',
  T: '#8a5a33', // twine wrap
};

// Round bale: concentric straw rings with a twine band and loose strands.
const HAYBALE = [
  '....SSSSSSSS....',
  '..SSSSSSSSSSSS..',
  '.SSsSSSSSSsSSS..',
  '.SsSSSSSSSSsSS..',
  'SSsSSsDDsSSTsS..',
  'SSsSSsDDsSSTSS..',
  'SsSSSSsDDsSSTs..',
  'SsSSSSsDDsSSTs..',
  'SSsSSsDDsSSTSS..',
  'SSsSSsDDsSSTsS..',
  '.SsSSSSSSSSsSS..',
  '.SSsSSSSSSsSSS..',
  '..SSSSSSSSSSSS..',
  '....SSSSSSSS....',
];

const CORN_PALETTE = {
  K: '#2e1c12',
  Y: '#f2c94c',
  y: '#d9a832',
  S: '#f7ead1', // silk
  H: '#6b8f3f', // husk
  h: '#4f6e2e',
};

// Corn cob: chequered kernels, silk tuft, folded husk.
const CORN = [
  '...SS...',
  '..SYYS..',
  '..YyYY..',
  '.YyYyYy.',
  '.yYyYyY.',
  '.YyYyYy.',
  '.yYyYyY.',
  'HHYyYyHH',
  'HHHYYHHH',
  '.HHHHHH.',
  '..HhhH..',
  '...HH...',
];

const SCARECROW_PALETTE = {
  K: '#2e1c12',
  S: '#e8c15a', // straw hat
  s: '#c99a3c', // hat shade
  F: '#d9b06a', // burlap head
  f: '#b08a4a', // burlap shade
  E: '#1c1410', // button eyes
  R: '#b0402f', // plaid shirt
  r: '#8a3226', // plaid shade
  q: '#d96a4f', // plaid light
  W: '#9a6b3f', // wood post
  w: '#7a5230', // wood shade
  C: '#241a2e', // crow body
  c: '#4a3a5a', // crow light
  Y: '#e8a33c', // crow beak
  o: '#f2b56b', // rim light
};

// Scarecrow: straw hat, burlap head, plaid shirt on a post, crow on one arm.
const SCARECROW = [
  '.....SSSSSS.....',
  '...SSSSSSSSSS...',
  '..SssssssssssS..',
  '.....FFFFFF.....',
  '....FEFFFEF.....',
  '....FFFFFFf.....',
  '.....FFFF.......',
  '..RRRRRRRRRR....',
  '.RqRrRRRRRrRq...',
  '.RrRRRRRRRRrR.CC',
  'WWWWWWWWWWWWW.CcY',
  '.RrRRRRRRRRrR...',
  '..RRRRRRRRRR....',
  '.....WwwW.......',
  '.....WwwW.......',
  '.....WwwW.......',
  '.....WwwW.......',
  '....WWwwWW......',
  '...WWwwwwWW.....',
  '..WWwwWWwwWW....',
  '...WWwwwwWW.....',
  '.....WwwW.......',
  '.....WwwW.......',
  '....WWWWWW......',
  '...WWWWWWWW.....',
  '..WWWWWWWWWW....',
];

const BARREL_PALETTE = {
  K: '#2e1c12',
  W: '#9a6b3f',
  w: '#7a5230',
  L: '#b5854f',
  I: '#4a4a55', // iron ring
  i: '#2e2e36', // iron shade
  o: '#f2b56b', // rim light
};

// Three wooden barrels stacked in a pyramid with iron rings.
const BARRELS = [
  '.......WWWWWWWW.......',
  '......WLWWWWWWWo......',
  '......WWwWWWWWW.......',
  '.....IIIIIIIIIII......',
  '......WWWWWWWW........',
  '......WLWWWWWWo.......',
  '......WWwWWWWWW.......',
  '.....IIIIIIIIIII......',
  '......WWWWWWWW........',
  '......WWWWWWWW........',
  '...WWWWWWWW..WWWWWWWW...',
  '..WLWWWWWWo..WLWWWWWWo..',
  '..WWwWWWWWW..WWwWWWWWW..',
  '.IIIIIIIIII..IIIIIIIIII.',
  '..WWWWWWWW....WWWWWWWW..',
  '..WLWWWWWWo..WLWWWWWWo..',
  '..WWwWWWWWW..WWwWWWWWW..',
  '.IIIIIIIIII..IIIIIIIIII.',
  '..WWWWWWWW....WWWWWWWW..',
  '..WWWWWWWW....WWWWWWWW..',
];

const FEATHER_PALETTE = {
  K: '#2e1c12',
  W: '#f7ead1',
  w: '#d9c39a',
  S: '#a9713f',
};

// Feather: barbed vane with a central shaft.
const FEATHER = [
  '...WW..',
  '..WWwW.',
  '.WWwwW.',
  '.WwwwW.',
  'WWwwS..',
  'WwwS...',
  '.wS....',
  'S......',
];

/** Bake one string map into a canvas at `scale` screen pixels per map pixel.
 *  A dark outline is painted around the silhouette so sprites read as one
 *  shape against the sky. */
function bake(map, palette, scale) {
  const rows = map.length;
  const cols = Math.max(...map.map((row) => row.length));
  const canvas = document.createElement('canvas');
  canvas.width = cols * scale;
  canvas.height = rows * scale;
  const ctx = canvas.getContext('2d');
  const solid = (x, y) => x >= 0 && y >= 0 && y < rows && x < map[y].length && Boolean(palette[map[y][x]]);
  ctx.fillStyle = palette.K || '#241a2e';
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) {
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }
  for (let y = 0; y < rows; y += 1) {
    const row = map[y];
    for (let x = 0; x < row.length; x += 1) {
      const colour = palette[row[x]];
      if (colour) {
        ctx.fillStyle = colour;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }
  return canvas;
}

/** Bake every sprite the game draws. Called once at boot. */
export function createSprites() {
  return {
    turkeyRunA: bake(TURKEY_RUN_A, TURKEY_PALETTE, 4),
    turkeyRunB: bake(TURKEY_RUN_B, TURKEY_PALETTE, 4),
    turkeyJump: bake(TURKEY_JUMP, TURKEY_PALETTE, 4),
    turkeyDuck: bake(TURKEY_DUCK, TURKEY_PALETTE, 4),
    farmerRunA: bake(FARMER_RUN_A, FARMER_PALETTE, 6),
    farmerRunB: bake(FARMER_RUN_B, FARMER_PALETTE, 6),
    farmerProud: bake(FARMER_PROUD, FARMER_PALETTE, 6),
    fence: bake(FENCE, WOOD_PALETTE, 4),
    pumpkin: bake(PUMPKIN, PUMPKIN_PALETTE, 4),
    crates: bake(CRATES, WOOD_PALETTE, 4),
    oven: bake(OVEN, OVEN_PALETTE, 4),
    knife: bake(KNIFE, KNIFE_PALETTE, 4),
    haybale: bake(HAYBALE, HAY_PALETTE, 4),
    scarecrow: bake(SCARECROW, SCARECROW_PALETTE, 4),
    barrels: bake(BARRELS, BARREL_PALETTE, 4),
    corn: bake(CORN, CORN_PALETTE, 4),
    feather: bake(FEATHER, FEATHER_PALETTE, 4),
  };
}
