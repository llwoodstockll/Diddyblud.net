var statusElement = document.getElementById("status"),
    progressElement = document.getElementById("progress"),
    spinnerElement = document.getElementById("spinner"),
    ModdedElement = document.getElementById("ModdedCode"),
    ModdedButton = document.getElementById("ModdedButton");

var Module = {
    preRun: function(){
		onPageLoaded();
    },
    postRun: [],
	onExit: function(){
		onGameExit();
	},
	noInitialRun: true,
    printErr: function(e) {
        arguments.length > 1 && (e = Array.prototype.slice.call(arguments).join(" ")), console.error(e)
    },
    canvas: function() {
        var e = document.getElementById("canvas");
        return e.addEventListener("webglcontextlost", (function(e) {
            alert("WebGL context lost. You will need to reload the page."), e.preventDefault()
        }), !1), e
    }(),
    setStatus: function(e) {
        if (Module.setStatus.last || (Module.setStatus.last = {
                time: Date.now(),
                text: ""
            }), e !== Module.setStatus.last.text) {
            var t = e.match(/([^(]+)\((\d+(\.\d+)?)\/(\d+)\)/),
                n = Date.now();
            t && n - Module.setStatus.last.time < 30 || (Module.setStatus.last.time = n, Module.setStatus.last.text = e, t ? (e = t[1], progressElement.value = 100 * parseInt(t[2]), progressElement.max = 100 * parseInt(t[4]), progressElement.hidden = !1, spinnerElement.hidden = !1) : (progressElement.value = null, progressElement.max = null, progressElement.hidden = !0, e || (spinnerElement.style.display = "none")), statusElement.innerHTML = e)
        }
    },
    totalDependencies: 0,
    monitorRunDependencies: function(e) {
        this.totalDependencies = Math.max(this.totalDependencies, e), Module.setStatus(e ? "Preparing... (" + (this.totalDependencies - e) + "/" + this.totalDependencies + ")" : "All downloads complete.")
		if(!e){
			if(FS.analyzePath("/sonic3air/config.json", true).exists === true){
				//Done downloading or retrieving from IDBFS the game data
				FS.mkdir('/sonic3air/savedata');
				
				//BrowserFS.configure() takes some time to run so we need to make sure it's done before we try to mount it.
				BrowserFS.configure({
					fs: "AsyncMirror",
					options: {
						sync: { fs: "InMemory" },
						async: { fs: "IndexedDB",
							options: {
								storeName : "sonic3air_savedata"
							}
						}
					}
				}, function(e) {
					if (e) {
						throw e; // An error occurred.
					}
					// Otherwise, BrowserFS is ready to use!
					onDownloadsComplete();
				});
				
			}
		}
    }
};
Module.setStatus("Downloading..."), window.onerror = function(e) {
    Module.setStatus("Exception thrown, see JavaScript console"), spinnerElement.style.display = "none", Module.setStatus = function(e) {
        e && Module.printErr("[post-exception status] " + e)
    }
}