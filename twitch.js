import { CONFIG } from './config.js';
import { dessinerRoue, tournerLaRoue, tournerLaRoueAvecIndex, setOnRotationDebut, setOnRotationFin } from './roue.js';
import PiratesSync from './pirates-sync.js';
import { getModoFilms, getNavetFilms } from './data/filters.js';
import { ALL_FILMS } from './data/movies.js';

const itemsSpeciaux = [
    {
        titre: "Doga Choisi",
        auteur: "Item Spécial",
        couleurFond: "#000000",
        couleurTexte: "#ffffff"
    },
    {
        titre: "Vote Commu",
        auteur: "Item Spécial",
        couleurFond: "#9147ff",
        couleurTexte: "#ffffff"
    },
    {
        titre: "Chosen Choisi",
        auteur: "Item Spécial",
        couleurFond: "#c0392b",
        couleurTexte: "#ffffff"
    },
    {
        titre: "Choix Modo",
        auteur: "Item Spécial",
        couleurFond: "#16a085",
        couleurTexte: "#ffffff"
    }
];

// Liste dynamique des titres spéciaux autorisés (évite les whitelists en dur)
const TITRES_SPECIAUX = itemsSpeciaux.map(i => i.titre);
const estItemSpecialAutorise = (item) =>
    item.auteur !== "Item Spécial" || TITRES_SPECIAUX.includes(item.titre);

// === LOCALSTORAGE : SAUVEGARDE / CHARGEMENT ===
function sauvegarderListes() {
    localStorage.setItem('roue_liste1', JSON.stringify(listeFilms1));
    localStorage.setItem('roue_liste2', JSON.stringify(listeFilms2));
}

function chargerListes() {
    try {
        const l1 = localStorage.getItem('roue_liste1');
        const l2 = localStorage.getItem('roue_liste2');
        if (l1) {
            const parsed = JSON.parse(l1);
            // Filtrer pour ne garder que les items spéciaux autorisés
            listeFilms1 = parsed.filter(estItemSpecialAutorise);
        }
        if (l2) listeFilms2 = JSON.parse(l2);
    } catch(e) {
        console.warn("Erreur chargement localStorage:", e);
    }
}
// ===============================================

export let listeFilms1 = [...itemsSpeciaux];
export let listeFilms2 = [];

// On charge les listes sauvegardées (écrase les valeurs par défaut si dispo)
chargerListes();

// Nettoyer le localStorage des anciens items spéciaux
sauvegarderListes();

// Fonction pour forcer la mise à jour du localStorage avec les items spéciaux corrects
function nettoyerLocalStorage() {
    const avant = JSON.stringify(listeFilms1);

    // 1) Retirer les items spéciaux non autorisés (obsolètes)
    listeFilms1 = listeFilms1.filter(estItemSpecialAutorise);

    // 2) S'assurer que TOUTES les cases spéciales attendues sont présentes
    itemsSpeciaux.forEach(item => {
        const present = listeFilms1.some(f =>
            f.auteur === "Item Spécial" && f.titre === item.titre
        );
        if (!present) listeFilms1.unshift({ ...item });
    });

    if (JSON.stringify(listeFilms1) !== avant) {
        sauvegarderListes();
    }
}

nettoyerLocalStorage();

let gagnantActuel = null;
let indexGagnantActuel = null;
let listeEnEdition = 1;

let tempsRestant = 300;
let timerInterval = null;
let timerActif = false;
let dureeTotaleTimer = 300; // secondes, mis à jour depuis le slider

// --- FONCTIONS TIMER ---
function formaterTimer(secondes) {
    const min = Math.floor(secondes / 60);
    const sec = Math.floor(secondes % 60);
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

function mettreAJourAffichageTimer() {
    const display = document.getElementById('timer-display');
    const barre = document.getElementById('timer-barre-fill');
    if (!display || !barre) return;

    display.textContent = formaterTimer(tempsRestant);

    const pct = dureeTotaleTimer > 0 ? (tempsRestant / dureeTotaleTimer) * 100 : 0;
    barre.style.width = pct + '%';

    const urgent = tempsRestant <= 30;
    display.classList.toggle('timer-urgent', urgent);
    barre.classList.toggle('timer-fill-urgent', urgent);
}

function demarrerTimer() {
    const sliderDuree = document.getElementById('timer-duree');
    dureeTotaleTimer = sliderDuree ? parseInt(sliderDuree.value) * 60 : 300;
    tempsRestant = dureeTotaleTimer;
    timerActif = true;

    // Désactiver le slider pendant que le timer tourne
    if (sliderDuree) { sliderDuree.disabled = true; sliderDuree.style.opacity = '0.4'; }

    mettreAJourAffichageTimer();

    timerInterval = setInterval(() => {
        if (tempsRestant <= 0) {
            arreterTimer(true);
            return;
        }
        tempsRestant--;
        mettreAJourAffichageTimer();
    }, 1000);
}

function arreterTimer(fermerVotes = false) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerActif = false;

    const sliderDuree = document.getElementById('timer-duree');
    if (sliderDuree) { sliderDuree.disabled = false; sliderDuree.style.opacity = ''; }

    // Remettre la barre à la durée choisie et le display propre
    tempsRestant = dureeTotaleTimer;
    mettreAJourAffichageTimer();

    // Si le timer est arrivé à 0, on ferme automatiquement les votes
    if (fermerVotes && inscriptionsOuvertes) {
        inscriptionsOuvertes = false;
        actualiserVisuelInscriptions();
    }
}

// Slider de durée du timer
document.getElementById('timer-duree')?.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    const label = document.getElementById('timer-duree-label');
    if (label) label.textContent = val + ' min';
    if (!timerActif) {
        dureeTotaleTimer = val * 60;
        tempsRestant = dureeTotaleTimer;
        mettreAJourAffichageTimer();
    }
});

// === LECTEUR DE MUSIQUE ===
const playlist = [
    { src: "assets/sound/musique1.mp3"},
    { src: "assets/sound/musique2.mp3"},
    { src: "assets/sound/musique3.mp3"},
];

let indexMusique = 0;
let lecteurAudio = new Audio(playlist[indexMusique].src);
lecteurAudio.volume = 0.15;

const btnPlay = document.getElementById('btn-play');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const barreProgression = document.getElementById('barre-progression');
const txtTempsActuel = document.getElementById('temps-actuel');
const txtTempsTotal = document.getElementById('temps-total');
const progressFill = document.getElementById('progress-fill');
const lecteurDisc = document.getElementById('lecteur-disc');
const lecteurNomTitre = document.getElementById('lecteur-nom-titre');
const lecteurIndexEl = document.getElementById('lecteur-index');

