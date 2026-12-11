# ServiceQrib

**Marketplace géolocalisée de services de proximité**

## 1. Présentation du projet

ServiceQrib est une application web permettant aux utilisateurs de rechercher des prestataires de services à proximité selon leur métier, leur localisation géographique, leur disponibilité et leurs évaluations.

Le projet exploite les fonctionnalités géospatiales de MongoDB afin de proposer une recherche locale multicritère.

## 2. Objectifs du projet

- Rechercher des prestataires dans un rayon géographique configurable.
- Filtrer les résultats selon le métier, la disponibilité et les évaluations.
- Visualiser les prestataires sur une carte interactive.
- Exploiter les requêtes géospatiales et les agrégations MongoDB.
- Développer une API REST structurée, sécurisée et maintenable.

## 3. Technologies utilisées

| Technologie | Utilisation |
|---|---|
| MongoDB | Base de données NoSQL |
| Node.js | Environnement d'exécution backend |
| Express.js | Développement de l'API REST |
| React | Interface utilisateur |
| Leaflet | Cartographie interactive |
| GeoJSON | Représentation des données géographiques |
| Index 2dsphere | Recherche géospatiale |
| MongoDB Compass | Administration et exploration des données |
| Supertest | Tests HTTP automatisés |
| Node.js Test Runner | Exécution des tests |
| Git et GitHub | Gestion des versions |
| GitHub Actions | Intégration continue |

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
│   │   ├── routes/
│   │   │   └── health.routes.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   └── health.test.js
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── database/
├── docs/
├── frontend/
├── .gitattributes
├── .gitignore
└── README.md
```

## 5. Prérequis

- Node.js 24
- npm
- MongoDB Community Server
- Git
- MongoDB Compass (recommandé)

## 6. Installation et configuration

### 6.1. Cloner le dépôt

```bash
git clone https://github.com/aymane-gouhmid/ServiceQrib.git
cd ServiceQrib
```

### 6.2. Installer les dépendances

```bash
cd backend
npm ci
```

### 6.3. Configurer les variables d'environnement

Créer un fichier `.env` à partir du fichier `.env.example`.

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
```

Le fichier `.env` est exclu du suivi Git afin de protéger les informations de configuration sensibles.

### 6.4. Démarrer MongoDB

Vérifier que le service MongoDB est démarré avant de lancer le backend.

### 6.5. Démarrer le backend

Mode développement avec redémarrage automatique :

```bash
npm run dev
```

Mode standard :

```bash
npm start
```

L'API est accessible à l'adresse suivante :

http://localhost:5000

## 7. API REST

### Endpoints disponibles

| Méthode | Endpoint | Description |
|---|---|---|
| GET | `/` | Vérification de l'accessibilité de l'API |
| GET | `/api/health` | Vérification de l'état de l'API et de MongoDB |

### Health Check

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

## 8. Gestion de la connexion MongoDB

Le backend utilise le driver officiel MongoDB pour Node.js.

Le module `database.js` assure :

- L'initialisation de la connexion.
- La vérification de la disponibilité de MongoDB avec la commande `ping`.
- La réutilisation de la connexion existante.
- La gestion des erreurs de connexion.
- La fermeture propre de la connexion.

Le serveur HTTP démarre uniquement après une connexion réussie à MongoDB.

Le backend prend également en charge un arrêt contrôlé (Graceful Shutdown) lors de la réception des signaux `SIGINT` et `SIGTERM`.

## 9. Tests automatisés

Les tests utilisent Node.js Test Runner et Supertest.

Pour exécuter les tests :

```bash
cd backend
npm test
```

### Scénarios couverts

| Test | Résultat attendu |
|---|---|
| Accessibilité de la route principale | HTTP 200 |
| Base de données non initialisée | HTTP 503 |
| Base de données disponible (simulée) | HTTP 200 |
| Échec du ping MongoDB (simulé) | HTTP 503 |

Dernière validation locale : **4 tests réussis sur 4**.

Les tests utilisent des mocks pour simuler les réponses de MongoDB sans nécessiter une instance active de la base de données.

## 10. Intégration continue

Un workflow GitHub Actions est configuré dans :

`.github/workflows/backend-ci.yml`

Le pipeline est conçu pour exécuter automatiquement :

1. La récupération du code source.
2. La configuration de Node.js 24.
3. L'installation reproductible des dépendances avec `npm ci`.
4. L'exécution des tests automatisés.
5. L'audit de sécurité des dépendances.

Le workflow se déclenche lors des pushs sur les branches `main` et `feature/**`, ainsi que lors des pull requests vers `main`.

## 11. Gestion des versions

Le projet adopte une organisation inspirée de GitHub Flow :

- `main` : branche principale.
- `feature/*` : branches dédiées au développement des fonctionnalités.
- Pull Requests : intégration des fonctionnalités après vérification.

## 12. État du développement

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

- [x] Configuration de l'environnement backend.
- [x] Connexion à MongoDB.
- [x] Gestion des variables d'environnement.
- [x] Implémentation du Health Check.
- [x] Gestion du Graceful Shutdown.
- [x] Tests manuels de connexion et de rétablissement.
- [x] Refactoring du backend.
- [x] Tests automatisés initiaux.
- [x] Configuration du pipeline CI.
- [x] Validation distante du pipeline CI.
- [ ] Création des collections et des validateurs.
- [ ] Création des index MongoDB.
- [ ] Génération des données fictives.
- [ ] Authentification et autorisation.
- [ ] Développement des fonctionnalités géospatiales.
- [ ] Développement des fonctionnalités métier.
- [ ] Développement du frontend.
- [ ] Tests d'intégration et validation finale.

## 13. Auteur

**Aymane GOUHMID**

Filière : Systèmes d'Information et Intelligence Artificielle

Module : Bases de données NoSQL

Projet académique — Année universitaire 2026-2027.