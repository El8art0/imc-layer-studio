# Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions : `vX.Y.Z`.

## [Non publié]

### Ajouté
- Organisation du projet : `ROADMAP.md`, `CONTRIBUTING.md`, ADR 0001, modèles d'issues et de PR.
- CI GitHub Actions : syntaxe, version hors ligne à jour, tests.
- Tests de la détection sur des micrographies de synthèse.
- `scripts/build-offline.mjs` : génère la version hors ligne à partir de `app/`.

## [0.1.0] - 2026-12-22

### Ajouté
- Application web : piles de couches et leur éditeur, lecture de l'échelle, redressement, détection des lignes,
  corrections à la main, vues phases / fausses couleurs / contours, mesures de contrôle, tableau de série,
  exports zip, CSV, PNG et données d'entraînement.
- Version hors ligne en un seul fichier HTML.