function formaterTemps(secondes) {
    if (isNaN(secondes)) return "00:00";
    const min = Math.floor(secondes / 60);
    const sec = Math.floor(secondes % 60);
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

function mettreAJourInfosPiste() {
    const piste = playlist[indexMusique];
    if (lecteurNomTitre) lecteurNomTitre.textContent = piste.nom;
    if (lecteurIndexEl) lecteurIndexEl.textContent = `${indexMusique + 1} / ${playlist.length}`;
}

function chargerEtJouer(index, jouer = true) {
    indexMusique = ((index % playlist.length) + playlist.length) % playlist.length;
    lecteurAudio.src = playlist[indexMusique].src;
    mettreAJourInfosPiste();
    if (jouer) {
        lecteurAudio.play().catch(err => console.log("Erreur lecture:", err));
        btnPlay.textContent = '⏸';
        if (lecteurDisc) lecteurDisc.classList.add('tournant');
    }
}

// Gestion des erreurs audio
lecteurAudio.addEventListener('error', () => {
    console.log("⚠️ Fichier audio non trouvé :", playlist[indexMusique].src);
    if (txtTempsTotal) txtTempsTotal.textContent = "--:--";
    if (lecteurDisc) lecteurDisc.classList.remove('tournant');
});

// === GESTION DU LECTEUR DE MUSIQUE ===
btnPlay.onclick = () => {
    if (lecteurAudio.paused) {
        lecteurAudio.play().catch(err => console.log("Erreur lecture:", err));
        btnPlay.textContent = '⏸';
        if (lecteurDisc) lecteurDisc.classList.add('tournant');
    } else {
        lecteurAudio.pause();
        btnPlay.textContent = '▶';
        if (lecteurDisc) lecteurDisc.classList.remove('tournant');
    }
};

btnPrev.onclick = () => chargerEtJouer(indexMusique - 1);
btnNext.onclick = () => chargerEtJouer(indexMusique + 1);

lecteurAudio.addEventListener('timeupdate', () => {
    if (lecteurAudio?.duration) {
        const pct = (lecteurAudio.currentTime / lecteurAudio.duration) * 100;
        if (barreProgression) barreProgression.value = pct;
        if (progressFill) progressFill.style.width = pct + '%';
        if (txtTempsActuel) txtTempsActuel.textContent = formaterTemps(lecteurAudio.currentTime);
    }
});

lecteurAudio.addEventListener('loadedmetadata', () => {
    if (txtTempsTotal) txtTempsTotal.textContent = formaterTemps(lecteurAudio.duration);
});

// Quand une piste se termine → piste suivante EN BOUCLE (retour à la 1ère après la dernière)
lecteurAudio.addEventListener('ended', () => {
    chargerEtJouer(indexMusique + 1, true);
});

barreProgression?.addEventListener('input', () => {
    if (lecteurAudio?.duration) {
        lecteurAudio.currentTime = (barreProgression.value / 100) * lecteurAudio.duration;
    }
});

// Sync volume avec le slider du lecteur
const sliderVolume = document.getElementById('volume-playlist');
if (sliderVolume) {
    sliderVolume.addEventListener('input', () => {
        lecteurAudio.volume = parseInt(sliderVolume.value) / 100;
    });
}

// Init affichage piste
mettreAJourInfosPiste();
// ========================================

let inscriptionsOuvertes = false;
let wheelEnRotation = false; // Bloque les actions sensibles pendant rotation

// === COMPTAGE DES VOTES AVEC FUZZY MATCHING ===

function normaliserTitre(titre) {
    return titre.trim().toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // supprime les accents (é→e, etc.)
        .replace(/[^a-z0-9 ]/g, '')                       // supprime ponctuation
        .replace(/\s+/g, ' ');                             // espaces multiples → 1
}

// Distance de Levenshtein : mesure le nb de modifications pour passer de A à B
function levenshtein(a, b) {
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            dp[i][j] = a[i-1] === b[j-1]
                ? dp[i-1][j-1]
                : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
        }
    }
    return dp[m][n];
}

// Retourne true si deux titres normalisés sont "le même film" (similarité > seuil)
function sontSimilaires(a, b) {
    if (a === b) return true;
    const maxLen = Math.max(a.length, b.length);
    if (maxLen === 0) return true;
    const dist = levenshtein(a, b);
    const similarite = 1 - dist / maxLen;
    // Seuil adaptatif : plus le titre est court, on est plus strict
    const seuil = maxLen <= 5 ? 0.80 : maxLen <= 10 ? 0.75 : 0.70;
    return similarite >= seuil;
}

// Regroupe tous les films de listeFilms1 par similarité et retourne les groupes
function grouperFilmsParSimilarite() {
    const films = listeFilms1.filter(f => f.auteur !== 'Item Spécial');
    const groupes = []; // tableau de { titreRepresentant, count, variantes[] }

    films.forEach(film => {
        const norm = normaliserTitre(film.titre);
        // Cherche si un groupe existant est proche
        const groupeExistant = groupes.find(g =>
            sontSimilaires(g.cleNormalisee, norm)
        );
        if (groupeExistant) {
            groupeExistant.count++;
            groupeExistant.variantes.push(film.titre);
            // Le titre représentant = le plus court (souvent le plus propre)
            if (film.titre.length < groupeExistant.titreRepresentant.length) {
                groupeExistant.titreRepresentant = film.titre;
            }
        } else {
            groupes.push({
                cleNormalisee: norm,
                titreRepresentant: film.titre,
                count: 1,
                variantes: [film.titre]
            });
        }
    });

    return groupes;
}

function mettreAJourTopVotes() {
    const conteneur = document.getElementById('top-votes-liste');
    if (!conteneur) return;

    const groupes = grouperFilmsParSimilarite();

    // Top 3 des films avec au moins 2 votes (variantes comprises)
    const top = groupes
        .filter(g => g.count > 1)
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

    const wrapper = document.getElementById('top-votes-wrapper');
    if (wrapper) {
        wrapper.style.display = top.length > 0 ? 'block' : 'none';
    }

    conteneur.innerHTML = '';
    top.forEach((groupe, i) => {
        const medailles = ['🥇', '🥈', '🥉'];
        // Détecte les variantes différentes du titre représentant (pour info)
        const variantesUniques = [...new Set(
            groupe.variantes
                .map(v => v.trim())
                .filter(v => normaliserTitre(v) !== normaliserTitre(groupe.titreRepresentant))
        )];
        const tooltipVariantes = variantesUniques.length > 0
            ? `title="Aussi : ${variantesUniques.join(', ')}"`
            : '';

        const div = document.createElement('div');
        div.className = 'top-vote-item';
        div.setAttribute('data-variantes', variantesUniques.join(', '));
        div.innerHTML = `
            <span class="top-medaille">${medailles[i]}</span>
            <span class="top-titre" ${tooltipVariantes}>${groupe.titreRepresentant}</span>
            <span class="top-count">${groupe.count} votes</span>
        `;
        // Si variantes, ajoute un petit indicateur discret
        if (variantesUniques.length > 0) {
            div.innerHTML += `<span class="top-variantes" title="Variantes : ${variantesUniques.join(', ')}">~</span>`;
        }
        conteneur.appendChild(div);
    });
}
// =============================================

// --- MODE DE VOTE (all, sub, modo) ---
let modeVoteActuel = 'all';

function changerModeVote(nouveauMode) {
    modeVoteActuel = nouveauMode;
    
    // 1. On remet tous les boutons en gris foncé
    ['all', 'sub', 'modo'].forEach(mode => {
        const btn = document.getElementById('btn-mode-' + mode);
        if (!btn) return;
        btn.style.background = '#2f2f35';
        btn.setAttribute('aria-pressed', 'false');
    });

    // 2. On allume le bouton cliqué en violet Twitch
    const btnActif = document.getElementById('btn-mode-' + nouveauMode);
    if (btnActif) {
        btnActif.style.background = '#9147ff';
        btnActif.setAttribute('aria-pressed', 'true');
    }
}

// 3. On assigne les clics aux boutons
document.getElementById('btn-mode-all').onclick = () => changerModeVote('all');
document.getElementById('btn-mode-sub').onclick = () => changerModeVote('sub');
document.getElementById('btn-mode-modo').onclick = () => changerModeVote('modo');

// 4. On lance la fonction une fois au démarrage pour allumer le bouton "Tout le monde"
changerModeVote('all');
// --------------------------------------

const btnToggle = document.getElementById('btn-toggle-inscriptions');
const voyant = document.getElementById('etat-voyant');
const texteEtat = document.getElementById('etat-texte');

function actualiserVisuelInscriptions() {
    if (inscriptionsOuvertes) {
        btnToggle.textContent = "FERMER LA ROUE";
        btnToggle.style.background = "#e74c3c";
        voyant.style.background = "#2ecc71";
        voyant.style.boxShadow = "0 0 15px #2ecc71";
        texteEtat.textContent = "Votes Ouverts";
        texteEtat.style.color = "#2ecc71";
    } else {
        btnToggle.textContent = "OUVRIR LA ROUE";
        btnToggle.style.background = "#2ecc71";
        voyant.style.background = "#e74c3c";
        voyant.style.boxShadow = "0 0 15px #e74c3c";
        texteEtat.textContent = "Votes Fermés";
        texteEtat.style.color = "#e74c3c";
    }
}

// Ton bouton manuel appelle la fonction après avoir inversé l'état
btnToggle.onclick = () => {
    inscriptionsOuvertes = !inscriptionsOuvertes;
    actualiserVisuelInscriptions();
    if (inscriptionsOuvertes) {
        demarrerTimer();
    } else {
        arreterTimer(false);
    }
};

mettreAJourAffichage();

// Init affichage timer au démarrage
setTimeout(() => mettreAJourAffichageTimer(), 50);

// =============================================
// ZOOM ROUE ACTIVE + VERROUILLAGE BOUTONS
// =============================================

function getBoutonsAVerrouiller() {
    return [
        document.getElementById('btn-ajout-manuel'),
        document.getElementById('btn-melanger1'),
        document.getElementById('btn-melanger2'),
        document.getElementById('btn-toggle-inscriptions'),
    ].filter(Boolean);
}

