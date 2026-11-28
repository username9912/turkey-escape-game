// Pixel-art sprites, drawn in code from string maps and baked once to offscreen
// canvases. Each character in a map names a colour in the sprite's palette;
// '.' is transparent. The bake scale keeps every pixel crisp (no smoothing).

const TURKEY_PALETTE = {
  K: '#3b2314', // ink outline
  T: '#6b4226', // tail feather, dark
  t: '#a9713f', // tail feather, light
  G: '#e8d5a3', // tail feather tip
  B: '#8a5a33', // body
  b: '#c98a4b', // body highlight
  W: '#6e4525', // wing
  H: '#93a7ba', // head (a real turkey's blue-grey)
  R: '#d94f3d', // wattle and snood
  Y: '#e8a33c', // beak
  E: '#ffffff', // eye white
  P: '#1c1410', // pupil
  L: '#d98a3c', // legs
};

// Side view, facing right. Tail fan at the rear, head up front.
const TURKEY_RUN_A = [
  '....G.......................',
  '...GTG......................',
  '..GTtTG..........HHH........',
  '.GTttttTG.......HHHHH.......',
  'GTtBBBBBtTG....HHHHEPH......',
  'GTtBBBBBBtTG..HHHHHPHHY.....',
  '.TBBBBBBBBBT.HHHHHHHHYY.....',
  '.BBBBBBBBBb..HRRR...........',
  '..BBBBBBBBb...RR............',
  '..bBWWWWBb..................',
  '..bBWWWWBb..................',
  '...bWWWWb...................',
  '....bbbb....................',
  '.....L......................',
  '....L.L.....................',
  '...LL..LL...................',
];

const TURKEY_RUN_B = [
  '....G.......................',
  '...GTG......................',
  '..GTtTG..........HHH........',
  '.GTttttTG.......HHHHH.......',
  'GTtBBBBBtTG....HHHHEPH......',
  'GTtBBBBBBtTG..HHHHHPHHY.....',
  '.TBBBBBBBBBT.HHHHHHHHYY.....',
  '.BBBBBBBBBb..HRRR...........',
  '..BBBBBBBBb...RR............',
  '..bBWWWWBb..................',
  '..bBWWWWBb..................',
  '...bWWWWb...................',
  '....bbbb....................',
  '......LL....................',
  '.....L..L...................',
  '....LL...LL.................',
];

// Airborne: legs tucked, wing raised.
const TURKEY_JUMP = [
  '....G..........WW...........',
  '...GTG........WWWW..........',
  '..GTtTG......WWWW....HHH....',
  '.GTttttTG....WWW....HHHHH...',
  'GTtBBBBBtTG..WW....HHHHEPH..',
  'GTtBBBBBBtTG......HHHHHPHHY.',
  '.TBBBBBBBBBT.....HHHHHHHHYY.',
  '.BBBBBBBBBb......HRRR.......',
  '..BBBBBBBBb.......RR........',
  '..bBBBBBBb..................',
  '...bbbbbb...................',
  '....LL.LL...................',
];

// Ducking low under a knife: head tucked, body flattened.
const TURKEY_DUCK = [
  '....G.......................',
  '...GTG......................',
  '..GTtTG.....................',
  '.GTttttTG...................',
  'GTtBBBBBtTG.......HHH.......',
  'GTtBBBBBBtTG.....HHHEPH.....',
  '.TBBBBBBBBBT....HHHHHPHHY...',
  '.BBBBBBBBBb.....HHRRR.......',
  '..bBWWWWBb.......RR.........',
  '..bBWWWWBb..................',
  '...bbbbbb...................',
  '....L..L....................',
  '...LL..LL...................',
];

const FARMER_PALETTE = {
  K: '#3b2314',
  S: '#e8c15a', // straw hat
  s: '#c99a3c', // hat shade
  F: '#e8b48a', // face
  f: '#c98f5f', // face shade
  R: '#b0402f', // plaid shirt
  r: '#8a3226', // plaid shade
  D: '#4a6b8a', // denim overalls
  d: '#3a5670', // denim shade
  B: '#4a3421', // boots
  N: '#7a4a26', // net handle
  n: '#d9c39a', // net mesh
  E: '#ffffff',
  P: '#1c1410',
};

