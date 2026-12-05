// Astra Surveyor — keyboard and mouse input.
// One job: turn raw events into a clean, polled input state plus edge-triggered actions.

export function createInput(canvas) {
  const input = {
    keys: new Set(), // currently held keys, lower-cased
    pressed: new Set(), // keys pressed since the last poll, cleared by consumePressed
    mouseX: 0,
    mouseY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    clicked: false, // a mouse click arrived since the last poll
    clickWorldX: 0,
    clickWorldY: 0,
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(key);
    input.keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
    input.clicked = true;
    input.clickWorldX = input.mouseWorldX;
    input.clickWorldY = input.mouseWorldY;
  });

  return input;
}

/** Was `key` pressed since the last poll? Consumes it so it fires once. */
export function consumePressed(input, key) {
  if (input.pressed.has(key)) {
    input.pressed.delete(key);
    return true;
  }
  return false;
}

/** Clear all edge-triggered state at the end of a frame. */
export function endFrameInput(input) {
  input.pressed.clear();
  input.clicked = false;
}

/** Thrust direction from WASD / arrow keys, normalised. */
export function thrustDirection(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) x -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) x += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) y -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) y += 1;
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0, active: false };
  return { x: x / len, y: y / len, active: true };
}