function verrouillerBoutons(idCanvasActif) {
    getBoutonsAVerrouiller().forEach(btn => {
        btn.disabled = true;
        btn.style.opacity = '0.4';
        btn.style.cursor = 'not-allowed';
        btn.style.pointerEvents = 'none';
    });
    const inputAjout = document.getElementById('input-ajout-film');
    if (inputAjout) { inputAjout.disabled = true; inputAjout.style.opacity = '0.4'; }
    
    // Désactiver aussi l'autre canvas (empêche de tourner l'autre wheel)
    const autreId = idCanvasActif === 'roue1' ? 'roue2' : 'roue1';
    const autreCanvas = document.getElementById(autreId);
    if (autreCanvas) {
        autreCanvas.style.cursor = 'not-allowed';
        autreCanvas.style.pointerEvents = 'none';
    }
}

function deverrouillerBoutons() {
    getBoutonsAVerrouiller().forEach(btn => {
        btn.disabled = false;
        btn.style.opacity = '';
        btn.style.cursor = '';
        btn.style.pointerEvents = '';
    });
    const inputAjout = document.getElementById('input-ajout-film');
    if (inputAjout) { inputAjout.disabled = false; inputAjout.style.opacity = ''; }
    
    // Réactiver les deux canvases
    const canvas1 = document.getElementById('roue1');
    const canvas2 = document.getElementById('roue2');
    if (canvas1) {
        canvas1.style.cursor = listeFilms1.length >= 2 ? 'pointer' : 'not-allowed';
        canvas1.style.pointerEvents = '';
    }
    if (canvas2) {
        canvas2.style.cursor = listeFilms2.length >= 2 ? 'pointer' : 'not-allowed';
        canvas2.style.pointerEvents = '';
    }
}

setOnRotationDebut((idCanvas) => {
    wheelEnRotation = true; // Bloque les actions sensibles
    verrouillerBoutons(idCanvas);
    const col1 = document.querySelector('.colonne:nth-child(1)');
    const col2 = document.querySelector('.colonne:nth-child(2)');
    if (!col1 || !col2) return;
    if (idCanvas === 'roue1') {
        col1.classList.add('colonne-active-gauche');
        col2.classList.add('colonne-inactive-droite');
    } else {
        col2.classList.add('colonne-active-droite');
        col1.classList.add('colonne-inactive-gauche');
    }
});

setOnRotationFin((idCanvas) => {
    wheelEnRotation = false; // Débloque les actions sensibles
    deverrouillerBoutons();
    document.querySelectorAll('.colonne').forEach(c => {
        c.classList.remove('colonne-active-gauche', 'colonne-active-droite', 'colonne-inactive-droite', 'colonne-inactive-gauche');
    });
});

// =============================================

function melangerTableau(liste) {
    for (let i = liste.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        // On échange la position des deux objets COMPLETEMENT (titre, auteur, et couleurs !)
        [liste[i], liste[j]] = [liste[j], liste[i]];
    }
}

// Fonction pour mélanger automatiquement les deux listes de films
function melangerListeFilms() {
    if (listeFilms1.length > 1) {
        melangerTableau(listeFilms1);
    }
    if (listeFilms2.length > 1) {
        melangerTableau(listeFilms2);
    }
    mettreAJourAffichage();
    sauvegarderListes();
}

function mettreAJourAffichage() {
    // 1. Curseur sur les canvas selon nombre d'items
    const canvas1 = document.getElementById('roue1');
    const canvas2 = document.getElementById('roue2');
    if (canvas1) canvas1.style.cursor = listeFilms1.length >= 2 ? 'pointer' : 'not-allowed';
    if (canvas2) canvas2.style.cursor = listeFilms2.length >= 2 ? 'pointer' : 'not-allowed';

    // 2. Dessin des roues
    dessinerRoue(listeFilms1, 'roue1');
    dessinerRoue(listeFilms2, 'roue2');

    // 3. Mise à jour de la Sidebar si elle est ouverte
    if (!document.getElementById('sidebar-liste').classList.contains('sidebar-cache')) {
        
        // --- ON RAJOUTE LA MISE À JOUR DU TITRE ICI ---
        const titreSidebar = document.getElementById('titre-sidebar');
        if (listeEnEdition === 1) {
            const nb = Math.max(0, listeFilms1.length);
            titreSidebar.textContent = `Liste Principale (${nb})`;
            afficherListeDansSidebar(listeFilms1);
        } else {
            const nb = listeFilms2.length;
            titreSidebar.textContent = `Liste Finale (${nb})`;
            afficherListeDansSidebar(listeFilms2);
        }
        // ----------------------------------------------
    }
    
    // 4. On n'oublie pas de rafraîchir aussi ton gros compteur violet à droite
    if (typeof rafraichirCompteur === "function") {
        rafraichirCompteur();
    }

    // 5. Mise à jour du top votes
    mettreAJourTopVotes();

    // 6. Sauvegarde automatique dans localStorage
    sauvegarderListes();
}

function afficherListeDansSidebar(tableau) {
    const ul = document.getElementById('liste-html-sidebar');
    ul.innerHTML = '';
    
    // Ajouter le bouton "Vider la Roue" en HAUT du sidebar (avant la liste)
    // On supprime d'abord l'ancien bouton s'il existe pour éviter les doublons
    const ancienBouton = document.getElementById('zone-reset-sidebar') || document.getElementById('zone-reset-sidebar2');
    if (ancienBouton) ancienBouton.remove();
    
    
    
    tableau.forEach((film, index) => {
        const li = document.createElement('li');
        li.innerHTML = `
            <div class="item-info" id="info-${index}">
                <strong>${film.titre}</strong><br><small>${film.auteur}</small>
            </div>
            <div class="actions-item">
                <button class="btn-edit" id="btn-edit-${index}">✏️</button>
                <button class="btn-suppr">X</button>
            </div>
        `;
        
        const btnEdit = li.querySelector(`#btn-edit-${index}`);
        const infoZone = li.querySelector(`#info-${index}`);

        // --- LOGIQUE DE MODIFICATION DIRECTE ---
        btnEdit.onclick = (event) => {
            event.stopPropagation();

            // Si on est déjà en mode édition (le bouton est une coche)
            if (btnEdit.textContent === '✅') {
                const input = infoZone.querySelector('input');
                const nouveauTitre = input.value.trim();
                
                if (nouveauTitre !== "") {
                    film.titre = nouveauTitre;
                    mettreAJourAffichage(); // Relance le dessin de la roue et de la liste
                }
            } else {
                // Passage en mode EDITION
                infoZone.innerHTML = `<input type="text" value="${film.titre}" class="edit-inline-input">`;
                btnEdit.textContent = '✅';
                btnEdit.style.background = "#2ecc71"; // Passe au vert pour valider

                // Petit focus automatique sur l'input
                const input = infoZone.querySelector('input');
                input.focus();
                
                // Valider avec la touche Entrée
                input.onkeypress = (e) => { if (e.key === 'Enter') btnEdit.click(); };
            }
        };

        // Action SUPPRIMER
        li.querySelector('.btn-suppr').onclick = (event) => {
            event.stopPropagation();
            tableau.splice(index, 1);
            mettreAJourAffichage();
        };
        
        ul.appendChild(li);
    });

    // Ajouter les événements pour les boutons de reset
    setTimeout(() => {
        const btnReset = document.getElementById(listeEnEdition === 1 ? 'btn-reset-sidebar' : 'btn-reset-sidebar2');
        const confirmation = document.getElementById(listeEnEdition === 1 ? 'confirmation-reset-sidebar' : 'confirmation-reset-sidebar2');
        const btnOui = document.getElementById(listeEnEdition === 1 ? 'btn-reset-oui-sidebar' : 'btn-reset-oui-sidebar2');
        const btnNon = document.getElementById(listeEnEdition === 1 ? 'btn-reset-non-sidebar' : 'btn-reset-non-sidebar2');

        if (btnReset) {
            btnReset.onclick = () => {
                if (wheelEnRotation) return; // Bloquer si wheel en rotation
                confirmation.style.display = 'flex';
            };
        }
        if (btnOui) {
            btnOui.onclick = () => {
                if (wheelEnRotation) return; // Bloquer si wheel en rotation
                if (listeEnEdition === 1) {
                    // On réinitialise avec toutes les cases spéciales pour la liste 1
                    listeFilms1 = itemsSpeciaux.map(i => ({ ...i }));
                } else {
                    listeFilms2 = [];
                }
                sauvegarderListes();
                mettreAJourAffichage();
                document.getElementById('sidebar-liste').classList.add('sidebar-cache');
            };
        }
        if (btnNon) {
            btnNon.onclick = () => {
                confirmation.style.display = 'none';
            };
        }
    }, 100);
}

