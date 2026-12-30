(() => {
    const installButton = document.getElementById('install-app');
    const dialog = document.getElementById('install-dialog');
    const closeButton = document.getElementById('install-dialog-close');
    const message = document.getElementById('install-dialog-message');
    let installPrompt = null;
    const activateSilently = worker => worker?.postMessage({ type: 'SKIP_WAITING' });

    const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR/.test(ua);

    const openInstructions = () => {
        if (ios) message.textContent = 'En Safari, tocá Compartir y después “Añadir a pantalla de inicio”.';
        else if (safari) message.textContent = 'En Safari, abrí el menú Archivo y elegí “Añadir al Dock”.';
        else message.textContent = 'Abrí el menú de tu navegador y elegí “Instalar app” o “Añadir a pantalla de inicio”.';
        if (typeof dialog.showModal === 'function') dialog.showModal();
    };

    installButton.hidden = standalone();

    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        installPrompt = event;
        if (!standalone()) installButton.hidden = false;
    });

    installButton.addEventListener('click', async () => {
        if (!installPrompt) {
            openInstructions();
            return;
        }
        const prompt = installPrompt;
        installPrompt = null;
        try {
            await prompt.prompt();
            const choice = await prompt.userChoice;
            if (choice.outcome === 'accepted') installButton.hidden = true;
        } catch {
            openInstructions();
        }
    });

    closeButton.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
    });
    window.addEventListener('appinstalled', () => {
        installPrompt = null;
        installButton.hidden = true;
    });

    // Optional, keyboard-accessible quick guide. It never interrupts listening.
    const guideButton = document.getElementById('site-guide');
    const guide = document.getElementById('guide-dialog');
    if (guideButton && guide) {
        const steps = [...guide.querySelectorAll('.guide-step')];
        const back = document.getElementById('guide-back');
        const next = document.getElementById('guide-next');
        const nextLabel = document.getElementById('guide-next-label');
        const position = document.getElementById('guide-position');
        const progress = document.getElementById('guide-progress-bar');
        let step = 0;
        const renderGuide = () => {
            steps.forEach((panel, index) => { panel.hidden = index !== step; });
            position.textContent = (step + 1) + ' / ' + steps.length;
            progress.style.width = ((step + 1) / steps.length * 100) + '%';
            back.disabled = step === 0;
            nextLabel.textContent = step === steps.length - 1 ? 'Listo' : 'Siguiente';
        };
        guideButton.addEventListener('click', () => {
            step = 0;
            renderGuide();
            if (!guide.open) guide.showModal();
        });
        document.getElementById('guide-close').addEventListener('click', () => guide.close());
        guide.addEventListener('click', event => { if (event.target === guide) guide.close(); });
        back.addEventListener('click', () => {
            if (step > 0) { step--; renderGuide(); if (step === 0) next.focus(); }
        });
        next.addEventListener('click', () => {
            if (step === steps.length - 1) guide.close();
            else { step++; renderGuide(); }
        });
    }

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        window.addEventListener('load', async () => {
            try {
                const registration = await navigator.serviceWorker.register('/service-worker.js');
                if (registration.waiting && navigator.serviceWorker.controller) activateSilently(registration.waiting);
                registration.addEventListener('updatefound', () => {
                    const worker = registration.installing;
                    worker?.addEventListener('statechange', () => {
                        if (worker.state === 'installed' && navigator.serviceWorker.controller) activateSilently(worker);
                    });
                });
                document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') registration.update().catch(() => {}); });
            } catch { /* Installation remains optional. */ }
        });
    }
})();