// Running right, net raised. Two leg positions.
const FARMER_RUN_A = [
  '.....SSSSSS.......n...',
  '...SSSSSSSSSS....n.n..',
  '..SssssssssssS..n...n.',
  '.....FFFFFF....n.....n',
  '....FFEFFPF....N.....n',
  '....FFFFFF.....N....n.',
  '.....Ffff......N...n..',
  '...RRRRRRRR...N.......',
  '..RrRRRRRrR..N........',
  '..RrDDDDDDD.N.........',
  '...DDDDDDD............',
  '...DDD.DDD............',
  '...DD...DD............',
  '..DD.....DD...........',
  '..BB......BB..........',
];

const FARMER_RUN_B = [
  '.....SSSSSS.......n...',
  '...SSSSSSSSSS....n.n..',
  '..SssssssssssS..n...n.',
  '.....FFFFFF....n.....n',
  '....FFEFFPF....N.....n',
  '....FFFFFF.....N....n.',
  '.....Ffff......N...n..',
  '...RRRRRRRR...N.......',
  '..RrRRRRRrR..N........',
  '..RrDDDDDDD.N.........',
  '...DDDDDDD............',
  '....DDDDD.............',
  '.....DDD..............',
  '....DD.DD.............',
  '...BB...BB............',
];

// Standing proud, net over one shoulder: the end-screen pose.
const FARMER_PROUD = [
  '.....SSSSSS........',
  '...SSSSSSSSSS......',
  '..SssssssssssS.....',
  '.....FFFFFF....N...',
  '....FFEFFPF...N....',
  '....FFFFFF....N....',
  '.....Ffff.....N....',
  '...RRRRRRRR..N.....',
  '..RrRRRRRrR.N......',
  '..RrDDDDDDDN.......',
  '...DDDDDDD.........',
  '...DDD.DDD.........',
  '...DD...DD.........',
  '...DD...DD.........',
  '..BBB...BBB........',
];

const WOOD_PALETTE = {
  K: '#3b2314',
  W: '#9a6b3f',
  w: '#7a5230',
  L: '#b5854f',
};

const FENCE = [
  'W..W..W..W....',
  'W..W..W..W....',
  'WWWWWWWWWWWW..',
  'WLLLLLLLLLLW..',
  'W..W..W..W....',
  'W..W..W..W....',
  'WWWWWWWWWWWW..',
  'WLLLLLLLLLLW..',
  'W..W..W..W....',
  'W..W..W..W....',
  'W..W..W..W....',
  'W..W..W..W....',
  'W..W..W..W....',
  'W..W..W..W....',
  'W..W..W..W....',
  'W..W..W..W....',
];

const PUMPKIN_PALETTE = {
  K: '#3b2314',
  O: '#e8743b',
  o: '#c95a2a',
  H: '#f2a541',
  S: '#5d7a3a',
};

const PUMPKIN = [
  '.....SS.....',
  '....SSSS....',
  '..OOOOOOOO..',
  '.OHOOooOOOo.',
  'OHOOOooOOOoO',
  'OHOOOooOOOoO',
  'OHOOOooOOOoO',
  '.OOOOooOOOo.',
  '..OOOOOOOO..',
  '...oooooo...',
];

const CRATES = [
  'WWWWWWWWWWWWWWWWWWW',
  'WLLLLLLLLLLLLLLLLLW',
  'WLw...........wLLLW',
  'WL.w.........w.LLLW',
  'WL..w.......w..LLLW',
  'WL...w.....w...LLLW',
  'WL....w...w....LLLW',
  'WL.....w.w.....LLLW',
  'WL......w......LLLW',
  'WL.....w.w.....LLLW',
  'WL....w...w....LLLW',
  'WL...w.....w...LLLW',
  'WL..w.......w..LLLW',
  'WL.w.........w.LLLW',
  'WLw...........wLLLW',
  'WLLLLLLLLLLLLLLLLLW',
  'WWWWWWWWWWWWWWWWWWW',
  'WLLLLLLLLLLLLLLLLLW',
  'WLw...........wLLLW',
  'WL.w.........w.LLLW',
  'WL..w.......w..LLLW',
  'WL...w.....w...LLLW',
  'WL....w...w....LLLW',
  'WL.....w.w.....LLLW',
  'WL......w......LLLW',
  'WL.....w.w.....LLLW',
  'WL....w...w....LLLW',
  'WL...w.....w...LLLW',
  'WL..w.......w..LLLW',
  'WL.w.........w.LLLW',
  'WLw...........wLLLW',
  'WLLLLLLLLLLLLLLLLLW',
  'WWWWWWWWWWWWWWWWWWW',
];