function ajouterLog(user, film) {
    const conteneurLogs = document.getElementById('logs-liste');
    const vide = conteneurLogs.querySelector('.log-vide');
    if (vide) vide.remove();

    const div = document.createElement('div');
    div.className = 'log-item';
    div.innerHTML = `<span class="log-user">${user}</span>: ${film}`;

    conteneurLogs.appendChild(div); // On ajoute à la fin

    // Auto-scroll vers le bas pour voir le dernier message
    conteneurLogs.scrollTop = conteneurLogs.scrollHeight;

    if (conteneurLogs.children.length > 30) {
        conteneurLogs.removeChild(conteneurLogs.firstChild);
    }
}


const client = new tmi.Client({ channels: [ CONFIG.CHANNEL_NAME ] });
client.connect();

client.on('message', (channel, tags, message, self) => {
    if (self) return;

    const cmd = CONFIG.COMMAND.toLowerCase();
    const msg = message.toLowerCase().trim();

    // --- SONDAGE : !sondage A / !sondage B (1 vote par viewer) ---
    if (sondageActif && msg.startsWith('!sondage')) {
        const choix = msg.replace('!sondage', '').trim().toUpperCase();
        if (choix === 'A' || choix === 'B') {
            const viewer = tags['display-name'] || tags.username || 'inconnu';
            enregistrerVoteSondage(viewer, choix);
        }
        return;
    }

    // Accepter seulement si exactement "!vote" ou "!vote " (avec espace après)
    if (msg === cmd || msg.startsWith(cmd + ' ')) {
        // ON VÉRIFIE SI LES INSCRIPTIONS SONT OUVERTES
        if (!inscriptionsOuvertes) {
            console.log("Tentative d'ajout ignorée : la roue est fermée.");
            return; 
        }

        const nomViewer = tags['display-name'] || tags.username || 'inconnu';

        // --- FILTRE MODE DE VOTE ---
        const estBroadcaster = tags.badges && tags.badges.broadcaster;
        const estModo = tags.mod;
        const estSub = tags.subscriber;

        // Mode "Modos Only" : Il faut être modo (ou toi)
        if (modeVoteActuel === 'modo' && !estModo && !estBroadcaster) {
            console.log(`Vote ignoré : ${nomViewer} n'est pas modo (mode: modo)`);
            return;
        }

        // Mode "Subs Only" : Il faut STRICTEMENT être sub (ou toi)
        // Un modo qui n'est pas abonné se fera recaler ici !
        if (modeVoteActuel === 'sub' && !estSub && !estBroadcaster) {
            console.log(`Vote ignoré : ${nomViewer} n'est pas sub (mode: sub)`);
            return;
        }
        // ----------------------------

        const filmPropose = message.substring(CONFIG.COMMAND.length).trim();

        if (filmPropose !== "") {
            const filmsDejaPresents = listeFilms1.filter(f => f.auteur === nomViewer);
            const maxFilms = (modeVoteActuel === 'modo' && estModo) ? 2 : 1;

            if (filmsDejaPresents.length < maxFilms) {
                listeFilms1.push({ titre: filmPropose, auteur: nomViewer, timestamp: Date.now() });
            } else {
                // Si max atteint, on met à jour le film le plus ancien (timestamp le plus bas)
                const filmAChanger = filmsDejaPresents.reduce((ancien, film) => {
                    const tAncien = ancien.timestamp || 0;
                    const tFilm = film.timestamp || 0;
                    return tFilm < tAncien ? film : ancien;
                }, filmsDejaPresents[0]);
                filmAChanger.titre = filmPropose;
                filmAChanger.timestamp = Date.now();
            }

            ajouterLog(nomViewer, filmPropose);

            PiratesSync.emit('VOTE_CAST', { pseudo: nomViewer, emoji: filmPropose, count: 1 });

            mettreAJourAffichage();
        }
    }
});

const SECRET = "VG9uTW90RGVQYXNzZVNlY3";

// Vérifier si le streamer est déjà passé par là
if (localStorage.getItem('streamer_auth') === 'true') {
    debloquerInterface();
}

window.verifierCode = function() {
    const input = document.getElementById('pass-input');
    if (input.value === SECRET) {
        localStorage.setItem('streamer_auth', 'true');
        debloquerInterface();
    } else {
        alert("Code incorrect !");
        input.value = "";
    }
};

function debloquerInterface() {
    // On enlève l'écran noir et on active la classe admin
    document.getElementById('overlay-verrou').style.display = 'none';
    document.body.classList.add('autorise');
    
    // IMPORTANT : On rajoute la classe "zone-admin" à tous les boutons du streamer
    document.getElementById('sidebar-liste').classList.add('zone-admin');
    document.getElementById('controles-vitesse').classList.add('zone-admin');
}

// ON AJOUTE LE TABLEAU DE COULEURS ICI POUR QUE LES BOUTONS LE VOIENT 🔥
const couleurs = [
    '#e74c3c', // Rouge vif
    '#3498db', // Bleu clair
    '#f1c40f', // Jaune soleil
    '#2ecc71', // Vert émeraude
    '#9b59b6', // Violet
    '#e67e22', // Orange
    '#1abc9c'  // Turquoise
]; // (Modifie ces couleurs si tu en avais mis d'autres !)

document.getElementById('btn-melanger1').onclick = () => {
    listeFilms1.forEach((film, index) => {
        if (!film.couleurFond) {
            film.couleurFond = couleurs[index % couleurs.length];
        }
    });

    melangerTableau(listeFilms1);
    mettreAJourAffichage();
};

document.getElementById('btn-melanger2').onclick = () => {
    listeFilms2.forEach((film, index) => {
        if (!film.couleurFond) {
            film.couleurFond = couleurs[index % couleurs.length];
        }
    });

    melangerTableau(listeFilms2);
    mettreAJourAffichage();
};

function ouvrirSidebar() {
    const sidebar = document.getElementById('sidebar-liste');
    if (!sidebar) return;
    sidebar.classList.remove('sidebar-cache');
    sidebar.setAttribute('aria-hidden', 'false');
}

function fermerSidebar() {
    const sidebar = document.getElementById('sidebar-liste');
    if (!sidebar) return;
    sidebar.classList.add('sidebar-cache');
    sidebar.setAttribute('aria-hidden', 'true');
}

document.getElementById('btn-voir-liste1').onclick = () => {
    const sidebar = document.getElementById('sidebar-liste');
    if (sidebar && !sidebar.classList.contains('sidebar-cache') && listeEnEdition === 1) {
        fermerSidebar();
        return;
    }

    listeEnEdition = 1;
    const nb = Math.max(0, listeFilms1.length);
    document.getElementById('titre-sidebar').textContent = `Liste Principale (${nb})`;
    afficherListeDansSidebar(listeFilms1);
    ouvrirSidebar();
};

document.getElementById('btn-voir-liste2').onclick = () => {
    const sidebar = document.getElementById('sidebar-liste');
    if (sidebar && !sidebar.classList.contains('sidebar-cache') && listeEnEdition === 2) {
        fermerSidebar();
        return;
    }

    listeEnEdition = 2;
    const nb = listeFilms2.length;
    document.getElementById('titre-sidebar').textContent = `Liste Finale (${nb})`;
    afficherListeDansSidebar(listeFilms2);
    ouvrirSidebar();
};

document.getElementById('btn-fermer-sidebar').onclick = () => {
    fermerSidebar();
};

// === BOUTONS VIDER R1 / R2 / TOUT RESET (panneau droit) ===
const itemsSpeciauxDefaut = () => [
    { titre: "Doga Choisi",      auteur: "Item Spécial", couleurFond: "#000000", couleurTexte: "#ffffff" },
    { titre: "Vote Commu",        auteur: "Item Spécial", couleurFond: "#9147ff", couleurTexte: "#ffffff" }
];

// --- TOAST DE CONFIRMATION (remplace les confirm() natifs) ---
let _toastCallback = null;

