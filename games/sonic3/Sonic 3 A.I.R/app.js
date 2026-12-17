//This wrapper around the wasm build of the game is intentionally not obfuscated.
	//Feel free to use it as an example of how to interact with emscripten WebAssembly builds for other projects.
var hasRemasteredAudio = false;
function toggleFullscreen(){
  var target = document.getElementById('gameView');
  var current = document.fullscreenElement || document.webkitFullscreenElement;
  if (current) {
    var leave = document.exitFullscreen || document.webkitExitFullscreen;
    if (leave) Promise.resolve(leave.call(document)).catch(function(error){ console.warn('Could not exit fullscreen.', error); });
    return;
  }
  var enter = target.requestFullscreen || target.webkitRequestFullscreen;
  if (enter) Promise.resolve(enter.call(target, {navigationUI:'hide'})).catch(function(error){ console.warn('Could not enter fullscreen.', error); });
}

function updateFullscreenButton(){
  var button = document.getElementById('fullscreen-toggle');
  if (!button) return;
  var active = !!(document.fullscreenElement || document.webkitFullscreenElement);
  var label = active ? 'Exit fullscreen' : 'Enter fullscreen';
  button.setAttribute('aria-label', label);
  button.title = label;
}
document.addEventListener('fullscreenchange', updateFullscreenButton);
document.addEventListener('webkitfullscreenchange', updateFullscreenButton);

function startGame(){
	callMain();
	
	// Keep the game view at a fixed 16:9 ratio.
	var gameCanvas = document.getElementById('canvas');
	gameCanvas.style.width = "min(100vw, calc(100vh * 16 / 9))";
	gameCanvas.style.height = "min(100vh, calc(100vw * 9 / 16))";
	gameCanvas.style.marginTop = "max(0vh, calc(50vh - (100vw * 9 / 16 / 2)))";
	enableKeyboardControls();
	
	if(isRunningOniOS()){
		let iosoverlay = document.getElementById('ios_workaround');
		if(iosoverlay){
			iosoverlay.classList.remove('hidden');
		}
	}
}

function enableKeyboardControls(){
  var canvas = document.getElementById('canvas');
  if (!canvas) return;
  canvas.tabIndex = 0;
  if (canvas.dataset.keyboardReady !== 'true') {
    canvas.dataset.keyboardReady = 'true';
    canvas.addEventListener('pointerdown', function(){ canvas.focus({preventScroll:true}); });
    document.addEventListener('keydown', function(event){
      if (!canvas.isConnected || document.getElementById('gameView').classList.contains('hidden')) return;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code)) event.preventDefault();
    }, true);
  }
  canvas.focus({preventScroll:true});
}

function isRunningOniOS() {
  return [
    'iPad Simulator',
    'iPhone Simulator',
    'iPod Simulator',
    'iPad',
    'iPhone',
    'iPod'
  ].includes(navigator.platform)
  // iPad on iOS 13 detection
  || (navigator.userAgent.includes("Mac") && "ontouchend" in document)
}

function hideIOSoverlay(){
	//iOS prevents websites from playing sound unless the user interacts with the web page first.
	//Prior to iOS 16, tapping the canvas used to be enough to enable sound but now they need to tap a normal page element first.
	//The full screen overlay on iOS is a workaround, once tapped sound will enable and we can get rid of the overlay.
	let iosoverlay = document.getElementById('ios_workaround');
	if(iosoverlay){
		document.body.removeChild(iosoverlay);
	}
}

function onPageLoaded(){
	var startup = document.getElementById("startup");
	startup.style.display = 'none';
	
	var uiElements = document.getElementsByClassName('pageUI');
	for (var i = 0; i < uiElements.length; i++) {
		uiElements[i].classList.remove('hidden');
	}
	
	//Load the loader after the rest of the stuff, because otherwise we get a console error?
	var loader=document.createElement('script');
	loader.setAttribute('async', '');
	loader.setAttribute('src', 'loader.js');
	document.body.appendChild(loader);
	Module['calledRun'] = true; //We got here from pre-run, so loader needs to know that.
	
	if(isRunningOniOS() == false){
		hideIOSoverlay();
	}
}

