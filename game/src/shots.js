// The screenshot scenes behind ?shot=title|play|kitchen|end. Each one plays
// the real rules forward from a fresh world with a simple autopilot, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. The good pilot jumps and ducks in time; the clumsy
// one jumps late and never ducks, so the farmer gets his turkey.

import { STEP, TURKEY } from './config.js';
import { SCREEN_CAUGHT, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 4;
const PLAY_TARGET_METRES = 640; // stage 2: hayfield, ovens and hay bales out
const KITCHEN_TARGET_METRES = 1160; // stage 3: the kitchen yard
const END_LIMIT_SECONDS = 150;
const MAX_STEPS = 60 * 180;

/** The nearest active obstacle ahead of the turkey, or null. */
function nearestAhead(state) {
  let best = null;
  let bestDist = Infinity;
  for (const o of state.obstacles) {
    if (!o.active) continue;
    const screenX = o.worldX - state.scroll + TURKEY.x;
    const dist = screenX - (TURKEY.x + TURKEY.width);
    if (dist > -o.width && dist < bestDist) {
      bestDist = dist;
      best = o;
    }
  }
  return best ? { obstacle: best, dist: bestDist } : null;
}

/** One autopilot decision: { jumpHeld, jumpPressed, duckHeld }. */
function autopilot(state, skill) {
  const input = { jumpHeld: false, jumpPressed: false, duckHeld: false };
  const ahead = nearestAhead(state);
  if (!ahead) return input;
  const { obstacle, dist } = ahead;
  const speed = Math.max(200, state.speed);
  if (obstacle.kind === 'knife') {
    // Duck under it while it passes overhead.
    if (skill.duck && dist < speed * 0.55 && dist > -obstacle.width - 30) input.duckHeld = true;
    return input;
  }
  // Ground obstacle: jump so the arc clears it. The clumsy pilot jumps late.
  const trigger = speed * (skill.late ? 0.26 : 0.46);
  if (state.turkey.grounded && dist < trigger && dist > 0) {
    input.jumpPressed = true;
    input.jumpHeld = true;
  } else if (!state.turkey.grounded) {
    input.jumpHeld = true; // hold for the floaty arc
  }
  return input;
}

function runUntil(world, skill, done) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    world.step(STEP, autopilot(world.state, skill), false);
    if (done(world.state)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Unknown names stage the title.
 */
export function stageShot(name, world) {
  world.reset();
  const good = { duck: true, late: false };
  if (name === 'play') {
    runUntil(world, good, (s) => s.distanceM >= PLAY_TARGET_METRES || s.finished);
    // A few more steps so the frame is mid-action, farmer in view.
    for (let i = 0; i < 40; i += 1) world.step(STEP, autopilot(world.state, good), false);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'kitchen') {
    runUntil(world, good, (s) => s.distanceM >= KITCHEN_TARGET_METRES || s.finished);
    for (let i = 0; i < 40; i += 1) world.step(STEP, autopilot(world.state, good), false);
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
  for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) {
    world.step(STEP, { jumpHeld: false, jumpPressed: false, duckHeld: false }, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