function afficherToastConfirm(message, onConfirm) {
    const backdrop = document.getElementById('toast-confirm');
    const msg = document.getElementById('toast-confirm-msg');
    if (!backdrop || !msg) { if (confirm(message)) onConfirm(); return; }
    msg.innerHTML = message;
    _toastCallback = onConfirm;
    backdrop.classList.add('visible');
    backdrop.setAttribute('aria-hidden', 'false');
}

function fermerToastConfirm() {
    const backdrop = document.getElementById('toast-confirm');
    if (!backdrop) return;
    backdrop.classList.remove('visible');
    backdrop.setAttribute('aria-hidden', 'true');
    _toastCallback = null;
}

document.getElementById('toast-confirm-oui')?.addEventListener('click', () => {
    if (typeof _toastCallback === 'function') _toastCallback();
    fermerToastConfirm();
});

document.getElementById('toast-confirm-non')?.addEventListener('click', fermerToastConfirm);

document.getElementById('toast-confirm')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) fermerToastConfirm();
});
// -------------------------------------------------------------

document.getElementById('btn-vider-r1')?.addEventListener('click', () => {
    if (wheelEnRotation) return;
    afficherToastConfirm('Vider la <strong>Roue Principale</strong> ?', () => {
        listeFilms1 = itemsSpeciauxDefaut();
        sauvegarderListes();
        mettreAJourAffichage();
    });
});

document.getElementById('btn-vider-r2')?.addEventListener('click', () => {
    if (wheelEnRotation) return;
    afficherToastConfirm('Vider la <strong>Roue Finale</strong> ?', () => {
        listeFilms2 = [];
        sauvegarderListes();
        mettreAJourAffichage();
    });
});

document.getElementById('btn-reset-all')?.addEventListener('click', () => {
    if (wheelEnRotation) return;
    afficherToastConfirm('⚠️ <strong>TOUT RESET</strong> — Vider les 2 roues et effacer la sauvegarde ?', () => {
        listeFilms1 = itemsSpeciauxDefaut();
        listeFilms2 = [];
        localStorage.removeItem('roue_liste1');
        localStorage.removeItem('roue_liste2');
        mettreAJourAffichage();
    });
});

document.getElementById('roue1').onclick = () => {
    if (listeFilms1.length < 2) return;
    inscriptionsOuvertes = false;
    actualiserVisuelInscriptions();
    arreterTimer(false);
    PiratesSync.emit('WHEEL_SPIN', { mode: 'commu' });
    tournerLaRoue(listeFilms1, 'roue1', (gagnant, index) => {
        PiratesSync.emit('WHEEL_RESULT', { emoji: gagnant.emoji, titre: gagnant.titre, mode: 'commu' });
        afficherModaleGagnant(gagnant, index, false);
    });
};

document.getElementById('roue2').onclick = () => {
    if (listeFilms2.length < 2) return;
    tournerLaRoue(listeFilms2, 'roue2', (gagnant, index) => {
        afficherModaleGagnant(gagnant, index, true);
    });
};

// === CONFETTIS ===
let confettiCanvas = null;
let confettiCtx = null;
let confettiParticles = [];
let confettiAnimationId = null;

function initConfettiCanvas() {
    if (!confettiCanvas) {
        confettiCanvas = document.createElement('canvas');
        // Utiliser des dimensions fixes en pixels pour éviter les problèmes d'échelle
        confettiCanvas.style.cssText = `
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            pointer-events: none !important;
            z-index: 999999 !important;
            display: block !important;
            overflow: visible !important;
        `;
        confettiCtx = confettiCanvas.getContext('2d');

        // Ajouter le canvas au documentElement avec position: absolute pour couvrir toute la fenêtre
        document.documentElement.appendChild(confettiCanvas);
    }
    // Définir les dimensions du canvas en pixels
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
}

function resizeConfettiCanvas() {
    if (confettiCanvas) {
        // Avec position: fixed et top/right/bottom/left: 0, le canvas couvre toute la fenêtre
        const rect = document.documentElement.getBoundingClientRect();
        confettiCanvas.width = window.innerWidth;
        confettiCanvas.height = window.innerHeight;
    }
}

function lancerConfettis() {
    if (!confettiCanvas) {
        initConfettiCanvas();
    }

    // Vérifier que le contexte 2D est disponible
    if (!confettiCtx) {
        console.error('Contexte 2D du canvas confettis non disponible');
        return;
    }

    // S'assurer que le canvas est visible et à la bonne taille
    confettiCanvas.style.display = 'block';
    confettiCanvas.style.visibility = 'visible';
    resizeConfettiCanvas();

    // Forcer un repaint du canvas
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

    const couleurs = ['#9147ff', '#bf94ff', '#f1c40f', '#2ecc71', '#e74c3c', '#3498db', '#ffffff'];
    const nbConfettis = 200; // Augmenter le nombre de confettis

    // Clear existing particles
    confettiParticles = [];

    for (let i = 0; i < nbConfettis; i++) {
        // Distribution complètement aléatoire sur toute la largeur
        const x = Math.random() * confettiCanvas.width;
        confettiParticles.push({
            x: x,
            y: -10 - Math.random() * 100, // Varier la hauteur de départ
            vx: (Math.random() - 0.5) * 8, // Vitesse horizontale plus importante
            vy: Math.random() * 4 + 1, // Vitesse verticale
            rotation: Math.random() * 360,
            rotationSpeed: (Math.random() - 0.5) * 20,
            size: Math.random() * 10 + 2,
            color: couleurs[Math.floor(Math.random() * couleurs.length)],
            shape: Math.random() > 0.5 ? 'circle' : 'square',
            life: 1,
            gravity: 0.05 + Math.random() * 0.06, // Gravité variable
            wind: (Math.random() - 0.5) * 0.08
        });
    }

    if (!confettiAnimationId) {
        animateConfettis();
    }
}

function animateConfettis() {
    if (confettiParticles.length === 0) {
        confettiAnimationId = null;
        return;
    }

    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

    for (let i = confettiParticles.length - 1; i >= 0; i--) {
        const p = confettiParticles[i];

        // Update physics
        p.vx += p.wind;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.life -= 0.005;

        // Gestion des bords horizontaux - faire rebondir légèrement
        if (p.x < -p.size) {
            p.x = confettiCanvas.width + p.size;
        } else if (p.x > confettiCanvas.width + p.size) {
            p.x = -p.size;
        }

        // Remove dead particles
        if (p.life <= 0 || p.y > confettiCanvas.height + 50) {
            confettiParticles.splice(i, 1);
            continue;
        }

        // Draw particle
        confettiCtx.save();
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rotation * Math.PI / 180);
        confettiCtx.globalAlpha = p.life;

        if (p.shape === 'circle') {
            confettiCtx.beginPath();
            confettiCtx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
            confettiCtx.fillStyle = p.color;
            confettiCtx.fill();
        } else {
            confettiCtx.fillStyle = p.color;
            confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        }

        confettiCtx.restore();
    }

    confettiAnimationId = requestAnimationFrame(animateConfettis);
}
// =================

// Handle window resize for confetti canvas
window.addEventListener('resize', resizeConfettiCanvas);

// Cache des éléments de la modale pour performances
const _modaleGagnantCache = {
    overlay: null,
    titre: null,
    auteur: null,
    affiche: null,
    btnSkip: null,
    btnFinal: null,
    btnClose: null,
    initialized: false
};

function _initModaleGagnantCache() {
    if (_modaleGagnantCache.initialized) return;
    _modaleGagnantCache.overlay = document.getElementById('overlay-gagnant');
    _modaleGagnantCache.titre = document.getElementById('titre-gagnant');
    _modaleGagnantCache.auteur = document.getElementById('auteur-gagnant');
    _modaleGagnantCache.affiche = document.getElementById('affiche-gagnant');
    _modaleGagnantCache.btnSkip = document.querySelector('.btn-skip');
    _modaleGagnantCache.btnFinal = document.querySelector('.btn-final');
    _modaleGagnantCache.btnClose = document.querySelector('.btn-close');
    _modaleGagnantCache.initialized = true;
}

let _filmGagnantCourant = null;
let _indexGagnantCourant = null;
let _estFinaleCourant = false;