function onGameExit(){
	var restartBits = document.getElementsByClassName('restart');
	for (var i = 0; i < restartBits.length; i++) {
		restartBits[i].classList.remove('hidden');
	}
	if(hasRemasteredAudio === false){
		var extraBits = document.getElementsByClassName('extraDownloads');
		for (var i = 0; i < extraBits.length; i++) {
			extraBits[i].classList.remove('hidden');
		}
	}
	
	var gameView = document.getElementById("gameView");
	gameView.classList.add('hidden');
	var rootView = document.getElementById("root");
	rootView.classList.remove('hidden');
	
	//Add file manager to existing page so we don't cause a page navigation which would enable the swipe back gesture
	var jsRuntime = document.createElement('script');
	jsRuntime.setAttribute('src', 'fileManagerRuntime.js');
	document.body.appendChild(jsRuntime);
	
	var jsReact = document.createElement('script');
	jsReact.setAttribute('src', 'react.js');
	document.body.appendChild(jsReact);
	
	var jsFileman = document.createElement('script');
	jsFileman.setAttribute('src', 'filemanager.js');
	document.body.appendChild(jsFileman);
	
	exitRuntime();
}

function onDownloadsComplete(){
	applyDevicePlatform();
	//Before we mount BrowserFS, we need to patch abort() to bypass a bug in the implementation of stat().
	//In Vanilla Emscripten FS, if you call stat() for a file that does not exist, it throws an exception with error code 44.
	//But BrowserFS does not throw a compatible exception, so I'm going to cheat and make it compatible.
	//Ideally I should fix BrowserFS and send them a pull request, but this solution is a quick fix until I do.
	var originalAbort = abort;
	abort = function(what){
		if(what.stack.indexOf('browserfs')>0){
			what.errno = 44;
			return;
		}
		originalAbort(what);
	}
	
	//Now that we've worked around the above bug, mount BrowserFS.
	var BFS = new BrowserFS.EmscriptenFS(Module.FS, Module.PATH, Module.ERRNO_CODES);
	FS.mount(BFS, {root: '/'}, '/sonic3air/savedata/');
	FS.chdir("/sonic3air");
	window.sonicGameFsReady = true;
	window.dispatchEvent(new Event("gamefsready"));
	hasRemasteredAudio = (FS.analyzePath("/sonic3air/savedata/audioremaster.bin", true).exists === true);
	if(hasRemasteredAudio === true){
		FS.symlink('/sonic3air/savedata/audioremaster.bin','/sonic3air/data/audioremaster.bin');
	}
	if(FS.analyzePath("/sonic3air/savedata/Sonic_Knuckles_wSonic3.bin", true).exists === true){
		launchGame();
	} else {
		loadBundledRom();
	}
}

