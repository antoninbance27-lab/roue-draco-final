const couleurs = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22'];
const sonRoulement = new Audio('assets/sound/suspense.mp3');
const sonVictoire = new Audio('assets/afx/success.mp3');

const audioContext = new (window.AudioContext || window.webkitAudioContext)();
let ticBuffer = null;
let ticFallbackPool = Array.from({ length: 4 }, () => {
    const audio = new Audio('assets/afx/tic.mp3');
    audio.preload = 'auto';
    audio.volume = 0.05;
    audio.load();
    return audio;
});
let ticIndex = 0;

async function preparerTicBuffer() {
    try {
        const response = await fetch('assets/afx/tic.mp3');
        const arrayBuffer = await response.arrayBuffer();
        ticBuffer = await audioContext.decodeAudioData(arrayBuffer);
    } catch (err) {
        console.log('Erreur de préchargement du tic audio :', err);
    }
}
preparerTicBuffer();

sonRoulement.preload = 'auto';
sonRoulement.loop = true;
sonRoulement.volume = 0.4;
sonRoulement.load();

sonVictoire.preload = 'auto';
sonVictoire.volume = 0.3;
sonVictoire.load();

const wheelsEnRotation = {};

let _onRotationDebut = null;
let _onRotationFin = null;
export function setOnRotationDebut(fn) { _onRotationDebut = fn; }
export function setOnRotationFin(fn) { _onRotationFin = fn; }

function jouerTic() {
    if (ticBuffer) {
        if (audioContext.state === 'suspended') {
            audioContext.resume().catch(() => {});
        }
        const source = audioContext.createBufferSource();
        source.buffer = ticBuffer;
        const gain = audioContext.createGain();
        gain.gain.value = 0.05;
        source.connect(gain).connect(audioContext.destination);
        source.start(0);
        return;
    }

    const tic = ticFallbackPool[ticIndex];
    ticIndex = (ticIndex + 1) % ticFallbackPool.length;
    tic.currentTime = 0;
    tic.play().catch(() => {});
}

function getRotationFromTransform(transform) {
    if (!transform || transform === 'none') return 0;
    const match2d = transform.match(/matrix\(([^)]+)\)/);
    const match3d = transform.match(/matrix3d\(([^)]+)\)/);
    const vals = match2d ? match2d[1].split(',').map(parseFloat)
              : match3d ? match3d[1].split(',').map(parseFloat)
              : null;
    if (!vals || vals.length < 2) return 0;
    const [a, b] = vals;
    return Math.atan2(b, a) * 180 / Math.PI;
}

const logoDogad = new Image();
logoDogad.src = "doga_pp.png";
logoDogad.onload = () => { dessinerRoue(); };

const rotations = {};

export function dessinerRoue(films, idCanvas) {
    const canvas = document.getElementById(idCanvas);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const rayon = canvas.width / 2;

    if (films.length === 0) {
        ctx.beginPath();
        ctx.arc(rayon, rayon, rayon, 0, 2 * Math.PI);
        ctx.fillStyle = '#ecf0f1';
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#7f8c8d';
        ctx.textAlign = 'center'; ctx.font = '20px Outfit, Arial, sans-serif';
        ctx.fillText('Vide...', rayon, rayon);
        return;
    }

    const angleParPart = (2 * Math.PI) / films.length;
    for (let i = 0; i < films.length; i++) {
        const angleDebut = i * angleParPart;
        const angleFin = angleDebut + angleParPart;
        
        ctx.beginPath();
        ctx.moveTo(rayon, rayon);
        ctx.arc(rayon, rayon, rayon, angleDebut, angleFin);
        ctx.lineTo(rayon, rayon);
        
        ctx.fillStyle = films[i].couleurFond || couleurs[i % couleurs.length];
        ctx.fill(); 
        ctx.stroke();

        // Only draw inner shadows and text if there are less than 100 segments to prevent severe lag
        if (films.length <= 100) {
            // Subtle inner shadow on segment edges
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(rayon, rayon);
            ctx.arc(rayon, rayon, rayon, angleDebut, angleFin);
            ctx.lineTo(rayon, rayon);
            ctx.closePath();
            ctx.clip();
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(rayon, rayon);
            ctx.lineTo(rayon + Math.cos(angleDebut) * rayon, rayon + Math.sin(angleDebut) * rayon);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(rayon, rayon);
            ctx.lineTo(rayon + Math.cos(angleFin) * rayon, rayon + Math.sin(angleFin) * rayon);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.translate(rayon, rayon);
            ctx.rotate(angleDebut + angleParPart / 2);
            ctx.textAlign = 'right'; 
            ctx.fillStyle = films[i].couleurTexte || 'white';
            ctx.font = 'bold 16px Outfit, Arial, sans-serif';
            ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 1;
            ctx.fillText(films[i].titre, rayon - 20, 5);
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
            ctx.restore();
        }
    }

    const centreX = canvas.width / 2;
    const centreY = canvas.height / 2;
    const rayonLogo = 45;

    ctx.save();
    ctx.beginPath();
    ctx.arc(centreX, centreY, rayonLogo + 3, 0, Math.PI * 2);
    ctx.fillStyle = "#1a1a2e";
    ctx.fill();
    ctx.strokeStyle = "#9147ff";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(centreX, centreY, rayonLogo, 0, Math.PI * 2);
    ctx.clip();
    if (typeof logoDogad !== 'undefined' && logoDogad.complete) {
        ctx.drawImage(logoDogad, centreX - rayonLogo, centreY - rayonLogo, rayonLogo * 2, rayonLogo * 2);
    }
    ctx.restore();
}


