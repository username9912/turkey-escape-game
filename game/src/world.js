// The simulation: a turkey sprinting right, a farmer closing in from behind,
// obstacles and corn streaming past. The world scrolls; the turkey stays at a
// fixed screen anchor and only moves vertically. step() returns an event
// bitmask so the caller can play sounds and announce what happened.

import {
  FARMER, FEATHERS, FIELD, GOAL_METRES, OBSTACLES, POOL_SIZE, PX_PER_METRE,
  RUN, SCORE, SPAWN, STAGE_METRES, TURKEY,
} from './config.js';
import { pick, range } from './random.js';

export const EVENT_JUMP = 1;
export const EVENT_FLAP = 2;
export const EVENT_LAND = 4;
export const EVENT_STUMBLE = 8;
export const EVENT_CATCH = 16;
export const EVENT_CORN = 32;
export const EVENT_NEAR = 64;
export const EVENT_STAGE = 128;
export const EVENT_WIN = 256;
export const EVENT_OVER = 512;
export const EVENT_SHOUT = 1024;

const KNIFE_EXTRA_SPEED = 185; // px/s a thrown knife gains on the world
const BALE_EXTRA_SPEED = 55; // px/s a rolling hay bale gains
const KNIFE_HEIGHT_ABOVE_GROUND = 56; // fallback knife band if an old slot has no knifeH
const NEAR_MISS_CLEARANCE = 38;
const JUMP_BUFFER_SECONDS = 0.12;
const COYOTE_SECONDS = 0.08;
const SHOUT_GAP = 165;
const SHOUT_COOLDOWN = 2.4;

function makeObstacle() {
  return { active: false, kind: 'fence', worldX: 0, width: 0, height: 0, passed: false, nearCounted: false, spin: 0, knifeH: KNIFE_HEIGHT_ABOVE_GROUND };
}

function makeCorn() {
  return { active: false, worldX: 0, heightAboveGround: 0, bobPhase: 0 };
}

function makeParticle() {
  return { active: false, kind: 'dust', x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, spin: 0 };
}

