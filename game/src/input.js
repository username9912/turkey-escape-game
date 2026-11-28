// Keyboard and pointer input. Held state (jump, duck) is polled each step;
// one-shot presses (jump edge, confirm, pause, mute) are queued as bit flags
// and taken once by the loop, so a press between frames is never lost.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const JUMP_KEYS = new Set(['Space', 'KeyW', 'ArrowUp']);
const DUCK_KEYS = new Set(['KeyS', 'ArrowDown']);
const CONFIRM_KEYS = new Set(['Space', 'Enter', 'KeyW', 'ArrowUp']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const MUTE_KEYS = new Set(['KeyM']);

export function createInput(target) {
  let jumpHeld = false;
  let duckHeld = false;
  let jumpPressed = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (JUMP_KEYS.has(event.code)) {
      if (!event.repeat) {
        jumpPressed = true;
        actions |= ACTION_CONFIRM;
      }
      jumpHeld = true;
    } else if (DUCK_KEYS.has(event.code)) {
      duckHeld = true;
    } else if (CONFIRM_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else {
      return;
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (JUMP_KEYS.has(event.code)) jumpHeld = false;
    else if (DUCK_KEYS.has(event.code)) duckHeld = false;
  });

  // A key released while the tab is hidden never sends keyup: let go of all.
  window.addEventListener('blur', () => {
    jumpHeld = false;
    duckHeld = false;
  });

  target.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    jumpHeld = true;
    jumpPressed = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    jumpHeld = false;
  });

  return {
    /** The held/pressed state for one simulation step; the press edge is consumed. */
    poll() {
      const pressed = jumpPressed;
      jumpPressed = false;
      return { jumpHeld, jumpPressed: pressed, duckHeld };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
