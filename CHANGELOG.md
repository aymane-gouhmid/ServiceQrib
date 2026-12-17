# Changelog

Toutes les modifications importantes du projet ServiceQrib sont documentées dans ce fichier.

Le format s'inspire de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet adopte le [Semantic Versioning](https://semver.org/lang/fr/).

## [Unreleased]

### Feature 09 — Livraison finale (v1.0.0 en préparation)

- Origine locale de référence cohérente avec la configuration CSRF et message explicite lorsqu'un compte a été créé mais que la session ne démarre pas.
- Cible de test isolée à confirmation explicite pour vérifier l'installation et le jeu Khouribga sans toucher à la base de développement.
- Vérification des documents pédagogiques retrouvés, traçabilité P22 et guide de livraison actualisés.

## [0.9.0]

### Feature 08 — Tests et assurance qualité

- Démonstration MongoDB en lecture seule de `$near`, `$geoNear`, `$geoWithin`, jointures, agrégations et distributions ; tests d'intégration aux quatre rayons.
- Repère principal de l'accueil et cible du lien d'évitement accessibles au clavier, avec test Playwright.
- Suppression de l'en-tête `X-Powered-By` et ajout d'en-têtes de sécurité sur les réponses API.
- Après réactivation, nouvelle vérification du seuil temporel avant émission du JWT pour résister aux réveils anticipés du temporisateur.
- Audit technique, matrice de traçabilité, mesures documentées et guide de démonstration.

## [0.8.0]

### Feature 07 — Interface web

- Procédure interactive d'administrateur temporaire testée en base d'intégration, sans activation des comptes fictifs ; contacts de démonstration non cliquables.
- Contrôle renforcé des fixtures Khouribga et tests des coordonnées malformées de l'indicateur US24.
- Accueil illustré par des images IA locales optimisées, catégories issues de l'API, filtres mobiles repliables et messages de géolocalisation distincts.
- Indicateurs administrateur de qualité du dataset : profils, coordonnées invalides et distributions par ville et profession.
- Jeu additionnel Khouribga testé en base d'intégration puis ajouté à la base de développement le 15 décembre 2026 : 20 comptes fictifs et 20 profils, après sauvegarde et restauration isolée vérifiées.
- Interface React/Vite en français, recherche géographique Leaflet et espaces client, prestataire et administrateur.
- Session en mémoire avec rotation CSRF same-origin et coordination des onglets compatibles.
- Endpoints personnels de modification du profil, lecture du profil prestataire et consultation des avis.
- Tests frontend, intégration CI, documentation et préparation des métadonnées v0.8.0.

## [0.7.0]

### Feature 06 — Avis et administration

- Avis clients, lecture publique, modération et suppression avec recalcul transactionnel des notes.
- Administration des prestataires, professions et comptes, protégée par JWT et RBAC.
- Synchronisation des noms de profession et révocation des sessions lors de la désactivation d'un compte.
- Nouvel index unique des noms de professions, avec pré-vérification et migration locale explicite ; appliqué à la base de développement le 14 décembre 2026 après autorisation, sauvegarde et restauration de contrôle isolée.
- Tests de concurrence, rollback, autorisations et intégrité ; documentation technique de la Feature 06.

## [0.6.0]

### Feature 05 — Recherche géospatiale

- Ajout de `GET /api/providers/nearby` utilisant `$geoNear`, l'index existant, les filtres et une pagination après contrôle de visibilité.
- Rayon exprimé en mètres conformément aux livrables Sprint 01 : défaut 10 000 m, maximum 100 000 m.
- Validation stricte, projection publique, distances en mètres et tri déterministe en cas d'égalité.
- Tests MongoDB réels incluant `$near`, `$geoNear` et `explain`, et documentation des mesures locales.

## [0.5.0]

### Feature 04 — Gestion des prestataires

- Catalogue public des professions et des profils publiés, avec filtres et pagination.
- Création, modification, dépublication et disponibilité réservées au PROVIDER propriétaire.
- Validation GeoJSON, contrôle de visibilité des comptes, tests et documentation technique.

## [0.4.0]

### Sécurité — audit Feature 03