// Approximation numérique du cubic-bezier(0.1, 0.8, 0.15, 1)
// Renvoie la progression réelle (0→1) pour un temps normalisé t (0→1)
function cubicBezierProgress(t) {
    const p1x = 0.1, p1y = 0.8, p2x = 0.15, p2y = 1.0;
    // Newton-Raphson pour trouver u tel que Bx(u) = t
    let u = t;
    for (let i = 0; i < 8; i++) {
        const bx = 3*u*(1-u)*(1-u)*p1x + 3*u*u*(1-u)*p2x + u*u*u - t;
        const dbx = 3*(1-u)*(1-u)*p1x + 6*u*(1-u)*(p2x-p1x) - 3*u*u*p2x + 3*u*u;
        if (Math.abs(dbx) < 1e-6) break;
        u -= bx / dbx;
    }
    return 3*u*(1-u)*(1-u)*p1y + 3*u*u*(1-u)*p2y + u*u*u;
}

function cubicBezierTimeForProgress(targetY) {
    let low = 0;
    let high = 1;
    let mid;
    for (let i = 0; i < 32; i++) {
        mid = (low + high) / 2;
        const value = cubicBezierProgress(mid);
        if (value > targetY) {
            high = mid;
        } else {
            low = mid;
        }
    }
    return (low + high) / 2;
}