export function createWorld(random) {
  const obstacles = Array.from({ length: POOL_SIZE }, makeObstacle);
  const corns = Array.from({ length: POOL_SIZE }, makeCorn);
  const particles = Array.from({ length: 160 }, makeParticle);
  const popups = [];

  const state = {
    scroll: 0,
    distanceM: 0,
    score: 0,
    bonusScore: 0, // corn + near-miss points; distance points are added on top
    cornCount: 0,
    feathers: FEATHERS,
    stage: 0,
    speed: RUN.startSpeed,
    turkey: { height: 0, vy: 0, grounded: true, ducking: false, flapped: false, runTime: 0, jumpBuffer: 0, coyoteTimer: 0 },
    farmer: { gap: FARMER.startGap, runTime: 0, shoutTimer: 0, shoutCooldown: 0 },
    obstacles,
    corns,
    particles,
    popups,
    invulnTimer: 0,
    stumbleTimer: 0,
    stageBannerTimer: 0,
    shake: 0,
    time: 0,
    finished: false,
    escaped: false,
  };

  let nextSpawnX = 900; // worldX where the next obstacle appears (distance-based spacing)
  let cornTimer = 2.2;
  let leafTimer = 0;

  function reset() {
    state.scroll = 0;
    state.distanceM = 0;
    state.score = 0;
    state.bonusScore = 0;
    state.cornCount = 0;
    state.feathers = FEATHERS;
    state.stage = 0;
    state.speed = RUN.startSpeed;
    state.turkey.height = 0;
    state.turkey.vy = 0;
    state.turkey.grounded = true;
    state.turkey.ducking = false;
    state.turkey.flapped = false;
    state.turkey.runTime = 0;
    state.turkey.jumpBuffer = 0;
    state.turkey.coyoteTimer = 0;
    state.farmer.gap = FARMER.startGap;
    state.farmer.runTime = 0;
    state.farmer.shoutTimer = 0;
    state.farmer.shoutCooldown = 0;
    state.invulnTimer = 0;
    state.stumbleTimer = 0;
    state.stageBannerTimer = 0;
    state.shake = 0;
    state.time = 0;
    state.finished = false;
    state.escaped = false;
    for (const o of obstacles) o.active = false;
    for (const c of corns) c.active = false;
    for (const p of particles) p.active = false;
    popups.length = 0;
    nextSpawnX = 900;
    cornTimer = 2.4;
    leafTimer = 0;
  }

  function emit(kind, x, y, vx, vy, life, size) {
    const p = particles.find((item) => !item.active);
    if (!p) return;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.spin = range(random, -4, 4);
  }

  function burst(kind, x, y, count, speed, life, size, gravity) {
    for (let i = 0; i < count; i += 1) {
      const angle = range(random, 0, Math.PI * 2);
      const v = range(random, speed * 0.3, speed);
      emit(kind, x, y, Math.cos(angle) * v, Math.sin(angle) * v - gravity, range(random, life * 0.5, life), size);
    }
  }

  function popup(text, x, y, colour) {
    popups.push({ text, x, y, colour, life: 1.1 });
    if (popups.length > 6) popups.shift();
  }

  function stageFor(distanceM) {
    let stage = 0;
    for (let i = 0; i < STAGE_METRES.length; i += 1) {
      if (distanceM >= STAGE_METRES[i]) stage = i;
    }
    return stage;
  }

  function pickObstacleKind(filterFn) {
    const kinds = Object.keys(OBSTACLES).filter((kind) => OBSTACLES[kind].stages.includes(state.stage) && (!filterFn || filterFn(kind, OBSTACLES[kind])));
    const weighted = [];
    for (const kind of kinds) {
      for (let i = 0; i < OBSTACLES[kind].weight; i += 1) weighted.push(kind);
    }
    return weighted.length ? pick(random, weighted) : 'fence';
  }

  function spawnObstacle(atX, forcedKind) {
    const kind = forcedKind ?? pickObstacleKind(null);
    const spec = OBSTACLES[kind];
    const slot = obstacles.find((o) => !o.active);
    if (!slot) return null;
    slot.active = true;
    slot.kind = kind;
    slot.width = spec.width;
    slot.height = spec.height;
    slot.worldX = atX;
    slot.passed = false;
    slot.nearCounted = false;
    slot.spin = range(random, 0, Math.PI * 2);
    slot.knifeH = pick(random, [52, 68]);
    // A corn cob often floats in the jump arc over a ground obstacle.
    if (!spec.flies && random() < SPAWN.cornChance) {
      spawnCorn(slot.worldX + slot.width / 2, spec.height + 34);
    }
    return slot;
  }

  function spawnCorn(worldX, heightAboveGround) {
    const slot = corns.find((c) => !c.active);
    if (!slot) return;
    slot.active = true;
    slot.worldX = worldX ?? state.scroll + FIELD.width + 120;
    slot.heightAboveGround = heightAboveGround ?? pick(random, [52, 120, 195]);
    slot.bobPhase = range(random, 0, Math.PI * 2);
  }

  function spawnCornTrail() {
    const baseX = state.scroll + FIELD.width + 120;
    const arcs = [[52, 120, 52], [120, 195, 120]];
    const arc = pick(random, arcs);
    for (let i = 0; i < 3; i += 1) {
      spawnCorn(baseX + i * 56, arc[i]);
    }
  }

  function turkeyBox() {
    const height = state.turkey.ducking && state.turkey.grounded ? TURKEY.duckHeight : TURKEY.height;
    return {
      left: TURKEY.x + 14,
      right: TURKEY.x + TURKEY.width - 14,
      bottom: state.turkey.height, // px above ground
      top: state.turkey.height + height,
    };
  }

  function obstacleBox(o) {
    const screenX = o.worldX - state.scroll + TURKEY.x;
    if (o.kind === 'knife') {
      const kh = o.knifeH ?? KNIFE_HEIGHT_ABOVE_GROUND;
      return {
        left: screenX + 4,
        right: screenX + o.width - 4,
        bottom: kh,
        top: kh + o.height,
      };
    }
    return {
      left: screenX + o.width * 0.14,
      right: screenX + o.width * 0.86,
      bottom: 0,
      top: o.height * 0.92,
    };
  }

  function overlaps(a, b) {
    return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
  }

  function stepTurkey(dt, input, events) {
    const t = state.turkey;
    t.runTime += dt;
    t.ducking = input.duckHeld;

    // Jump buffering: a press just before landing still counts.
    if (input.jumpPressed) t.jumpBuffer = JUMP_BUFFER_SECONDS;
    else t.jumpBuffer = Math.max(0, t.jumpBuffer - dt);
    // Coyote time: a short grace window after leaving the ground.
    if (t.grounded) t.coyoteTimer = COYOTE_SECONDS;
    else t.coyoteTimer = Math.max(0, t.coyoteTimer - dt);

    const wantsJump = t.jumpBuffer > 0;
    if (wantsJump) {
      if (t.grounded || t.coyoteTimer > 0) {
        t.vy = TURKEY.jumpVelocity;
        t.grounded = false;
        t.flapped = false;
        t.jumpBuffer = 0;
        t.coyoteTimer = 0;
        events |= EVENT_JUMP;
        burst('dust', TURKEY.x + 30, 6, 5, 90, 0.4, 4, 40);
      } else if (!t.flapped && input.jumpPressed) {
        t.vy = TURKEY.flapVelocity;
        t.flapped = true;
        t.jumpBuffer = 0;
        events |= EVENT_FLAP;
        burst('feather', TURKEY.x + 44, t.height + 30, 4, 70, 0.7, 5, -30);
      }
    }

    if (!t.grounded) {
      let gravity = TURKEY.gravity;
      if (input.jumpHeld && t.vy < 0) gravity *= TURKEY.holdGravityScale;
      if (input.duckHeld) t.vy = Math.max(t.vy, TURKEY.fastFallVelocity);
      t.vy += gravity * dt;
      t.height -= t.vy * dt;
      if (t.height <= 0) {
        t.height = 0;
        t.vy = 0;
        t.grounded = true;
        events |= EVENT_LAND;
        burst('dust', TURKEY.x + 40, 4, 6, 110, 0.45, 4, 30);
        // Buffered jump fires right on landing.
        if (t.jumpBuffer > 0) {
          t.vy = TURKEY.jumpVelocity;
          t.grounded = false;
          t.flapped = false;
          t.jumpBuffer = 0;
          events |= EVENT_JUMP;
          burst('dust', TURKEY.x + 30, 6, 5, 90, 0.4, 4, 40);
        }
      }
    }
    return events;
  }

  function stepFarmer(dt, events) {
    const f = state.farmer;
    f.runTime += dt;
    f.shoutCooldown = Math.max(0, f.shoutCooldown - dt);
    f.shoutTimer = Math.max(0, f.shoutTimer - dt);
    const creep = FARMER.creepPerSecond + state.stage * FARMER.creepStageBonus;
    f.gap = Math.max(0, f.gap - creep * dt);
    if (f.gap < SHOUT_GAP && f.shoutCooldown <= 0) {
      f.shoutTimer = 0.9;
      f.shoutCooldown = SHOUT_COOLDOWN;
      events |= EVENT_SHOUT;
    }
    if (f.gap <= FARMER.catchGap && state.invulnTimer <= 0) {
      state.feathers -= 1;
      state.shake = 14;
      f.gap = FARMER.resetGap;
      state.invulnTimer = FARMER.catchInvulnerableSeconds;
      burst('feather', TURKEY.x + 40, state.turkey.height + 40, 10, 160, 1.0, 6, -60);
      popup('GRABBED!', TURKEY.x + 40, state.turkey.height + 110, '#ff5a3c');
      events |= EVENT_CATCH;
      if (state.feathers <= 0) {
        state.finished = true;
        state.escaped = false;
        events |= EVENT_OVER;
      }
    }
    return events;
  }

  function stepObstacles(dt, events) {
    const box = turkeyBox();
    for (const o of obstacles) {
      if (!o.active) continue;
      if (o.kind === 'knife') o.worldX -= KNIFE_EXTRA_SPEED * dt;
      if (o.kind === 'haybale') o.worldX -= BALE_EXTRA_SPEED * dt;
      o.spin += dt * 6;
      const screenX = o.worldX - state.scroll + TURKEY.x;
      if (screenX + o.width < -160) {
        o.active = false;
        continue;
      }
      const ob = obstacleBox(o);
      if (!o.passed && ob.right < box.left) {
        o.passed = true;
        // Near miss: cleared it, but only just.
        if (!o.nearCounted && state.invulnTimer <= 0) {
          const verticalClearance = Math.max(box.bottom - ob.top, ob.bottom - box.top);
          if (verticalClearance >= 0 && verticalClearance < NEAR_MISS_CLEARANCE) {
            o.nearCounted = true;
            state.bonusScore += SCORE.nearMiss;
            popup(`CLOSE ONE! +${SCORE.nearMiss}`, TURKEY.x + 60, state.turkey.height + 120, '#f7ead1');
            events |= EVENT_NEAR;
          }
        }
      }
      if (state.invulnTimer <= 0 && overlaps(box, ob)) {
        o.active = false;
        state.stumbleTimer = RUN.stumbleSeconds;
        state.invulnTimer = RUN.invulnerableSeconds;
        state.shake = 10;
        state.farmer.gap = Math.max(FARMER.catchGap + 6, state.farmer.gap - FARMER.stumbleGain);
        burst('feather', TURKEY.x + 40, state.turkey.height + 36, 7, 140, 0.9, 6, -50);
        burst('dust', TURKEY.x + 40, 6, 8, 130, 0.5, 5, 30);
        popup('OUCH!', TURKEY.x + 40, state.turkey.height + 110, '#ff5a3c');
        events |= EVENT_STUMBLE;
      }
      if (o.kind === 'oven' && screenX > -40 && screenX < FIELD.width && random() < 0.25) {
        emit('spark', screenX + o.width / 2 + range(random, -30, 30), o.height + 6, range(random, -12, 12), range(random, 30, 70), range(random, 0.3, 0.7), 3);
      }
    }
    return events;
  }

  function stepCorns(dt, events) {
    const box = turkeyBox();
    const turkeyCx = TURKEY.x + TURKEY.width / 2;
    const turkeyCy = state.turkey.height + 30;
    for (const c of corns) {
      if (!c.active) continue;
      c.bobPhase += dt * 3;
      let screenX = c.worldX - state.scroll + TURKEY.x;
      if (screenX < -120) {
        c.active = false;
        continue;
      }
      // Light magnet: nearby corn drifts toward the turkey.
      const dx = turkeyCx - screenX;
      const dy = turkeyCy - c.heightAboveGround;
      if (Math.abs(dx) < 64 && Math.abs(dy) < 60) {
        const pull = 90 * dt;
        c.worldX += Math.sign(dx) * Math.min(pull, Math.abs(dx));
        c.heightAboveGround += Math.sign(dy) * Math.min(pull, Math.abs(dy));
        screenX = c.worldX - state.scroll + TURKEY.x;
      }
      const cornBox = {
        left: screenX - 20,
        right: screenX + 20,
        bottom: c.heightAboveGround - 22,
        top: c.heightAboveGround + 28,
      };
      if (overlaps(box, cornBox)) {
        c.active = false;
        state.bonusScore += SCORE.corn;
        state.cornCount += 1;
        state.farmer.gap = Math.min(FARMER.maxGap, state.farmer.gap + FARMER.cornLoss);
        burst('sparkle', screenX, c.heightAboveGround, 6, 80, 0.5, 4, -20);
        popup(`+${SCORE.corn}`, screenX, c.heightAboveGround + 34, '#e8c15a');
        events |= EVENT_CORN;
      }
    }
    return events;
  }

  function stepParticles(dt) {
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'feather') {
        p.vy -= 130 * dt; // feathers flutter down slowly (y is height above ground)
        p.vx *= 0.985;
        p.vy = Math.max(p.vy, -46);
      } else if (p.kind === 'leaf') {
        p.vy -= 26 * dt;
        p.vx = -state.speed * 0.55 + Math.sin(state.time * 2 + p.spin) * 22;
      } else if (p.kind === 'dust') {
        p.vy -= 60 * dt;
        p.vx -= state.speed * 0.35 * dt;
      } else if (p.kind === 'spark') {
        p.vy -= 90 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < 0 && p.kind !== 'spark') p.y = 0;
    }
    for (let i = popups.length - 1; i >= 0; i -= 1) {
      popups[i].life -= dt;
      popups[i].y += 34 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  /**
   * Advance the world. `input` is { jumpHeld, jumpPressed, duckHeld }.
   * With `attract` true the turkey just runs for the title screen backdrop.
   */
  function step(dt, input, attract = false) {
    let events = 0;
    state.time += dt;
    state.shake = Math.max(0, state.shake - dt * 26);
    state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);

    if (attract) {
      state.speed = 190;
      state.scroll += state.speed * dt;
      state.turkey.runTime += dt;
      state.farmer.runTime += dt;
      state.farmer.gap = 300;
      stepParticles(dt);
      return events;
    }

    if (state.finished) {
      stepParticles(dt);
      return events;
    }

    const stage = stageFor(state.distanceM);
    if (stage !== state.stage) {
      state.stage = stage;
      state.stageBannerTimer = 2.4;
      events |= EVENT_STAGE;
    }

    state.stumbleTimer = Math.max(0, state.stumbleTimer - dt);
    state.invulnTimer = Math.max(0, state.invulnTimer - dt);
    const stageDistM = Math.max(0, state.distanceM - STAGE_METRES[state.stage]);
    const intraRamp = Math.min(45, stageDistM * 0.09);
    const baseSpeed = Math.min(RUN.maxSpeed, RUN.startSpeed + state.stage * RUN.stageSpeedBonus + intraRamp);
    state.speed = state.stumbleTimer > 0 ? baseSpeed * RUN.stumbleScale : baseSpeed;
    state.scroll += state.speed * dt;
    state.distanceM = state.scroll / PX_PER_METRE;
    state.score = Math.floor(state.distanceM) * SCORE.perMetre + state.bonusScore;

    if (state.distanceM >= GOAL_METRES) {
      state.finished = true;
      state.escaped = true;
      events |= EVENT_WIN;
      return events;
    }

    events = stepTurkey(dt, input, events);
    events = stepFarmer(dt, events);
    events = stepObstacles(dt, events);
    events = stepCorns(dt, events);

    // Running dust from the turkey's feet.
    if (state.turkey.grounded && random() < 0.5) {
      emit('dust', TURKEY.x + 24, 3, range(random, -50, -10), range(random, 8, 30), range(random, 0.25, 0.5), 3);
    }
    // Ambient autumn leaves drifting through.
    leafTimer -= dt;
    if (leafTimer <= 0) {
      leafTimer = range(random, 0.3, 0.9);
      emit('leaf', FIELD.width + 20, range(random, 120, 420), -80, range(random, -20, 10), range(random, 2.5, 4), 5);
    }

    // Distance-based spawning: the next obstacle appears a fair run of pixels
    // after the last, whatever the current speed (a stumble must not bunch
    // obstacles together). Sometimes a two obstacle phrase spawns instead,
    // with a gap sized from the tap jump airtime so it stays solvable.
    const spawnLine = state.scroll + FIELD.width + 120;
    if (spawnLine >= nextSpawnX) {
      const stageDistM2 = Math.max(0, state.distanceM - STAGE_METRES[state.stage]);
      const curBase = Math.min(RUN.maxSpeed, RUN.startSpeed + state.stage * RUN.stageSpeedBonus + Math.min(45, stageDistM2 * 0.09));
      let phraseEndX = nextSpawnX;
      if (random() < SPAWN.patternChance) {
        const pattern = Math.floor(random() * 3);
        // Fair gap: tap jump airtime about 0.72s plus reaction 0.45s.
        const fairGap = Math.max(300, curBase * 0.72);
        const reactionGap = curBase * 0.45;
        const innerGap = Math.max(fairGap, reactionGap);
        if (pattern === 0) {
          const a = spawnObstacle(nextSpawnX, pickObstacleKind((k, s) => !s.flies));
          const ax = a ? a.worldX + a.width : nextSpawnX + 60;
          const b = spawnObstacle(ax + innerGap, pickObstacleKind((k, s) => !s.flies));
          phraseEndX = b ? b.worldX + b.width : ax + innerGap + 60;
        } else if (pattern === 1) {
          const a = spawnObstacle(nextSpawnX, 'knife');
          const ax = a ? a.worldX + a.width : nextSpawnX + 58;
          const b = spawnObstacle(ax + innerGap, pickObstacleKind((k, s) => !s.flies));
          phraseEndX = b ? b.worldX + b.width : ax + innerGap + 60;
        } else {
          const a = spawnObstacle(nextSpawnX, pickObstacleKind((k, s) => !s.flies));
          const ax = a ? a.worldX + a.width : nextSpawnX + 60;
          const b = spawnObstacle(ax + innerGap, 'knife');
          phraseEndX = b ? b.worldX + b.width : ax + innerGap + 58;
        }
      } else {
        const single = spawnObstacle(nextSpawnX);
        phraseEndX = single ? single.worldX + single.width : nextSpawnX + 60;
      }
      const gapSeconds = SPAWN.minGapSeconds * Math.pow(SPAWN.gapStageScale, state.stage)
        + range(random, 0, SPAWN.gapJitterSeconds);
      nextSpawnX = phraseEndX + Math.max(340, curBase * gapSeconds);
    }
    cornTimer -= dt;
    if (cornTimer <= 0) {
      if (random() < SPAWN.cornTrailChance) spawnCornTrail();
      else spawnCorn();
      cornTimer = SPAWN.cornGapSeconds + range(random, 0, 1.2);
    }

    stepParticles(dt);
    return events;
  }

  reset();
  return { state, step, reset };
}
