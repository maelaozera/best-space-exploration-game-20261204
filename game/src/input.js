// input.js — keyboard and mouse state for the ship.
// Tracks which keys are held, the mouse position in screen pixels, and
// click events that the game loop consumes once per frame.

import { VIEW_WIDTH, VIEW_HEIGHT } from './config.js';

// Keys the game cares about, by KeyboardEvent.code.
const THRUST_KEYS = ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'];
const ACTION_KEYS = ['KeyE', 'Space', 'KeyP', 'KeyM', 'KeyR', 'Enter'];

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: VIEW_WIDTH / 2,
    mouseY: VIEW_HEIGHT / 2,
    mouseDown: false,
    clicked: false, // set on mousedown, consumed by the game loop
    clickX: 0,
    clickY: 0,
    pressed: new Set(), // keys pressed since the last consumePresses()
  };

  function onKeyDown(event) {
    if (THRUST_KEYS.includes(event.code) || ACTION_KEYS.includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.pressed.add(event.code);
    }
    input.keys.add(event.code);
  }

  function onKeyUp(event) {
    input.keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW_WIDTH / rect.width;
    const scaleY = VIEW_HEIGHT / rect.height;
    input.mouseX = (event.clientX - rect.left) * scaleX;
    input.mouseY = (event.clientY - rect.top) * scaleY;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    input.mouseDown = true;
    input.clicked = true;
    input.clickX = input.mouseX;
    input.clickY = input.mouseY;
  }

  function onMouseUp() {
    input.mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return input;
}

// True while the named key is held down.
export function isKeyDown(input, code) {
  return input.keys.has(code);
}

// Thrust direction from WASD / arrow keys, as a unit vector (or zero).
export function thrustDirection(input) {
  let x = 0;
  let y = 0;
  if (isKeyDown(input, 'KeyA') || isKeyDown(input, 'ArrowLeft')) x -= 1;
  if (isKeyDown(input, 'KeyD') || isKeyDown(input, 'ArrowRight')) x += 1;
  if (isKeyDown(input, 'KeyW') || isKeyDown(input, 'ArrowUp')) y -= 1;
  if (isKeyDown(input, 'KeyS') || isKeyDown(input, 'ArrowDown')) y += 1;
  if (x === 0 && y === 0) return { x: 0, y: 0 };
  const length = Math.sqrt(x * x + y * y);
  return { x: x / length, y: y / length };
}

// True if the key was pressed since the last consumePresses() call.
export function wasPressed(input, code) {
  return input.pressed.has(code);
}

// Clear the one-shot press and click flags after the game loop read them.
export function consumePresses(input) {
  input.pressed.clear();
  input.clicked = false;
}