const OVEN_PALETTE = {
  K: '#241a20',
  S: '#5a5f6b', // steel
  s: '#434854', // steel shade
  L: '#8a8f9a', // steel light
  F: '#ff8a3c', // flame
  f: '#ffb37d', // flame light
  R: '#d94f3d', // knob red
  C: '#2e2a30', // chimney dark
};

const OVEN = [
  '...........CC...........',
  '...........CC...........',
  '...........CC...........',
  '..........CCCC..........',
  '.SSSSSSSSSSSSSSSSSSSSSS.',
  '.SLLLLLLLLLLLLLLLLLLLLS.',
  '.S....................S.',
  '.S.KKKKKKKKKKKKKKKKKK.S.',
  '.S.KFFFFFFFFFFFFFFFK.S.',
  '.S.KFffFFFFffFFFFFK.S.',
  '.S.KFFFFFFFFFFFFFFFK.S.',
  '.S.KKKKKKKKKKKKKKKKKK.S.',
  '.S....................S.',
  '.S..R....R....R....R..S.',
  '.S....................S.',
  '.SssssssssssssssssssssS.',
  '.SSSSSSSSSSSSSSSSSSSSSS.',
  '..SS................SS..',
  '..SS................SS..',
];

const KNIFE_PALETTE = {
  K: '#3b2314',
  B: '#d9dee6', // blade
  b: '#aab2bf', // blade shade
  H: '#7a4a26', // handle
  h: '#5d3820',
};

const KNIFE = [
  'BBBBBBBBBBBHHH..',
  'BBBBBBBBBBBHHHH.',
  '.bbbbbbbbbbhhh..',
  '..bbbbbbbbb.....',
];

const HAY_PALETTE = {
  K: '#3b2314',
  S: '#e8c15a',
  s: '#c99a3c',
  D: '#a87c2e',
};

const HAYBALE = [
  '....SSSSSSSS....',
  '..SSSSSSSSSSSS..',
  '.SSsSSSSSSsSSS..',
  '.SsSSSSSSSSsSS..',
  'SSsSSsDDsSSSSsS.',
  'SSsSSsDDsSSSSSS.',
  'SsSSSSsDDsSSSSs.',
  'SsSSSSsDDsSSSSs.',
  'SSsSSsDDsSSSSSS.',
  'SSsSSsDDsSSSSsS.',
  '.SsSSSSSSSSsSS..',
  '.SSsSSSSSSsSSS..',
  '..SSSSSSSSSSSS..',
  '....SSSSSSSS....',
];

const CORN_PALETTE = {
  K: '#3b2314',
  Y: '#f2c94c',
  y: '#d9a832',
  H: '#6b8f3f', // husk
  h: '#4f6e2e',
};

const CORN = [
  '...YY...',
  '..YyyY..',
  '..YYYY..',
  '.YyYYyY.',
  '.YYYYYY.',
  '.YyYYyY.',
  '.YYYYYY.',
  'HHYYYYHH',
  'HHHYYHHH',
  '.HHHHHH.',
  '..HHHH..',
  '...HH...',
];

const FEATHER_PALETTE = {
  K: '#3b2314',
  W: '#f7ead1',
  w: '#d9c39a',
  S: '#a9713f',
};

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

/** Bake one string map into a canvas at `scale` screen pixels per map pixel. */
function bake(map, palette, scale) {
  const rows = map.length;
  const cols = Math.max(...map.map((row) => row.length));
  const canvas = document.createElement('canvas');
  canvas.width = cols * scale;
  canvas.height = rows * scale;
  const ctx = canvas.getContext('2d');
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
    farmerRunA: bake(FARMER_RUN_A, FARMER_PALETTE, 5),
    farmerRunB: bake(FARMER_RUN_B, FARMER_PALETTE, 5),
    farmerProud: bake(FARMER_PROUD, FARMER_PALETTE, 5),
    fence: bake(FENCE, WOOD_PALETTE, 4),
    pumpkin: bake(PUMPKIN, PUMPKIN_PALETTE, 4),
    crates: bake(CRATES, WOOD_PALETTE, 3),
    oven: bake(OVEN, OVEN_PALETTE, 4),
    knife: bake(KNIFE, KNIFE_PALETTE, 4),
    haybale: bake(HAYBALE, HAY_PALETTE, 4),
    corn: bake(CORN, CORN_PALETTE, 4),
    feather: bake(FEATHER, FEATHER_PALETTE, 4),
  };
}