- Inscription et création de session atomiques, déconnexion de toute la famille, contrôle strict de l'origine et cookie CSRF accessible depuis le frontend.
- Travail Argon2id factice pour les comptes inconnus ou fictifs, réponses d'authentification non mises en cache et vérification du Replica Set au démarrage.

**Authentication & Authorization — Sprint 02, Feature 03**

### Added

- Inscription, connexion et réponses API structurées avec validation détaillée.
- JWT d'accès HS256 de 15 minutes et middleware d'authentification.
- Sessions de renouvellement opaques, hachées en SHA-256 et stockées dans `refresh_tokens`.
- Rotation transactionnelle, détection de réutilisation et révocation de famille.
- Endpoints `/api/auth/refresh`, `/api/auth/logout` et `/api/users/me`.
- Cookies HttpOnly, Secure en production, protection CSRF et limitation de débit.
- Middleware RBAC pour `CLIENT`, `PROVIDER` et `ADMIN`.
- Tests unitaires et d'intégration couvrant les sessions, la concurrence et les erreurs de sécurité.

### Security

- Rejet déterministe des comptes fictifs `!SEED_ACCOUNT_DISABLED!` sans transmettre cette sentinelle à Argon2 ; une vérification factice réduit les écarts temporels.
- Aucun secret, mot de passe ou jeton brut n'est journalisé ou retourné dans un corps JSON.
- Vérification de l'état et du rôle du compte à chaque accès JWT.

### Documentation

- Ajout du guide [Authentification et autorisation](docs/development/authentication.md).
- Mise à jour du README, du modèle de données, des index et de la documentation de tests.

## [0.3.0] - 2026-12-12

**Database Initialization — Sprint 02, Feature 02**

### Added

#### Modèle de données MongoDB

- Implémentation du modèle de données documentaire de ServiceQrib.
- Création de cinq collections MongoDB :
  - `users`
  - `professions`
  - `providers`
  - `reviews`
  - `refresh_tokens`
- Implémentation de cinq schémas de validation avec `$jsonSchema`.
- Configuration des niveaux de validation `strict` et des actions de validation `error`.
- Validation des types BSON, des champs obligatoires, des valeurs autorisées et des contraintes numériques.
- Modélisation des relations entre les utilisateurs, les professions, les prestataires et les évaluations.
- Intégration de documents imbriqués et de références MongoDB.
- Modélisation des rôles `CLIENT`, `PROVIDER` et `ADMIN`.
- Préparation du modèle de données nécessaire à la future gestion des jetons de renouvellement.

#### Index MongoDB

- Définition centralisée des index dans `database/scripts/indexes.js`.
- Création de onze index personnalisés, en complément des cinq index `_id_` automatiques.
- Mise en place de cinq index uniques.
- Mise en place de cinq index classiques non uniques, simples ou composés.
- Création d'un index géospatial `2dsphere` sur le champ `providers.location`.
- Vérification des contraintes d'unicité et des définitions des index.
- Préparation des index nécessaires aux futures opérations de recherche et de filtrage.

#### Initialisation de la base de données

- Ajout du script `database/scripts/init-db.js`.
- Création automatique des collections manquantes.
- Mise à jour des validateurs des collections existantes avec `collMod`.
- Création automatique des index personnalisés.
- Gestion des erreurs et fermeture de la connexion MongoDB.
- Validation de l'idempotence du script sur une base déjà initialisée.

#### Génération des données fictives

- Ajout des référentiels de professions, de villes et de noms dans `database/data/`.
- Ajout du script `database/scripts/seed-db.js`.
- Génération déterministe des caractéristiques des prestataires et des évaluations.
- Génération de 101 utilisateurs fictifs :
  - 80 prestataires.
  - 20 clients.
  - 1 administrateur.
- Génération de 10 professions.
- Génération de 80 profils de prestataires.
- Génération de 234 évaluations fictives.
- Répartition des prestataires dans six villes marocaines :
  - Casablanca : 24 prestataires.
  - Rabat : 16 prestataires.
  - Marrakech : 14 prestataires.
  - Fès : 10 prestataires.
  - Tanger : 8 prestataires.
  - Agadir : 8 prestataires.
