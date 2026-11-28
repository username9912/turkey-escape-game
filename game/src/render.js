// All painting: a golden-hour farm at dusk in parallax layers, pixel-art
// characters from sprites.js, chunky pixel type from pixelfont.js, and the
// HUD and screens over the top. The logical field is 1280x720; the canvas is
// scaled to the window with smoothing off so pixels stay crisp.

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

export function createRenderer(canvas, sprites) {
  const ctx = canvas.getContext('2d');
  let viewScale = 1;
  let viewX = 0;
  let viewY = 0;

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

  function drawSky(stage) {
    const sky = STAGE_SKY[stage];
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    gradient.addColorStop(0, sky.top);
    gradient.addColorStop(0.55, sky.mid);
    gradient.addColorStop(1, sky.low);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // The low sun: a pixel-stepped disc sitting on the hills.
    const sunX = 1020;
    const sunY = FIELD.groundY - 150;
    const sunR = 50;
    for (let dy = -sunR; dy <= sunR; dy += 6) {
      const half = Math.sqrt(Math.max(0, sunR * sunR - dy * dy));
      rect(sunX - half, sunY + dy, half * 2, 6, sky.sun);
    }
  }

  function drawClouds(scroll, time) {
    ctx.fillStyle = 'rgba(247, 234, 209, 0.5)';
    const span = 460;
    const offset = (scroll * 0.12 + time * 4) % span;
    for (let i = -1; i < 4; i += 1) {
      const base = i * span - offset;
      const y = 60 + hash(i * 7 + Math.floor((scroll * 0.12 + time * 4) / span)) * 90;
      rect(base, y, 120, 18, 'rgba(247, 234, 209, 0.5)');
      rect(base + 18, y - 14, 72, 14, 'rgba(247, 234, 209, 0.5)');
      rect(base + 30, y + 18, 60, 10, 'rgba(247, 234, 209, 0.35)');
    }
  }

  function drawHills(scroll, stage) {
    const colour = STAGE_SKY[stage].hills;
    const step = 20;
    for (let x = 0; x < FIELD.width; x += step) {
      const worldX = x + scroll * 0.3;
      const h = 90 + Math.sin(worldX * 0.004) * 34 + Math.sin(worldX * 0.011 + 2) * 16;
      rect(x, FIELD.groundY - h, step, h, colour);
    }
  }

  function drawBarn(x, baseY, scale) {
    const w = 190 * scale;
    const h = 120 * scale;
    rect(x, baseY - h, w, h, '#7a3226');
    // Roof
    ctx.fillStyle = '#4a2018';
    ctx.beginPath();
    ctx.moveTo(x - 12 * scale, baseY - h);
    ctx.lineTo(x + w / 2, baseY - h - 52 * scale);
    ctx.lineTo(x + w + 12 * scale, baseY - h);
    ctx.closePath();
    ctx.fill();
    // Door with an X brace
    rect(x + w * 0.36, baseY - h * 0.55, w * 0.28, h * 0.55, '#5d281e');
    ctx.strokeStyle = '#a65a40';
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.36, baseY - h * 0.55);
    ctx.lineTo(x + w * 0.64, baseY);
    ctx.moveTo(x + w * 0.64, baseY - h * 0.55);
    ctx.lineTo(x + w * 0.36, baseY);
    ctx.stroke();
    // Loft window, lit
    rect(x + w * 0.44, baseY - h * 0.85, w * 0.12, h * 0.16, '#ffd98a');
  }

  function drawSilo(x, baseY, scale) {
    const w = 54 * scale;
    const h = 190 * scale;
    rect(x, baseY - h, w, h, '#9a8f82');
    // Horizontal bands and a lighter dome.
    for (let i = 1; i < 5; i += 1) {
      rect(x, baseY - (h / 5) * i, w, 4 * scale, '#7d7264');
    }
    ctx.fillStyle = '#b5a894';
    ctx.beginPath();
    ctx.arc(x + w / 2, baseY - h, w / 2, Math.PI, 0);
    ctx.fill();
    rect(x + 8 * scale, baseY - h + 30 * scale, 6 * scale, h - 40 * scale, '#aca08f');
    rect(x + w - 14 * scale, baseY - h + 30 * scale, 6 * scale, h - 40 * scale, '#8a7f72');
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
    ctx.stroke();
    // Blades turning slowly
    const cx = x;
    const cy = baseY - h;
    const blade = 62 * scale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.35);
    ctx.fillStyle = '#d9c39a';
    for (let i = 0; i < 4; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.fillRect(0, -6 * scale, blade, 12 * scale);
      ctx.restore();
    }
    ctx.restore();
    rect(cx - 6 * scale, cy - 6 * scale, 12 * scale, 12 * scale, '#3b2314');
  }

  function drawTree(x, baseY, scale, seed) {
    rect(x - 5 * scale, baseY - 52 * scale, 10 * scale, 52 * scale, '#4a2e1c');
    const tones = ['#a63d2f', '#c95a2a', '#e8743b', '#8a4a2b'];
    for (let i = 0; i < 5; i += 1) {
      const ox = (hash(seed * 13 + i) - 0.5) * 56 * scale;
      const oy = -62 * scale - hash(seed * 29 + i) * 34 * scale;
      const s = (26 + hash(seed * 7 + i) * 16) * scale;
      rect(x + ox - s / 2, baseY + oy - s / 2, s, s, tones[i % tones.length]);
    }
  }

  function drawKitchenProps(x, baseY, scale, seed) {
    // A giant oven silhouette with a glowing mouth.
    const w = 170 * scale;
    const h = 130 * scale;
    rect(x, baseY - h, w, h, '#33303a');
    rect(x + w * 0.72, baseY - h - 44 * scale, 22 * scale, 44 * scale, '#26232c');
    rect(x + w * 0.14, baseY - h * 0.72, w * 0.72, h * 0.44, '#1c1a20');
    rect(x + w * 0.18, baseY - h * 0.68, w * 0.64, h * 0.36, '#e8743b');
    rect(x + w * 0.24, baseY - h * 0.62, w * 0.2, h * 0.24, '#ffb37d');
    // Hanging pans on a rack beside it.
    const rackX = x + w + 30 * scale;
    rect(rackX, baseY - h - 10 * scale, 130 * scale, 8 * scale, '#26232c');
    for (let i = 0; i < 3; i += 1) {
      const px = rackX + (16 + i * 42) * scale;
      rect(px + 10 * scale, baseY - h - 2 * scale, 4 * scale, 22 * scale, '#26232c');
      ctx.fillStyle = '#4a4a55';
      ctx.beginPath();
      ctx.arc(px + 12 * scale, baseY - h + 34 * scale, 14 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    void seed;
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
        if (kind === 0) drawKitchenProps(x, FIELD.groundY, 1, seg);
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
    ctx.fillRect(0, FIELD.groundY - 26, FIELD.width, 5);
    ctx.fillRect(0, FIELD.groundY - 12, FIELD.width, 5);
  }

  function drawGround(scroll, stage) {
    const sky = STAGE_SKY[stage];
    rect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY, sky.ground);
    rect(0, FIELD.groundY, FIELD.width, 10, sky.groundDark);
    // Grass tufts along the top edge, scrolling at full speed.
    const tuftGap = 46;
    const offset = scroll % tuftGap;
    const first = Math.floor(scroll / tuftGap);
    ctx.fillStyle = sky.grass;
    for (let i = -1; i < FIELD.width / tuftGap + 1; i += 1) {
      const seg = first + i;
      const x = i * tuftGap - offset + hash(seg * 17) * 20;
      const h = 7 + hash(seg * 23) * 8;
      ctx.fillRect(x, FIELD.groundY - h, 4, h);
      ctx.fillRect(x + 6, FIELD.groundY - h * 0.7, 4, h * 0.7);
    }
    // Dirt speckles below.
    const speckGap = 64;
    const sOffset = scroll % speckGap;
    const sFirst = Math.floor(scroll / speckGap);
    ctx.fillStyle = sky.groundDark;
    for (let i = -1; i < FIELD.width / speckGap + 1; i += 1) {
      const seg = sFirst + i;
      const x = i * speckGap - sOffset + hash(seg * 31) * 30;
      const y = FIELD.groundY + 22 + hash(seg * 37) * 60;
      ctx.fillRect(x, y, 10 + hash(seg * 41) * 14, 4);
    }
  }

  // ---- actors --------------------------------------------------------------

  function drawTurkey(state) {
    const t = state.turkey;
    let sprite = sprites.turkeyRunA;
    if (!t.grounded) sprite = sprites.turkeyJump;
    else if (t.ducking) sprite = sprites.turkeyDuck;
    else if (Math.floor(t.runTime / 0.09) % 2 === 1) sprite = sprites.turkeyRunB;
    const x = TURKEY.x - 6;
    const y = FIELD.groundY - t.height - sprite.height;
    // Soft shadow on the ground, shrinking as the turkey rises.
    const shadowW = Math.max(26, 84 - t.height * 0.22);
    ctx.fillStyle = 'rgba(20, 10, 8, 0.35)';
    ctx.fillRect(TURKEY.x + TURKEY.width / 2 - shadowW / 2, FIELD.groundY - 4, shadowW, 7);
    ctx.save();
    if (state.invulnTimer > 0 && Math.floor(state.time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.drawImage(sprite, x, y);
    ctx.restore();
  }

  function drawFarmer(state) {
    const f = state.farmer;
    const sprite = Math.floor(f.runTime / 0.11) % 2 === 0 ? sprites.farmerRunA : sprites.farmerRunB;
    const x = TURKEY.x - f.gap - FARMER_W + 26;
    const bob = Math.abs(Math.sin(f.runTime * 9)) * 5;
    const y = FIELD.groundY - sprite.height - bob;
    ctx.fillStyle = 'rgba(20, 10, 8, 0.35)';
    ctx.fillRect(x + 16, FIELD.groundY - 4, 64, 7);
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
        ctx.fillStyle = 'rgba(20, 10, 8, 0.3)';
        ctx.fillRect(screenX + 4, FIELD.groundY - 3, o.width - 8, 6);
        ctx.drawImage(sprite, screenX + (o.width - sprite.width) / 2, FIELD.groundY - sprite.height);
        if (o.kind === 'oven') {
          // Flame flicker in the oven mouth, and a label so the hazard reads at a glance.
          const flick = Math.sin(state.time * 17 + o.worldX) * 3;
          rect(screenX + 26, FIELD.groundY - 62 + flick, 16, 22, '#ffb37d');
          rect(screenX + 62, FIELD.groundY - 58 - flick, 14, 18, '#ffd98a');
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
      } else if (p.kind === 'spark') {
        ctx.fillStyle = '#ffb37d';
        ctx.fillRect(p.x, y, 3, 3);
      } else if (p.kind === 'sparkle') {
        ctx.fillStyle = '#f2c94c';
        ctx.fillRect(p.x - 2, y - 2, 5, 5);
      } else {
        ctx.fillStyle = 'rgba(217, 195, 154, 0.6)';
        ctx.fillRect(p.x, y, p.size, p.size * 0.7);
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

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(20, 8, 16, 0.35)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPixelText(ctx, 'GOBBLE OR', FIELD.width / 2, 82, { scale: 10, color: PALETTE.cream, shadowColor: PALETTE.barnRed, align: 'center' });
    drawPixelText(ctx, 'GOBBLED', FIELD.width / 2, 164, { scale: 13, color: PALETTE.straw, shadowColor: PALETTE.barnRed, align: 'center' });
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