function afficherModaleGagnant(filmGagnant, indexGagnant, estFinale) {
    _initModaleGagnantCache();
    const cache = _modaleGagnantCache;

    // Vérifier si c'est un item spécial
    if (filmGagnant.auteur === "Item Spécial") {
        if (filmGagnant.titre === "Doga Choisi") {
            afficherModaleChoixDoga();
            return;
        } else if (filmGagnant.titre === "Vote Commu") {
            afficherModaleVoteCommu();
            return;
        } else if (filmGagnant.titre === "Chosen Choisi") {
            afficherModaleChoixDoga("Chosen Choisi", "CHOIX DE CHOSEN", "Chosen sélectionne le film à ajouter en finale");
            return;
        } else if (filmGagnant.titre === "Choix Modo") {
            afficherModaleChoixModo();
            return;
        }
    }

    // Cache les valeurs courant pour les callbacks
    _filmGagnantCourant = filmGagnant;
    _indexGagnantCourant = indexGagnant;
    _estFinaleCourant = estFinale;

    // Affiche/cache le bouton "EN FINAL" selon si c'est la finale
    if (cache.btnFinal) {
        cache.btnFinal.style.display = estFinale ? 'none' : 'flex';
    }

    // Remplit les infos de la carte
    cache.titre.textContent = filmGagnant.titre;
    cache.auteur.innerHTML = `proposé par <span>${filmGagnant.auteur}</span>`;
    
    if (filmGagnant.affiche) {
        cache.affiche.src = filmGagnant.affiche;
        cache.affiche.style.display = '';
    } else {
        cache.affiche.src = '';
        cache.affiche.style.display = 'none';
    }

    cache.overlay.classList.add('visible');
    requestAnimationFrame(() => lancerConfettis());
}

function fermerModaleGagnant() {
    const overlay = _modaleGagnantCache.overlay || document.getElementById('overlay-gagnant');
    overlay.classList.remove('visible');

    // Mélanger automatiquement la roue après l'annonce du vainqueur
    setTimeout(() => {
        melangerListeFilms();
    }, 300);
}

// Initialise les événements de la modale une seule fois au chargement
function _initModaleGagnantEvents() {
    _initModaleGagnantCache();
    const cache = _modaleGagnantCache;

    // Événement bouton RETIRER
    if (cache.btnSkip && !cache.btnSkip._eventInitialized) {
        cache.btnSkip.addEventListener('click', () => {
            if (_indexGagnantCourant != null) {
                if (_estFinaleCourant) {
                    listeFilms2.splice(_indexGagnantCourant, 1);
                } else {
                    listeFilms1.splice(_indexGagnantCourant, 1);
                }
            }
            fermerModaleGagnant();
            mettreAJourAffichage();
        });
        cache.btnSkip._eventInitialized = true;
    }

    // Événement bouton EN FINAL
    if (cache.btnFinal && !cache.btnFinal._eventInitialized) {
        cache.btnFinal.addEventListener('click', () => {
            if (!_estFinaleCourant) {
                listeFilms2.push(_filmGagnantCourant);
                if (_indexGagnantCourant != null) {
                    listeFilms1.splice(_indexGagnantCourant, 1);
                }
            }
            fermerModaleGagnant();
            mettreAJourAffichage();
        });
        cache.btnFinal._eventInitialized = true;
    }

    // Événement bouton FERMER
    if (cache.btnClose && !cache.btnClose._eventInitialized) {
        cache.btnClose.addEventListener('click', fermerModaleGagnant);
        cache.btnClose._eventInitialized = true;
    }
}

// Initialiser les événements après un court délai
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _initModaleGagnantEvents);
} else {
    _initModaleGagnantEvents();
}

// Fonction pour afficher la modale de choix manuel (Doga par défaut, réutilisée pour Chosen)
function afficherModaleChoixDoga(titreSpecial = "Doga Choisi", headerText = "CHOIX DU STREAMER", sousTitre = "Sélectionnez le film que vous souhaitez ajouter en finale") {
    const overlay = document.getElementById('overlay-choix-doga');
    const select = document.getElementById('select-film-doga');

    // Adapter les libellés de la modale au type de choix
    const header = document.getElementById('titre-choix-doga');
    if (header) header.textContent = headerText;
    const sous = header?.nextElementSibling;
    if (sous && sous.tagName === 'P') sous.textContent = sousTitre;

    // Vider le select
    select.innerHTML = '';

    // Ajouter tous les films de la liste 1 (sauf les items spéciaux)
    const filmsNormaux = listeFilms1.filter(f => f.auteur !== 'Item Spécial');
    filmsNormaux.forEach((film, index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = film.titre;
        select.appendChild(option);
    });

    overlay.classList.add('visible');

    // Boutons
    document.getElementById('btn-valider-choix-doga').onclick = () => {
        const indexChoisi = parseInt(select.value);
        if (indexChoisi >= 0) {
            const filmChoisi = filmsNormaux[indexChoisi];
            // Ajouter le film choisi à la liste finale
            listeFilms2.push(filmChoisi);
            // Retirer l'item spécial déclencheur
            const indexSpecial = listeFilms1.findIndex(f => f.auteur === 'Item Spécial' && f.titre === titreSpecial);
            if (indexSpecial >= 0) {
                listeFilms1.splice(indexSpecial, 1);
            }
            fermerModaleChoixDoga();
            mettreAJourAffichage();
            sauvegarderListes();
        }
    };

    document.getElementById('btn-annuler-choix-doga').onclick = fermerModaleChoixDoga;
}

// CHOIX MODO — tire aléatoirement un film dans le pool des modérateurs
function afficherModaleChoixModo() {
    const slots = getModoFilms();
    if (!slots.length) {
        alert('Le pool MODO est vide (tous visionnés ?).');
        return;
    }
    const choisi = slots[Math.floor(Math.random() * slots.length)];

    // Retirer l'item spécial "Choix Modo"
    const indexSpecial = listeFilms1.findIndex(f => f.auteur === 'Item Spécial' && f.titre === 'Choix Modo');
    if (indexSpecial >= 0) listeFilms1.splice(indexSpecial, 1);
    mettreAJourAffichage();
    sauvegarderListes();

    // Afficher le film tiré via la modale gagnant standard
    afficherModaleGagnant(
        { titre: `${choisi.emoji} ${choisi.titreRaw}`, auteur: 'Pool MODO' },
        null,
        false
    );
}

/* =========================================================================
   DÉCRETS À EFFET CODÉ SUR LA ROUE  (table « effets codés directs » du guide)
   Déclenchables localement (panneau de test) ou via la sync DECRET_ACTIVATED.
   ========================================================================= */
const DECRETS = {
    'vent-de-panique':     { nom: 'Le Vent de Panique',     desc: 'Re-spin auto de la roue principale' },
    'veto-du-corsaire':    { nom: 'Le Veto du Corsaire',    desc: 'Re-spin auto de la roue finale' },
    'eclaireur-borgne':    { nom: "L'Éclaireur Borgne",     desc: 'Retire 2 films au hasard' },
    'passager-clandestin': { nom: 'Le Passager Clandestin', desc: 'Ajoute 1 film du catalogue' },
    'mutinerie-partielle': { nom: 'La Mutinerie Partielle', desc: 'Lance un sondage en direct' },
    'courant-inverse':     { nom: 'Le Courant Inverse',     desc: 'Le plus petit segment gagne' },
    'rancon-du-roi':       { nom: 'La Rançon du Roi',       desc: 'Choix manuel du film' },
    'compas-instable':     { nom: 'Le Compas Instable',     desc: 'Roue Mystère (10 films trolls)' },
};

function filmsNormauxRoue() {
    return listeFilms1.filter(f => f.auteur !== 'Item Spécial');
}

