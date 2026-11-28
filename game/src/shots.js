// The screenshot scenes behind ?shot=title|play|kitchen|end. Each one plays
// the real rules forward from a fresh world with a simple autopilot, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. The good pilot jumps, flaps and ducks in time; the
// clumsy one jumps late and never ducks, so the farmer gets his turkey.

import { STEP, TURKEY } from './config.js';
import { SCREEN_CAUGHT, SCREEN_ESCAPED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 4;
const PLAY_TARGET_METRES = 640; // stage 2: hayfield, ovens and hay bales out
const KITCHEN_TARGET_METRES = 1160; // stage 3: the kitchen yard
const END_LIMIT_SECONDS = 150;
const MAX_STEPS = 60 * 180;
const MOMENT_STEPS = 60 * 20; // how long to hunt for a rich cover moment

/** Threats ahead of the turkey: nearest knife and nearest ground obstacle. */
function threats(state) {
  let knife = null;
  let knifeDist = Infinity;
  let ground = null;
  let groundDist = Infinity;
  for (const o of state.obstacles) {
    if (!o.active) continue;
    const screenX = o.worldX - state.scroll + TURKEY.x;
    const dist = screenX - (TURKEY.x + TURKEY.width);
    if (dist < -o.width - 40) continue;
    if (o.kind === 'knife') {
      if (dist < knifeDist) { knife = o; knifeDist = dist; }
    } else if (dist < groundDist) {
      ground = o; groundDist = dist;
    }
  }
  return { knife, knifeDist, ground, groundDist };
}

/** One autopilot decision: { jumpHeld, jumpPressed, duckHeld }. */
function autopilot(state, skill) {
  const input = { jumpHeld: false, jumpPressed: false, duckHeld: false };
  const t = state.turkey;
  const speed = Math.max(200, state.speed);
  const { knife, knifeDist, ground, groundDist } = threats(state);
  const knifeClose = knife && knifeDist < 210 && knifeDist > -knife.width - 20;

  // Duck under a knife when on the ground and no fence is about to arrive.
  if (skill.duck && knifeClose && t.grounded && (!ground || groundDist > 120)) {
    input.duckHeld = true;
    return input;
  }

  if (ground) {
    const closing = speed + (ground.kind === 'haybale' ? 55 : 0);
    const trigger = closing * (skill.late ? 0.26 : 0.44);
    if (t.grounded && groundDist < trigger && groundDist > 0) {
      input.jumpPressed = true;
      input.jumpHeld = true;
    } else if (!t.grounded) {
      input.jumpHeld = true; // hold for the floaty arc
      // Flap when falling onto the obstacle.
      if (!t.flapped && t.vy > 320 && groundDist < 140 && groundDist > -20 && t.height < 130) {
        input.jumpPressed = true;
      }
    }
  } else if (!t.grounded) {
    input.jumpHeld = true;
  }

  // Airborne and low with a knife coming: dive under its band.
  if (skill.duck && knifeClose && !t.grounded && t.height < 95) input.duckHeld = true;
  return input;
}

function runUntil(world, skill, done) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    world.step(STEP, autopilot(world.state, skill), false);
    if (done(world.state)) break;
  }
}

/** A rich cover moment: oven ahead on screen, farmer in view, turkey low. */
function isRichMoment(state) {
  if (state.farmer.gap > 340) return false;
  if (state.turkey.height > 70) return false;
  for (const o of state.obstacles) {
    if (!o.active || o.kind !== 'oven') continue;
    const screenX = o.worldX - state.scroll + TURKEY.x;
    if (screenX > 520 && screenX < 1060) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Unknown names stage the title.
 */
export function stageShot(name, world) {
  world.reset();
  const good = { duck: true, late: false };
  if (name === 'play' || name === 'kitchen') {
    const target = name === 'play' ? PLAY_TARGET_METRES : KITCHEN_TARGET_METRES;
    runUntil(world, good, (s) => s.distanceM >= target || s.finished);
    // Keep playing a little to land on a moment worth photographing.
    for (let i = 0; i < MOMENT_STEPS && !world.state.finished; i += 1) {
      if (isRichMoment(world.state)) break;
      world.step(STEP, autopilot(world.state, good), false);
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    const clumsy = { duck: false, late: true };
    runUntil(world, clumsy, (s) => s.finished || s.time > END_LIMIT_SECONDS);
    if (!world.state.finished) {
      // The clumsy pilot got lucky; the farmer still gets his dinner.
      world.state.feathers = 0;
      world.state.finished = true;
      world.state.escaped = false;
    }
    return { screen: SCREEN_CAUGHT, best: world.state.score };
  }
  if (name === 'escaped') {
    runUntil(world, good, (s) => s.finished);
    return { screen: SCREEN_ESCAPED, best: world.state.score };
  }
  for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) {
    world.step(STEP, { jumpHeld: false, jumpPressed: false, duckHeld: false }, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
