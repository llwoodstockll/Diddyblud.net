const frame = document.querySelector('#game');
const controls = document.querySelector('#mobile-controls');

const isTouchDevice = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && innerWidth < 1024);
if (isTouchDevice) controls.hidden = false;

frame.addEventListener('load', () => {
  document.documentElement.classList.add('game-ready');
}, { once: true });

if (isTouchDevice) {
  const heldKeys = new Map();
  const heldMouse = new Map();
  const keyCodes = {
    KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68],
    Space: [' ', 32], ShiftLeft: ['Shift', 16]
  };
  const sourceMaps = (map, code) => {
    if (!map.has(code)) map.set(code, new Set());
    return map.get(code);
  };

  function gameContext() {
    try {
      const win = frame.contentWindow;
      const doc = win.document;
      const canvas = doc.querySelector('canvas');
      return { win, doc, canvas };
    } catch { return null; }
  }

  function focusGame() {
    const ctx = gameContext();
    if (!ctx) return;
    try {
      frame.contentWindow.focus();
      if (ctx.canvas) {
        if (ctx.canvas.tabIndex < 0) ctx.canvas.tabIndex = 0;
        ctx.canvas.focus({ preventScroll: true });
      }
    } catch {}
  }

  function sendKey(code, down) {
    const ctx = gameContext();
    const info = keyCodes[code];
    if (!ctx || !info) return;
    const [key, keyCode] = info;
    const target = ctx.canvas || ctx.doc.activeElement || ctx.doc;
    try {
      target.dispatchEvent(new ctx.win.KeyboardEvent(down ? 'keydown' : 'keyup', {
        key, code, keyCode, which: keyCode, bubbles: true, cancelable: true, composed: true
      }));
    } catch {}
  }

  function holdKey(code, source, down) {
    const owners = sourceMaps(heldKeys, code);
    if (down) {
      if (owners.has(source)) return;
      const first = owners.size === 0;
      owners.add(source);
      if (first) sendKey(code, true);
    } else {
      if (!owners.delete(source)) return;
      if (owners.size === 0) { heldKeys.delete(code); sendKey(code, false); }
    }
  }

  function sendMouse(type, button, x, y) {
    const ctx = gameContext();
    if (!ctx) return;
    const target = ctx.canvas || ctx.doc;
    const buttons = type === 'mouseup' ? 0 : (button === 2 ? 2 : 1);
    try {
      target.dispatchEvent(new ctx.win.MouseEvent(type, {
        bubbles: true, cancelable: true, view: ctx.win, button, buttons,
        clientX: x, clientY: y, detail: type === 'click' ? 1 : 0
      }));
    } catch {}
  }

  function holdMouse(button, source, down) {
    const owners = sourceMaps(heldMouse, button);
    const point = { x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2) };
    if (down) {
      if (owners.has(source)) return;
      const first = owners.size === 0;
      owners.add(source);
      if (first) sendMouse('mousedown', button, point.x, point.y);
    } else {
      if (!owners.delete(source)) return;
      if (owners.size === 0) { heldMouse.delete(button); sendMouse('mouseup', button, point.x, point.y); }
    }
  }

  function releaseAll() {
    for (const code of [...heldKeys.keys()]) { heldKeys.delete(code); sendKey(code, false); }
    for (const button of [...heldMouse.keys()]) { heldMouse.delete(button); sendMouse('mouseup', button, innerWidth / 2, innerHeight / 2); }
    document.querySelectorAll('.is-pressed').forEach(el => el.classList.remove('is-pressed'));
    const knob = document.querySelector('#stick-knob');
    if (knob) knob.style.transform = 'translate(-50%, -50%)';
  }

  const joystick = document.querySelector('#joystick');
  const knob = document.querySelector('#stick-knob');
  const joyKeys = new Set();
  let joyPointer = null;
  const joyThreshold = .34;

  function updateJoystick(event) {
    const box = joystick.getBoundingClientRect();
    const radius = box.width * .34;
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const distance = Math.hypot(dx, dy);
    const scale = distance > radius ? radius / distance : 1;
    const nx = dx / radius, ny = dy / radius;
    knob.style.transform = 'translate(calc(-50% + ' + (dx * scale) + 'px), calc(-50% + ' + (dy * scale) + 'px))';
    const next = new Set();
    if (ny < -joyThreshold) next.add('KeyW');
    if (ny > joyThreshold) next.add('KeyS');
    if (nx < -joyThreshold) next.add('KeyA');
    if (nx > joyThreshold) next.add('KeyD');
    for (const code of joyKeys) if (!next.has(code)) holdKey(code, 'joystick', false);
    for (const code of next) if (!joyKeys.has(code)) holdKey(code, 'joystick', true);
    joyKeys.clear();
    next.forEach(code => joyKeys.add(code));
  }

  function stopJoystick() {
    if (joyPointer === null) return;
    for (const code of joyKeys) holdKey(code, 'joystick', false);
    joyKeys.clear();
    joyPointer = null;
    knob.style.transform = 'translate(-50%, -50%)';
  }

  joystick.addEventListener('pointerdown', event => {
    event.preventDefault();
    focusGame();
    if (joyPointer !== null) return;
    joyPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    updateJoystick(event);
  });
  joystick.addEventListener('pointermove', event => { if (event.pointerId === joyPointer) { event.preventDefault(); updateJoystick(event); } });
  joystick.addEventListener('pointerup', event => { if (event.pointerId === joyPointer) stopJoystick(); });
  joystick.addEventListener('pointercancel', stopJoystick);
  joystick.addEventListener('lostpointercapture', stopJoystick);

  const actionMap = {
    jump: { key: 'Space' },
    sneak: { key: 'ShiftLeft' },
    attack: { mouse: 0 },
    use: { mouse: 2 }
  };
  document.querySelectorAll('.action-button').forEach(button => {
    const action = actionMap[button.dataset.action];
    if (!action) return;
    const pressed = new Set();
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      focusGame();
      button.setPointerCapture(event.pointerId);
      const source = button.dataset.action + ':' + event.pointerId;
      pressed.add(event.pointerId);
      button.classList.add('is-pressed');
      if (action.key) holdKey(action.key, source, true);
      if (action.mouse !== undefined) holdMouse(action.mouse, source, true);
    });
    const release = event => {
      if (!pressed.delete(event.pointerId)) return;
      const source = button.dataset.action + ':' + event.pointerId;
      if (action.key) holdKey(action.key, source, false);
      if (action.mouse !== undefined) holdMouse(action.mouse, source, false);
      if (!pressed.size) button.classList.remove('is-pressed');
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', event => event.preventDefault());
  });

  const lookArea = document.querySelector('#look-area');
  const lookPointers = new Map();
  const cameraSensitivity = 1.35;
  function moveCamera(dx, dy) {
    const ctx = gameContext();
    if (!ctx) return;
    const canvas = ctx.canvas;
    const x = canvas ? Math.round(canvas.clientWidth / 2) : Math.round(innerWidth / 2);
    const y = canvas ? Math.round(canvas.clientHeight / 2) : Math.round(innerHeight / 2);
    const target = canvas || ctx.doc;
    try {
      target.dispatchEvent(new ctx.win.MouseEvent('mousemove', {
        bubbles: true, cancelable: true, view: ctx.win,
        clientX: x, clientY: y,
        movementX: Math.round(dx * cameraSensitivity), movementY: Math.round(dy * cameraSensitivity)
      }));
    } catch {}
  }
  lookArea.addEventListener('pointerdown', event => {
    event.preventDefault();
    focusGame();
    if (lookPointers.size) return;
    lookPointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false });
    lookArea.setPointerCapture(event.pointerId);
  });
  lookArea.addEventListener('pointermove', event => {
    const p = lookPointers.get(event.pointerId);
    if (!p) return;
    event.preventDefault();
    const dx = event.clientX - p.x, dy = event.clientY - p.y;
    if (Math.hypot(event.clientX - p.startX, event.clientY - p.startY) > 7) p.moved = true;
    if (p.moved) moveCamera(dx, dy);
    p.x = event.clientX; p.y = event.clientY;
  });
  function endLook(event) {
    const p = lookPointers.get(event.pointerId);
    if (!p) return;
    if (!p.moved) {
      const ctx = gameContext();
      if (ctx) {
        const rect = frame.getBoundingClientRect();
        const x = event.clientX - rect.left, y = event.clientY - rect.top;
        sendMouse('mousedown', 0, x, y);
        sendMouse('mouseup', 0, x, y);
        sendMouse('click', 0, x, y);
      }
    }
    lookPointers.delete(event.pointerId);
  }
  lookArea.addEventListener('pointerup', endLook);
  lookArea.addEventListener('pointercancel', event => lookPointers.delete(event.pointerId));
  lookArea.addEventListener('contextmenu', event => event.preventDefault());

  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  frame.addEventListener('load', releaseAll);
}