export function tournerLaRoueAvecIndex(films, idCanvas, indexGagnant, onGagnant) {
    if (wheelsEnRotation[idCanvas]) {
        console.log("🛑 Clic bloqué : la wheel tourne déjà !");
        return;
    }
    if (films.length < 2) return;

    wheelsEnRotation[idCanvas] = true;
    if (typeof _onRotationDebut === 'function') _onRotationDebut(idCanvas);

    const canvas = document.getElementById(idCanvas);
    if (!canvas) {
        wheelsEnRotation[idCanvas] = false;
        return;
    }

    if (audioContext.state === 'suspended') {
        audioContext.resume().catch(() => {});
    }

    const curseurVol = document.getElementById('volume-roue');
    sonRoulement.volume = curseurVol
        ? parseInt(curseurVol.value, 10) / 100
        : 0.4;

    canvas.classList.add('en-rotation');

    sonRoulement.currentTime = 0;
    sonRoulement.play().catch(e => console.log("Erreur musique fond:", e));

    let dureeSecondes = 20;
    const curseurVitesse = document.getElementById('vitesse-roue');
    if (curseurVitesse) {
        dureeSecondes = parseInt(curseurVitesse.value, 10) || 20;
        dureeSecondes = Math.max(6, Math.min(120, dureeSecondes));
    }

    const degresParPart = 360 / films.length;

    const filmGagnant = films[indexGagnant];
    const decalageAleatoire = Math.random() * (degresParPart - 4) + 2;
    const angleCible = 360 - (indexGagnant * degresParPart) - decalageAleatoire;

    if (!rotations[idCanvas]) rotations[idCanvas] = 0;
    const positionActuelle = rotations[idCanvas] % 360;
    let distanceARotater = angleCible - positionActuelle;
    if (distanceARotater < 0) distanceARotater += 360;

    const totalDegres = (360 * 10) + distanceARotater;
    rotations[idCanvas] += totalDegres;
    const angleDepart = rotations[idCanvas] - totalDegres;

    canvas.style.transition = `transform ${dureeSecondes}s cubic-bezier(0.1, 0.8, 0.15, 1)`;
    canvas.style.transform = `rotate(${rotations[idCanvas]}deg)`;

    const dureeTotaleMs = dureeSecondes * 1000;
    const tickTimeouts = [];
    const scheduledTickSources = [];

    // Palier pour éviter trop de clics : délai minimum entre deux tics (en ms)
    const minDelaiEntreTics = 100;
    let dernierTicPlanifie = -Infinity;

    const scheduleTic = (delayMs) => {
        // Vérifier si au moins minDelaiEntreTics ms se sont écoulés depuis le dernier tic
        if (delayMs - dernierTicPlanifie < minDelaiEntreTics) {
            return; // Ignorer ce tic
        }
        dernierTicPlanifie = delayMs;

        if (ticBuffer) {
            if (audioContext.state === 'suspended') {
                audioContext.resume().catch(() => {});
            }
            const source = audioContext.createBufferSource();
            source.buffer = ticBuffer;
            const gain = audioContext.createGain();
            gain.gain.value = 0.05;
            source.connect(gain).connect(audioContext.destination);
            source.start(audioContext.currentTime + delayMs / 1000);
            scheduledTickSources.push(source);
        } else {
            tickTimeouts.push(setTimeout(jouerTic, delayMs));
        }
    };

    const firstBoundary = Math.floor(angleDepart / degresParPart) * degresParPart + degresParPart;
    for (let boundary = firstBoundary; boundary < angleDepart + totalDegres; boundary += degresParPart) {
        const progress = (boundary - angleDepart) / totalDegres;
        const timeFraction = cubicBezierTimeForProgress(progress);
        const delay = Math.max(0, Math.min(dureeTotaleMs, Math.round(timeFraction * dureeTotaleMs)));
        scheduleTic(delay);
    }

    let timeoutId = null;
    function terminerRotation() {
        if (timeoutId === null) return;
        clearTimeout(timeoutId);
        timeoutId = null;

        clearTickTimeouts();
        sonRoulement.pause();

        canvas.classList.remove('en-rotation');
        
        if (typeof sonVictoire !== 'undefined') {
            sonVictoire.pause();
            sonVictoire.currentTime = 0;
            sonVictoire.volume = 0.3;
            sonVictoire.play().catch(e => console.log("Erreur son victoire:", e));
        }
        
        onGagnant(filmGagnant, indexGagnant);

        canvas.style.transition = 'none';
        canvas.style.transform = 'rotate(0deg)';
        rotations[idCanvas] = 0;
        
        if (idCanvas === 'roue1' || idCanvas === 'roue2') {
            const autreId = idCanvas === 'roue1' ? 'roue2' : 'roue1';
            const autreCanvas = document.getElementById(autreId);
            if (autreCanvas) {
                autreCanvas.style.transition = 'none';
                autreCanvas.style.transform = 'rotate(0deg)';
                rotations[autreId] = 0;
            }
        }

        wheelsEnRotation[idCanvas] = false;
        if (typeof _onRotationFin === 'function') _onRotationFin(idCanvas);
    }

    function clearTickTimeouts() {
        for (const id of tickTimeouts) {
            clearTimeout(id);
        }
        tickTimeouts.length = 0;

        for (const source of scheduledTickSources) {
            try {
                source.stop();
            } catch (_) {}
        }
        scheduledTickSources.length = 0;
    }

    const onTransitionEnd = (event) => {
        if (event.propertyName !== 'transform') return;
        terminerRotation();
    };

    canvas.addEventListener('transitionend', onTransitionEnd, { once: true });
    timeoutId = setTimeout(terminerRotation, dureeTotaleMs);
}

export function tournerLaRoue(films, idCanvas, onGagnant) {
    const indexGagnant = Math.floor(Math.random() * films.length);
    tournerLaRoueAvecIndex(films, idCanvas, indexGagnant, onGagnant);
}
