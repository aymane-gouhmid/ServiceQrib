# Changelog

Toutes les modifications importantes du projet ServiceQrib sont documentées dans ce fichier.

Le format s'inspire de Keep a Changelog et le projet adopte le Semantic Versioning.

## [0.2.0] - Unreleased

## [0.2.0] - À publier

### Added

- Connexion à MongoDB avec le driver officiel Node.js.
- Configuration des variables d'environnement.
- Endpoint `/api/health`.
- Gestion du Graceful Shutdown.
- Tests automatisés avec Node.js Test Runner et Supertest.
- Pipeline d'intégration continue avec GitHub Actions.
- Configuration des fins de ligne avec `.gitattributes`.

### Changed

- Séparation de la configuration Express et du démarrage du serveur.
- Mise à jour de la documentation technique.
- Mise à jour des GitHub Actions pour utiliser Node.js 24.

### Security

- Protection du fichier `.env`.
- Audit automatisé des dépendances npm.
- Permissions minimales pour le workflow CI.

## [0.1.0] - Initialisation

### Added

- Initialisation du projet ServiceQrib.
- Création de la structure du projet.
- Configuration initiale du backend Express.
- Implémentation de la route principale.
- Initialisation du dépôt Git et GitHub.