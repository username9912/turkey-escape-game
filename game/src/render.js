// All painting: a golden-hour farm at dusk in parallax layers, pixel-art
// characters from sprites.js, chunky pixel type from pixelfont.js, and the
// HUD and screens over the top. The logical field is 1280x720; the visible
// window (VIEW) grows past it to match the window's aspect, so the scene
// always fills the screen with no letterbox bars on any display shape.
// Gameplay coordinates never change: the field stays centred in VIEW and
// the extra room is filled with more sky, hills, props and ground.
//
// Detail pass: the HUD sits in framed pixel panels with rivets and a
// flag-tipped freedom bar, the title controls hang on a wooden sign, birds
// cross the sky, the sun breathes a soft glow, a near foreground strip of
// grass and stones scrolls past the camera, and the end screens get a
// framed stats panel plus confetti (escaped) or scattered feathers
// (caught). All of it is paint-only; the simulation in world.js is
// untouched.

import { FIELD, GOAL_METRES, PALETTE, STAGE_NAMES, STAGE_SKY, TURKEY } from './config.js';
import { drawPixelText } from './pixelfont.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_ESCAPED = 'escaped';

const FARMER_W = 132;
const FARMER_H = 90;

// Widest logical view we will open up. Obstacles spawn at screenX 1810 in
// field coordinates, so the right edge must stay below that or they would
// pop into view mid-screen instead of walking in from the edge.
const VIEW_MAX_W = 2300;

/** Deterministic 0..1 hash of an integer, for stable parallax prop placement. */
function hash(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >> 13;
  return (x >>> 0) / 4294967296;
}

