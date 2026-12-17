window.addEventListener('load', () => {
    const canvas = document.getElementById('canvas');

    function resizeCanvas() {
        // The game's native resolution is 424x240. Let's maintain that aspect ratio.
        const aspectRatio = 424 / 240;
        let newWidth = window.innerWidth;
        let newHeight = window.innerHeight;
        
        const windowRatio = newWidth / newHeight;

        if (windowRatio > aspectRatio) {
            // Window is wider than the game
            newWidth = newHeight * aspectRatio;
        } else {
            // Window is taller than the game
            newHeight = newWidth / aspectRatio;
        }

        canvas.style.width = newWidth + 'px';
        canvas.style.height = newHeight + 'px';
    }

    // Set initial size
    resizeCanvas();

    // Resize canvas on window resize
    window.addEventListener('resize', resizeCanvas);

    // Hide loading elements when the game starts
    const originalSetStatus = Module.setStatus;
    Module.setStatus = function(text) {
        if (text === 'Running...') {
            const spinner = document.getElementById('spinner');
            const status = document.getElementById('status');
            const progress = document.getElementById('progress');
            if(spinner) spinner.hidden = true;
            if(status) status.hidden = true;
            if(progress) progress.hidden = true;
        }
        originalSetStatus(text);
    };
});

