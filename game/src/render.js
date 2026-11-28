// All painting: a golden-hour farm at dusk in parallax layers, pixel-art
// characters from sprites.js, chunky pixel type from pixelfont.js, and the
// HUD and screens over the top. The logical field is 1280x720; the canvas is
// scaled to the window with smoothing off so pixels stay crisp.
//
// Enhanced art pass: the sky is pre-rendered per stage with banded dither,
// a glowing sun and (in the kitchen yard) early stars; hills come in two
// layers with a dithered rim-light crest; props carry plank seams, ladders,
// rust and smoke; the ground has clumps, pebbles and per-stage dressing.
// All of it is paint-only — the simulation in world.js is untouched.

import { FIELD, GOAL_METRES, PALETTE, STAGE_NAMES, STAGE_SKY, TURKEY } from './config.js';
import { drawPixelText } from './pixelfont.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_ESCAPED = 'escaped';

const FARMER_W = 132;
const FARMER_H = 90;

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
  let viewX = 0;
  let viewY = 0;
  let vignette = null;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    viewScale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    viewX = (canvas.width - FIELD.width * viewScale) / 2;
    viewY = (canvas.height - FIELD.height * viewScale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function rect(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  }

  // ---- background layers -------------------------------------------------

  // The sky is baked once per stage: banded dither instead of a smooth
  // gradient (pixel-art appropriate), a glowing low sun with a bright core,
  // and early stars once the kitchen yard gets dark.
  const skyCache = [null, null, null];

  function skyColourAt(sky, t) {
    return t < 0.55 ? mix(sky.top, sky.mid, t / 0.55) : mix(sky.mid, sky.low, (t - 0.55) / 0.45);
  }

  function buildSky(stage) {
    const sky = STAGE_SKY[stage];
    const c = document.createElement('canvas');
    c.width = FIELD.width;
    c.height = FIELD.groundY;
    const g = c.getContext('2d');
    const bandH = 12;
    for (let y = 0; y < FIELD.groundY; y += bandH) {
      g.fillStyle = skyColourAt(sky, y / FIELD.groundY);
      g.fillRect(0, y, FIELD.width, bandH);
      // Checker dither of the next band's colour along the seam.
      g.fillStyle = skyColourAt(sky, Math.min(1, (y + bandH) / FIELD.groundY));
      for (let x = ((y / bandH) % 2) * 6; x < FIELD.width; x += 12) {
        g.fillRect(x, y + bandH - 6, 6, 6);
      }
    }
    // The low sun: soft glow rings, then a pixel-stepped disc with a core.
    const sunX = 1020;
    const sunY = FIELD.groundY - 150;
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
      for (let i = 0; i < 90; i += 1) {
        const x = hash(i * 31 + 7) * FIELD.width;
        const y = hash(i * 17 + 3) * FIELD.groundY * 0.45;
        const s = hash(i * 13) > 0.8 ? 3 : 2;
        g.fillStyle = `rgba(247, 234, 209, ${(0.25 + hash(i * 7) * 0.5).toFixed(3)})`;
        g.fillRect(x, y, s, s);
      }
    }
    return c;
  }

  function drawSky(stage) {
    if (!skyCache[stage]) skyCache[stage] = buildSky(stage);
    ctx.drawImage(skyCache[stage], 0, 0);
  }

  function drawClouds(scroll, time) {
    const span = 460;
    const drift = scroll * 0.12 + time * 4;
    const offset = drift % span;
    const base = Math.floor(drift / span);
    const lit = 'rgba(247, 234, 209, 0.55)';
    const shade = 'rgba(180, 120, 110, 0.35)';
    for (let i = -1; i < 4; i += 1) {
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

  function hillHeight(worldX, seed) {
    return 90 + Math.sin(worldX * 0.004 + seed) * 34 + Math.sin(worldX * 0.011 + 2 + seed) * 16;
  }

  function drawHills(scroll, stage) {
    const sky = STAGE_SKY[stage];
    const step = 20;
    // Far layer: paler, slower, with tiny tree silhouettes on the crest.
    const farColour = mix(sky.hills, sky.low, 0.38);
    for (let x = 0; x < FIELD.width; x += step) {
      const worldX = x + scroll * 0.18;
      const h = hillHeight(worldX, 40) * 0.8 + 30;
      rect(x, FIELD.groundY - h, step, h, farColour);
    }
    const treeGap = 150;
    const tOffset = (scroll * 0.18) % treeGap;
    const tFirst = Math.floor((scroll * 0.18) / treeGap);
    ctx.fillStyle = mix(sky.hills, sky.top, 0.25);
    for (let i = -1; i < FIELD.width / treeGap + 1; i += 1) {
      const seg = tFirst + i;
      if (hash(seg * 19) < 0.35) continue;
      const x = i * treeGap - tOffset + hash(seg * 23) * 60;
      const h = hillHeight(x + scroll * 0.18, 40) * 0.8 + 30;
      const baseY = FIELD.groundY - h + 6;
      const s = 10 + hash(seg * 29) * 10;
      ctx.fillRect(x, baseY - s * 1.6, 4, s * 0.7);
      ctx.fillRect(x - s / 2, baseY - s * 1.6, s, s * 0.9);
    }
    // Near layer with a dithered rim-light crest catching the sun.
    const rim = mix(sky.hills, sky.sun, 0.3);
    for (let x = 0; x < FIELD.width; x += step) {
      const worldX = x + scroll * 0.3;
      const h = hillHeight(worldX, 0);
      rect(x, FIELD.groundY - h, step, h, sky.hills);
      if (Math.floor(worldX / step) % 2 === 0) {
        rect(x, FIELD.groundY - h, step, 5, rim);
      }
    }
  }

  function drawBarn(x, baseY, scale) {
    const w = 190 * scale;
    const h = 120 * scale;
    rect(x, baseY - h, w, h, '#7a3226');
    // Vertical plank seams and a sun-side sheen on the right boards.
    ctx.fillStyle = 'rgba(40, 16, 10, 0.35)';
    for (let px = x + 16 * scale; px < x + w - 6 * scale; px += 18 * scale) {
      ctx.fillRect(px, baseY - h, 3 * scale, h);
    }
    rect(x + w * 0.82, baseY - h, w * 0.18, h, 'rgba(255, 190, 110, 0.10)');
    // Roof: shaded left plane, sunlit right plane, ridge beam on top.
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
    rect(x + w / 2 - 4 * scale, baseY - h - 56 * scale, 8 * scale, 8 * scale, '#2e120c');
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
    // Loft window, lit, with a cross frame and a soft glow.
    rect(x + w * 0.42, baseY - h * 0.87, w * 0.16, h * 0.2, 'rgba(255, 217, 138, 0.25)');
    rect(x + w * 0.44, baseY - h * 0.85, w * 0.12, h * 0.16, '#ffd98a');
    rect(x + w * 0.495, baseY - h * 0.85, 3 * scale, h * 0.16, '#4a2018');
    rect(x + w * 0.44, baseY - h * 0.78, w * 0.12, 3 * scale, '#4a2018');
  }

  function drawSilo(x, baseY, scale) {
    const w = 54 * scale;
    const h = 190 * scale;
    rect(x, baseY - h, w, h, '#9a8f82');
    // Cylindrical shading: bright stripe left of centre, shade at the edge.
    rect(x + w * 0.22, baseY - h, 8 * scale, h, '#b5a894');
    rect(x + w - 10 * scale, baseY - h, 10 * scale, h, '#7d7264');
    // Horizontal bands with rust weeping from two of them.
    for (let i = 1; i < 5; i += 1) {
      rect(x, baseY - (h / 5) * i, w, 4 * scale, '#7d7264');
    }
    rect(x + w * 0.55, baseY - (h / 5) * 3, 5 * scale, 34 * scale, 'rgba(160, 90, 50, 0.35)');
    rect(x + w * 0.3, baseY - (h / 5) * 2, 4 * scale, 22 * scale, 'rgba(160, 90, 50, 0.3)');
    // Two-tone dome.
    ctx.fillStyle = '#b5a894';
    ctx.beginPath();
    ctx.arc(x + w / 2, baseY - h, w / 2, Math.PI, Math.PI * 1.5);
    ctx.fill();
    ctx.fillStyle = '#a3967f';
    ctx.beginPath();
    ctx.arc(x + w / 2, baseY - h, w / 2, Math.PI * 1.5, 0);
    ctx.fill();
    // Ladder up the left side.
    ctx.fillStyle = '#5d5347';
    ctx.fillRect(x + 6 * scale, baseY - h + 24 * scale, 3 * scale, h - 24 * scale);
    ctx.fillRect(x + 16 * scale, baseY - h + 24 * scale, 3 * scale, h - 24 * scale);
    for (let ry = baseY - h + 34 * scale; ry < baseY - 8 * scale; ry += 16 * scale) {
      ctx.fillRect(x + 6 * scale, ry, 13 * scale, 3 * scale);
    }
  }

  function drawWindmill(x, baseY, scale, time) {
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

  function drawMidProps(scroll, stage, time) {
    const span = 720;
    const offset = (scroll * 0.55) % span;
    const first = Math.floor((scroll * 0.55) / span);
    for (let i = -1; i < 3; i += 1) {
      const seg = first + i;
      const x = i * span - offset + hash(seg * 3) * 180;
      const kind = Math.floor(hash(seg * 11) * 4);
      if (stage === 2) {
        if (kind === 0) drawKitchenProps(x, FIELD.groundY, 1, seg, time);
        else if (kind === 1) drawTree(x + 60, FIELD.groundY, 1.1, seg);
        else if (kind === 2) drawBarn(x, FIELD.groundY, 0.9);
        else drawSilo(x + 40, FIELD.groundY, 0.9);
      } else if (kind === 0) drawBarn(x, FIELD.groundY, 1);
      else if (kind === 1) drawSilo(x + 40, FIELD.groundY, 1);
      else if (kind === 2) drawWindmill(x + 80, FIELD.groundY, 1, time);
      else drawTree(x + 60, FIELD.groundY, 1.2, seg);
    }
  }

  function drawFenceLine(scroll) {
    const postGap = 92;
    const offset = scroll * 0.82 % postGap;
    ctx.fillStyle = 'rgba(59, 35, 20, 0.55)';
    for (let x = -offset; x < FIELD.width; x += postGap) {
      ctx.fillRect(x, FIELD.groundY - 34, 7, 34);
    }
    ctx.fillStyle = 'rgba(122, 82, 48, 0.55)';
    for (let x = -offset; x < FIELD.width; x += postGap) {
      ctx.fillRect(x, FIELD.groundY - 34, 7, 4);
    }
    ctx.fillStyle = 'rgba(59, 35, 20, 0.55)';
    ctx.fillRect(0, FIELD.groundY - 26, FIELD.width, 5);
    ctx.fillStyle = 'rgba(43, 24, 14, 0.55)';
    ctx.fillRect(0, FIELD.groundY - 12, FIELD.width, 5);
  }

  function drawGround(scroll, stage) {
    const sky = STAGE_SKY[stage];
    rect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY, sky.ground);
    rect(0, FIELD.groundY, FIELD.width, 10, sky.groundDark);
    rect(0, FIELD.groundY + 10, FIELD.width, 4, mix(sky.ground, sky.groundDark, 0.5));
    // Dirt clumps and pebbles below the surface line.
    const clumpGap = 38;
    const cOffset = scroll % clumpGap;
    const cFirst = Math.floor(scroll / clumpGap);
    for (let i = -1; i < FIELD.width / clumpGap + 1; i += 1) {
      const seg = cFirst + i;
      const x = i * clumpGap - cOffset + hash(seg * 31) * 18;
      const y = FIELD.groundY + 18 + hash(seg * 37) * 66;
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
      ctx.fillStyle = 'rgba(232, 193, 90, 0.4)';
      for (let i = -1; i < FIELD.width / stubGap + 1; i += 1) {
        const seg = sFirst + i;
        const x = i * stubGap - sOffset + hash(seg * 53) * 10;
        ctx.fillRect(x, FIELD.groundY + 14 + hash(seg * 59) * 8, 3, 8);
        ctx.fillRect(x + 9, FIELD.groundY + 38 + hash(seg * 61) * 10, 3, 7);
      }
    } else if (stage === 2) {
      const gravelGap = 22;
      const gOffset = scroll % gravelGap;
      const gFirst = Math.floor(scroll / gravelGap);
      for (let i = -1; i < FIELD.width / gravelGap + 1; i += 1) {
        const seg = gFirst + i;
        const x = i * gravelGap - gOffset + hash(seg * 67) * 10;
        const y = FIELD.groundY + 16 + hash(seg * 71) * 70;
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
    for (let i = -1; i < FIELD.width / tuftGap + 1; i += 1) {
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
      if (screenX < -220 || screenX > FIELD.width + 60) continue;
      if (o.kind === 'knife') {
        const sprite = sprites.knife;
        const cy = FIELD.groundY - 56 - o.height / 2;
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
      if (screenX < -80 || screenX > FIELD.width + 40) continue;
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
        scale: 3, color: p.colour, shadowColor: PALETTE.ink, align: 'center', alpha,
      });
    }
  }

  // ---- HUD and screens -------------------------------------------------------

  function drawHUD(state, best) {
    drawPixelText(ctx, `SCORE ${String(state.score).padStart(6, '0')}`, 28, 22, { scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink });
    drawPixelText(ctx, `BEST ${String(Math.max(best, state.score)).padStart(6, '0')}`, 28, 52, { scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink });
    // Corn counter under the score.
    ctx.drawImage(sprites.corn, 28, 78, 22, 33);
    drawPixelText(ctx, `x ${state.cornCount}`, 56, 86, { scale: 2, color: PALETTE.straw, shadowColor: PALETTE.ink });

    // Progress to freedom, top centre.
    const barW = 430;
    const barX = FIELD.width / 2 - barW / 2;
    const progress = Math.min(1, state.distanceM / GOAL_METRES);
    drawPixelText(ctx, 'FREEDOM', FIELD.width / 2, 18, { scale: 2, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
    rect(barX - 3, 40, barW + 6, 18, PALETTE.ink);
    rect(barX, 43, barW, 12, 'rgba(247, 234, 209, 0.25)');
    rect(barX, 43, barW * progress, 12, PALETTE.straw);
    const remaining = Math.max(0, GOAL_METRES - Math.floor(state.distanceM));
    drawPixelText(ctx, `${remaining}M TO FREEDOM`, FIELD.width / 2, 64, { scale: 2, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });

    // Feathers (lives), top right.
    for (let i = 0; i < 3; i += 1) {
      ctx.save();
      if (i >= state.feathers) ctx.globalAlpha = 0.22;
      ctx.drawImage(sprites.feather, FIELD.width - 52 - i * 40, 16, 26, 35);
      ctx.restore();
    }
    drawPixelText(ctx, STAGE_NAMES[state.stage], FIELD.width - 28, 58, { scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink, align: 'right' });

    // Farmer danger warning.
    if (state.farmer.gap < 165 && Math.floor(state.time * 5) % 2 === 0) {
      drawPixelText(ctx, 'FARMER!', 28, 122, { scale: 3, color: PALETTE.danger, shadowColor: PALETTE.ink });
    }

    if (state.stageBannerTimer > 0) {
      const alpha = Math.min(1, state.stageBannerTimer / 0.6);
      drawPixelText(ctx, `STAGE ${state.stage + 1}`, FIELD.width / 2, 150, { scale: 5, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center', alpha });
      drawPixelText(ctx, STAGE_NAMES[state.stage], FIELD.width / 2, 196, { scale: 3, color: PALETTE.straw, shadowColor: PALETTE.ink, align: 'center', alpha });
    }
  }

  function panel(x, y, w, h) {
    rect(x, y, w, h, PALETTE.panel);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  /** Logo type with two stacked shadow layers for a carved-wood depth. */
  function logoText(text, y, scale, face) {
    drawPixelText(ctx, text, FIELD.width / 2 + scale * 2, y + scale * 2, { scale, color: '#4a1a12', align: 'center' });
    drawPixelText(ctx, text, FIELD.width / 2 + scale, y + scale, { scale, color: PALETTE.barnRed, align: 'center' });
    drawPixelText(ctx, text, FIELD.width / 2, y, { scale, color: face, align: 'center' });
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(20, 8, 16, 0.35)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    logoText('GOBBLE OR', 82, 10, PALETTE.cream);
    logoText('GOBBLED', 164, 13, PALETTE.straw);
    // Straw rules framing the tagline, with a diamond at the centre.
    rect(FIELD.width / 2 - 260, 278, 520, 3, PALETTE.straw);
    rect(FIELD.width / 2 - 5, 274, 10, 10, PALETTE.straw);
    drawPixelText(ctx, 'THANKSGIVING IS COMING. YOU ARE THE MENU.', FIELD.width / 2, 292, { scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });

    panel(FIELD.width / 2 - 330, 344, 660, 128);
    drawPixelText(ctx, 'SPACE / CLICK - JUMP (HOLD = HIGHER, AGAIN = FLAP)', FIELD.width / 2, 364, { scale: 2, color: PALETTE.cream, align: 'center' });
    drawPixelText(ctx, 'S / DOWN - DUCK UNDER KNIVES', FIELD.width / 2, 392, { scale: 2, color: PALETTE.cream, align: 'center' });
    drawPixelText(ctx, 'SNATCH CORN, DODGE OVENS, REACH THE FOREST', FIELD.width / 2, 420, { scale: 2, color: PALETTE.straw, align: 'center' });

    drawPixelText(ctx, 'PRESS SPACE OR CLICK TO RUN', FIELD.width / 2, 506, { scale: 4, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
    if (best > 0) {
      drawPixelText(ctx, `BEST ${String(best).padStart(6, '0')}`, FIELD.width / 2, 556, { scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink, align: 'center' });
    }
  }

  function drawStats(state, best, y) {
    drawPixelText(ctx, `SCORE ${String(state.score).padStart(6, '0')}`, FIELD.width / 2, y, { scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
    drawPixelText(ctx, `DISTANCE ${Math.floor(state.distanceM)}M OF ${GOAL_METRES}M`, FIELD.width / 2, y + 36, { scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink, align: 'center' });
    drawPixelText(ctx, `BEST ${String(Math.max(best, state.score)).padStart(6, '0')}`, FIELD.width / 2, y + 62, { scale: 2, color: PALETTE.straw, shadowColor: PALETTE.ink, align: 'center' });
  }

  function drawCaught(state, best) {
    ctx.fillStyle = 'rgba(20, 8, 16, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPixelText(ctx, 'CAUGHT!', FIELD.width / 2, 96, { scale: 11, color: PALETTE.danger, shadowColor: PALETTE.ink, align: 'center' });
    drawPixelText(ctx, 'DINNER IS SERVED...', FIELD.width / 2, 192, { scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
    // The farmer stands proud, turkey held upside down by its legs.
    const farmerW = 180;
    const farmerH = 135;
    const fx = FIELD.width / 2 - farmerW - 40;
    const fy = FIELD.groundY - farmerH;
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
    drawStats(state, best, 268);
    drawPixelText(ctx, 'PRESS SPACE OR CLICK TO RUN AGAIN', FIELD.width / 2, 400, { scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
  }

  function drawEscaped(state, best) {
    ctx.fillStyle = 'rgba(16, 24, 12, 0.35)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Forest edge: a wall of dark trees.
    for (let x = -20; x < FIELD.width; x += 90) {
      drawTree(x + 40, FIELD.groundY, 1.7, x);
    }
    drawPixelText(ctx, 'ESCAPED!', FIELD.width / 2, 96, { scale: 11, color: PALETTE.good, shadowColor: PALETTE.ink, align: 'center' });
    drawPixelText(ctx, 'NO TURKEY ON THIS TABLE.', FIELD.width / 2, 192, { scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
    // The turkey, free at last, with corn.
    const tx = FIELD.width / 2 - sprites.turkeyRunA.width / 2;
    ctx.drawImage(sprites.turkeyRunA, tx, FIELD.groundY - sprites.turkeyRunA.height);
    ctx.drawImage(sprites.corn, tx + sprites.turkeyRunA.width + 16, FIELD.groundY - sprites.corn.height);
    drawStats(state, best, 268);
    drawPixelText(ctx, 'PRESS SPACE OR CLICK TO RUN AGAIN', FIELD.width / 2, 400, { scale: 3, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(20, 8, 16, 0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPixelText(ctx, 'PAUSED', FIELD.width / 2, 280, { scale: 8, color: PALETTE.cream, shadowColor: PALETTE.ink, align: 'center' });
    drawPixelText(ctx, 'P OR ESC TO KEEP RUNNING', FIELD.width / 2, 356, { scale: 2, color: PALETTE.creamDim, shadowColor: PALETTE.ink, align: 'center' });
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c1020';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(viewScale, 0, 0, viewScale, viewX, viewY);
    ctx.imageSmoothingEnabled = false;

    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 0.6 : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawSky(state.stage);
    drawClouds(state.scroll, state.time);
    drawHills(state.scroll, state.stage);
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
    ctx.restore();

    // A gentle vignette to seat the scene in the dusk.
    if (!vignette) {
      vignette = ctx.createRadialGradient(
        FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.45,
        FIELD.width / 2, FIELD.height / 2, FIELD.width * 0.72,
      );
      vignette.addColorStop(0, 'rgba(20, 8, 16, 0)');
      vignette.addColorStop(1, 'rgba(20, 8, 16, 0.30)');
    }
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // Red edge pulse while the farmer is close.
    if (screen === SCREEN_PLAY && state.farmer.gap < 165) {
      const pulse = 0.10 + 0.08 * Math.sin(state.time * 8);
      ctx.fillStyle = `rgba(255, 60, 30, ${pulse.toFixed(3)})`;
      ctx.fillRect(0, 0, FIELD.width, 10);
      ctx.fillRect(0, FIELD.height - 10, FIELD.width, 10);
      ctx.fillRect(0, 0, 10, FIELD.height);
      ctx.fillRect(FIELD.width - 10, 0, 10, FIELD.height);
    }

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHUD(state, best);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_CAUGHT) drawCaught(state, best);
    else if (screen === SCREEN_ESCAPED) drawEscaped(state, best);
  }

  return { draw };
}
