# 🎡 Site Twitch

Concept d'overlay interactif permettant aux viewers de proposer des films via le chat et de lancer un tirage au sort en temps réel.

## 📂 Architecture du Projet

Voici l'organisation des fichiers pour garantir une structure modulaire et sécurisée :

```text
roue-twitch-pro/
├── index.html          # Structure HTML5 (View de l'overlay)
├── style.css           # Design, layout et animations CSS3
├── src/                # Logique métier (Scripts JS)
│   ├── config.js       # Variables globales (Client ID, Nom du channel)
│   ├── auth.js         # Gestion du flux OAuth2 et stockage du Token
│   ├── twitch.js       # Client TMI.js (Écoute du chat et filtrage !film)
│   ├── wheel.js        # Moteur physique de la roue (Canvas API)
│   └── main.js         # Initialisation et liaison des modules
└── assets/             # Ressources multimédias
    ├── click.mp3       # Bruitage sonore lors de la rotation
    └── winner.mp4      # Feedback visuel lors du gain