- Répartition équilibrée des prestataires entre les dix professions.
- Génération des coordonnées géographiques au format GeoJSON.
- Génération des différents états de disponibilité.
- Génération des évaluations avec les statuts `pending`, `published` et `rejected`.
- Calcul automatique des notes moyennes et du nombre d'évaluations publiées.
- Gestion des prestataires sans évaluation publiée avec une moyenne égale à `null` et un compteur égal à zéro.
- Utilisation d'opérations `bulkWrite`, `upsert` et `$setOnInsert` pour le peuplement.
- Validation de l'idempotence du peuplement sur le jeu de données de référence.

#### Fonctionnalités géospatiales

- Stockage des positions géographiques au format GeoJSON `Point`.
- Respect de l'ordre longitude, latitude des coordonnées MongoDB.
- Validation des limites géographiques des coordonnées.
- Vérification du fonctionnement de l'opérateur `$near`.
- Vérification du fonctionnement de l'étape d'agrégation `$geoNear`.
- Calcul des distances géographiques en mètres.
- Vérification du tri des résultats par proximité.
- Validation de recherches avec différents rayons géographiques.
- Validation de recherches multicritères combinant la proximité, la profession, la disponibilité, la note moyenne et la publication du profil.
- Vérification de la cohérence des résultats géospatiaux sur le jeu de données fictives.

#### Agrégations MongoDB

- Utilisation de `$lookup` pour vérifier l'intégrité des références entre collections.
- Utilisation de `$match` et `$group` pour analyser les données.
- Calcul des statistiques de répartition des prestataires par ville et par profession.
- Calcul des statistiques relatives aux évaluations.
- Vérification de la cohérence des notes moyennes enregistrées dans les profils des prestataires.

#### Tests automatisés

- Ajout du fichier `backend/tests/integration/database.test.js`.
- Implémentation de 41 tests d'intégration sur une véritable instance MongoDB.
- Conservation des quatre tests HTTP introduits dans la version précédente.
- Mise en place d'un ensemble de 45 tests automatisés.
- Vérification de la connexion MongoDB.
- Vérification de la structure des collections et des validateurs.
- Vérification des index et des quantités de documents.
- Vérification de la distribution des données fictives.
- Vérification de l'intégrité référentielle.
- Vérification de la cohérence des évaluations.
- Vérification du rejet des documents invalides.
- Vérification des contraintes d'unicité.
- Vérification de l'idempotence des scripts.
- Vérification des fonctionnalités géospatiales.
- Vérification des restrictions de sécurité du peuplement.
- Ajout des commandes npm `test:integration` et `test:all`.
- Utilisation d'une base dédiée aux tests d'intégration : `local_services_integration_test`.

#### Documentation technique

- Ajout d'une documentation générale de la base MongoDB.
- Ajout d'une documentation détaillée du modèle de données.
- Ajout d'une documentation des index MongoDB.
- Ajout d'une documentation du jeu de données fictives.
- Ajout d'une documentation des requêtes géospatiales.
- Ajout d'un guide des scripts d'initialisation et de peuplement.
- Ajout d'une documentation des tests automatisés.
- Ajout d'une documentation de l'intégration continue.
- Organisation de la documentation dans `docs/database/` et `docs/development/`.

### Changed

#### Backend et base de données

- Enrichissement de l'architecture backend avec des schémas de validation MongoDB.
- Organisation des scripts de gestion de la base dans `database/scripts/`.
- Séparation des référentiels de données fictives et de la logique de peuplement.
- Extension des commandes npm afin de distinguer les tests HTTP et les tests d'intégration.

#### Intégration continue

- Enrichissement du workflow `Backend CI`.
- Ajout d'un service MongoDB exécuté dans un conteneur Docker.
- Configuration de l'image `mongo:9.0.4`.
- Configuration d'un Health Check MongoDB.
- Remplacement de l'exécution limitée aux tests HTTP par `npm run test:all`.
- Exécution automatique des tests HTTP et MongoDB dans GitHub Actions.
- Conservation de l'audit des dépendances npm avec le seuil de sévérité `high`.

