# Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions : `vX.Y.Z`.

## [Non publié]

### Ajouté
- Calque d'annotations (bouton « Annotate ») : texte, flèche, ligne, rectangle, cercle, barre d'échelle. Séparé de l'image
  et des lignes mesurées, modifiable après coup, enregistrable en JSON, repris dans le PNG annoté et le zip.
  Aucune épaisseur mesurée ne change.
- `samples/` : 9 micrographies d'exemple avec les valeurs attendues.
- Licence MIT pour le code (les images de `samples/` n'en font pas partie).
- Organisation du projet : `ROADMAP.md`, `CONTRIBUTING.md`, ADR 0001, modèles d'issues et de PR.
- CI GitHub Actions : syntaxe, version hors ligne à jour, tests.
- Tests de la détection sur des micrographies de synthèse.
- `scripts/build-offline.mjs` : génère la version hors ligne à partir de `app/`.

### Modifié
- Numéros de couches plus grands dans les images exportées.

## [0.1.0] - 2026-12-22

### Ajouté
- Application web : piles de couches et leur éditeur, lecture de l'échelle, redressement, détection des lignes,
  corrections à la main, vues phases / fausses couleurs / contours, mesures de contrôle, tableau de série,
  exports zip, CSV, PNG et données d'entraînement.
- Version hors ligne en un seul fichier HTML.