// Applique l'effet d'un décret sur la roue. emis=false évite de ré-émettre en boucle via la sync.
function appliquerDecret(id, params = {}, emis = false) {
    const decret = DECRETS[id];
    if (!decret) {
        console.warn('[Décret] inconnu:', id);
        return;
    }

    switch (id) {
        case 'vent-de-panique':
            setTimeout(() => document.getElementById('roue1')?.onclick?.(), 1200);
            break;

        case 'veto-du-corsaire':
            setTimeout(() => document.getElementById('roue2')?.onclick?.(), 1200);
            break;

        case 'eclaireur-borgne':
            for (let n = 0; n < 2; n++) {
                const normaux = filmsNormauxRoue();
                if (!normaux.length) break;
                const cible = normaux[Math.floor(Math.random() * normaux.length)];
                const idx = listeFilms1.indexOf(cible);
                if (idx >= 0) listeFilms1.splice(idx, 1);
            }
            mettreAJourAffichage();
            break;

        case 'passager-clandestin': {
            const f = ALL_FILMS[Math.floor(Math.random() * ALL_FILMS.length)];
            listeFilms1.push({
                titre: `${f.emoji} ${f.titre}`,
                auteur: 'Décret',
                weight: 2,
                couleurFond: '#2980b9',
                couleurTexte: '#ffffff',
            });
            mettreAJourAffichage();
            break;
        }

        case 'mutinerie-partielle':
            afficherModaleVoteCommu();
            break;

        case 'courant-inverse': {
            // Le segment de plus petit poids devient le gagnant
            const slots = listeFilms1;
            if (slots.length < 2) break;
            let minIdx = 0, minW = Infinity;
            slots.forEach((s, i) => {
                const w = s.weight || 1;
                if (w < minW) { minW = w; minIdx = i; }
            });
            PiratesSync.emit('WHEEL_SPIN', { mode: 'commu', decret: id });
            tournerLaRoueAvecIndex(slots, 'roue1', minIdx, (gagnant, index) => {
                afficherModaleGagnant(gagnant, index, false);
            });
            break;
        }

        case 'rancon-du-roi':
            // Choix manuel direct : on réutilise la modale de choix (sans item spécial à retirer)
            afficherModaleChoixDoga(
                '__rancon__',
                'LA RANÇON DU ROI',
                `${params.pseudo || 'Un viewer'} choisit directement le film à ajouter en finale`
            );
            break;

        case 'compas-instable': {
            // Roue Mystère : 10 films trolls (navets) remplacent la roue principale
            const trolls = getNavetFilms().sort(() => 0.5 - Math.random()).slice(0, 10);
            if (trolls.length) {
                listeFilms1 = trolls.map(s => ({
                    titre: `${s.emoji} ${s.titreRaw}`,
                    auteur: 'Troll',
                    couleurFond: '#7f8c8d',
                    couleurTexte: '#ffffff',
                }));
                mettreAJourAffichage();
            }
            break;
        }
    }

    if (!emis) {
        PiratesSync.emit('DECRET_ACTIVATED', { decret: id, pseudo: params.pseudo || null });
    }
}

// Réception d'un décret depuis le site principal (sync)
PiratesSync.on('DECRET_ACTIVATED', (data) => {
    if (data && data.decret && DECRETS[data.decret]) {
        appliquerDecret(data.decret, { pseudo: data.pseudo }, true);
    }
});

// Exposé pour le panneau de test (boutons HTML)
window.appliquerDecret = appliquerDecret;
window.DECRETS = DECRETS;