function isPhoneDevice(){
  var ua = navigator.userAgent || '';
  if (navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') return navigator.userAgentData.mobile;
  return /iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|BlackBerry|Opera Mini/i.test(ua);
}

function applyDevicePlatform(){
  try {
    var configPath = '/sonic3air/config.json';
    var config = FS.readFile(configPath, {encoding:'utf8'});
    var platform = isPhoneDevice() ? '2' : '1';
    var updated = config.replace(/(\"PlatformFlags\"\s*:\s*\")[^\"]*(\")/, '$1' + platform + '$2');
    updated = updated.replace(/(\"WindowSize\"\s*:\s*\")[^\"]*(\")/, '$1' + '1280 x 720' + '$2');
    if (updated !== config) FS.writeFile(configPath, updated, {encoding:'utf8'});
  } catch (error) {
    console.warn('Could not apply device-specific game controls.', error);
  }
}

function launchGame(){
	var internalFolder = FS.analyzePath("/sonic3air/___internal/");
	if(!internalFolder.exists) FS.mkdir('/sonic3air/___internal/');
	hidePageUI();
	startGame();
}

async function loadBundledRom(){
	try {
		Module.setStatus('Loading game ROM...');
		var response = await fetch('Sonic_Knuckles_wSonic3.bin');
		if(!response.ok) throw new Error('Bundled ROM unavailable');
		var data = new Uint8Array(await response.arrayBuffer());
		if(data.length !== 4194304 || data[0x186] !== 0x31 || data[0x187] !== 0x35 || data[0x188] !== 0x36 || data[0x189] !== 0x33) throw new Error('Bundled ROM is invalid');
		Module.FS_createDataFile('/sonic3air/savedata/', 'Sonic_Knuckles_wSonic3.bin', data, true, true, true);
		launchGame();
	} catch (error) {
		console.warn('Could not load bundled ROM; asking for a local copy.', error);
		var ui = document.querySelector('.file_select');
		if (ui) ui.classList.remove('hidden');
		Module.setStatus('Select your Sonic 3 & Knuckles ROM to continue.');
	}
}
function hidePageUI(){
	var fileElement = document.getElementsByClassName('file_select');
	if(fileElement.length > 0){
		fileElement[0].remove();
	}
		
	var uiElements = document.getElementsByClassName('pageUI');
	for (var i = 0; i < uiElements.length; i++) {
		uiElements[i].style.display = 'none';
	}
}

function showExtraDownloads(){
	var extraBits = document.getElementsByClassName('extraDownloadsSection');
	for (var i = 0; i < extraBits.length; i++) {
		extraBits[i].classList.remove('hidden');
	}
	
	extraBits = document.getElementsByClassName('restart');
	for (var i = 0; i < extraBits.length; i++) {
		extraBits[i].classList.add('hidden');
	}
	
	extraBits = document.getElementById('root');
	extraBits.classList.add('hidden');
}

function hideExtraDownloads(){
	let extraBits = document.getElementsByClassName('extraDownloadsSection');
	for (var i = 0; i < extraBits.length; i++) {
		extraBits[i].classList.add('hidden');
	}
	
	extraBits = document.getElementsByClassName('restart');
	for (var i = 0; i < extraBits.length; i++) {
		extraBits[i].classList.remove('hidden');
	}
	
	extraBits = document.getElementById('root');
	extraBits.classList.remove('hidden');
}

async function downloadRemastered(){
	let extraBits = document.getElementsByClassName('extraDownloadsSection');
	for (var i = 0; i < extraBits.length; i++) {
		extraBits[i].classList.add('hidden');
	}
	
	extraBits = document.getElementsByClassName('extraDownloadsProgress');
	for (var i = 0; i < extraBits.length; i++) {
		extraBits[i].classList.remove('hidden');
	}
	
	let progressBar = document.getElementById('extraProgress');
	let statusText = document.getElementById('extraStatus');
	progressBar.value = 0;
	let response = await fetch('audioremaster.bin');
	const reader = response.body.getReader();
	const totalSize = +response.headers.get('Content-Length');
	if(totalSize > 0){
		let file = FS.open('/sonic3air/savedata/audioremaster.bin','w+');
		for(currentSize = 0; currentSize < totalSize;) {
		  const {done, value} = await reader.read();
		
		  if (done) {
			  progressBar.value = 100;
		    break;
		  }
		
		  FS.write(file, value, 0, value.length);
		  currentSize += value.length;
		  progressBar.value = currentSize * 100 / totalSize;
		}
		FS.close(file);
		statusText.innerText = "Download complete! Restarting game...";
	}
	else{
		statusText.innerText = "Download failed to start. Restarting game...";
	}
	setTimeout(()=>location.reload(), 2000);
	await sleep(2000);
}

function installS3kFile(fileInput) {
    if (fileInput.files.length == 0)
        return;
    var file = fileInput.files[0];

    var fr = new FileReader();
    fr.onload = function () {
        var data = new Uint8Array(fr.result);
		if(data.length != 4194304){
			//Wrong size! No good!
			document.getElementById("s3kPromptMessage").innerText = "The selected file was not Sonic 3 and Knuckles. Try again:";
			return;
		}
		else if(data[0x186] != 0x31 || data[0x187] != 0x35 || data[0x188] != 0x36 || data[0x189] != 0x33){
			//MK-1563 is Sonic & Knuckles, which is attached to Sonic 3. If this is not in the header, the ROM is wrong.
			document.getElementById("s3kPromptMessage").innerText = "The selected file was not Sonic 3 and Knuckles. Try again:";
			return;
		}

// The uploaded ROM has already been validated above.
        Module['FS_createDataFile']('/sonic3air/savedata/', 'Sonic_Knuckles_wSonic3.bin', data, true, true, true);
		
		hidePageUI();
		
		//Save into IndexedDB
		var internalFolder = FS.analyzePath("/sonic3air/___internal/");
		if(!internalFolder.exists){
			FS.mkdir('/sonic3air/___internal/');
		}
		startGame();
    };
    fr.readAsArrayBuffer(file);
}
	// functions for the custom buttons that make it open other websites/local files
      function togglegithub() {
        window.location.href = "https://github.com/burnedpopcorn/sonic3air-webport";
}
      function togglegamedownload() {
        window.location.href = "/Sonic_Knuckles_wSonic3.bin";
}