#### Documentation générale

- Mise à jour du README principal.
- Documentation de l'architecture actuelle du projet.
- Mise à jour des procédures d'installation et de configuration.
- Documentation des environnements MongoDB.
- Documentation des commandes de test.
- Documentation du pipeline d'intégration continue.
- Ajout des liens vers les huit documents techniques.
- Mise à jour de l'état d'avancement du projet.

### Fixed

- Suppression du titre dupliqué de la version 0.2.0 dans le CHANGELOG.
- Harmonisation de la présentation de l'historique des versions.
- Ajout des références de comparaison entre les versions Git.

### Security

- Restriction du script de peuplement aux environnements `development` et `test`.
- Interdiction du peuplement en environnement `production`.
- Association explicite des bases autorisées à chaque environnement.
- Restriction du peuplement aux URI MongoDB locales autorisées.
- Utilisation d'une base dédiée aux tests automatisés.
- Vérification des paramètres de sécurité avant l'exécution des scripts par les tests d'intégration.
- Utilisation d'adresses électroniques et de coordonnées de contact fictives.
- Utilisation d'une valeur de mot de passe sentinelle non destinée à l'authentification des comptes fictifs.
- Vérification du rejet des documents non conformes aux validateurs.
- Vérification des contraintes d'unicité afin de limiter les incohérences et les doublons.
- Conservation des permissions minimales du workflow GitHub Actions.

### Validation

Les vérifications réalisées pendant le développement ont confirmé les résultats suivants :

| Indicateur | Résultat |
|---|---:|
| Collections MongoDB | 5 |
| Validateurs MongoDB | 5 |
| Index personnalisés | 11 |
| Index automatiques | 5 |
| Total des index | 16 |
| Utilisateurs fictifs | 101 |
| Professions | 10 |
| Prestataires fictifs | 80 |
| Évaluations | 234 |
| Jetons de renouvellement | 0 |
| Total des documents | 425 |
| Villes couvertes | 6 |
| Évaluations publiées | 183 |
| Évaluations en attente | 30 |
| Évaluations rejetées | 21 |
| Prestataires avec une note | 67 |
| Prestataires sans note | 13 |
| Tests HTTP réussis localement | 4/4 |
| Tests MongoDB réussis localement | 41/41 |
| Total des tests réussis localement | 45/45 |
| Documents techniques rédigés | 8 |

Le workflow GitHub Actions numéro 7 s'est terminé avec succès après l'intégration du service MongoDB.

La durée globale observée pour cette exécution était de 33 secondes.

Les fonctionnalités géospatiales ont également été vérifiées avec MongoDB Compass et mongosh.

### Technical Notes

- Les fonctionnalités MongoDB sont opérationnelles au niveau de la base de données et des scripts.
- Les requêtes géospatiales sont validées directement dans MongoDB et par les tests d'intégration.
- Les endpoints REST de recherche géospatiale ne sont pas encore implémentés.
- Le système d'authentification et d'autorisation n'est pas encore implémenté.
- La collection `refresh_tokens` est préparée pour une future fonctionnalité.
- Les comptes fictifs ne disposent pas de mots de passe utilisables pour une authentification réelle.
- Le frontend React et la carte interactive Leaflet ne sont pas encore intégrés.
- Le pipeline actuel assure l'intégration continue, mais ne réalise pas de déploiement automatique.
- La configuration MongoDB utilisée pour les tests ne constitue pas une configuration de production.
- Le nombre de tests réussis ne représente pas une mesure de couverture du code.
- Les résultats de validation concernent le jeu de données fictives et les environnements testés.

## [0.2.0] - 2026-12-11

**Backend Foundation — Sprint 02, Feature 01**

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

**Project Initialization — Sprint 00**

### Added

- Initialisation du projet ServiceQrib.
- Création de la structure du projet.
- Configuration initiale du backend Express.
- Implémentation de la route principale.
- Initialisation du dépôt Git et GitHub.

[Unreleased]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.8.0...HEAD
[0.8.0]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/aymane-gouhmid/ServiceQrib/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/aymane-gouhmid/ServiceQrib/tree/v0.1.0