/** Blend two #rrggbb colours: t=0 gives a, t=1 gives b. */
function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function createRenderer(canvas, sprites) {
  const ctx = canvas.getContext('2d');
  let viewScale = 1;
  // The visible rectangle in field coordinates. Always covers the whole
  // canvas; the 1280x720 field sits centred inside it.
  let VIEW = { x0: 0, y0: 0, x1: FIELD.width, y1: FIELD.height };
  let viewKey = '';
  let vignette = null;
  let vignetteKey = '';

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    const aspect = canvas.width / canvas.height;
    const fieldAspect = FIELD.width / FIELD.height;
    let vw;
    let vh;
    if (aspect >= fieldAspect) {
      // Wider than 16:9: keep the full field height, open up the sides.
      vh = FIELD.height;
      vw = vh * aspect;
      if (vw > VIEW_MAX_W) {
        // Extremely wide (32:9 and beyond): cap the width and let the top
        // of the sky crop instead. The ground stays anchored to the
        // bottom edge, so nothing playable is ever cut.
        vw = VIEW_MAX_W;
        vh = vw / aspect;
      }
    } else {
      // Taller than 16:9 (portrait phones included): keep the full field
      // width, open up more sky above and more ground below. The ground
      // line sits at 62% of the view height so the extra room reads as
      // sky (clouds, birds, stars) rather than dead dirt.
      vw = FIELD.width;
      vh = vw / aspect;
    }
    viewScale = canvas.width / vw;
    const ox = (vw - FIELD.width) / 2;
    if (vh >= FIELD.height) {
      const y0 = -(vh * 0.62 - FIELD.groundY);
      VIEW = { x0: -ox, y0, x1: FIELD.width + ox, y1: y0 + vh };
    } else {
      VIEW = { x0: -ox, y0: FIELD.height - vh, x1: FIELD.width + ox, y1: FIELD.height };
    }
    viewKey = `${Math.round(VIEW.x1 - VIEW.x0)}x${Math.round(VIEW.y1 - VIEW.y0)}`;
    skyCache = [null, null, null];
  }
  window.addEventListener('resize', resize);

  /** Map a title/end-screen layout y (authored for the 720 field) into the
   * current view: centred when there is spare height, compressed when the
   * view is shorter than the field. */
  function uiY(y) {
    const viewH = VIEW.y1 - VIEW.y0;
    const s = Math.min(1, viewH / FIELD.height);
    return VIEW.y0 + (viewH - FIELD.height * s) / 2 + y * s;
  }

  function rect(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  }

  // ---- background layers -------------------------------------------------

  // The sky is baked once per stage and view size: banded dither instead of
  // a smooth gradient (pixel-art appropriate), a glowing low sun with a
  // bright core, and early stars once the kitchen yard gets dark.
  let skyCache = [null, null, null];

  function skyColourAt(sky, t) {
    return t < 0.55 ? mix(sky.top, sky.mid, t / 0.55) : mix(sky.mid, sky.low, (t - 0.55) / 0.45);
  }

  function buildSky(stage) {
    const sky = STAGE_SKY[stage];
    const c = document.createElement('canvas');
    c.width = Math.ceil(VIEW.x1 - VIEW.x0);
    c.height = Math.ceil(FIELD.groundY - VIEW.y0);
    const g = c.getContext('2d');
    const bandH = 12;
    for (let y = VIEW.y0; y < FIELD.groundY; y += bandH) {
      const t = Math.min(1, Math.max(0, y / FIELD.groundY));
      g.fillStyle = skyColourAt(sky, t);
      g.fillRect(0, y - VIEW.y0, c.width, bandH);
      // Checker dither of the next band's colour along the seam. Skipped
      // above the field (y < 0), where the colour is flat top-of-sky and
      // the checker would read as a mesh on tall screens.
      if (y >= 0) {
        g.fillStyle = skyColourAt(sky, Math.min(1, (y + bandH) / FIELD.groundY));
        for (let x = ((y / bandH) % 2) * 6; x < c.width; x += 12) {
          g.fillRect(x, y - VIEW.y0 + bandH - 6, 6, 6);
        }
      }
    }
    // The low sun: soft glow rings, then a pixel-stepped disc with a core.
    const sunX = 1020 - VIEW.x0;
    const sunY = FIELD.groundY - 150 - VIEW.y0;
    const sunR = 50;
    for (let r = sunR * 3.4; r > sunR; r -= 14) {
      g.fillStyle = 'rgba(255, 190, 110, 0.05)';
      g.beginPath();
      g.arc(sunX, sunY, r, 0, Math.PI * 2);
      g.fill();
    }
    for (let dy = -sunR; dy <= sunR; dy += 6) {
      const half = Math.sqrt(Math.max(0, sunR * sunR - dy * dy));
      g.fillStyle = sky.sun;
      g.fillRect(sunX - half, sunY + dy, half * 2, 6);
    }
    const coreR = sunR * 0.55;
    g.fillStyle = mix(sky.sun, '#ffffff', 0.35);
    for (let dy = -coreR; dy <= coreR; dy += 6) {
      const half = Math.sqrt(Math.max(0, coreR * coreR - dy * dy));
      g.fillRect(sunX - half, sunY + dy, half * 2, 6);
    }
    if (stage === 2) {
      const starBottom = FIELD.groundY * 0.45;
      for (let i = 0; i < 160; i += 1) {
        const x = VIEW.x0 + hash(i * 31 + 7) * (VIEW.x1 - VIEW.x0);
        const y = VIEW.y0 + hash(i * 17 + 3) * (starBottom - VIEW.y0);
        const s = hash(i * 13) > 0.8 ? 3 : 2;
        g.fillStyle = `rgba(247, 234, 209, ${(0.25 + hash(i * 7) * 0.5).toFixed(3)})`;
        g.fillRect(x - VIEW.x0, y - VIEW.y0, s, s);
      }
    }
    return c;
  }

  function drawSky(stage) {
    if (!skyCache[stage]) skyCache[stage] = buildSky(stage);
    ctx.drawImage(skyCache[stage], VIEW.x0, VIEW.y0);
  }

  /** A slow breathing glow over the baked sun, so the dusk feels alive. */
  function drawSunPulse(time) {
    const sunX = 1020;
    const sunY = FIELD.groundY - 150;
    if (sunX < VIEW.x0 - 200 || sunX > VIEW.x1 + 200) return;
    for (let i = 0; i < 2; i += 1) {
      const phase = (time * 0.12 + i * 0.5) % 1;
      const r = 58 + phase * 120;
      ctx.fillStyle = `rgba(255, 190, 110, ${(0.10 * (1 - phase)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sunX, sunY, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawClouds(scroll, time) {
    const span = 460;
    const drift = scroll * 0.12 + time * 4;
    const offset = drift % span;
    const base = Math.floor(drift / span);
    const lit = 'rgba(247, 234, 209, 0.55)';
    const shade = 'rgba(180, 120, 110, 0.35)';
    const iFrom = Math.floor(VIEW.x0 / span) - 1;
    const iTo = Math.ceil(VIEW.x1 / span) + 1;
    for (let i = iFrom; i < iTo; i += 1) {
      const seg = base + i;
      const x = i * span - offset + hash(seg * 5) * 60;
      const y = 54 + hash(seg * 7) * 100;
      const w = 110 + hash(seg * 11) * 90;
      // Stepped pixel cloud: shaded belly under lit puffs.
      rect(x, y + 10, w, 12, shade);
      rect(x + 8, y, w * 0.62, 12, lit);
      rect(x + w * 0.3, y - 10, w * 0.34, 12, lit);
      rect(x + w * 0.62, y + 2, w * 0.3, 10, lit);
    }
  }

  /** Small bird flocks crossing the sky, wings flapping on a sine. */
  function drawBirds(scroll, time) {
    const span = 980;
    const drift = scroll * 0.06 + time * 26;
    const offset = drift % span;
    const base = Math.floor(drift / span);
    ctx.fillStyle = 'rgba(42, 24, 48, 0.75)';
    const iFrom = Math.floor(VIEW.x0 / span) - 1;
    const iTo = Math.ceil(VIEW.x1 / span) + 1;
    for (let i = iFrom; i < iTo; i += 1) {
      const seg = base + i;
      if (hash(seg * 41) < 0.3) continue;
      const flockX = i * span - offset + hash(seg * 43) * 200;
      const flockY = 70 + hash(seg * 47) * 130;
      const count = 3 + Math.floor(hash(seg * 53) * 3);
      for (let b = 0; b < count; b += 1) {
        const bx = flockX + b * 26 + (b % 2) * 10;
        const by = flockY + Math.abs(b - (count - 1) / 2) * 9 + Math.sin(time * 2 + b) * 3;
        const flap = Math.sin(time * 9 + seg * 3 + b * 1.7) > 0 ? 0 : 4;
        // Two wing strokes and a body dot: reads as a bird at any size.
        ctx.fillRect(bx - 9, by - flap, 8, 3);
        ctx.fillRect(bx + 2, by - flap, 8, 3);
        ctx.fillRect(bx - 1, by + 1, 4, 3);
      }
    }
  }

  function hillHeight(worldX, seed) {
    return 90 + Math.sin(worldX * 0.004 + seed) * 34 + Math.sin(worldX * 0.011 + 2 + seed) * 16;
  }

  function drawHills(scroll, stage) {
    const sky = STAGE_SKY[stage];
    const step = 20;
    const xFrom = Math.floor(VIEW.x0 / step) * step;
    // Far layer: paler, slower, with patchwork field bands and tiny farms.
    const farColour = mix(sky.hills, sky.low, 0.38);
    const farAlt = mix(sky.hills, sky.low, 0.52);
    for (let x = xFrom; x < VIEW.x1; x += step) {
      const worldX = x + scroll * 0.18;
      const h = hillHeight(worldX, 40) * 0.8 + 30;
      rect(x, FIELD.groundY - h, step, h, farColour);
      // Patchwork bands: alternate tone strips following the slope.
      const band = Math.floor(worldX / 260) % 2;
      if (band === 0) rect(x, FIELD.groundY - h + 18, step, 16, farAlt);
      rect(x, FIELD.groundY - h + 44, step, 10, mix(farColour, sky.top, 0.18));
    }
    // Tiny distant farm dots on the far crest.
    const farmGap = 340;
    const fOffset = (scroll * 0.18) % farmGap;
    const fFirst = Math.floor((scroll * 0.18) / farmGap);
    const fiFrom = Math.floor(VIEW.x0 / farmGap) - 1;
    const fiTo = Math.ceil(VIEW.x1 / farmGap) + 1;
    for (let i = fiFrom; i < fiTo; i += 1) {
      const seg = fFirst + i;
      if (hash(seg * 61) < 0.3) continue;
      // Snap to the 20px hill step grid and sink the base 9px into the
      // crest, so the flat house bottom never floats on a slope.
      const x = Math.round((i * farmGap - fOffset + hash(seg * 67) * 90) / 20) * 20;
      const h = hillHeight(x + scroll * 0.18, 40) * 0.8 + 30;
      const baseY = FIELD.groundY - h + 9;
      // Skip when the near hill in front would cover the house base:
      // a roof poking over the near crest reads as floating.
      const nearCrestY = FIELD.groundY - hillHeight(x + 13 + scroll * 0.3, 0);
      if (nearCrestY < baseY + 4) continue;
      rect(x, baseY - 23, 26, 23, mix(sky.hills, '#7a3226', 0.5));
      ctx.fillStyle = mix(sky.hills, '#2e120c', 0.5);
      ctx.beginPath();
      ctx.moveTo(x - 3, baseY - 23);
      ctx.lineTo(x + 13, baseY - 33);
      ctx.lineTo(x + 29, baseY - 23);
      ctx.closePath();
      ctx.fill();
      rect(x + 10, baseY - 18, 5, 5, '#ffd98a');
    }
    const treeGap = 150;
    const tOffset = (scroll * 0.18) % treeGap;
    const tFirst = Math.floor((scroll * 0.18) / treeGap);
    ctx.fillStyle = mix(sky.hills, sky.top, 0.25);
    const tiFrom = Math.floor(VIEW.x0 / treeGap) - 1;
    const tiTo = Math.ceil(VIEW.x1 / treeGap) + 1;
    for (let i = tiFrom; i < tiTo; i += 1) {
      const seg = tFirst + i;
      if (hash(seg * 19) < 0.35) continue;
      const x = Math.round((i * treeGap - tOffset + hash(seg * 23) * 60) / 20) * 20;
      const h = hillHeight(x + scroll * 0.18, 40) * 0.8 + 30;
      const baseY = FIELD.groundY - h + 6;
      // Same occlusion skip as the farms: a canopy with its trunk hidden
      // behind the near hill reads as a floating square.
      const nearCrestY = FIELD.groundY - hillHeight(x + scroll * 0.3, 0);
      if (nearCrestY < baseY + 4) continue;
      const s = 10 + hash(seg * 29) * 10;
      // Trunk runs down into the crest so the tree never floats.
      ctx.fillRect(x, baseY - s * 1.6, 4, s * 1.6 + 4);
      ctx.fillRect(x - s / 2, baseY - s * 1.6, s, s * 0.9);
    }
    // Near layer: patchwork bands, hedgerow crest, rim light.
    const rim = mix(sky.hills, sky.sun, 0.3);
    const nearAlt = mix(sky.hills, sky.low, 0.16);
    const hedge = mix(sky.hills, sky.top, 0.45);
    for (let x = xFrom; x < VIEW.x1; x += step) {
      const worldX = x + scroll * 0.3;
      const h = hillHeight(worldX, 0);
      rect(x, FIELD.groundY - h, step, h, sky.hills);
      const band = Math.floor(worldX / 300) % 2;
      if (band === 0) rect(x, FIELD.groundY - h + 22, step, 18, nearAlt);
      rect(x, FIELD.groundY - h + 54, step, 9, mix(sky.hills, sky.top, 0.22));
      // Hedgerow: dark bumpy line hugging the crest.
      const bump = Math.floor(hash(Math.floor(worldX / step) * 3) * 4);
      rect(x, FIELD.groundY - h - 2 - bump, step, 5 + bump, hedge);
      if (Math.floor(worldX / step) % 2 === 0) {
        rect(x, FIELD.groundY - h - 4 - bump, step, 3, rim);
      }
    }
  }

  /** Stepped contact shadow under a mid prop, plus a dark AO foot line. */
  function propShadow(cx, w, baseY) {
    ctx.fillStyle = 'rgba(20, 10, 8, 0.16)';
    ctx.fillRect(cx - w / 2, baseY - 4, w, 7);
    ctx.fillStyle = 'rgba(20, 10, 8, 0.30)';
    ctx.fillRect(cx - w * 0.34, baseY - 5, w * 0.68, 6);
  }

  function drawBarn(x, baseY, scale, time, seed) {
    const w = 190 * scale;
    const h = 120 * scale;
    const sd = seed ?? Math.floor(x);
    // Contact shadow and AO at the foot.
    propShadow(x + w / 2, w + 30 * scale, baseY);
    rect(x - 4 * scale, baseY - 10 * scale, w + 8 * scale, 10 * scale, 'rgba(30, 12, 8, 0.35)');
    // Side wall depth on the right: darker parallelogram set back.
    ctx.fillStyle = '#5d281e';
    ctx.beginPath();
    ctx.moveTo(x + w, baseY - h);
    ctx.lineTo(x + w + 26 * scale, baseY - h + 12 * scale);
    ctx.lineTo(x + w + 26 * scale, baseY);
    ctx.lineTo(x + w, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 190, 110, 0.06)';
    ctx.beginPath();
    ctx.moveTo(x + w, baseY - h);
    ctx.lineTo(x + w + 26 * scale, baseY - h + 12 * scale);
    ctx.lineTo(x + w + 26 * scale, baseY - h + 30 * scale);
    ctx.lineTo(x + w, baseY - h + 18 * scale);
    ctx.closePath();
    ctx.fill();
    // Main front wall with per plank tone variation.
    const plankW = 18 * scale;
    for (let pi = 0; pi < 11; pi += 1) {
      const px = x + pi * plankW;
      const tone = hash(sd * 31 + pi * 7);
      const base = tone > 0.5 ? '#7a3226' : '#722e22';
      rect(px, baseY - h, Math.min(plankW, x + w - px), h, base);
    }
    rect(x, baseY - h, w, h, 'rgba(0,0,0,0)');
    // Plank seams, wood grain streaks, nails, knots, weather streaks.
    for (let pi = 0; pi < 11; pi += 1) {
      const px = x + pi * plankW;
      ctx.fillStyle = 'rgba(40, 16, 10, 0.45)';
      ctx.fillRect(px, baseY - h, 3 * scale, h);
      // Grain: 3 stable streaks per plank.
      ctx.fillStyle = 'rgba(40, 16, 10, 0.28)';
      for (let g = 0; g < 3; g += 1) {
        const gy = baseY - h + hash(sd * 13 + pi * 17 + g * 5) * (h - 22 * scale);
        const gl = (10 + hash(sd * 7 + pi * 3 + g) * 22) * scale;
        ctx.fillRect(px + 5 * scale, gy, 3 * scale, gl);
      }
      // Light grain on sun side planks.
      if (pi >= 8) {
        ctx.fillStyle = 'rgba(255, 200, 130, 0.14)';
        ctx.fillRect(px + 9 * scale, baseY - h + 8 * scale, 3 * scale, h - 30 * scale);
      }
      // Nails top and bottom.
      ctx.fillStyle = '#2e120c';
      ctx.fillRect(px + 7 * scale, baseY - h + 8 * scale, 3 * scale, 3 * scale);
      ctx.fillRect(px + 7 * scale, baseY - 14 * scale, 3 * scale, 3 * scale);
      // Knot on some planks.
      if (hash(sd * 41 + pi * 11) > 0.62) {
        const ky = baseY - h + (0.25 + hash(sd * 3 + pi) * 0.5) * h;
        ctx.fillStyle = '#4a2018';
        ctx.fillRect(px + 6 * scale, ky, 7 * scale, 7 * scale);
        ctx.fillStyle = '#7a3226';
        ctx.fillRect(px + 8 * scale, ky + 2 * scale, 3 * scale, 3 * scale);
      }
      // Weather streak running down from the eave.
      if (hash(sd * 53 + pi * 19) > 0.55) {
        ctx.fillStyle = 'rgba(30, 12, 8, 0.22)';
        ctx.fillRect(px + 11 * scale, baseY - h, 4 * scale, (26 + hash(sd + pi) * 30) * scale);
      }
    }
    rect(x + w * 0.82, baseY - h, w * 0.18, h, 'rgba(255, 190, 110, 0.10)');
    // Horizontal batten lines across the wall.
    rect(x, baseY - h * 0.66, w, 5 * scale, '#5d281e');
    rect(x, baseY - h * 0.34, w, 5 * scale, '#5d281e');
    // Stone foundation: staggered blocks with mortar lines.
    const foundH = 18 * scale;
    rect(x - 3 * scale, baseY - foundH, w + 6 * scale, foundH, '#6b6259');
    for (let bx = x - 3 * scale; bx < x + w; bx += 26 * scale) {
      ctx.fillStyle = 'rgba(20, 14, 10, 0.4)';
      ctx.fillRect(bx, baseY - foundH, 3 * scale, foundH);
      const shade = hash(Math.floor(bx / scale) * 3 + sd);
      if (shade > 0.5) {
        ctx.fillStyle = 'rgba(255, 230, 190, 0.10)';
        ctx.fillRect(bx + 3 * scale, baseY - foundH + 2 * scale, 20 * scale, 6 * scale);
      }
    }
    rect(x - 3 * scale, baseY - foundH, w + 6 * scale, 3 * scale, '#8a7f72');
    rect(x - 3 * scale, baseY - foundH / 2, w + 6 * scale, 2 * scale, 'rgba(20, 14, 10, 0.35)');
    // Roof planes with shingle rows.
    ctx.fillStyle = '#3d1a12';
    ctx.beginPath();
    ctx.moveTo(x - 12 * scale, baseY - h);
    ctx.lineTo(x + w / 2, baseY - h - 52 * scale);
    ctx.lineTo(x + w / 2, baseY - h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d281e';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, baseY - h - 52 * scale);
    ctx.lineTo(x + w + 12 * scale, baseY - h);
    ctx.lineTo(x + w / 2, baseY - h);
    ctx.closePath();
    ctx.fill();
    // Side roof plane over the side wall.
    ctx.fillStyle = '#4a2018';
    ctx.beginPath();
    ctx.moveTo(x + w + 12 * scale, baseY - h);
    ctx.lineTo(x + w / 2 + 20 * scale, baseY - h - 40 * scale);
    ctx.lineTo(x + w + 30 * scale, baseY - h + 10 * scale);
    ctx.closePath();
    ctx.fill();
    // Shingle rows: stepped lines on both roof planes.
    ctx.fillStyle = 'rgba(20, 8, 6, 0.45)';
    for (let r = 1; r <= 4; r += 1) {
      const t = r / 5;
      const ly = baseY - h - 52 * scale * t;
      const lx0 = x - 12 * scale + (w / 2 + 12 * scale) * t;
      const lx1 = x + w / 2;
      ctx.fillRect(lx0, ly, lx1 - lx0, 3 * scale);
      const rx1 = x + w + 12 * scale - (w / 2 + 12 * scale) * t;
      ctx.fillRect(x + w / 2, ly, rx1 - (x + w / 2), 3 * scale);
    }
    ctx.fillStyle = 'rgba(255, 190, 110, 0.12)';
    for (let r = 1; r <= 4; r += 1) {
      const t = r / 5;
      const ly = baseY - h - 52 * scale * t + 3 * scale;
      const rx1 = x + w + 12 * scale - (w / 2 + 12 * scale) * t;
      ctx.fillRect(x + w / 2, ly, rx1 - (x + w / 2), 2 * scale);
    }
    // Ridge beam and a simple chicken weathervane.
    rect(x + w / 2 - 5 * scale, baseY - h - 57 * scale, 10 * scale, 7 * scale, '#2e120c');
    const vx = x + w / 2;
    const vy = baseY - h - 57 * scale;
    rect(vx - 1 * scale, vy - 16 * scale, 3 * scale, 16 * scale, '#2e120c');
    rect(vx - 8 * scale, vy - 16 * scale, 18 * scale, 3 * scale, '#2e120c');
    // Chicken silhouette: body, head, tail.
    ctx.fillStyle = '#1c0e08';
    ctx.fillRect(vx + 2 * scale, vy - 26 * scale, 10 * scale, 8 * scale);
    ctx.fillRect(vx + 10 * scale, vy - 30 * scale, 5 * scale, 6 * scale);
    ctx.fillRect(vx - 3 * scale, vy - 29 * scale, 6 * scale, 5 * scale);
    ctx.fillRect(vx + 14 * scale, vy - 28 * scale, 3 * scale, 3 * scale);
    // Gable: barn star, loft door with hay spilling out.
    const gx = x + w / 2;
    const gy = baseY - h - 30 * scale;
    ctx.fillStyle = '#f7ead1';
    ctx.beginPath();
    for (let s = 0; s < 10; s += 1) {
      const a = (s * Math.PI) / 5 - Math.PI / 2;
      const rr = s % 2 === 0 ? 13 * scale : 6 * scale;
      const sx = gx + Math.cos(a) * rr;
      const sy = gy + Math.sin(a) * rr;
      if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a63d2f';
    ctx.beginPath();
    ctx.arc(gx, gy, 4 * scale, 0, Math.PI * 2);
    ctx.fill();
    // Loft door with hay.
    rect(x + w * 0.44, baseY - h * 0.98, w * 0.12, h * 0.2, '#3d1a12');
    rect(x + w * 0.455, baseY - h * 0.965, w * 0.09, h * 0.17, '#5d281e');
    ctx.fillStyle = '#e8c15a';
    ctx.fillRect(x + w * 0.46, baseY - h * 0.82, w * 0.08, 7 * scale);
    ctx.fillStyle = '#c99a3c';
    ctx.fillRect(x + w * 0.47, baseY - h * 0.80, 4 * scale, 9 * scale);
    ctx.fillRect(x + w * 0.50, baseY - h * 0.80, 4 * scale, 11 * scale);
    ctx.fillRect(x + w * 0.53, baseY - h * 0.80, 4 * scale, 8 * scale);
    // Side lit window on the front wall left.
    rect(x + w * 0.08, baseY - h * 0.72, w * 0.13, h * 0.2, 'rgba(255, 217, 138, 0.22)');
    rect(x + w * 0.095, baseY - h * 0.70, w * 0.10, h * 0.16, '#ffd98a');
    rect(x + w * 0.14, baseY - h * 0.70, 3 * scale, h * 0.16, '#4a2018');
    rect(x + w * 0.095, baseY - h * 0.63, w * 0.10, 3 * scale, '#4a2018');
    // Door with frame, hinges and an X brace.
    rect(x + w * 0.34, baseY - h * 0.57, w * 0.32, h * 0.57, '#4a2018');
    rect(x + w * 0.36, baseY - h * 0.55, w * 0.28, h * 0.55, '#5d281e');
    ctx.strokeStyle = '#a65a40';
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.36, baseY - h * 0.55);
    ctx.lineTo(x + w * 0.64, baseY);
    ctx.moveTo(x + w * 0.64, baseY - h * 0.55);
    ctx.lineTo(x + w * 0.36, baseY);
    ctx.stroke();
    rect(x + w * 0.36, baseY - h * 0.48, 8 * scale, 5 * scale, '#2e120c');
    rect(x + w * 0.36, baseY - h * 0.14, 8 * scale, 5 * scale, '#2e120c');
    // Lantern beside the door with a flickering glow.
    const lx = x + w * 0.71;
    const ly = baseY - h * 0.52;
    const flick = 0.75 + 0.25 * Math.sin((time ?? 0) * 11 + sd);
    ctx.fillStyle = `rgba(255, 180, 90, ${(0.16 * flick).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(lx + 6 * scale, ly + 8 * scale, 24 * scale, 0, Math.PI * 2);
    ctx.fill();
    rect(lx + 5 * scale, ly - 6 * scale, 3 * scale, 6 * scale, '#2e120c');
    rect(lx, ly, 12 * scale, 16 * scale, '#2e120c');
    rect(lx + 2 * scale, ly + 3 * scale, 8 * scale, 10 * scale, '#ffd98a');
    rect(lx + 4 * scale, ly + 5 * scale, 4 * scale, 6 * scale, '#fff3c4');
    // Companion props: crate, barrel and sack beside the barn.
    const crateX = x + w + 34 * scale;
    rect(crateX, baseY - 26 * scale, 28 * scale, 26 * scale, '#9a6b3f');
    rect(crateX, baseY - 26 * scale, 28 * scale, 5 * scale, '#b5854f');
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3 * scale;
    ctx.strokeRect(crateX + 2 * scale, baseY - 24 * scale, 24 * scale, 22 * scale);
    ctx.beginPath();
    ctx.moveTo(crateX + 2 * scale, baseY - 24 * scale);
    ctx.lineTo(crateX + 26 * scale, baseY - 2 * scale);
    ctx.stroke();
    const barrelX = x - 30 * scale;
    rect(barrelX, baseY - 30 * scale, 22 * scale, 30 * scale, '#8a5a33');
    rect(barrelX + 3 * scale, baseY - 30 * scale, 5 * scale, 30 * scale, '#a9713f');
    rect(barrelX - 2 * scale, baseY - 24 * scale, 26 * scale, 4 * scale, '#4a4a55');
    rect(barrelX - 2 * scale, baseY - 10 * scale, 26 * scale, 4 * scale, '#4a4a55');
    const sackX = x + w * 0.12;
    ctx.fillStyle = '#c9b18a';
    ctx.beginPath();
    ctx.arc(sackX + 10 * scale, baseY - 8 * scale, 11 * scale, Math.PI, 0);
    ctx.fill();
    rect(sackX, baseY - 8 * scale, 20 * scale, 8 * scale, '#c9b18a');
    rect(sackX + 4 * scale, baseY - 16 * scale, 12 * scale, 4 * scale, '#a8916a');
    // Grass tufts at the foot.
    ctx.fillStyle = '#8a7a3a';
    for (let gi = 0; gi < 8; gi += 1) {
      const gxx = x + hash(sd * 71 + gi * 7) * w;
      const gh = (8 + hash(sd * 73 + gi) * 8) * scale;
      ctx.fillRect(gxx, baseY - gh, 4 * scale, gh);
      ctx.fillRect(gxx + 6 * scale, baseY - gh * 0.7, 3 * scale, gh * 0.7);
    }
  }

  function drawSilo(x, baseY, scale, seed) {
    const w = 54 * scale;
    const h = 190 * scale;
    const sd = seed ?? Math.floor(x);
    propShadow(x + w / 2, w + 26 * scale, baseY);
    rect(x, baseY - h, w, h, '#9a8f82');
    // Cylindrical shading: bright stripe left of centre, shade at the edge.
    rect(x + w * 0.22, baseY - h, 8 * scale, h, '#b5a894');
    rect(x + w - 10 * scale, baseY - h, 10 * scale, h, '#7d7264');
    // Vertical seams between sheet panels.
    ctx.fillStyle = 'rgba(60, 50, 40, 0.35)';
    for (let vx = x + w * 0.33; vx < x + w - 4 * scale; vx += w * 0.33) {
      ctx.fillRect(vx, baseY - h, 2 * scale, h);
    }
    // Horizontal bands with rivets and rust weeping below them.
    for (let i = 1; i < 5; i += 1) {
      const by = baseY - (h / 5) * i;
      rect(x, by, w, 4 * scale, '#7d7264');
      ctx.fillStyle = '#5d5347';
      for (let rx = x + 5 * scale; rx < x + w - 3 * scale; rx += 9 * scale) {
        ctx.fillRect(rx, by + 1 * scale, 3 * scale, 2 * scale);
      }
      // Rust streaks: stable per band.
      const rustCount = 2 + Math.floor(hash(sd * 7 + i * 13) * 2);
      for (let r = 0; r < rustCount; r += 1) {
        const rx = x + hash(sd * 11 + i * 17 + r * 5) * (w - 8 * scale);
        const rl = (16 + hash(sd * 19 + i + r) * 30) * scale;
        ctx.fillStyle = 'rgba(160, 90, 50, 0.32)';
        ctx.fillRect(rx, by + 4 * scale, 4 * scale, rl);
        ctx.fillStyle = 'rgba(120, 60, 30, 0.25)';
        ctx.fillRect(rx + 1 * scale, by + 4 * scale, 2 * scale, rl * 0.6);
      }
    }
    // Two-tone dome with panel seams and a cap vent.
    ctx.fillStyle = '#b5a894';
    ctx.beginPath();
    ctx.arc(x + w / 2, baseY - h, w / 2, Math.PI, Math.PI * 1.5);
    ctx.fill();
    ctx.fillStyle = '#a3967f';
    ctx.beginPath();
    ctx.arc(x + w / 2, baseY - h, w / 2, Math.PI * 1.5, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 50, 40, 0.4)';
    ctx.lineWidth = 2 * scale;
    for (const a of [Math.PI * 1.15, Math.PI * 1.35, Math.PI * 1.6, Math.PI * 1.85]) {
      ctx.beginPath();
      ctx.moveTo(x + w / 2, baseY - h);
      ctx.lineTo(x + w / 2 + Math.cos(a) * w / 2, baseY - h + Math.sin(a) * w / 2);
      ctx.stroke();
    }
    rect(x + w / 2 - 5 * scale, baseY - h - w / 2 - 6 * scale, 10 * scale, 8 * scale, '#7d7264');
    // Vertical fill pipe on the right side with elbow joints.
    const pipeX = x + w + 4 * scale;
    rect(pipeX, baseY - h + 10 * scale, 6 * scale, h - 10 * scale, '#6b6259');
    rect(pipeX, baseY - h + 10 * scale, 2 * scale, h - 10 * scale, '#8a7f72');
    rect(pipeX - 4 * scale, baseY - h + 10 * scale, 10 * scale, 6 * scale, '#5d5347');
    rect(pipeX - 1 * scale, baseY - h * 0.5, 8 * scale, 5 * scale, '#5d5347');
    // Ladder up the left side with safety hoops near the top.
    ctx.fillStyle = '#5d5347';
    ctx.fillRect(x + 6 * scale, baseY - h + 24 * scale, 3 * scale, h - 24 * scale);
    ctx.fillRect(x + 16 * scale, baseY - h + 24 * scale, 3 * scale, h - 24 * scale);
    for (let ry = baseY - h + 34 * scale; ry < baseY - 8 * scale; ry += 16 * scale) {
      ctx.fillRect(x + 6 * scale, ry, 13 * scale, 3 * scale);
    }
    ctx.strokeStyle = 'rgba(93, 83, 71, 0.7)';
    ctx.lineWidth = 2 * scale;
    for (let hy = baseY - h + 40 * scale; hy < baseY - h + 110 * scale; hy += 24 * scale) {
      ctx.beginPath();
      ctx.arc(x + 11 * scale, hy, 10 * scale, 0, Math.PI);
      ctx.stroke();
    }
    // Concrete foot ring.
    rect(x - 4 * scale, baseY - 8 * scale, w + 8 * scale, 8 * scale, '#7d7264');
    rect(x - 4 * scale, baseY - 8 * scale, w + 8 * scale, 2 * scale, '#9a8f82');
  }

  function drawWindmill(x, baseY, scale, time) {
    propShadow(x, 90 * scale, baseY);
    const h = 210 * scale;
    ctx.strokeStyle = '#4a3428';
    ctx.lineWidth = 7 * scale;
    ctx.beginPath();
    ctx.moveTo(x - 26 * scale, baseY);
    ctx.lineTo(x, baseY - h);
    ctx.lineTo(x + 26 * scale, baseY);
    ctx.moveTo(x - 16 * scale, baseY - h * 0.45);
    ctx.lineTo(x + 16 * scale, baseY - h * 0.45);
    ctx.moveTo(x - 21 * scale, baseY - h * 0.22);
    ctx.lineTo(x + 21 * scale, baseY - h * 0.22);
    ctx.moveTo(x - 21 * scale, baseY - h * 0.22);
    ctx.lineTo(x + 16 * scale, baseY - h * 0.45);
    ctx.moveTo(x + 21 * scale, baseY - h * 0.22);
    ctx.lineTo(x - 16 * scale, baseY - h * 0.45);
    ctx.stroke();
    // Blades turning slowly: framed panels, not solid paddles.
    const cx = x;
    const cy = baseY - h;
    const blade = 62 * scale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.35);
    for (let i = 0; i < 4; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.fillStyle = '#d9c39a';
      ctx.fillRect(0, -6 * scale, blade, 12 * scale);
      ctx.fillStyle = '#b39a6e';
      ctx.fillRect(8 * scale, -3 * scale, blade - 16 * scale, 6 * scale);
      ctx.restore();
    }
    ctx.restore();
    rect(cx - 6 * scale, cy - 6 * scale, 12 * scale, 12 * scale, '#3b2314');
  }

  function drawTree(x, baseY, scale, seed) {
    propShadow(x, 70 * scale, baseY);
    // Trunk with a taper and two branches.
    rect(x - 5 * scale, baseY - 52 * scale, 10 * scale, 52 * scale, '#4a2e1c');
    rect(x - 5 * scale, baseY - 52 * scale, 4 * scale, 52 * scale, '#5d3a24');
    ctx.strokeStyle = '#4a2e1c';
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(x, baseY - 40 * scale);
    ctx.lineTo(x - 18 * scale, baseY - 58 * scale);
    ctx.moveTo(x, baseY - 46 * scale);
    ctx.lineTo(x + 16 * scale, baseY - 62 * scale);
    ctx.stroke();
    // Canopy clusters: three autumn tones, dithered edges, rim-lit right side.
    const tones = ['#a63d2f', '#c95a2a', '#e8743b', '#8a4a2b'];
    for (let i = 0; i < 5; i += 1) {
      const ox = (hash(seed * 13 + i) - 0.5) * 56 * scale;
      const oy = -62 * scale - hash(seed * 29 + i) * 34 * scale;
      const s = (26 + hash(seed * 7 + i) * 16) * scale;
      const cx = x + ox - s / 2;
      const cy = baseY + oy - s / 2;
      rect(cx, cy, s, s, tones[i % tones.length]);
      // Dither: checker of the next tone along the bottom edge.
      ctx.fillStyle = tones[(i + 1) % tones.length];
      const cell = Math.max(4, s / 5);
      for (let dx = 0; dx < s - cell; dx += cell * 2) {
        ctx.fillRect(cx + dx, cy + s - cell, cell, cell);
      }
      // Rim light where the cluster faces the sun.
      if (ox > 0) rect(cx + s - 5 * scale, cy + 4 * scale, 5 * scale, s - 8 * scale, '#f2a541');
    }
  }

  function drawKitchenProps(x, baseY, scale, seed, time) {
    propShadow(x + 150 * scale, 320 * scale, baseY);
    // A giant oven silhouette with a glowing mouth and a smoking chimney.
    const w = 170 * scale;
    const h = 130 * scale;
    rect(x, baseY - h, w, h, '#33303a');
    rect(x + w * 0.86, baseY - h, w * 0.14, h, 'rgba(255, 190, 110, 0.08)');
    ctx.fillStyle = 'rgba(10, 8, 12, 0.5)';
    for (let px = x + 22 * scale; px < x + w - 8 * scale; px += 26 * scale) {
      ctx.fillRect(px, baseY - h, 3 * scale, h);
    }
    rect(x + w * 0.72, baseY - h - 44 * scale, 22 * scale, 44 * scale, '#26232c');
    rect(x + w * 0.7, baseY - h - 50 * scale, 26 * scale, 7 * scale, '#1c1a20');
    // Smoke puffs drifting off the chimney cap.
    for (let i = 0; i < 3; i += 1) {
      const phase = (time * 0.4 + i / 3 + hash(seed * 7) * 0.6) % 1;
      const px = x + w * 0.83 - phase * 34 * scale;
      const py = baseY - h - 56 * scale - phase * 52 * scale;
      const s = (10 + phase * 18) * scale;
      ctx.fillStyle = `rgba(160, 150, 160, ${(0.35 * (1 - phase)).toFixed(3)})`;
      ctx.fillRect(px - s / 2, py - s / 2, s, s * 0.8);
    }
    rect(x + w * 0.14, baseY - h * 0.72, w * 0.72, h * 0.44, '#1c1a20');
    rect(x + w * 0.18, baseY - h * 0.68, w * 0.64, h * 0.36, '#e8743b');
    rect(x + w * 0.24, baseY - h * 0.62, w * 0.2, h * 0.24, '#ffb37d');
    rect(x + w * 0.52, baseY - h * 0.6, w * 0.14, h * 0.2, '#ffd98a');
    rect(x + w * 0.1, baseY - h * 0.76, w * 0.8, h * 0.52, 'rgba(255, 138, 60, 0.07)');
    // Hanging pans on a rack beside it, each with a lit rim.
    const rackX = x + w + 30 * scale;
    rect(rackX, baseY - h - 10 * scale, 130 * scale, 8 * scale, '#26232c');
    rect(rackX + 6 * scale, baseY - h - 2 * scale, 6 * scale, h, '#26232c');
    rect(rackX + 118 * scale, baseY - h - 2 * scale, 6 * scale, h, '#26232c');
    for (let i = 0; i < 3; i += 1) {
      const px = rackX + (16 + i * 42) * scale;
      rect(px + 10 * scale, baseY - h - 2 * scale, 4 * scale, 22 * scale, '#26232c');
      ctx.fillStyle = '#4a4a55';
      ctx.beginPath();
      ctx.arc(px + 12 * scale, baseY - h + 34 * scale, 14 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(247, 234, 209, 0.45)';
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(px + 12 * scale, baseY - h + 34 * scale, 11 * scale, -0.4, 1.1);
      ctx.stroke();
    }
  }

  function drawCornfield(x, baseY, scale, seed) {
    propShadow(x + 70 * scale, 160 * scale, baseY);
    // Row of corn stalks with leaves and ears.
    for (let s = 0; s < 7; s += 1) {
      const sx = x + s * 20 * scale + hash(seed * 7 + s) * 6 * scale;
      const sh = (62 + hash(seed * 11 + s * 3) * 26) * scale;
      rect(sx, baseY - sh, 4 * scale, sh, '#5d7a3a');
      rect(sx + 1 * scale, baseY - sh, 2 * scale, sh, '#7a9a4a');
      // Leaves: stepped blades angling out.
      ctx.fillStyle = '#6b8f3f';
      ctx.fillRect(sx - 10 * scale, baseY - sh * 0.62, 11 * scale, 4 * scale);
      ctx.fillRect(sx + 3 * scale, baseY - sh * 0.45, 11 * scale, 4 * scale);
      ctx.fillRect(sx - 8 * scale, baseY - sh * 0.3, 9 * scale, 3 * scale);
      // Tassel on top and a corn ear mid stalk.
      rect(sx - 2 * scale, baseY - sh - 8 * scale, 8 * scale, 8 * scale, '#d9b06a');
      if (hash(seed * 13 + s) > 0.35) {
        rect(sx + 4 * scale, baseY - sh * 0.55, 7 * scale, 12 * scale, '#f2c94c');
        rect(sx + 4 * scale, baseY - sh * 0.55 + 9 * scale, 7 * scale, 4 * scale, '#6b8f3f');
      }
    }
  }

  function drawSunflowers(x, baseY, scale, seed) {
    propShadow(x + 50 * scale, 120 * scale, baseY);
    for (let s = 0; s < 5; s += 1) {
      const sx = x + s * 22 * scale + hash(seed * 17 + s) * 8 * scale;
      const sh = (52 + hash(seed * 19 + s * 7) * 24) * scale;
      rect(sx + 4 * scale, baseY - sh, 4 * scale, sh, '#5d7a3a');
      ctx.fillStyle = '#6b8f3f';
      ctx.fillRect(sx - 6 * scale, baseY - sh * 0.4, 11 * scale, 4 * scale);
      ctx.fillRect(sx + 8 * scale, baseY - sh * 0.55, 11 * scale, 4 * scale);
      // Flower head: petal ring plus dark centre.
      const cx = sx + 6 * scale;
      const cy = baseY - sh - 8 * scale;
      ctx.fillStyle = '#e8c15a';
      ctx.beginPath();
      ctx.arc(cx, cy, 11 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f7d98a';
      ctx.beginPath();
      ctx.arc(cx - 3 * scale, cy - 3 * scale, 6 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5d3a1e';
      ctx.beginPath();
      ctx.arc(cx, cy, 6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHaystack(x, baseY, scale, seed) {
    propShadow(x + 45 * scale, 110 * scale, baseY);
    // Central pole poking through the top.
    rect(x + 42 * scale, baseY - 108 * scale, 5 * scale, 108 * scale, '#7a5230');
    // Straw mound: layered stepped dome in three tones.
    const layers = [
      { y: 0, w: 92, c: '#c99a3c' },
      { y: 16, w: 80, c: '#e8c15a' },
      { y: 32, w: 66, c: '#d9a84c' },
      { y: 48, w: 50, c: '#e8c15a' },
      { y: 64, w: 34, c: '#c99a3c' },
      { y: 78, w: 20, c: '#e8c15a' },
    ];
    for (const layer of layers) {
      const lw = layer.w * scale;
      rect(x + (92 * scale - lw) / 2, baseY - (layer.y + 16) * scale, lw, 16 * scale, layer.c);
    }
    // Straw streaks, stable per stack.
    ctx.fillStyle = 'rgba(138, 90, 51, 0.35)';
    for (let s = 0; s < 10; s += 1) {
      const sx = x + hash(seed * 23 + s * 7) * 80 * scale;
      const sy = baseY - (8 + hash(seed * 29 + s) * 70) * scale;
      ctx.fillRect(sx, sy, 14 * scale, 3 * scale);
    }
    // Loose straw scattered at the foot.
    ctx.fillStyle = '#e8c15a';
    for (let s = 0; s < 6; s += 1) {
      const sx = x - 10 * scale + hash(seed * 31 + s * 3) * 110 * scale;
      ctx.fillRect(sx, baseY - 4 * scale, 10 * scale, 3 * scale);
    }
  }

  function drawMidProps(scroll, stage, time) {
    const span = 620;
    const offset = (scroll * 0.55) % span;
    const first = Math.floor((scroll * 0.55) / span);
    const iFrom = Math.floor(VIEW.x0 / span) - 1;
    const iTo = Math.ceil(VIEW.x1 / span) + 1;
    for (let i = iFrom; i < iTo; i += 1) {
      const seg = first + i;
      const x = i * span - offset + hash(seg * 3) * 150;
      const kind = Math.floor(hash(seg * 11) * 7);
      if (stage === 2) {
        if (kind === 0) drawKitchenProps(x, FIELD.groundY, 1, seg, time);
        else if (kind === 1) drawTree(x + 60, FIELD.groundY, 1.1, seg);
        else if (kind === 2) drawBarn(x, FIELD.groundY, 0.9, time, seg);
        else if (kind === 3) drawSilo(x + 40, FIELD.groundY, 0.9, seg);
        else if (kind === 4) drawCornfield(x, FIELD.groundY, 1, seg);
        else if (kind === 5) drawHaystack(x + 20, FIELD.groundY, 1, seg);
        else drawSunflowers(x + 20, FIELD.groundY, 1, seg);
      } else if (kind === 0) drawBarn(x, FIELD.groundY, 1, time, seg);
      else if (kind === 1) drawSilo(x + 40, FIELD.groundY, 1, seg);
      else if (kind === 2) drawWindmill(x + 80, FIELD.groundY, 1, time);
      else if (kind === 3) drawTree(x + 60, FIELD.groundY, 1.2, seg);
      else if (kind === 4) drawCornfield(x, FIELD.groundY, 1, seg);
      else if (kind === 5) drawSunflowers(x + 20, FIELD.groundY, 1, seg);
      else drawHaystack(x + 20, FIELD.groundY, 1, seg);
    }
  }

  function drawFenceLine(scroll) {
    const postGap = 92;
    const offset = scroll * 0.82 % postGap;
    const xFrom = Math.floor((VIEW.x0 + offset) / postGap) * postGap - offset;
    ctx.fillStyle = 'rgba(59, 35, 20, 0.55)';
    for (let x = xFrom; x < VIEW.x1; x += postGap) {
      ctx.fillRect(x, FIELD.groundY - 34, 7, 34);
    }
    ctx.fillStyle = 'rgba(122, 82, 48, 0.55)';
    for (let x = xFrom; x < VIEW.x1; x += postGap) {
      ctx.fillRect(x, FIELD.groundY - 34, 7, 4);
    }
    ctx.fillStyle = 'rgba(59, 35, 20, 0.55)';
    ctx.fillRect(VIEW.x0, FIELD.groundY - 26, VIEW.x1 - VIEW.x0, 5);
    ctx.fillStyle = 'rgba(43, 24, 14, 0.55)';
    ctx.fillRect(VIEW.x0, FIELD.groundY - 12, VIEW.x1 - VIEW.x0, 5);
  }

  function drawGround(scroll, stage) {
    const sky = STAGE_SKY[stage];
    const depth = VIEW.y1 - FIELD.groundY;
    rect(VIEW.x0, FIELD.groundY, VIEW.x1 - VIEW.x0, depth, sky.ground);
    rect(VIEW.x0, FIELD.groundY, VIEW.x1 - VIEW.x0, 10, sky.groundDark);
    rect(VIEW.x0, FIELD.groundY + 10, VIEW.x1 - VIEW.x0, 4, mix(sky.ground, sky.groundDark, 0.5));
    // Dirt clumps and pebbles below the surface line.
    const clumpGap = 38;
    const cOffset = scroll % clumpGap;
    const cFirst = Math.floor(scroll / clumpGap);
    const ciFrom = Math.floor(VIEW.x0 / clumpGap) - 1;
    const ciTo = Math.ceil(VIEW.x1 / clumpGap) + 1;
    for (let i = ciFrom; i < ciTo; i += 1) {
      const seg = cFirst + i;
      const x = i * clumpGap - cOffset + hash(seg * 31) * 18;
      const y = FIELD.groundY + 18 + hash(seg * 37) * Math.max(10, depth - 28);
      ctx.fillStyle = sky.groundDark;
      ctx.fillRect(x, y, 8 + hash(seg * 41) * 12, 4);
      ctx.fillRect(x + 4, y - 3, 6 + hash(seg * 43) * 8, 3);
      if (hash(seg * 47) > 0.55) {
        ctx.fillStyle = 'rgba(247, 234, 209, 0.22)';
        ctx.fillRect(x + 14, y + 6, 4, 3);
        ctx.fillStyle = sky.groundDark;
        ctx.fillRect(x + 14, y + 9, 4, 2);
      }
    }
    // Stage dressing: hay stubble in the hayfield, gravel and cracks in
    // the kitchen yard.
    if (stage === 1) {
      const stubGap = 26;
      const sOffset = scroll % stubGap;
      const sFirst = Math.floor(scroll / stubGap);
      const siFrom = Math.floor(VIEW.x0 / stubGap) - 1;
      const siTo = Math.ceil(VIEW.x1 / stubGap) + 1;
      ctx.fillStyle = 'rgba(232, 193, 90, 0.4)';
      for (let i = siFrom; i < siTo; i += 1) {
        const seg = sFirst + i;
        const x = i * stubGap - sOffset + hash(seg * 53) * 10;
        ctx.fillRect(x, FIELD.groundY + 14 + hash(seg * 59) * 8, 3, 8);
        ctx.fillRect(x + 9, FIELD.groundY + 38 + hash(seg * 61) * 10, 3, 7);
      }
    } else if (stage === 2) {
      const gravelGap = 22;
      const gOffset = scroll % gravelGap;
      const gFirst = Math.floor(scroll / gravelGap);
      const giFrom = Math.floor(VIEW.x0 / gravelGap) - 1;
      const giTo = Math.ceil(VIEW.x1 / gravelGap) + 1;
      for (let i = giFrom; i < giTo; i += 1) {
        const seg = gFirst + i;
        const x = i * gravelGap - gOffset + hash(seg * 67) * 10;
        const y = FIELD.groundY + 16 + hash(seg * 71) * Math.max(10, depth - 26);
        ctx.fillStyle = hash(seg * 73) > 0.5 ? 'rgba(180, 170, 160, 0.3)' : 'rgba(20, 14, 10, 0.35)';
        ctx.fillRect(x, y, 4, 3);
        if (hash(seg * 79) > 0.8) {
          ctx.fillStyle = 'rgba(20, 14, 10, 0.4)';
          ctx.fillRect(x + 6, y + 10, 14, 2);
        }
      }
    }
    // Grass tufts along the top edge, scrolling at full speed: three blades
    // with lit tips and the odd seed head.
    const tuftGap = 46;
    const offset = scroll % tuftGap;
    const first = Math.floor(scroll / tuftGap);
    const tiFrom = Math.floor(VIEW.x0 / tuftGap) - 1;
    const tiTo = Math.ceil(VIEW.x1 / tuftGap) + 1;
    for (let i = tiFrom; i < tiTo; i += 1) {
      const seg = first + i;
      const x = i * tuftGap - offset + hash(seg * 17) * 20;
      const h = 7 + hash(seg * 23) * 8;
      ctx.fillStyle = sky.grass;
      ctx.fillRect(x, FIELD.groundY - h, 4, h);
      ctx.fillRect(x + 6, FIELD.groundY - h * 0.7, 4, h * 0.7);
      ctx.fillRect(x + 12, FIELD.groundY - h * 0.85, 3, h * 0.85);
      ctx.fillStyle = mix(sky.grass, '#ffd98a', 0.45);
      ctx.fillRect(x, FIELD.groundY - h, 4, 3);
      ctx.fillRect(x + 12, FIELD.groundY - h * 0.85, 3, 3);
      if (hash(seg * 83) > 0.6) {
        ctx.fillStyle = '#e8c15a';
        ctx.fillRect(x + 5, FIELD.groundY - h - 4, 4, 4);
      }
    }
  }

  /** Near foreground strip: dark grass, flowers and stones scrolling a
   * touch faster than the world, low on the ground so it never hides play. */
  function drawForeground(scroll, stage) {
    const sky = STAGE_SKY[stage];
    const dark = mix(sky.groundDark, '#140a10', 0.3);
    const gap = 64;
    const fast = scroll * 1.18;
    const offset = fast % gap;
    const first = Math.floor(fast / gap);
    const iFrom = Math.floor(VIEW.x0 / gap) - 1;
    const iTo = Math.ceil(VIEW.x1 / gap) + 1;
    for (let i = iFrom; i < iTo; i += 1) {
      const seg = first + i;
      const x = i * gap - offset + hash(seg * 89) * 26;
      const baseY = VIEW.y1 - 2;
      // A tuft of 3 to 5 blades, each its own height and lean.
      const blades = 3 + Math.floor(hash(seg * 91) * 3);
      ctx.fillStyle = dark;
      for (let b = 0; b < blades; b += 1) {
        const bh = 13 + hash(seg * 97 + b * 7) * 30;
        const bx = x + b * 7 + hash(seg * 93 + b) * 3;
        const lean = Math.round((hash(seg * 95 + b) - 0.5) * 6);
        ctx.fillRect(bx, baseY - bh, 4, bh);
        ctx.fillRect(bx + lean, baseY - bh - 4, 4, 5);
      }
      // A flower on some tufts: stem plus a two-tone head.
      if (hash(seg * 101) > 0.55) {
        const fx = x + 34;
        const fh = 16 + hash(seg * 103) * 14;
        ctx.fillStyle = dark;
        ctx.fillRect(fx, baseY - fh, 3, fh);
        ctx.fillStyle = hash(seg * 107) > 0.5 ? '#e8743b' : '#f7ead1';
        ctx.fillRect(fx - 4, baseY - fh - 6, 11, 7);
        ctx.fillStyle = '#e8c15a';
        ctx.fillRect(fx - 1, baseY - fh - 4, 4, 3);
      }
      // A rounded stone on others.
      if (hash(seg * 109) > 0.6) {
        const sx = x + 46;
        ctx.fillStyle = mix(sky.groundDark, '#9a8f82', 0.35);
        ctx.fillRect(sx, baseY - 8, 16, 8);
        ctx.fillRect(sx + 3, baseY - 11, 10, 4);
        ctx.fillStyle = 'rgba(247, 234, 209, 0.18)';
        ctx.fillRect(sx + 3, baseY - 11, 6, 3);
      }
    }
  }

  // ---- actors --------------------------------------------------------------

  /** Stepped two-tone contact shadow, centred at cx on the ground line. */
  function drawShadow(cx, w) {
    ctx.fillStyle = 'rgba(20, 10, 8, 0.18)';
    ctx.fillRect(cx - w / 2, FIELD.groundY - 3, w, 6);
    ctx.fillStyle = 'rgba(20, 10, 8, 0.3)';
    ctx.fillRect(cx - w * 0.32, FIELD.groundY - 4, w * 0.64, 5);
  }

  function drawTurkey(state) {
    const t = state.turkey;
    let sprite = sprites.turkeyRunA;
    if (!t.grounded) sprite = sprites.turkeyJump;
    else if (t.ducking) sprite = sprites.turkeyDuck;
    else if (Math.floor(t.runTime / 0.09) % 2 === 1) sprite = sprites.turkeyRunB;
    const x = TURKEY.x - 6;
    // A little run bob on the ground, a lean into the arc in the air.
    const bob = t.grounded && !t.ducking ? Math.abs(Math.sin(t.runTime * 14)) * 3 : 0;
    const y = FIELD.groundY - t.height - sprite.height - bob;
    // Soft shadow on the ground, shrinking as the turkey rises.
    const shadowW = Math.max(26, 84 - t.height * 0.22);
    drawShadow(TURKEY.x + TURKEY.width / 2, shadowW);
    ctx.save();
    if (state.invulnTimer > 0 && Math.floor(state.time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
    if (!t.grounded) {
      const tilt = Math.max(-0.12, Math.min(0.14, t.vy * 0.00012));
      ctx.translate(x + sprite.width / 2, y + sprite.height / 2);
      ctx.rotate(tilt);
      ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    } else {
      ctx.drawImage(sprite, x, y);
    }
    ctx.restore();
  }

  function drawFarmer(state) {
    const f = state.farmer;
    const sprite = Math.floor(f.runTime / 0.11) % 2 === 0 ? sprites.farmerRunA : sprites.farmerRunB;
    const x = TURKEY.x - f.gap - FARMER_W + 26;
    const bob = Math.abs(Math.sin(f.runTime * 9)) * 5;
    const y = FIELD.groundY - sprite.height - bob;
    drawShadow(x + 48, 72);
    ctx.drawImage(sprite, x, y);
    if (f.shoutTimer > 0) {
      // Speech bubble: a cream box with a tail, pixel text inside.
      const bx = x + FARMER_W - 6;
      const by = y - 46;
      rect(bx, by, 92, 34, PALETTE.cream);
      rect(bx + 8, by + 34, 14, 10, PALETTE.cream);
      drawPixelText(ctx, 'HEY!', bx + 46, by + 7, { scale: 3, color: PALETTE.barnRed, align: 'center' });
    }
  }

  function drawObstacles(state) {
    for (const o of state.obstacles) {
      if (!o.active) continue;
      const screenX = o.worldX - state.scroll + TURKEY.x;
      if (screenX < VIEW.x0 - 220 || screenX > VIEW.x1 + 60) continue;
      if (o.kind === 'knife') {
        const sprite = sprites.knife;
        const cy = FIELD.groundY - (o.knifeH ?? 56) - o.height / 2;
        ctx.save();
        ctx.translate(screenX + o.width / 2, cy);
        ctx.rotate(o.spin);
        ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
        ctx.restore();
      } else if (o.kind === 'haybale') {
        const sprite = sprites.haybale;
        ctx.save();
        ctx.translate(screenX + o.width / 2, FIELD.groundY - o.height / 2);
        ctx.rotate(-state.scroll / 30);
        ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
        ctx.restore();
      } else {
        const sprite = sprites[o.kind];
        drawShadow(screenX + o.width / 2, o.width - 4);
        ctx.drawImage(sprite, screenX + (o.width - sprite.width) / 2, FIELD.groundY - sprite.height);
        if (o.kind === 'oven') {
          // Flame flicker in the oven mouth, a label so the hazard reads at
          // a glance, heat glow spilling out, and smoke off the chimney.
          const flick = Math.sin(state.time * 17 + o.worldX) * 3;
          rect(screenX + 26, FIELD.groundY - 62 + flick, 16, 22, '#ffb37d');
          rect(screenX + 62, FIELD.groundY - 58 - flick, 14, 18, '#ffd98a');
          rect(screenX + 20, FIELD.groundY - 34, o.width - 40, 30, 'rgba(255, 138, 60, 0.10)');
          const chimneyX = screenX + (o.width - sprite.width) / 2 + 48;
          for (let i = 0; i < 3; i += 1) {
            const phase = (state.time * 0.45 + i / 3 + hash(o.worldX) * 0.7) % 1;
            const px = chimneyX - phase * 26;
            const py = FIELD.groundY - sprite.height - 6 - phase * 44;
            const s = 7 + phase * 13;
            ctx.fillStyle = `rgba(160, 150, 160, ${(0.4 * (1 - phase)).toFixed(3)})`;
            ctx.fillRect(px - s / 2, py - s / 2, s, s * 0.8);
          }
          drawPixelText(ctx, 'OVEN', screenX + o.width / 2, FIELD.groundY - sprite.height - 24, {
            scale: 2, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center',
          });
        }
      }
    }
  }

  function drawCorns(state) {
    for (const c of state.corns) {
      if (!c.active) continue;
      const screenX = c.worldX - state.scroll + TURKEY.x;
      if (screenX < VIEW.x0 - 80 || screenX > VIEW.x1 + 40) continue;
      const bob = Math.sin(c.bobPhase) * 5;
      const y = FIELD.groundY - c.heightAboveGround - 24 + bob;
      // A warm halo so the pickup pops against the dusk.
      const pulse = 0.14 + 0.05 * Math.sin(c.bobPhase * 2);
      ctx.fillStyle = `rgba(242, 201, 76, ${pulse.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(screenX, y + sprites.corn.height / 2, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(sprites.corn, screenX - sprites.corn.width / 2, y);
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      const fade = Math.min(1, p.life / (p.maxLife * 0.6));
      ctx.save();
      ctx.globalAlpha = fade;
      const y = FIELD.groundY - p.y;
      if (p.kind === 'feather') {
        ctx.translate(p.x, y);
        ctx.rotate(p.spin * p.life);
        ctx.drawImage(sprites.feather, -12, -16, 24, 32);
      } else if (p.kind === 'leaf') {
        ctx.fillStyle = p.spin > 0 ? '#c95a2a' : '#e8a33c';
        ctx.fillRect(p.x, y, p.size + 3, p.size);
        ctx.fillStyle = p.spin > 0 ? '#a63d2f' : '#c9822e';
        ctx.fillRect(p.x, y + p.size - 2, p.size + 3, 2);
      } else if (p.kind === 'spark') {
        ctx.fillStyle = '#ffb37d';
        ctx.fillRect(p.x, y, 3, 3);
        ctx.fillStyle = '#ffd98a';
        ctx.fillRect(p.x + 1, y + 1, 1, 1);
      } else if (p.kind === 'sparkle') {
        ctx.fillStyle = '#f2c94c';
        ctx.fillRect(p.x - 4, y - 1, 9, 3);
        ctx.fillRect(p.x - 1, y - 4, 3, 9);
        ctx.fillStyle = '#f7ead1';
        ctx.fillRect(p.x - 1, y - 1, 3, 3);
      } else {
        ctx.fillStyle = 'rgba(217, 195, 154, 0.6)';
        ctx.fillRect(p.x, y, p.size, p.size * 0.7);
        ctx.fillStyle = 'rgba(160, 120, 80, 0.5)';
        ctx.fillRect(p.x + 1, y + p.size * 0.7 - 2, p.size - 2, 2);
      }
      ctx.restore();
    }
  }

  function drawPopups(state) {
    for (const p of state.popups) {
      const alpha = Math.min(1, p.life / 0.4);
      drawPixelText(ctx, p.text, p.x, FIELD.groundY - p.y, {
        scale: 3, color: p.colour, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center', alpha,
      });
    }
  }

  // ---- HUD and screens -------------------------------------------------------

  /** Framed pixel panel: dark plum fill, straw border, inner shade line,
   * a lit top edge and rivets in the corners. */
  function hudPanel(x, y, w, h) {
    rect(x, y, w, h, 'rgba(26, 14, 22, 0.80)');
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.strokeStyle = 'rgba(20, 8, 12, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    rect(x + 3, y + 3, w - 6, 3, 'rgba(255, 220, 150, 0.28)');
    ctx.fillStyle = PALETTE.straw;
    for (const [rx, ry] of [[x + 7, y + 7], [x + w - 11, y + 7], [x + 7, y + h - 11], [x + w - 11, y + h - 11]]) {
      ctx.fillRect(rx, ry, 4, 4);
    }
  }

  function drawHUD(state, best) {
    const leftX = VIEW.x0 + 16;
    const topY = VIEW.y0 + 12;

    // Score block, top left, in its own panel.
    hudPanel(leftX, topY, 256, 106);
    drawPixelText(ctx, `SCORE ${String(state.score).padStart(6, '0')}`, leftX + 16, topY + 12, {
      scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink,
    });
    drawPixelText(ctx, `BEST ${String(Math.max(best, state.score)).padStart(6, '0')}`, leftX + 16, topY + 40, {
      scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink,
    });
    ctx.drawImage(sprites.corn, leftX + 16, topY + 62, 22, 33);
    drawPixelText(ctx, `x ${state.cornCount}`, leftX + 46, topY + 70, {
      scale: 2, color: PALETTE.straw, shadowColor: PALETTE.ink,
    });
    drawPixelText(ctx, 'CORN', leftX + 46, topY + 88, { scale: 1, color: PALETTE.creamDim });

    // Progress to freedom, top centre, with stage ticks and a finish flag.
    const barW = 430;
    const barX = FIELD.width / 2 - barW / 2;
    const progress = Math.min(1, state.distanceM / GOAL_METRES);
    hudPanel(barX - 22, topY, barW + 44, 82);
    drawPixelText(ctx, 'FREEDOM', FIELD.width / 2, topY + 8, {
      scale: 2, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    rect(barX - 3, topY + 30, barW + 6, 18, PALETTE.ink);
    rect(barX, topY + 33, barW, 12, 'rgba(247, 234, 209, 0.25)');
    rect(barX, topY + 33, barW * progress, 12, PALETTE.straw);
    rect(barX, topY + 33, barW * progress, 4, '#f7d98a');
    // Stage boundary ticks at 500m and 1000m.
    for (const m of [500, 1000]) {
      const tx = barX + (barW * m) / GOAL_METRES;
      rect(tx - 1, topY + 28, 3, 22, PALETTE.cream);
    }
    // Finish flag at the right end of the bar.
    const flagX = barX + barW + 2;
    rect(flagX, topY + 18, 3, 32, PALETTE.cream);
    ctx.fillStyle = PALETTE.danger;
    ctx.beginPath();
    ctx.moveTo(flagX + 3, topY + 18);
    ctx.lineTo(flagX + 19, topY + 24);
    ctx.lineTo(flagX + 3, topY + 30);
    ctx.closePath();
    ctx.fill();
    const remaining = Math.max(0, GOAL_METRES - Math.floor(state.distanceM));
    drawPixelText(ctx, `${remaining}M TO FREEDOM`, FIELD.width / 2, topY + 56, {
      scale: 2, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center',
    });

    // Feathers (lives) and stage name, top right, in a panel with slots.
    const rightX = VIEW.x1 - 16 - 256;
    hudPanel(rightX, topY, 256, 106);
    for (let i = 0; i < 3; i += 1) {
      const slotX = rightX + 256 - 52 - i * 44;
      rect(slotX - 4, topY + 8, 36, 46, 'rgba(20, 8, 12, 0.55)');
      ctx.strokeStyle = 'rgba(232, 193, 90, 0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(slotX - 3, topY + 9, 34, 44);
      ctx.save();
      if (i >= state.feathers) ctx.globalAlpha = 0.22;
      ctx.drawImage(sprites.feather, slotX + 1, topY + 13, 26, 35);
      ctx.restore();
    }
    drawPixelText(ctx, 'FEATHERS', rightX + 16, topY + 16, { scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink });
    drawPixelText(ctx, STAGE_NAMES[state.stage], rightX + 240, topY + 66, {
      scale: 2, color: PALETTE.straw, shadowColor: PALETTE.ink, align: 'right',
    });
    drawPixelText(ctx, `STAGE ${state.stage + 1} OF 3`, rightX + 240, topY + 86, {
      scale: 1, color: PALETTE.creamDim, align: 'right',
    });

    // Farmer danger warning, a red tag under the score panel.
    if (state.farmer.gap < 165 && Math.floor(state.time * 5) % 2 === 0) {
      rect(leftX, topY + 114, 150, 36, 'rgba(120, 20, 10, 0.85)');
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 3;
      ctx.strokeRect(leftX + 1.5, topY + 115.5, 147, 33);
      drawPixelText(ctx, 'FARMER!', leftX + 75, topY + 121, {
        scale: 3, color: '#ffd9d0', shadowColor: PALETTE.ink, align: 'center',
      });
    }

    if (state.stageBannerTimer > 0) {
      const alpha = Math.min(1, state.stageBannerTimer / 0.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 440;
      const bx = FIELD.width / 2 - bw / 2;
      const by = VIEW.y0 + 132;
      hudPanel(bx, by, bw, 108);
      drawPixelText(ctx, '*', bx + 34, by + 40, { scale: 3, color: PALETTE.straw, align: 'center' });
      drawPixelText(ctx, '*', bx + bw - 34, by + 40, { scale: 3, color: PALETTE.straw, align: 'center' });
      drawPixelText(ctx, `STAGE ${state.stage + 1}`, FIELD.width / 2, by + 16, {
        scale: 5, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
      });
      drawPixelText(ctx, STAGE_NAMES[state.stage], FIELD.width / 2, by + 62, {
        scale: 3, color: PALETTE.straw, shadowColor: PALETTE.ink, align: 'center',
      });
      ctx.restore();
    }
  }

  function panel(x, y, w, h) {
    rect(x, y, w, h, PALETTE.panel);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  /** A hanging wooden sign: horizontal planks with grain, a dark frame,
   * corner nails and two ropes running up out of the top corners. */
  function woodSign(x, y, w, h) {
    // Ropes.
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 26, y);
    ctx.lineTo(x + 10, y - 46);
    ctx.moveTo(x + w - 26, y);
    ctx.lineTo(x + w - 10, y - 46);
    ctx.stroke();
    // Planks.
    const plankH = h / 4;
    const tones = ['#7a5230', '#6f482a', '#7a5230', '#654226'];
    for (let i = 0; i < 4; i += 1) {
      rect(x, y + i * plankH, w, plankH, tones[i]);
      rect(x, y + i * plankH, w, 3, 'rgba(255, 220, 150, 0.14)');
      rect(x, y + (i + 1) * plankH - 3, w, 3, 'rgba(30, 16, 8, 0.45)');
      // Grain streaks, stable per plank.
      ctx.fillStyle = 'rgba(40, 22, 10, 0.30)';
      for (let s = 0; s < 5; s += 1) {
        const gx = x + 20 + hash(i * 31 + s * 7) * (w - 90);
        const gy = y + i * plankH + 8 + hash(i * 17 + s * 3) * (plankH - 16);
        ctx.fillRect(gx, gy, 30 + hash(i * 13 + s) * 50, 3);
      }
    }
    // Frame and nails.
    ctx.strokeStyle = '#3d2412';
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    for (const [nx, ny] of [[x + 14, y + 14], [x + w - 18, y + 14], [x + 14, y + h - 18], [x + w - 18, y + h - 18]]) {
      rect(nx, ny, 5, 5, '#2a1a0e');
      rect(nx, ny, 2, 2, '#c9b18a');
    }
  }

  /** Logo type with two stacked shadow layers for a carved-wood depth. */
  function logoText(text, y, scale, face) {
    drawPixelText(ctx, text, FIELD.width / 2 + scale * 2, y + scale * 2, { scale, color: '#4a1a12', align: 'center' });
    drawPixelText(ctx, text, FIELD.width / 2 + scale, y + scale, { scale, color: PALETTE.barnRed, align: 'center' });
    drawPixelText(ctx, text, FIELD.width / 2, y, { scale, color: face, align: 'center' });
  }

  /** Render-only autumn leaves drifting down the title and end screens. */
  function drawDriftingLeaves(time, count) {
    const viewW = VIEW.x1 - VIEW.x0;
    const viewH = VIEW.y1 - VIEW.y0;
    for (let i = 0; i < count; i += 1) {
      const fall = 26 + hash(i * 7) * 30;
      const y = VIEW.y0 + ((hash(i * 13) * (viewH + 60) + time * fall) % (viewH + 60)) - 30;
      const x = VIEW.x0 + hash(i * 17) * viewW + Math.sin(time * 1.4 + i * 2.1) * 22;
      const tone = i % 3;
      ctx.fillStyle = tone === 0 ? '#c95a2a' : tone === 1 ? '#e8a33c' : '#a63d2f';
      ctx.fillRect(x, y, 8, 5);
      ctx.fillStyle = 'rgba(30, 16, 8, 0.35)';
      ctx.fillRect(x, y + 3, 8, 2);
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(20, 8, 16, 0.35)';
    ctx.fillRect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, VIEW.y1 - VIEW.y0);
    drawDriftingLeaves(state.time, 12);
    logoText('GOBBLE OR', uiY(82), 10, PALETTE.cream);
    logoText('GOBBLED', uiY(164), 13, PALETTE.straw);
    // Straw rules framing the tagline, with a diamond at the centre.
    rect(FIELD.width / 2 - 260, uiY(278), 520, 3, PALETTE.straw);
    rect(FIELD.width / 2 - 5, uiY(274), 10, 10, PALETTE.straw);
    drawPixelText(ctx, 'THANKSGIVING IS COMING. YOU ARE THE MENU.', FIELD.width / 2, uiY(292), {
      scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });

    woodSign(FIELD.width / 2 - 330, uiY(344), 660, 128);
    drawPixelText(ctx, 'SPACE / CLICK - JUMP (HOLD = HIGHER, AGAIN = FLAP)', FIELD.width / 2, uiY(364), {
      scale: 2, color: PALETTE.cream, shadowColor: '#2a1608', align: 'center',
    });
    drawPixelText(ctx, 'S / DOWN - DUCK UNDER KNIVES', FIELD.width / 2, uiY(392), {
      scale: 2, color: PALETTE.cream, shadowColor: '#2a1608', align: 'center',
    });
    drawPixelText(ctx, 'SNATCH CORN, DODGE OVENS, REACH THE FOREST', FIELD.width / 2, uiY(420), {
      scale: 2, color: PALETTE.straw, shadowColor: '#2a1608', align: 'center',
    });

    drawPixelText(ctx, 'PRESS SPACE OR CLICK TO RUN', FIELD.width / 2, uiY(506), {
      scale: 4, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    if (best > 0) {
      drawPixelText(ctx, `BEST ${String(best).padStart(6, '0')}`, FIELD.width / 2, uiY(556), {
        scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink, align: 'center',
      });
    }
  }

  function drawStats(state, best, y) {
    const w = 440;
    const x = FIELD.width / 2 - w / 2;
    hudPanel(x, y, w, 122);
    drawPixelText(ctx, `SCORE ${String(state.score).padStart(6, '0')}`, FIELD.width / 2, y + 16, {
      scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    drawPixelText(ctx, `DISTANCE ${Math.floor(state.distanceM)}M OF ${GOAL_METRES}M`, FIELD.width / 2, y + 52, {
      scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink, align: 'center',
    });
    // Corn tally with its icon, next to the best score.
    const cornText = `x ${state.cornCount}`;
    ctx.drawImage(sprites.corn, FIELD.width / 2 - 108, y + 74, 18, 27);
    drawPixelText(ctx, cornText, FIELD.width / 2 - 84, y + 80, { scale: 2, color: PALETTE.straw, shadowColor: PALETTE.ink });
    drawPixelText(ctx, `BEST ${String(Math.max(best, state.score)).padStart(6, '0')}`, FIELD.width / 2 + 24, y + 80, {
      scale: 2, color: PALETTE.straw, shadowColor: PALETTE.ink,
    });
  }

  function drawCaught(state, best) {
    ctx.fillStyle = 'rgba(20, 8, 16, 0.45)';
    ctx.fillRect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, VIEW.y1 - VIEW.y0);
    drawPixelText(ctx, 'CAUGHT!', FIELD.width / 2, uiY(96), {
      scale: 11, color: PALETTE.danger, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    drawPixelText(ctx, 'DINNER IS SERVED...', FIELD.width / 2, uiY(192), {
      scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    // The farmer stands proud, turkey held upside down by its legs.
    const farmerW = 180;
    const farmerH = 135;
    const fx = FIELD.width / 2 - farmerW - 40;
    const fy = FIELD.groundY - farmerH;
    drawShadow(fx + 70, 110);
    ctx.drawImage(sprites.farmerProud, fx, fy, farmerW, farmerH);
    const handX = fx + farmerW - 6;
    const handY = fy + 26;
    ctx.save();
    ctx.translate(handX + sprites.turkeyRunA.width / 2, handY);
    ctx.scale(1, -1);
    ctx.drawImage(sprites.turkeyRunA, -sprites.turkeyRunA.width / 2, -sprites.turkeyRunA.height);
    ctx.restore();
    // Dizzy stars circling the turkey's head (now at the bottom).
    const headX = handX + sprites.turkeyRunA.width / 2;
    const headY = handY + sprites.turkeyRunA.height - 8;
    for (let i = 0; i < 3; i += 1) {
      const a = state.time * 2.4 + (i * Math.PI * 2) / 3;
      const sx = headX + Math.cos(a) * 46;
      const sy = headY + Math.sin(a) * 12;
      drawPixelText(ctx, '*', sx, sy, { scale: 3, color: PALETTE.straw, align: 'center' });
    }
    // Feathers scattered on the ground where the chase ended.
    for (let i = 0; i < 6; i += 1) {
      const gx = fx - 40 + hash(i * 7) * 380;
      const gy = FIELD.groundY - 12 + hash(i * 11) * 8;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(Math.PI / 2 + (hash(i * 13) - 0.5) * 0.9);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(sprites.feather, -10, -14, 20, 28);
      ctx.restore();
    }
    drawStats(state, best, uiY(252));
    drawPixelText(ctx, 'PRESS SPACE OR CLICK TO RUN AGAIN', FIELD.width / 2, uiY(404), {
      scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
  }

  /** Celebration confetti and falling feathers for the escape screen. */
  function drawConfetti(time) {
    const viewW = VIEW.x1 - VIEW.x0;
    const viewH = VIEW.y1 - VIEW.y0;
    const colours = ['#e8743b', '#e8c15a', '#9fd356', '#f7ead1', '#d94f3d'];
    for (let i = 0; i < 44; i += 1) {
      const fall = 55 + hash(i * 7) * 70;
      const y = VIEW.y0 + ((hash(i * 13) * (viewH + 40) + time * fall) % (viewH + 40)) - 20;
      const x = VIEW.x0 + hash(i * 17) * viewW + Math.sin(time * 2.2 + i * 1.9) * 16;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * (1 + hash(i * 19) * 2) + i);
      ctx.fillStyle = colours[i % colours.length];
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
    for (let i = 0; i < 5; i += 1) {
      const fall = 22 + hash(i * 23) * 14;
      const y = VIEW.y0 + ((hash(i * 29) * (viewH + 60) + time * fall) % (viewH + 60)) - 30;
      const x = VIEW.x0 + hash(i * 31) * viewW + Math.sin(time * 1.6 + i * 2.4) * 26;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(time * 1.8 + i) * 0.6);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(sprites.feather, -10, -14, 20, 28);
      ctx.restore();
    }
  }

  function drawEscaped(state, best) {
    ctx.fillStyle = 'rgba(16, 24, 12, 0.35)';
    ctx.fillRect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, VIEW.y1 - VIEW.y0);
    // Forest edge: a wall of dark trees across the whole view.
    for (let x = Math.floor(VIEW.x0 / 90) * 90 - 20; x < VIEW.x1; x += 90) {
      drawTree(x + 40, FIELD.groundY, 1.7, x);
    }
    drawConfetti(state.time);
    drawPixelText(ctx, 'ESCAPED!', FIELD.width / 2, uiY(96), {
      scale: 11, color: PALETTE.good, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    drawPixelText(ctx, 'NO TURKEY ON THIS TABLE.', FIELD.width / 2, uiY(192), {
      scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    // The turkey, free at last, with corn.
    const tx = FIELD.width / 2 - sprites.turkeyRunA.width / 2;
    drawShadow(FIELD.width / 2, 84);
    ctx.drawImage(sprites.turkeyRunA, tx, FIELD.groundY - sprites.turkeyRunA.height);
    ctx.drawImage(sprites.corn, tx + sprites.turkeyRunA.width + 16, FIELD.groundY - sprites.corn.height);
    drawStats(state, best, uiY(252));
    drawPixelText(ctx, 'PRESS SPACE OR CLICK TO RUN AGAIN', FIELD.width / 2, uiY(404), {
      scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(20, 8, 16, 0.5)';
    ctx.fillRect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, VIEW.y1 - VIEW.y0);
    drawPixelText(ctx, 'PAUSED', FIELD.width / 2, uiY(280), {
      scale: 8, color: PALETTE.cream, shadowColor: PALETTE.ink, outlineColor: PALETTE.ink, align: 'center',
    });
    drawPixelText(ctx, 'P OR ESC TO KEEP RUNNING', FIELD.width / 2, uiY(356), {
      scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink, align: 'center',
    });
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Fill with the stage's sky-top colour so even a rounding gap at the
    // canvas edge reads as sky, never as a black bar.
    ctx.fillStyle = STAGE_SKY[state.stage].top;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(viewScale, 0, 0, viewScale, -VIEW.x0 * viewScale, -VIEW.y0 * viewScale);
    ctx.imageSmoothingEnabled = false;

    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 0.6 : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawSky(state.stage);
    drawSunPulse(state.time);
    drawClouds(state.scroll, state.time);
    drawBirds(state.scroll, state.time);
    drawHills(state.scroll, state.stage);
    // Warm haze band just above the ground line for atmospheric depth.
    ctx.fillStyle = 'rgba(242, 165, 65, 0.10)';
    ctx.fillRect(VIEW.x0, FIELD.groundY - 46, VIEW.x1 - VIEW.x0, 46);
    ctx.fillStyle = 'rgba(255, 190, 110, 0.07)';
    ctx.fillRect(VIEW.x0, FIELD.groundY - 70, VIEW.x1 - VIEW.x0, 24);
    drawMidProps(state.scroll, state.stage, state.time);
    drawFenceLine(state.scroll);
    drawGround(state.scroll, state.stage);
    // End screens stage their own cast; the chase actors would double up.
    if (screen !== SCREEN_CAUGHT && screen !== SCREEN_ESCAPED) {
      drawCorns(state);
      drawFarmer(state);
      drawObstacles(state);
      drawTurkey(state);
      drawParticles(state);
      drawPopups(state);
    }
    drawForeground(state.scroll, state.stage);
    ctx.restore();

    // A gentle vignette to seat the scene in the dusk.
    if (!vignette || vignetteKey !== viewKey) {
      vignetteKey = viewKey;
      const viewW = VIEW.x1 - VIEW.x0;
      const viewH = VIEW.y1 - VIEW.y0;
      vignette = ctx.createRadialGradient(
        FIELD.width / 2, (VIEW.y0 + VIEW.y1) / 2, viewH * 0.45,
        FIELD.width / 2, (VIEW.y0 + VIEW.y1) / 2, viewW * 0.72,
      );
      vignette.addColorStop(0, 'rgba(20, 8, 16, 0)');
      vignette.addColorStop(1, 'rgba(20, 8, 16, 0.30)');
    }
    ctx.fillStyle = vignette;
    ctx.fillRect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, VIEW.y1 - VIEW.y0);

    // Red edge pulse while the farmer is close.
    if (screen === SCREEN_PLAY && state.farmer.gap < 165) {
      const pulse = 0.10 + 0.08 * Math.sin(state.time * 8);
      ctx.fillStyle = `rgba(255, 60, 30, ${pulse.toFixed(3)})`;
      ctx.fillRect(VIEW.x0, VIEW.y0, VIEW.x1 - VIEW.x0, 10);
      ctx.fillRect(VIEW.x0, VIEW.y1 - 10, VIEW.x1 - VIEW.x0, 10);
      ctx.fillRect(VIEW.x0, VIEW.y0, 10, VIEW.y1 - VIEW.y0);
      ctx.fillRect(VIEW.x1 - 10, VIEW.y0, 10, VIEW.y1 - VIEW.y0);
    }

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHUD(state, best);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_CAUGHT) drawCaught(state, best);
    else if (screen === SCREEN_ESCAPED) drawEscaped(state, best);
  }

  resize();
  return { draw };
}
