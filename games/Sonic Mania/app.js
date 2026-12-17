(() => {
  const canvas = document.getElementById('canvas');
  const loading = document.getElementById('loading');
  const status = document.getElementById('status');
  const progress = document.getElementById('progress');

  window.Module = {
    preRun: [function() {
      const mod = window.Module;
      const dependency = 'settings-ini';
      mod.addRunDependency(dependency);
      fetch('Settings.ini').then(response => {
        if (!response.ok) throw new Error('Settings.ini returned ' + response.status);
        return response.text();
      }).then(contents => {
        // Desktop fullscreen and the optional post-process shader are unreliable in a browser canvas.
        contents = contents.replace(/^windowed=n$/m, 'windowed=y');
        contents = contents.replace(/^screenShader=1$/m, 'screenShader=0');
        mod.FS.writeFile('/Settings.ini', contents);
      }).catch(error => {
        console.warn('Using safe default game settings:', error);
        mod.FS.writeFile('/Settings.ini', '[Game]\nlanguage=0\nregion=-1\n[Video]\nwindowed=y\nvsync=n\nwinWidth=424\nwinHeight=240\nscreenShader=0\n[Audio]\nstreamsEnabled=y\nstreamVolume=1.0\nsfxVolume=1.0\n');
      }).finally(() => mod.removeRunDependency(dependency));
    }],
    postRun: [() => requestAnimationFrame(() => requestAnimationFrame(() => window.websim?.screenshotReady?.()))],
    canvas,
    print: (...args) => console.log(...args),
    printErr: (...args) => console.error(...args),
    onAbort(reason) {
      console.error('RSDK stopped:', reason);
      loading.classList.remove('ready');
      loading.classList.add('failed');
      status.textContent = 'The game stopped unexpectedly. Reload to try again.';
    },
    setStatus(message) {
      const text = String(message || '');
      const match = text.match(/([^(]+)\((\d+(?:\.\d+)?)\/(\d+)\)/);
      if (match) {
        status.textContent = match[1].trim();
        progress.hidden = false;
        progress.value = Number(match[2]);
        progress.max = Number(match[3]);
      } else {
        status.textContent = text;
        progress.hidden = true;
      }
      if (!text) loading.classList.add('ready');
      else loading.classList.remove('ready');
    },
    monitorRunDependencies(left) {
      if (left) this.setStatus('Preparing game…');
      else this.setStatus('Starting…');
    }
  };

  canvas.addEventListener('click', () => canvas.focus());
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    loading.classList.remove('ready');
    loading.classList.add('failed');
    status.textContent = 'Graphics reset. Reload the page to try again.';
  });
  window.addEventListener('error', event => {
    if (!event.message) return;
    console.error('Game startup error:', event.message);
    if (!loading.classList.contains('ready')) {
      loading.classList.add('failed');
      loading.classList.remove('ready');
      status.textContent = 'Could not load the game. Check the connection and reload.';
    }
  });

  window.Module.setStatus('Loading game…');
  function installFullscreenButton() {
    const button = document.createElement('button');
    button.id = 'fullscreen-button';
    button.type = 'button';
    button.textContent = '⛶';
    button.setAttribute('aria-label', 'Enter fullscreen');
    button.title = 'Fullscreen';
    document.body.appendChild(button);
    function syncLabel() {
      const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
      button.textContent = active ? '×' : '⛶';
      button.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
      button.title = active ? 'Exit fullscreen' : 'Fullscreen';
    }
    button.addEventListener('click', async event => {
      event.preventDefault();
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit) await exit.call(document);
        } else {
          const root = document.documentElement;
          const enter = root.requestFullscreen || root.webkitRequestFullscreen;
          if (!enter) throw new Error('Fullscreen is not supported here');
          await enter.call(root);
        }
      } catch (error) {
        button.title = error.message || 'Fullscreen unavailable';
        console.warn('Fullscreen request failed:', error);
      }
      syncLabel();
    });
    document.addEventListener('fullscreenchange', syncLabel);
    document.addEventListener('webkitfullscreenchange', syncLabel);
  }

  function installTouchControls() {
    const userAgent = navigator.userAgent;
    const phoneBrowser = /iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|BlackBerry|Opera Mini/i.test(userAgent);
    const smallTouchPhone = (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches) &&
      Math.min(screen.width, screen.height) <= 600;
    if (!phoneBrowser && !smallTouchPhone) return;

    const hud = document.createElement('div');
    hud.id = 'touch-controls';
    hud.setAttribute('aria-label', 'Touch game controls');
    hud.innerHTML = '<div class="stick" aria-label="Movement joystick"><img class="stick-base" src="uploads/joystick_background.webp" alt=""><div class="stick-zone"></div><img class="stick-knob" src="uploads/joystick.webp" alt=""></div><div class="touch-actions"><button class="touch-button super" type="button" aria-label="Super button"><img class="control-image" src="uploads/super.webp" alt=""></button><button class="touch-button dev" type="button" aria-label="Escape"><img class="control-image" src="uploads/dev.webp" alt=""></button><button class="touch-button pause" type="button" aria-label="Pause"><img class="control-image" src="uploads/start.webp" alt=""></button><button class="touch-button jump" type="button" aria-label="Jump"><img class="control-image jump-image" src="uploads/jump.webp" alt=""></button></div>';
    document.body.appendChild(hud);

    const keys = {
      ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', codeNum: 38 },
      ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', codeNum: 40 },
      ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', codeNum: 37 },
      ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', codeNum: 39 },
      KeyA: { key: 'a', code: 'KeyA', codeNum: 65 },
      KeyQ: { key: 'q', code: 'KeyQ', codeNum: 81 },
      Enter: { key: 'Enter', code: 'Enter', codeNum: 13 },
      Escape: { key: 'Escape', code: 'Escape', codeNum: 27 }
    };
    const held = new Map();
    function send(keyName, type) {
      const item = keys[keyName];
      const event = new KeyboardEvent(type, {
        key: item.key, code: item.code, keyCode: item.codeNum, which: item.codeNum,
        bubbles: true, cancelable: true
      });
      try {
        Object.defineProperty(event, 'keyCode', { get: () => item.codeNum });
        Object.defineProperty(event, 'which', { get: () => item.codeNum });
      } catch (_) {}
      document.dispatchEvent(event);
    }
    function setHeld(source, keyName, down) {
      let sources = held.get(keyName);
      if (down) {
        if (!sources) held.set(keyName, sources = new Set());
        if (sources.has(source)) return;
        sources.add(source);
        if (sources.size === 1) send(keyName, 'keydown');
      } else if (sources && sources.delete(source) && sources.size === 0) {
        send(keyName, 'keyup');
        held.delete(keyName);
      }
    }

    const stick = hud.querySelector('.stick');
    const knob = hud.querySelector('.stick-knob');
    const directionKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    let stickPointer = null;
    function moveStick(event) {
      const rect = stick.getBoundingClientRect();
      const radius = Math.min(rect.width, rect.height) * .34;
      let dx = event.clientX - (rect.left + rect.width / 2);
      let dy = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dy);
      if (length > radius) { dx *= radius / length; dy *= radius / length; }
      knob.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
      const threshold = radius * .28;
      const pressed = {
        ArrowUp: dy < -threshold,
        ArrowDown: dy > threshold,
        ArrowLeft: dx < -threshold,
        ArrowRight: dx > threshold
      };
      directionKeys.forEach(key => setHeld(stick, key, pressed[key]));
    }
    function releaseStick(event) {
      if (stickPointer !== null && event.pointerId !== stickPointer) return;
      stickPointer = null;
      directionKeys.forEach(key => setHeld(stick, key, false));
      knob.style.transform = 'translate(0, 0)';
      stick.classList.remove('active');
    }
    stick.addEventListener('pointerdown', event => {
      event.preventDefault();
      if (stickPointer !== null) return;
      stickPointer = event.pointerId;
      stick.classList.add('active');
      try { stick.setPointerCapture(event.pointerId); } catch (_) {}
      moveStick(event);
    });
    stick.addEventListener('pointermove', event => {
      if (event.pointerId === stickPointer) moveStick(event);
    });
    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);
    stick.addEventListener('lostpointercapture', releaseStick);

    [[hud.querySelector('.jump'), 'KeyA'], [hud.querySelector('.super'), 'KeyQ'],
      [hud.querySelector('.pause'), 'Enter'], [hud.querySelector('.dev'), 'Escape']]
      .forEach(([button, key]) => {
        const pointers = new Set();
        button.addEventListener('pointerdown', event => {
          event.preventDefault();
          pointers.add(event.pointerId);
          try { button.setPointerCapture(event.pointerId); } catch (_) {}
          button.classList.add('pressed');
          const image = button.querySelector('.control-image');
          if (image && button.classList.contains('jump')) image.src = 'uploads/jump-pressed.webp';
          setHeld(button, key, true);
        });
        const release = event => {
          if (event && event.pointerId !== undefined) {
            if (!pointers.delete(event.pointerId) || pointers.size) return;
          }
          button.classList.remove('pressed');
          const image = button.querySelector('.control-image');
          if (image && button.classList.contains('jump')) image.src = 'uploads/jump.webp';
          setHeld(button, key, false);
        };
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('lostpointercapture', release);
        button.addEventListener('contextmenu', event => event.preventDefault());
      });
  }

  installFullscreenButton();
  installTouchControls();
  
})();