// Construire les boutons du panneau Décrets
function construireBoutonsDecrets() {
    const conteneur = document.getElementById('decrets-boutons');
    if (!conteneur) return;
    conteneur.innerHTML = '';
    Object.entries(DECRETS).forEach(([id, d]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-petit decret-btn';
        btn.innerHTML = `<strong>${d.nom}</strong><span>${d.desc}</span>`;
        btn.title = d.desc;
        btn.addEventListener('click', () => appliquerDecret(id, { pseudo: 'Test' }));
        conteneur.appendChild(btn);
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', construireBoutonsDecrets);
} else {
    construireBoutonsDecrets();
}

function fermerModaleChoixDoga() {
    const overlay = document.getElementById('overlay-choix-doga');
    overlay.classList.remove('visible');
    
    // Mélanger automatiquement après le choix
    setTimeout(() => {
        melangerListeFilms();
    }, 300);
}

// ===== SONDAGE COMMUNAUTAIRE (90 s, vote chat !sondage A/B) =====
const SONDAGE_DUREE = 90; // secondes
let sondageActif = false;
let sondageVotes = new Map(); // viewer (lowercase) -> 'A' | 'B'
let sondageInterval = null;

function majSondageUI() {
    let a = 0, b = 0;
    sondageVotes.forEach(v => (v === 'A' ? a++ : b++));
    const total = a + b;
    const pa = total ? Math.round((a / total) * 100) : 50;
    const pb = total ? 100 - pa : 50;
    const ca = document.getElementById('sondage-count-a');
    const cb = document.getElementById('sondage-count-b');
    const ba = document.getElementById('sondage-bar-a');
    const bb = document.getElementById('sondage-bar-b');
    if (ca) ca.textContent = `${a} vote${a > 1 ? 's' : ''}`;
    if (cb) cb.textContent = `${b} vote${b > 1 ? 's' : ''}`;
    if (ba) ba.style.width = pa + '%';
    if (bb) bb.style.width = pb + '%';
}

// Appelée depuis le handler de chat à chaque "!sondage A/B"
function enregistrerVoteSondage(viewer, choix) {
    if (!sondageActif) return;
    const key = (viewer || 'inconnu').toLowerCase();
    if (sondageVotes.has(key)) return; // 1 vote par viewer (le premier compte)
    sondageVotes.set(key, choix);
    majSondageUI();
}

function afficherModaleVoteCommu() {
    const overlay = document.getElementById('overlay-vote-commu');

    const filmsNormaux = listeFilms1.filter(f => f.auteur !== 'Item Spécial');
    if (filmsNormaux.length < 2) {
        alert('Pas assez de films pour faire un sondage communautaire');
        return;
    }

    const index1 = Math.floor(Math.random() * filmsNormaux.length);
    let index2 = Math.floor(Math.random() * filmsNormaux.length);
    while (index2 === index1) {
        index2 = Math.floor(Math.random() * filmsNormaux.length);
    }
    filmVoteCommu1 = filmsNormaux[index1]; // A
    filmVoteCommu2 = filmsNormaux[index2]; // B

    sondageVotes = new Map();
    sondageActif = true;

    document.getElementById('film-gauche-vote').textContent = filmVoteCommu1.titre;
    document.getElementById('film-droite-vote').textContent = filmVoteCommu2.titre;
    majSondageUI();
    overlay.classList.add('visible');

    PiratesSync.emit('SONDAGE_START', {
        filmA: filmVoteCommu1.titre,
        filmB: filmVoteCommu2.titre,
        duration: SONDAGE_DUREE * 1000,
    });

    let restant = SONDAGE_DUREE;
    const timerEl = document.getElementById('sondage-timer');
    if (timerEl) timerEl.textContent = restant + 's';
    clearInterval(sondageInterval);
    sondageInterval = setInterval(() => {
        restant--;
        if (timerEl) timerEl.textContent = Math.max(0, restant) + 's';
        if (restant <= 0) terminerSondage();
    }, 1000);

    const stopBtn = document.getElementById('btn-stop-sondage');
    if (stopBtn) stopBtn.onclick = terminerSondage;
}

function terminerSondage() {
    if (!sondageActif) return;
    sondageActif = false;
    clearInterval(sondageInterval);

    let a = 0, b = 0;
    sondageVotes.forEach(v => (v === 'A' ? a++ : b++));
    const gagnant = (b > a) ? filmVoteCommu2 : filmVoteCommu1; // égalité → A gagne

    PiratesSync.emit('SONDAGE_RESULT', { winner: gagnant.titre, votesA: a, votesB: b });

    // Ajouter le gagnant en finale
    listeFilms2.push(gagnant);
    // Retirer les deux films du sondage de la roue principale
    [filmVoteCommu1, filmVoteCommu2].forEach(f => {
        const idx = listeFilms1.findIndex(x => x.titre === f.titre && x.auteur === f.auteur);
        if (idx >= 0) listeFilms1.splice(idx, 1);
    });
    // Retirer l'item spécial "Vote Commu"
    const idxSp = listeFilms1.findIndex(f => f.auteur === 'Item Spécial' && f.titre === 'Vote Commu');
    if (idxSp >= 0) listeFilms1.splice(idxSp, 1);

    const timerEl = document.getElementById('sondage-timer');
    if (timerEl) timerEl.textContent = `🏆 ${gagnant.titre} (${a}–${b})`;

    sauvegarderListes();
    mettreAJourAffichage();

    setTimeout(() => {
        document.getElementById('overlay-vote-commu')?.classList.remove('visible');
        melangerListeFilms();
    }, 4000);
}

function fermerModaleVoteCommu() {
    const overlay = document.getElementById('overlay-vote-commu');
    overlay.classList.remove('visible');
    
    // Retirer les deux films du vote
    if (filmVoteCommu1) {
        const index1 = listeFilms1.findIndex(f => f.titre === filmVoteCommu1.titre && f.auteur === filmVoteCommu1.auteur);
        if (index1 >= 0) {
            listeFilms1.splice(index1, 1);
        }
    }
    if (filmVoteCommu2) {
        const index2 = listeFilms1.findIndex(f => f.titre === filmVoteCommu2.titre && f.auteur === filmVoteCommu2.auteur);
        if (index2 >= 0) {
            listeFilms1.splice(index2, 1);
        }
    }
    
    // Retirer l'item spécial "Vote Commu"
    const indexSpecial = listeFilms1.findIndex(f => f.auteur === 'Item Spécial' && f.titre === 'Vote Commu');
    if (indexSpecial >= 0) {
        listeFilms1.splice(indexSpecial, 1);
    }
    
    // Réinitialiser les variables
    filmVoteCommu1 = null;
    filmVoteCommu2 = null;
    
    // Mélanger automatiquement après le vote
    setTimeout(() => {
        melangerListeFilms();
    }, 300);
}

let animationVoteInterval = null;
let filmVoteCommu1 = null;
let filmVoteCommu2 = null;

function demarrerAnimationVote(film1, film2) {
    const filmGauche = document.getElementById('film-gauche-vote');
    const filmDroite = document.getElementById('film-droite-vote');
    
    let indexGauche = 0;
    let indexDroite = 0;
    const filmsNormaux = listeFilms1.filter(f => f.auteur !== 'Item Spécial');
    
    animationVoteInterval = setInterval(() => {
        // Changer le film de gauche
        filmGauche.textContent = filmsNormaux[indexGauche].titre;
        indexGauche = (indexGauche + 1) % filmsNormaux.length;
        
        // Changer le film de droite
        filmDroite.textContent = filmsNormaux[indexDroite].titre;
        indexDroite = (indexDroite + 1) % filmsNormaux.length;
    }, 200); // Changement toutes les 200ms pour un effet fluide
}

function arreterAnimationVote() {
    if (animationVoteInterval) {
        clearInterval(animationVoteInterval);
        animationVoteInterval = null;
    }
}

function afficherResultatVoteCommu(film1, film2) {
    // Arrêter l'animation et afficher les deux films
    arreterAnimationVote();
    
    const filmGauche = document.getElementById('film-gauche-vote');
    const filmDroite = document.getElementById('film-droite-vote');
    
    // Afficher les deux films finaux
    filmGauche.textContent = film1.titre;
    filmDroite.textContent = film2.titre;
    
    // Ajouter un bouton de fermeture
    const footer = document.querySelector('.vote-commu-footer');
    if (footer) {
        footer.innerHTML = `
            <button id="btn-fermer-vote-commu" class="btn-action" type="button">
                Fermer
            </button>
        `;
        
        document.getElementById('btn-fermer-vote-commu').onclick = () => {
            fermerModaleVoteCommu();
        };
    }
}

document.getElementById('vitesse-roue').oninput = (e) => {
    document.getElementById('affichage-vitesse').textContent = e.target.value;
    e.target.setAttribute('aria-valuenow', e.target.value);
    e.target.setAttribute('aria-valuetext', `${e.target.value} secondes`);
};

const volumeRoueEl = document.getElementById('volume-roue');
if (volumeRoueEl) {
    volumeRoueEl.oninput = (e) => {
        const affichage = document.getElementById('affichage-volume-roue');
        if (affichage) affichage.textContent = e.target.value;
        e.target.setAttribute('aria-valuenow', e.target.value);
        e.target.setAttribute('aria-valuetext', `${e.target.value} pourcent`);
    };
}

// --- NOUVEAU : AJOUT MANUEL D'UN FILM ---
document.getElementById('btn-ajout-manuel').addEventListener('click', () => {
    const input = document.getElementById('input-ajout-film');
    const titre = input.value.trim(); // Récupère le texte sans les espaces en trop
    
    if (titre !== "") {
        // On crée le film avec comme auteur "Streamer" (ou "Ajout Manuel")
        const nouveauFilm = { titre: titre, auteur: "Doga" };
        
        // On vérifie quelle liste on est en train de modifier
        if (listeEnEdition === 1) {
            listeFilms1.push(nouveauFilm);
        } else {
            listeFilms2.push(nouveauFilm);
        }
        
        input.value = ''; // On vide la case après l'ajout
        mettreAJourAffichage(); // On met tout à jour
    }
});

// Petit bonus : Permettre de valider avec la touche "Entrée" du clavier
document.getElementById('input-ajout-film').addEventListener('keypress', (event) => {
    if (event.key === 'Enter') {
        document.getElementById('btn-ajout-manuel').click();
    }
});

// Fonction pour afficher/masquer la bulle d'aide
function toggleAide() {
    const modal = document.getElementById('aide-modal');
    modal.classList.toggle('visible');
}

// Rendre la fonction accessible globalement (pour les onclick HTML)
window.toggleAide = toggleAide;

// Fermer si on clique en dehors de la boîte blanche
window.onclick = function(event) {
    const modal = document.getElementById('aide-modal');
    if (event.target == modal) {
        modal.classList.remove('visible');
    }
};


// --- SYSTÈME DE RESET SÉCURISÉ SANS POPUP WINDOWS ---
const btnResetBase = document.getElementById('btn-reset-base');
const blocConfirmation = document.getElementById('confirmation-reset');
const btnResetOui = document.getElementById('btn-reset-oui');
const btnResetNon = document.getElementById('btn-reset-non');

// 1. Quand on clique sur le bouton de base, on affiche la confirmation
btnResetBase.onclick = () => {
    btnResetBase.style.display = 'none'; // Cache le bouton initial
    blocConfirmation.style.display = 'flex'; // Affiche la question "Sûr ?"
};

// 2. Si on clique sur "Non", on annule tout et on remet comme avant
btnResetNon.onclick = () => {
    blocConfirmation.style.display = 'none';
    btnResetBase.style.display = 'inline-block';
};

// 3. Si on clique sur "Oui", on vide la roue !
btnResetOui.onclick = () => {
    listeFilms1.length = 0;
    itemsSpeciaux.forEach(i => listeFilms1.push({ ...i }));
    mettreAJourAffichage(); // sauvegarderListes() est appelé dedans
    blocConfirmation.style.display = 'none';
    btnResetBase.style.display = 'inline-block';
};

// --- SYSTÈME DE RESET POUR LA ROUE FINALE ---
const btnResetFinale = document.getElementById('btn-reset-finale');
const blocConfirmation2 = document.getElementById('confirmation-reset2');
const btnResetOui2 = document.getElementById('btn-reset-oui2');
const btnResetNon2 = document.getElementById('btn-reset-non2');

// 1. Quand on clique sur le bouton de la roue finale, on affiche la confirmation
btnResetFinale.onclick = () => {
    btnResetFinale.style.display = 'none';
    blocConfirmation2.style.display = 'flex';
};

// 2. Si on clique sur "Non", on annule tout
btnResetNon2.onclick = () => {
    blocConfirmation2.style.display = 'none';
    btnResetFinale.style.display = 'inline-block';
};

// 3. Si on clique sur "Oui", on vide la roue finale !
btnResetOui2.onclick = () => {
    listeFilms2.length = 0;
    mettreAJourAffichage(); // sauvegarderListes() est appelé dedans
    blocConfirmation2.style.display = 'none';
    btnResetFinale.style.display = 'inline-block';
};

function rafraichirCompteur() {
    const el = document.getElementById('compteur-votes');
    if (!el) return;

    // On filtre la liste pour ne garder que les vrais votes des viewers
    // On exclut les items spéciaux et les ajouts manuels du streamer
    const votesViewers = listeFilms1.filter(film => 
        film.auteur !== "Doga" && 
        film.auteur !== "Item spécial" &&
        film.auteur !== "Item Spécial"
    );

    // On compte les votants uniques, pas les propositions
    const votantsUniques = new Set(
        votesViewers.map(film => (film.auteur || '').toLowerCase())
    );

    el.innerText = votantsUniques.size;

    // Animation optionnelle
    el.animate([
        { transform: 'scale(1)' },
        { transform: 'scale(1.2)' },
        { transform: 'scale(1)' }
    ], { duration: 200 });
}