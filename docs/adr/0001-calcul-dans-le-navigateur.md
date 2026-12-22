# ADR 0001 : calcul dans le navigateur, sans serveur

- Date : 2026-12-22
- Statut : en place depuis la v0.1.0

## Contexte

La mesure des couches existait comme panneau pour Fiji (Java). Il fallait une interface web, utilisable
sans installer Fiji, sur des micrographies de travail qui n'ont pas à être envoyées ailleurs.

## Décision

- La détection Java est **portée en JavaScript** (`app/core.js`) et tourne dans un Web Worker. Pas de serveur.
- **Pas de framework ni d'étape de compilation** pour `app/` : quatre fichiers lus directement par le navigateur.
- La version hors ligne est **générée** à partir des mêmes fichiers (`scripts/build-offline.mjs`), jamais éditée à part.
- Seule dépendance : JSZip, pour les exports zip.

## Conséquences

- (+) Les images restent sur le PC, et l'application marche sans internet.
- (+) Une seule base de code pour la version en ligne et la version hors ligne.
- (−) Deux implémentations de la détection (Java et JavaScript) à garder d'accord.
- (−) La vitesse dépend du PC de l'utilisateur.
