# ServiceQrib

La Feature 09 prépare la livraison v1.0.0 pour revue humaine. Consulter le [guide de livraison](docs/development/final-delivery.md), la [traçabilité](docs/development/requirements-traceability.md), le [catalogue NoSQL](docs/database/nosql-operations.md) et le [guide de démonstration](docs/development/demo-guide.md). Aucun tag ni release v1.0.0 n'est créé par cette branche.

Un [outil d'administrateur temporaire](docs/development/demo-administration.md) est préparé et testé en base d'intégration ; son application à la base de développement nécessite une autorisation explicite distincte.

**Marketplace géolocalisée de services de proximité**

![Version](https://img.shields.io/badge/version-1.0.0--dev-blue)
![Node.js](https://img.shields.io/badge/Node.js-24-339933)
![MongoDB](https://img.shields.io/badge/MongoDB-9.0.4-47A248)
![Backend CI](https://github.com/aymane-gouhmid/ServiceQrib/actions/workflows/backend-ci.yml/badge.svg)

## 1. Présentation du projet

ServiceQrib est un projet d'application web permettant aux particuliers de rechercher des prestataires de services à proximité selon leur métier, leur localisation géographique, leur disponibilité et leurs évaluations.

Le projet exploite les fonctionnalités géospatiales de MongoDB afin de proposer une recherche locale multicritère.

Il est réalisé dans le cadre du module Bases de données NoSQL.

## 2. Objectifs du projet

- Rechercher des prestataires dans un rayon géographique configurable.
- Filtrer les résultats selon le métier, la disponibilité et les évaluations.
- Visualiser les prestataires sur une carte interactive.
- Exploiter les requêtes géospatiales et les agrégations MongoDB.
- Développer une API REST structurée, sécurisée et maintenable.
- Mettre en place une démarche de développement progressive avec Git, des tests automatisés et une intégration continue.

## 3. Technologies utilisées

| Technologie | Utilisation | État |
|---|---|---|
| MongoDB 9.0.4 | Base de données NoSQL | Implémenté |
| Node.js 24 | Environnement d'exécution backend | Implémenté |
| Express.js | Développement de l'API REST | Implémenté |
| MongoDB Node.js Driver | Communication avec MongoDB | Implémenté |
| GeoJSON | Représentation des données géographiques | Implémenté |
| Index 2dsphere | Recherche géospatiale | Implémenté |
| JSON Schema | Validation des documents MongoDB | Implémenté |
| MongoDB Compass | Administration et exploration des données | Utilisé |
| React | Interface utilisateur | Implémenté |
| Leaflet | Cartographie interactive | Implémenté |
| Supertest | Tests HTTP automatisés | Implémenté |
| Node.js Test Runner | Exécution des tests automatisés | Implémenté |
| Docker | Service MongoDB dans la CI | Implémenté |
| Git et GitHub | Gestion des versions | Implémenté |
| GitHub Actions | Intégration continue | Implémenté |

## 4. Architecture du projet

```text
ServiceQrib/
├── .github/
│   └── workflows/
│       └── backend-ci.yml
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js
│   │   ├── controllers/
│   │   │   └── health.controller.js
│   │   ├── middleware/
│   │   ├── models/
│   │   │   ├── user.schema.js
│   │   │   ├── profession.schema.js
│   │   │   ├── provider.schema.js
│   │   │   ├── review.schema.js
│   │   │   └── refresh-token.schema.js
│   │   ├── routes/
│   │   │   └── health.routes.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── integration/
│   │   │   └── database.test.js
│   │   └── health.test.js
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── database/
│   ├── data/
│   │   ├── cities.js
│   │   ├── names.js
│   │   └── professions.js
│   └── scripts/
│       ├── indexes.js
│       ├── init-db.js
│       └── seed-db.js
├── docs/
│   ├── database/
│   │   ├── README.md
│   │   ├── data-model.md
│   │   ├── indexes.md
│   │   ├── seed-data.md
│   │   └── geospatial-queries.md
│   └── development/
│       ├── database-scripts.md
│       ├── testing.md
│       └── continuous-integration.md
├── frontend/
├── .gitattributes
├── .gitignore
├── CHANGELOG.md
└── README.md
```

### Organisation des composants

| Composant | Responsabilité |
|---|---|
| `backend/src/config/` | Configuration et connexion à MongoDB |
| `backend/src/controllers/` | Traitement des requêtes HTTP |
| `backend/src/models/` | Schémas de validation MongoDB |
| `backend/src/routes/` | Définition des routes de l'API |
| `backend/tests/` | Tests HTTP et tests d'intégration |
| `database/data/` | Sources des données fictives |
| `database/scripts/` | Initialisation, indexation et peuplement de la base |
| `.github/workflows/` | Configuration de l'intégration continue |
| `docs/` | Documentation technique |
| `frontend/` | Application React, carte Leaflet et espaces utilisateurs |

## 5. Prérequis

- Node.js 24.
- npm.
- MongoDB Community Server 9.0.4, version de référence du projet.
- Git.
- MongoDB Shell (`mongosh`), recommandé.
- MongoDB Compass, recommandé.

Docker est utilisé dans GitHub Actions, mais n'est pas obligatoire pour le développement local avec une installation native de MongoDB.

## 6. Installation et configuration

### 6.1. Cloner le dépôt

```bash
git clone https://github.com/aymane-gouhmid/ServiceQrib.git
cd ServiceQrib
```

L'accès au dépôt nécessite les autorisations GitHub appropriées.

### 6.2. Installer les dépendances

Depuis la racine du projet :

```bash
cd backend
npm ci
```

### 6.3. Configurer les variables d'environnement

Créer un fichier `.env` dans le dossier `backend/` à partir du fichier `.env.example`.

Sous Windows PowerShell :

```powershell
Copy-Item .env.example .env
```

Sous Linux ou macOS :

```bash
cp .env.example .env
```

Configuration locale :

```dotenv
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB_NAME=local_services
JWT_ACCESS_SECRET=<128_caracteres_hexadecimaux>
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_IN_DAYS=7
REFRESH_TOKEN_COOKIE_NAME=refreshToken
CSRF_COOKIE_NAME=csrfToken
AUTH_ALLOWED_ORIGIN=http://localhost:3000
AUTH_RATE_LIMIT_WINDOW_MS=900000
AUTH_RATE_LIMIT_MAX=10
```

Le fichier `.env` est exclu du suivi Git afin de protéger les informations de configuration sensibles.

Générer un secret aléatoire de 64 octets (128 caractères hexadécimaux) et le renseigner localement sans le publier. Installer également le frontend : depuis la racine, `cd frontend`, `npm ci`, puis `cd ..`. Pour la procédure complète sur une installation neuve, y compris le Replica Set et Khouribga, suivre [le guide de livraison](docs/development/final-delivery.md).

### 6.4. Vérifier MongoDB

S'assurer que le serveur MongoDB est démarré.

Sous Windows, lorsque MongoDB est installé comme service :

```powershell
Get-Service MongoDB
```

Vérifier la version du serveur :

```bash
mongosh --quiet --eval "db.version()"
```

Vérifier sa disponibilité :

```bash
mongosh --quiet --eval "db.adminCommand('ping')"
```

### 6.5. Initialiser la base de données

**Attention :** l'initialisation modifie les validateurs des collections existantes. N'exécuter cette étape et le seed ci-dessous que sur une base neuve explicitement destinée au projet, jamais sur une base utilisée sans autorisation et sauvegarde adaptées.

Revenir à la racine du projet :

```bash
cd ..
```

Exécuter le script d'initialisation :

```bash
node database/scripts/init-db.js
```

Ce script assure :

- La création des cinq collections MongoDB.
- L'installation des validateurs JSON Schema.
- La création des index classiques.
- La création de l'index géospatial `2dsphere`.
- La mise à jour des validateurs des collections existantes.

### 6.6. Générer les données fictives

Depuis la racine du projet :

```bash
node database/scripts/seed-db.js
```

Ce script génère les professions, les utilisateurs, les prestataires et les avis fictifs. Il calcule également les notes des prestataires à partir des avis publiés.

Les scripts sont conçus pour être réexécutés sans créer de doublons. Le seed peut actualiser les notes agrégées lorsque les avis ont changé.

Le script de peuplement est réservé aux environnements locaux de développement et de test autorisés.

### 6.7. Démarrer le backend

```bash
cd backend
npm run dev
```

Pour un démarrage sans redémarrage automatique :

```bash
npm start
```

L'API est accessible à l'adresse suivante :

http://localhost:5000

## 7. Base de données MongoDB

### 7.1. Collections

La base de données repose sur cinq collections.

| Collection | Responsabilité | Jeu de démonstration initial après migration Khouribga |
|---|---|---:|
| `users` | Comptes utilisateurs et rôles | 121 |
| `professions` | Catalogue des métiers | 10 |
| `providers` | Profils des prestataires | 100 |
| `reviews` | Avis et évaluations | 234 |
| `refresh_tokens` | Sessions de renouvellement hachées | 0 |
| **Total** | | **465** |

Le peuplement initial historique contient 425 documents ; les 40 documents additionnels sont fictifs. Les inscriptions, avis et sessions ultérieurs font évoluer la base de développement : ces chiffres ne décrivent pas son état courant.

### 7.2. Validation des documents

Chaque collection dispose d'un validateur MongoDB basé sur `$jsonSchema`.

Les validateurs contrôlent notamment :

- Les champs obligatoires.
- Les types BSON.
- Les valeurs autorisées.
- Les coordonnées géographiques.
- Les notes et leur cohérence.
- Les statuts de disponibilité.
- Les dates.

La validation utilise les paramètres `validationLevel: strict` et `validationAction: error`.

### 7.3. Indexation

La base de développement locale comporte 17 index après la migration autorisée de la Feature 06 du 14 décembre 2026 :

- 5 index automatiques sur `_id`.
- 12 index personnalisés.
- 1 index géospatial `2dsphere`, inclus dans les index personnalisés.

Les index personnalisés comprennent des index uniques, simples, composés et géospatiaux.

### 7.4. Données géographiques

Les positions des prestataires sont représentées au format GeoJSON.

Exemple :

```json
{
  "type": "Point",
  "coordinates": [-7.5898, 33.577597]
}
```

L'ordre des coordonnées est :

```text
[longitude, latitude]
```

Le champ `location` dispose d'un index `2dsphere`.

Les opérations géospatiales `$near` et `$geoNear` sont implémentées et vérifiées dans les tests d'intégration MongoDB.

L'endpoint public `/api/providers/nearby` utilise `$geoNear` pour la recherche par rayon et expose la distance en mètres.

### 7.5. Distribution des prestataires

Le jeu fictif initial de 100 prestataires est réparti dans sept villes marocaines après migration Khouribga. Les profils ajoutés ensuite ne figurent pas dans ce tableau historique.

| Ville | Nombre de prestataires |
|---|---:|
| Casablanca | 24 |
| Rabat | 16 |
| Marrakech | 14 |
| Fès | 10 |
| Tanger | 8 |
| Agadir | 8 |
| Khouribga | 20 |
| **Total** | **100** |

Le jeu de données comprend dix professions, avec dix prestataires par profession. Le seed initial historique comptait 80 prestataires dans les six premières villes, soit huit par profession.

### 7.6. Utilisateurs fictifs

Répartition du jeu de démonstration initial, avant les comptes créés pendant les essais :

| Rôle | Nombre |
|---|---:|
| PROVIDER | 100 |
| CLIENT | 20 |
| ADMIN | 1 |
| **Total** | **121** |

Les comptes fictifs utilisent des adresses électroniques de test et une valeur sentinelle non utilisable comme mot de passe valide.

Les noms, coordonnées et informations de contact générés sont destinés exclusivement à la démonstration et aux tests.

### 7.7. Avis et évaluations

Répartition initiale des 234 avis du seed, avant les essais métier :

| Statut | Nombre d'avis |
|---|---:|
| `published` | 183 |
| `pending` | 30 |
| `rejected` | 21 |
| **Total** | **234** |

Seuls les avis publiés sont utilisés pour calculer les notes moyennes.

Avant l'ajout Khouribga, les 80 prestataires du seed initial comprenaient :

- 67 prestataires évalués.
- 13 prestataires sans évaluation.

### 7.8. Environnements de base de données

| Base de données | Utilisation |
|---|---|
| `local_services` | Développement local |
| `local_services_test` | Tests manuels |
| `local_services_integration_test` | Tests d'intégration automatisés |
| `serviceqrib_final_delivery_test` | Vérification isolée de l'installation Feature 09 ; confirmation supplémentaire requise pour les seeds |

Les tests automatisés utilisent une base dédiée afin de ne pas modifier les données de développement.

### Documentation technique MongoDB

Une documentation détaillée de la base de données est disponible dans le dossier [`docs/database/`](docs/database/README.md).

| Document | Description |
|---|---|
| [Présentation générale](docs/database/README.md) | Architecture MongoDB, collections, environnements et fonctionnalités |
| [Modèle de données](docs/database/data-model.md) | Schémas, champs BSON, relations et contraintes de validation |
| [Documentation des index](docs/database/indexes.md) | Index simples, composés, uniques et géospatiaux |
| [Données fictives](docs/database/seed-data.md) | Algorithmes de génération, peuplement, idempotence et sécurité |
| [Requêtes géospatiales](docs/database/geospatial-queries.md) | GeoJSON, `$near`, `$geoNear`, recherche par rayon et filtrage multicritère |

Cette documentation constitue la référence technique de la fondation MongoDB de ServiceQrib et présente les fonctionnalités validées ainsi que les évolutions prévues.

### Documentation technique du développement

La documentation suivante présente les procédures techniques utilisées pour automatiser la préparation de la base de données, vérifier le fonctionnement du backend et assurer l'intégration continue du projet.

| Document | Description |
|---|---|
| [Scripts MongoDB](docs/development/database-scripts.md) | Initialisation, peuplement, configuration des environnements, idempotence et sécurité des scripts. |
| [Tests automatisés](docs/development/testing.md) | Architecture des tests, tests HTTP, tests d'intégration MongoDB et procédures de validation. |
| [Intégration continue](docs/development/continuous-integration.md) | Configuration GitHub Actions, service MongoDB, exécution des tests, audit de sécurité et maintenance du pipeline. |
| [Authentification et autorisation](docs/development/authentication.md) | Contrat API, JWT, Refresh Tokens, cookies, CSRF, RBAC et limites. |
| [Recherche géospatiale](docs/development/geospatial-search.md) | Contrat du rayon en mètres, pipeline MongoDB, sécurité et mesures. |
| [Avis et administration](docs/development/reviews-administration.md) | Avis, notes, transactions, rôles et migration d'index. |

Ces documents constituent une référence technique pour les développeurs et facilitent la maintenance, la reproductibilité et l'évolution du projet ServiceQrib.

## 8. API REST

### 8.1. Endpoints disponibles

| Méthode | Endpoint | Description |
|---|---|---|
| GET | `/` | Vérification de l'accessibilité de l'API |
| GET | `/api/health` | Vérification de l'état de l'API et de MongoDB |
| POST | `/api/auth/register` | Inscription publique CLIENT ou PROVIDER |
| POST | `/api/auth/login` | Connexion et émission du JWT d'accès |
| POST | `/api/auth/refresh` | Rotation de la session avec cookie et CSRF |
| POST | `/api/auth/logout` | Révocation de la session courante |
| GET | `/api/users/me` | Profil de l'utilisateur authentifié |
| GET | `/api/professions` | Catalogue public des professions |
| POST | `/api/providers` | Création du profil par le PROVIDER |
| GET | `/api/providers` | Catalogue public filtré et paginé |
| GET | `/api/providers/nearby` | Recherche publique par proximité, rayon et distances en mètres |
| GET | `/api/providers/:id` | Détail d'un profil public |
| PATCH | `/api/providers/:id` | Modification par le propriétaire |
| PATCH | `/api/providers/:id/publication` | Dépublication par le propriétaire |
| PATCH | `/api/providers/:id/availability` | Modification de la disponibilité |
| POST | `/api/providers/:id/reviews` | Dépôt d'un avis CLIENT en attente |
| GET | `/api/providers/:id/reviews` | Avis publiés d'un prestataire visible |
| DELETE | `/api/reviews/:id` | Suppression d'un avis par son auteur |
| GET | `/api/admin/reviews` | Consultation administrative des avis |
| PATCH | `/api/admin/reviews/:id/moderation` | Modération d'un avis |
| DELETE | `/api/admin/reviews/:id` | Suppression administrative d'un avis |
| GET, POST | `/api/admin/providers` | Liste et création administratives |
| PATCH, DELETE | `/api/admin/providers/:id` | Modification et suppression administratives |
| PATCH | `/api/admin/providers/:id/publication` | Publication administrative |
| PATCH | `/api/admin/providers/:id/availability` | Disponibilité administrative |
| GET, POST | `/api/admin/professions` | Liste et création administratives |
| PATCH, DELETE | `/api/admin/professions/:id` | Modification et suppression administratives |
| GET | `/api/admin/users` | Consultation administrative des comptes |
| GET | `/api/admin/dataset` | Indicateurs de qualité du dataset, réservés aux administrateurs |
| PATCH | `/api/admin/users/:id/status` | Activation ou désactivation d'un compte |

Exemple de recherche : `/api/providers/nearby?longitude=-7.5898&latitude=33.5731&radius=10000`. Le rayon et les distances retournées sont exprimés en **mètres**, conformément aux livrables Sprint 01 ; le rayon par défaut est 10 000 m et le maximum 100 000 m.

### 8.2. Health Check

Lorsque MongoDB est disponible, l'endpoint retourne un statut HTTP `200 OK`.

Exemple de réponse :

```json
{
  "status": "healthy",
  "service": "ServiceQrib API",
  "database": "connected",
  "uptime": 17.61,
  "timestamp": "2026-12-11T12:28:20.539Z"
}
```

Lorsque MongoDB est indisponible, l'endpoint retourne un statut HTTP `503 Service Unavailable`.

## 9. Gestion de la connexion MongoDB

Le backend utilise le driver officiel MongoDB pour Node.js.

Le module `database.js` assure :

- L'initialisation de la connexion.
- La vérification de la disponibilité de MongoDB avec la commande `ping`.
- La réutilisation de la connexion existante.
- La gestion des erreurs de connexion.
- La fermeture propre de la connexion.

Le serveur HTTP démarre uniquement après une connexion réussie à MongoDB.

Le backend prend également en charge un arrêt contrôlé (Graceful Shutdown) lors de la réception des signaux `SIGINT` et `SIGTERM`.

## 10. Tests automatisés

Les tests utilisent Node.js Test Runner, Supertest et une instance réelle de MongoDB pour les tests d'intégration.

Toutes les commandes suivantes doivent être exécutées depuis le dossier `backend/`.

### 10.1. Tests HTTP

```bash
npm test
```

Ces tests ne nécessitent pas de serveur MongoDB actif.

### 10.2. Tests d'intégration MongoDB

```bash
npm run test:integration
```

Un serveur MongoDB local accessible sur le port 27017 est nécessaire.

La suite initialise et peuple automatiquement la base dédiée `local_services_integration_test`.

### 10.3. Exécuter tous les tests

```bash
npm run test:all
```

### 10.4. Historique d'une validation antérieure

| Catégorie | Nombre de tests |
|---|---:|
| Tests HTTP et Health Check | 4 |
| Connexion MongoDB | 1 |
| Structure de la base | 4 |
| Quantité des données | 2 |
| Distribution des données | 2 |
| Intégrité référentielle | 4 |
| Cohérence des évaluations | 3 |
| Validation des documents | 7 |
| Contraintes d'unicité | 5 |
| Idempotence des scripts | 2 |
| Requêtes géospatiales | 6 |
| Sécurité des scripts | 5 |
| Tests unitaires JWT, sécurité, prestataires, géospatial et avis | 41 |
| Tests d'intégration authentification | 63 |
| Tests d'intégration professions, prestataires, géospatial, avis, administration et espaces personnels | 51 |
| **Total backend** | **200** |

La ligne ci-dessus et ce tableau décrivent une validation historique, pas la dernière exécution. Voir les résultats et leur périmètre dans [la documentation des tests](docs/development/testing-quality-assurance.md). Le frontend se lance depuis `frontend` avec `npm ci` puis `npm run dev`, sur **http://localhost:3000**. Cette origine doit correspondre exactement à `AUTH_ALLOWED_ORIGIN` ; `127.0.0.1` est une origine différente.

Le taux de réussite des tests ne constitue pas une mesure de couverture du code.

## 11. Intégration continue

Le workflow GitHub Actions est configuré dans :

`.github/workflows/backend-ci.yml`

### 11.1. Environnement CI

| Composant | Configuration |
|---|---|
| Runner | Ubuntu |
| Node.js | 24 |
| Image Docker MongoDB | `mongo:9.0.4` |
| Port MongoDB | 27017 |
| Installation | `npm ci` |
| Tests | `npm run test:all` |
| Audit | `npm audit --audit-level=high` |

### 11.2. Fonctionnement du pipeline

1. Préparation du runner Ubuntu.
2. Démarrage du conteneur MongoDB.
3. Vérification de la disponibilité de MongoDB avec un Health Check.
4. Récupération du code source.
5. Configuration de Node.js.
6. Installation des dépendances.
7. Exécution des tests HTTP et MongoDB.
8. Audit de sécurité des dépendances.
9. Suppression du conteneur et nettoyage de l'environnement.

Le workflow se déclenche lors des pushs sur les branches `main` et `feature/**`, ainsi que lors des pull requests vers `main`.

La configuration MongoDB utilisée dans la CI est temporaire et réservée aux tests.

Les résultats du dernier commit sont consultables dans les contrôles GitHub Actions de sa Pull Request.

## 12. Sécurité et limites actuelles

Les mécanismes suivants sont actuellement mis en place :

- Exclusion du fichier `.env` du suivi Git.
- Validation des documents au niveau de MongoDB.
- Contraintes d'unicité.
- Restriction du script de peuplement aux environnements autorisés.
- Isolation de la base des tests d'intégration.
- Audit automatisé des dépendances npm.
- Permissions minimales du workflow GitHub Actions.
- Mots de passe Argon2id et JWT HS256 de 15 minutes.
- Refresh Tokens opaques, hachés en SHA-256, avec rotation transactionnelle et révocation de famille en cas de réutilisation.
- Cookies `HttpOnly`, `Secure` en production, `SameSite` adapté et protection CSRF par double-submit token.
- Authentification JWT avec vérification de l'état et du rôle courant du compte, puis RBAC.
- Limitation de débit des routes d'authentification.

La documentation détaillée et le contrat des endpoints sont disponibles dans [Authentification et autorisation](docs/development/authentication.md).

La configuration MongoDB locale et celle de la CI ne doivent pas être utilisées directement en production. Un déploiement réel nécessitera notamment une authentification MongoDB, des permissions adaptées et une configuration réseau sécurisée.

## 13. Gestion des versions

Le projet adopte une organisation inspirée de GitHub Flow :

- `main` : branche principale.
- `feature/*` : branches dédiées au développement des fonctionnalités.
- Pull Requests : intégration des fonctionnalités après vérification.

La gestion des versions repose sur :

- Semantic Versioning (SemVer).
- Conventional Commits.
- Git Tags.
- GitHub Releases.
- Un historique des modifications dans [CHANGELOG.md](CHANGELOG.md).

### Historique des versions

| Version | Description | État |
|---|---|---|
| v0.1.0 | Initialisation du projet | Historique |
| v0.2.0 | Backend Foundation | Pré-release publiée |
| v0.3.0 | Database Initialization | Pré-release publiée |
| v0.4.0 | Authentication & Authorization | Tag de référence |
| v0.5.0 | Service Provider Management | Tag de référence |
| v0.6.0 | Geospatial Search | Tag de référence |
| v0.7.0 | Reviews & Administration | Tag de référence |
| v0.8.0 | Frontend & Khouribga Demonstration | Release publiée |
| v0.9.0 | Testing & Quality Assurance | Tag de référence |
| v1.0.0 | Final Release & Project Delivery | En préparation ; revue humaine nécessaire |

La version v0.3.0 regroupe les fondations de la base de données MongoDB, les fonctionnalités géospatiales, les données fictives, les tests d'intégration et la documentation technique.

La version v0.3.0 a été publiée le 12 décembre 2026 après la fusion de la Pull Request #2 et la validation de l'intégration continue sur la branche `main`.

[Consulter la pré-release v0.3.0](https://github.com/aymane-gouhmid/ServiceQrib/releases/tag/v0.3.0).

## 14. État du développement

### Sprint 00 — Initialisation

- [x] Initialisation du projet.
- [x] Configuration initiale du backend.
- [x] Premier serveur Express.
- [x] Initialisation du dépôt GitHub.

### Sprint 01 — Analyse et conception

- [x] Analyse des besoins.
- [x] Identification des fonctionnalités.
- [x] Conception de l'architecture.
- [x] Modélisation des données.
- [x] Conception de l'API REST.
- [x] Planification du développement.

### Sprint 02 — Développement

#### Feature 01 — Backend Foundation

- [x] Configuration de l'environnement backend.
- [x] Connexion à MongoDB.
- [x] Gestion des variables d'environnement.
- [x] Implémentation du Health Check.
- [x] Gestion du Graceful Shutdown.
- [x] Tests HTTP automatisés.
- [x] Configuration initiale du pipeline CI.
- [x] Publication de la version v0.2.0.

#### Feature 02 — Database Initialization

- [x] Définition des schémas MongoDB.
- [x] Création des collections et des validateurs.
- [x] Création des index classiques.
- [x] Création de l'index géospatial 2dsphere.
- [x] Initialisation idempotente de la base.
- [x] Génération des données fictives.
- [x] Vérification avec MongoDB Compass.
- [x] Tests d'intégration MongoDB.
- [x] Intégration de MongoDB dans GitHub Actions.
- [x] Finalisation de la documentation technique.
- [x] Publication de la version v0.3.0.

#### Feature 03 — Authentication & Authorization

- [x] Inscription sécurisée et connexion.
- [x] JWT Access Token HS256 de 15 minutes.
- [x] Refresh Tokens opaques hachés et rotation transactionnelle.
- [x] Cookies HttpOnly, CSRF et limitation de débit.
- [x] Middleware JWT, RBAC et endpoint `/api/users/me`.
- [x] Tests unitaires et d'intégration de l'authentification.
- [x] Documentation technique.

#### Fonctionnalités à venir

- [x] Gestion des profils prestataires et catalogue public (Feature 04).
- [x] API de recherche géospatiale.
- [x] Gestion des avis et évaluations.
- [x] Développement du frontend React.
- [x] Intégration de la cartographie Leaflet.
- [ ] Tests fonctionnels et validation finale.

## 15. Auteur

**Aymane GOUHMID**

Filière : Systèmes d'Information et Intelligence Artificielle

Module : Bases de données NoSQL

Projet académique — Année universitaire 2026-2027.
