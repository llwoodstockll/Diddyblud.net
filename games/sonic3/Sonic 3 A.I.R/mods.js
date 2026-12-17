import JSZip from 'https://esm.sh/jszip@3.10.1';

const button = document.getElementById('mod-button');
const picker = document.getElementById('mod-file');
const status = document.getElementById('mod-status');
let loading = false;

function message(text, error = false) {
  status.textContent = text;
  status.classList.add('visible');
  status.dataset.error = error ? 'true' : 'false';
  clearTimeout(message.timer);
  if (!error) message.timer = setTimeout(() => status.classList.remove('visible'), 5500);
}

function safeName(name) {
  return name.normalize('NFKD').replace(/\.zip$/i, '').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'mod';
}

function nextInstallPath(fs, base) {
  let name = base;
  let index = 2;
  while (fs.analyzePath('/sonic3air/savedata/mods/' + name).exists) name = base + '-' + index++;
  return '/sonic3air/savedata/mods/' + name;
}

async function installZip(file) {
  const fs = window.FS || window.Module?.FS;
  if (!window.sonicGameFsReady || !fs) throw new Error('Wait for the game to finish loading, then try again.');
  const archive = await JSZip.loadAsync(file);
  const entries = Object.values(archive.files).filter(entry => !entry.dir);
  if (!entries.length) throw new Error('That ZIP does not contain any files.');

  // Remove a single enclosing directory commonly added by ZIP tools.
  let prefix = '';
  const firstParts = entries.map(entry => entry.name.replace(/\\/g, '/').split('/').filter(Boolean));
  const first = firstParts[0]?.[0];
  if (first && firstParts.every(parts => parts.length > 1 && parts[0] === first)) prefix = first + '/';

  const target = nextInstallPath(fs, safeName(file.name));
  fs.mkdirTree(target);
  let written = 0;
  for (const entry of entries) {
    let relative = entry.name.replace(/\\/g, '/');
    if (prefix && relative.startsWith(prefix)) relative = relative.slice(prefix.length);
    const parts = relative.split('/').filter(part => part && part !== '.');
    if (!parts.length || parts.some(part => part === '..')) continue;
    const destination = target + '/' + parts.join('/');
    fs.mkdirTree(destination.slice(0, destination.lastIndexOf('/')));
    fs.writeFile(destination, await entry.async('uint8array'));
    written++;
  }
  if (!written) throw new Error('No safe files were found in that ZIP.');
  return { name: target.split('/').pop(), written };
}

button.addEventListener('click', () => {
  if (button.dataset.restart === 'true') {
    location.reload();
    return;
  }
  picker.click();
});

picker.addEventListener('change', async () => {
  const file = picker.files && picker.files[0];
  if (!file || loading) return;
  loading = true;
  button.disabled = true;
  message('Extracting mod…');
  try {
    const result = await installZip(file);
    message('Installed ' + result.name + '. Restart to scan it.');
    button.textContent = 'Restart to load';
    button.title = 'Restart the game to load the new mod';
    button.setAttribute('aria-label', 'Restart the game to load the new mod');
    button.dataset.restart = 'true';
    button.disabled = false;
  } catch (error) {
    console.error('Mod installation failed:', error);
    message(error.message || 'Could not install that mod ZIP.', true);
    button.disabled = false;
  } finally {
    loading = false;
    picker.value = '';
  }
});
