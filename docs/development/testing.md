# Documentation des tests automatisés — ServiceQrib

L'outil ADMIN de démonstration est testé uniquement en base d'intégration : création distincte, refus des collisions, connexion, désactivation transactionnelle, révocation et refus de l'inscription publique ADMIN. Les contrôles US24 utilisent aussi `$documents` pour tester les coordonnées malformées sans stockage ; le validateur et l'index `2dsphere` rejettent les positions non conformes, notamment NaN et Infinity. Voir [Administrateur de démonstration](demo-administration.md).

Les tests Khouribga utilisent exclusivement `local_services_integration_test`, vérifient l'idempotence, les distributions et les réponses de l'API géospatiale à 1, 3, 5 et 10 km ; leurs documents identifiés sont retirés en fin de test. L'endpoint de qualité est testé avec un document invalide de test et des contrôles RBAC. Les parcours Playwright comprennent également 320 et 1920 px et les filtres mobiles. Voir [Frontend polish](frontend-polish.md).

La Feature 07 ajoute `tests/integration/personal.test.js` pour les endpoints personnels, ainsi que les tests Vitest dans `frontend/src/test`. Voir [Interface web](frontend.md) pour les commandes, la distinction entre tests simulés et parcours navigateur, et les limites de couverture.

La Feature 06 ajoute `tests/unit/review.test.js`, `tests/integration/reviews.test.js` et `tests/integration/administration.test.js`. Les suites utilisent MongoDB réel pour les transactions et des fixtures ciblées ; les échecs de rollback sont injectés dans le driver. La migration d'index n'est exécutée qu'en mode idempotent sur la base de tests. Voir [Avis et administration](reviews-administration.md).

La Feature 05 ajoute `tests/unit/geospatial.test.js` et `tests/integration/geospatial.test.js` à `npm run test:all`. Les tests d'intégration exécutent `$near`, `$geoNear` et `explain` sur MongoDB réel ; voir [Recherche géospatiale](geospatial-search.md). Les chiffres et affirmations des sections historiques Feature 02 ci-dessous décrivent leur état d'origine.

Les tests de la Feature 04 sont `tests/unit/provider.test.js`, `tests/integration/professions.test.js` et `tests/integration/providers.test.js` ; ils sont inclus dans `npm run test:all` et utilisent des fixtures ciblées. Ils vérifient les horodatages de création, disponibilité et dépublication, la pagination filtrée avec égalité des dates et la préservation des champs imbriqués. Le cas d'une liste de professions vide simule une réponse vide de la collection pendant la requête HTTP afin de ne pas modifier les données existantes ; les autres cas de catalogue utilisent MongoDB.

## 1. Introduction

La qualité logicielle constitue un élément essentiel du développement de ServiceQrib.

Afin de vérifier le fonctionnement du backend et de la base de données MongoDB, une stratégie de tests automatisés a été mise en place progressivement pendant le Sprint 02.

La Feature 01 — Backend Foundation a introduit les premiers tests HTTP.

La Feature 02 — Database Initialization a étendu cette stratégie avec une suite complète de tests d'intégration utilisant une instance réelle de MongoDB.

Cette documentation présente l'architecture des tests, les outils utilisés, les scénarios couverts, les procédures d'exécution et les limites de la stratégie actuelle.

La version de référence est la version v0.4.0.

## 2. Objectifs de la stratégie de test

Les tests automatisés répondent aux objectifs suivants :

- Vérifier le fonctionnement du backend Express.
- Vérifier les réponses des endpoints HTTP.
- Contrôler la disponibilité de MongoDB.
- Vérifier la structure de la base de données.
- Contrôler les règles de validation des documents.
- Vérifier les contraintes d'unicité.
- Contrôler la cohérence des relations entre collections.
- Vérifier la génération des données fictives.
- Garantir la stabilité des scénarios de peuplement testés.
- Valider les fonctionnalités géospatiales.
- Vérifier les restrictions de sécurité du script de peuplement.
- Détecter les régressions pendant le développement.
- Automatiser les vérifications dans GitHub Actions.

Les tests constituent un mécanisme de validation complémentaire aux vérifications manuelles réalisées dans MongoDB Shell et MongoDB Compass.

## 3. Technologies utilisées

| Technologie | Responsabilité |
|---|---|
| Node.js Test Runner | Exécution et organisation des tests |
| `node:test` | Déclaration des tests, suites et hooks |
| `node:assert/strict` | Vérification des résultats |
| Supertest | Simulation des requêtes HTTP |
| MongoDB Node.js Driver | Communication avec MongoDB |
| `node:child_process` | Exécution des scripts dans des processus distincts |
| `node:path` | Résolution des chemins |
| npm | Centralisation des commandes de test |
| GitHub Actions | Exécution automatique des vérifications |

Le projet utilise le système de test natif de Node.js.

Aucun framework supplémentaire tel que Jest ou Mocha n'est nécessaire pour la stratégie actuelle.

Les tests d'intégration utilisent le véritable moteur MongoDB et non une simulation de ses fonctionnalités géospatiales.

## 4. Organisation des fichiers

```text
backend/
├── src/
│   ├── config/
│   │   └── database.js
│   ├── controllers/
│   │   └── health.controller.js
│   ├── routes/
│   │   └── health.routes.js
│   ├── models/
│   ├── app.js
│   └── server.js
├── tests/
│   ├── health.test.js
│   └── integration/
│       └── database.test.js
├── package.json
└── package-lock.json
```

| Fichier | Responsabilité |
|---|---|
| `health.test.js` | Tests des endpoints HTTP et du Health Check |
| `database.test.js` | Tests d'intégration MongoDB |
| `package.json` | Définition des commandes npm |
| `package-lock.json` | Verrouillage des versions des dépendances |

Les tests sont séparés du code métier afin de faciliter leur maintenance et leur évolution.

## 5. Architecture générale des tests

```mermaid
flowchart TD
    A[npm run test:all] --> B[npm test]
    B --> C[Tests HTTP]
    C --> D{Succes}
    D -->|Oui| E[npm run test:integration]
    D -->|Non| F[Echec de la verification]
    E --> G[Initialisation MongoDB]
    G --> H[Peuplement des donnees]
    H --> I[Tests integration]
    I --> J[Fermeture connexion]
```

Les tests HTTP et les tests d'intégration sont exécutés successivement.

L'utilisation de l'opérateur `&&` dans la commande npm permet de lancer les tests d'intégration uniquement lorsque les tests HTTP se terminent avec succès.

## 6. Commandes npm

### 6.1. Configuration

Le fichier `backend/package.json` contient notamment les commandes suivantes :

```json
{
  "scripts": {
    "test": "node --test tests/health.test.js",
    "test:integration": "node --test tests/integration/database.test.js",
    "test:all": "npm test && npm run test:integration",
    "start": "node src/server.js",
    "dev": "nodemon src/server.js"
  }
}
```

Cet extrait présente la section des scripts npm.

### 6.2. Tests HTTP

Depuis le dossier `backend/` :

```bash
npm test
```

Cette commande exécute les tests définis dans `health.test.js`.

### 6.3. Tests d'intégration

```bash
npm run test:integration
```

Cette commande nécessite une instance MongoDB accessible sur le serveur local configuré pour les tests.

### 6.4. Ensemble des tests

```bash
npm run test:all
```

Cette commande exécute les tests HTTP, puis les tests d'intégration MongoDB.

### 6.5. Limite de la configuration actuelle

Les commandes npm ciblent explicitement les deux fichiers de test existants.

Lors de l'ajout de nouveaux fichiers, les commandes devront être adaptées si ces fichiers ne sont pas déjà inclus dans les chemins ciblés.

## 7. Tests HTTP — Backend Foundation

### 7.1. Objectif

Les tests HTTP vérifient les premiers endpoints du backend Express.

Ils permettent notamment de contrôler les réponses du serveur lorsque MongoDB est disponible ou indisponible.

Fichier source : [health.test.js](../../backend/tests/health.test.js).

### 7.2. Utilisation de Supertest

Supertest permet d'exécuter des requêtes HTTP de test sur l'application Express.

L'application est importée directement depuis le module `app.js`.

Il n'est donc pas nécessaire de démarrer manuellement le serveur de développement sur le port 5000 avant l'exécution de ces tests.

### 7.3. Scénarios couverts

| Référence | Scénario | Résultat attendu |
|---|---|---|
| HTTP-01 | Requête GET `/` | HTTP 200 et réponse d'accueil |
| HTTP-02 | Health Check sans connexion initialisée | HTTP 503 |
| HTTP-03 | Health Check avec MongoDB disponible | HTTP 200 |
| HTTP-04 | Health Check avec erreur de communication MongoDB | HTTP 503 |

Les références utilisées dans cette documentation facilitent l'identification des scénarios. Elles ne correspondent pas nécessairement aux intitulés exacts des tests dans le code.

### 7.4. Vérification de la route principale

Le premier test vérifie que la route :

```http
GET /
```

retourne une réponse HTTP 200 contenant les informations d'accueil attendues.

Ce test confirme le fonctionnement de la route principale de l'application Express.

### 7.5. Health Check sans connexion initialisée

Le deuxième test vérifie le comportement de l'endpoint :

```http
GET /api/health
```

lorsqu'aucune connexion MongoDB n'a été initialisée.

Le résultat attendu est une réponse HTTP 503 indiquant que le service ne peut pas confirmer la disponibilité de MongoDB.

### 7.6. Health Check avec MongoDB disponible

Le troisième test simule une connexion MongoDB fonctionnelle.

La commande `ping` est simulée afin de retourner un résultat positif.

Le test vérifie notamment :

- Le code HTTP 200.
- L'état de santé positif.
- L'état de connexion MongoDB.
- La présence d'une durée de fonctionnement numérique.

### 7.7. Health Check avec MongoDB indisponible

Le quatrième test simule une erreur lors de la vérification de MongoDB.

Le résultat attendu est une réponse HTTP 503.

Ce scénario permet de vérifier que l'erreur est traitée par le contrôleur au lieu de provoquer une réponse HTTP positive incorrecte.

### 7.8. Utilisation des mocks

Certains scénarios utilisent des mocks pour contrôler le comportement du module de connexion MongoDB.

Cette approche permet de simuler différents états sans arrêter réellement le serveur MongoDB.

Elle facilite la reproductibilité des tests HTTP.

Cependant, les mocks ne vérifient pas à eux seuls le comportement réel du moteur MongoDB.

Cette responsabilité est assurée par les tests d'intégration.

### 7.9. Résultats

| Indicateur | Résultat local |
|---|---:|
| Tests exécutés | 4 |
| Tests réussis | 4 |
| Tests échoués | 0 |
| Taux de réussite | 100 % |

## 8. Tests d'intégration MongoDB

### 8.1. Objectif

Les tests d'intégration vérifient le comportement réel de MongoDB avec les schémas, les index, les scripts et les données fictives de ServiceQrib.

Ils permettent notamment de contrôler des fonctionnalités spécifiques à MongoDB qui ne peuvent pas être validées correctement avec de simples mocks.

Fichier source : [database.test.js](../../backend/tests/integration/database.test.js).

### 8.2. Instance MongoDB réelle

Les tests utilisent le pilote officiel MongoDB pour Node.js.

Ils se connectent à une instance MongoDB réelle accessible localement.

La version de MongoDB utilisée pendant la validation de référence est 9.0.4.

### 8.3. Configuration de test

La configuration principale repose sur les valeurs suivantes :

```javascript
const MONGODB_URI = "mongodb://127.0.0.1:27017";

const TEST_DB_NAME = "local_services_integration_test";
```

L'environnement transmis aux scripts d'initialisation et de peuplement utilise notamment :

```javascript
{
  NODE_ENV: "test",
  MONGODB_URI: "mongodb://127.0.0.1:27017",
  MONGODB_DB_NAME: "local_services_integration_test"
}
```

Ces extraits présentent les valeurs essentielles de la configuration.

### 8.4. Répartition des tests

La suite contient 41 tests d'intégration.

| Catégorie | Tests |
|---|---:|
| Connexion MongoDB | 1 |
| Structure de la base | 4 |
| Quantités de documents | 2 |
| Distribution des données | 2 |
| Intégrité référentielle | 4 |
| Cohérence des évaluations | 3 |
| Validation des documents | 7 |
| Contraintes d'unicité | 5 |
| Idempotence | 2 |
| Requêtes géospatiales | 6 |
| Sécurité du peuplement | 5 |
| **Total** | **41** |

Ces catégories fonctionnelles correspondent à une présentation synthétique des scénarios.

Le test de connexion est complété par dix suites thématiques.

## 9. Isolation et protection de l'environnement de test

### 9.1. Séparation des bases

| Base | Utilisation |
|---|---|
| `local_services` | Développement |
| `local_services_test` | Vérifications manuelles |
| `local_services_integration_test` | Tests automatisés |

Les tests automatisés utilisent une base distincte de la base de développement.

Cette séparation permet de limiter les risques de modification accidentelle des données de travail.

### 9.2. Vérification de sécurité

La fonction `assertSafeTestDatabase()` vérifie la configuration de l'environnement de test.

Elle contrôle notamment :

- La valeur de `NODE_ENV`.
- Le nom de la base dédiée.
- L'URI MongoDB attendue.
- Le nom de la base effectivement sélectionnée lorsque la connexion est disponible.

Les opérations sensibles doivent être précédées de ces vérifications.

### 9.3. Configuration explicite

Les variables nécessaires aux tests sont définies explicitement.

Les valeurs de développement éventuellement présentes dans le fichier `.env` ne doivent pas déterminer la base utilisée par les tests d'intégration.

### 9.4. Exécution dans des processus distincts

Les scripts MongoDB sont exécutés à l'aide de processus Node.js distincts.

Cette approche permet de tester leur comportement réel, notamment :

- Le chargement de la configuration.
- L'exécution des opérations.
- Les messages affichés.
- Les erreurs.
- Les codes de sortie.

### 9.5. Absence de suppression globale

La suite ne repose pas sur une suppression systématique de la base avec `dropDatabase()`.

Elle utilise les propriétés d'idempotence des scripts et le nettoyage des modifications temporaires réalisées pendant les tests.

Cette approche évite d'introduire une procédure générale de suppression de base dans la suite actuelle.

### 9.6. Limites de l'isolation

La base d'intégration reste présente entre les exécutions locales.

Des modifications manuelles indépendantes peuvent donc perturber les résultats attendus.

Les tests ne doivent pas être exécutés simultanément par plusieurs processus utilisant la même base.

Une interruption brutale peut également empêcher certaines opérations de nettoyage.

Une isolation plus avancée pourra être étudiée ultérieurement.

## 10. Fonctions utilitaires des tests

### 10.1. Fonction assertSafeTestDatabase()

Cette fonction constitue une vérification préalable de la configuration de test.

Elle permet de refuser les opérations lorsque la configuration attendue n'est pas respectée.

### 10.2. Fonction runScript()

La fonction `runScript()` permet d'exécuter les scripts MongoDB depuis les tests.

Elle limite les scripts autorisés à :

```text
init-db.js
seed-db.js
```

Elle prend également en charge des scénarios de configuration contrôlés.

### 10.3. Scénarios d'exécution

| Scénario | Configuration |
|---|---|
| `normal` | Configuration normale d'intégration |
| `production` | NODE_ENV défini à production |
| `forbiddenDatabase` | Nom de base non autorisé |
| `invalidEnvironmentDatabase` | Correspondance environnement/base invalide |
| `forbiddenUri` | URI MongoDB non autorisée |

Le script d'initialisation est limité au scénario normal dans cette fonction utilitaire.

Les scénarios invalides sont utilisés pour vérifier les protections du script de peuplement.

### 10.4. Utilisation de spawnSync()

La fonction `runScript()` utilise `spawnSync()` afin de lancer un processus Node.js distinct.

Le principe général est le suivant :

```javascript
const result = spawnSync(
  process.execPath,
  [scriptPath],
  {
    cwd: ROOT_DIR,
    env: scriptEnvironment,
    encoding: "utf8",
    timeout: 60000
  }
);
```

Cet exemple illustre le mécanisme d'exécution utilisé.

La variable `scriptEnvironment` représente ici la configuration préparée pour le scénario concerné.

Le délai maximal d'exécution est de 60 secondes.

Le résultat permet notamment de consulter :

- `status` : code de sortie.
- `stdout` : sortie standard.
- `stderr` : sortie d'erreur.
- `error` : erreur de lancement ou d'exécution du processus.

### 10.5. Fonction captureDatabaseDocuments()

Cette fonction capture les documents présents dans les collections.

Elle repose notamment sur les opérations suivantes :

1. Vérifier la sécurité de la base ciblée.
2. Récupérer les noms des collections.
3. Trier les noms.
4. Récupérer les documents de chaque collection.
5. Trier les documents par `_id`.
6. Construire une représentation comparable.

Cette représentation permet de comparer l'état des documents avant et après certaines opérations.

### 10.6. Fonction captureDatabaseStructure()

Cette fonction capture les éléments structurels de la base.

Elle prend notamment en compte :

- Les noms des collections.
- Les validateurs.
- Les niveaux de validation.
- Les actions de validation.
- Les définitions des index.

Les éléments sont organisés dans un ordre stable afin de faciliter leur comparaison.

Ces captures ne constituent pas des sauvegardes complètes de la base MongoDB.

Elles permettent de comparer les éléments sélectionnés par les tests.

## 11. Cycle de vie des tests d'intégration

### 11.1. Préparation avec before()

Le hook `before()` est utilisé pour préparer l'environnement avant l'exécution des tests.

Il permet notamment de :

1. Vérifier la configuration de sécurité.
2. Créer un client MongoDB.
3. Établir la connexion.
4. Sélectionner la base d'intégration.
5. Exécuter une commande `ping`.
6. Lancer le script d'initialisation.
7. Lancer le script de peuplement.
8. Vérifier les codes de sortie des scripts.

La connexion MongoDB utilise un délai de sélection du serveur de 5 000 millisecondes.

### 11.2. Exécution des tests

Les tests utilisent la base préparée pendant le hook initial.

Les scénarios sont organisés en groupes fonctionnels.

Les assertions vérifient les résultats attendus.

### 11.3. Nettoyage des modifications temporaires

Certains tests tentent d'insérer des documents invalides ou de modifier des documents existants.

Les opérations temporaires sont nettoyées à l'aide de blocs `finally` lorsque nécessaire.

Les documents utilisés pour les vérifications d'unicité et de validation ne doivent pas modifier durablement les quantités attendues.

### 11.4. Fermeture avec after()

Le hook `after()` ferme la connexion MongoDB utilisée par les tests.

Cette fermeture permet de libérer les ressources utilisées par le client.

### 11.5. Diagramme du cycle de vie

```mermaid
flowchart TD
    A[Demarrage des tests] --> B[Hook before]
    B --> C[Verification de securite]
    C --> D[Connexion MongoDB]
    D --> E[init-db.js]
    E --> F[seed-db.js]
    F --> G[Execution des tests]
    G --> H[Nettoyage temporaire]
    H --> I[Hook after]
    I --> J[Fermeture MongoDB]
    J --> K[Rapport des resultats]
```

## 12. Test de connexion MongoDB

Le premier scénario d'intégration vérifie que la connexion MongoDB utilisée par les tests est fonctionnelle.

| Référence | Vérification |
|---|---|
| DB-CON-01 | Connexion et disponibilité de MongoDB |

Ce scénario permet de vérifier le fonctionnement de l'environnement réel avant les vérifications portant sur les données.

Résultat local : 1 test réussi.

## 13. Tests de structure de la base

### 13.1. Objectif

Ces tests vérifient que le script d'initialisation installe correctement la structure attendue.

### 13.2. Scénarios

| Référence | Vérification |
|---|---|
| DB-STR-01 | Présence exacte des cinq collections |
| DB-STR-02 | Présence et configuration des validateurs |
| DB-STR-03 | Conformité des définitions d'index |
| DB-STR-04 | Nombre total d'index et index géospatial attendu |

Ces références résument les contrôles structurels réalisés par les quatre tests.

### 13.3. Collections attendues

```text
users
professions
providers
reviews
refresh_tokens
```

### 13.4. Validation des collections

Les collections doivent disposer d'un validateur `$jsonSchema`.

Les paramètres attendus sont :

```text
validationLevel: strict
validationAction: error
```

### 13.5. Vérification des index

Les tests utilisent les définitions centralisées dans `indexes.js`.

Ils comparent notamment :

- Les noms des index.
- Les champs indexés.
- L'ordre des champs des index composés.
- Les propriétés d'unicité.
- Le nombre total d'index.
- La présence de l'index géospatial.

### 13.6. Résultat attendu

La structure doit contenir cinq collections et seize index.

L'index géospatial doit utiliser la définition :

```javascript
{
  location: "2dsphere"
}
```

Résultat local : 4 tests réussis.

## 14. Tests des quantités de documents

### 14.1. Objectif

Ces tests vérifient que le peuplement produit les quantités attendues.

### 14.2. Quantités par collection

| Collection | Documents attendus |
|---|---:|
| `users` | 101 |
| `professions` | 10 |
| `providers` | 80 |
| `reviews` | 234 |
| `refresh_tokens` | 0 |
| **Total** | **425** |

### 14.3. Distribution des rôles

| Rôle | Nombre attendu |
|---|---:|
| PROVIDER | 80 |
| CLIENT | 20 |
| ADMIN | 1 |

### 14.4. Scénarios

| Référence | Vérification |
|---|---|
| DB-QTY-01 | Quantités de documents attendues |
| DB-QTY-02 | Distribution des utilisateurs par rôle |

Résultat local : 2 tests réussis.

## 15. Tests de distribution des données

### 15.1. Objectif

Ces tests vérifient la répartition déterministe des prestataires.

### 15.2. Distribution géographique

| Ville | Prestataires attendus |
|---|---:|
| Casablanca | 24 |
| Rabat | 16 |
| Marrakech | 14 |
| Fès | 10 |
| Tanger | 8 |
| Agadir | 8 |
| **Total** | **80** |

### 15.3. Distribution professionnelle

Le jeu de données contient dix professions.

Chaque profession doit être associée à huit prestataires.

### 15.4. Opérations MongoDB utilisées

Les tests exploitent notamment des agrégations utilisant :

- `$group`
- `$sum`
- `$sort`

### 15.5. Scénarios

| Référence | Vérification |
|---|---|
| DB-DIST-01 | Distribution des prestataires par ville |
| DB-DIST-02 | Distribution des prestataires par profession |

Résultat local : 2 tests réussis.

## 16. Tests d'intégrité référentielle

### 16.1. Objectif

MongoDB ne fournit pas automatiquement des contraintes de clés étrangères équivalentes à celles des bases relationnelles.

Les tests permettent donc de vérifier la cohérence des références entre les collections de ServiceQrib.

### 16.2. Relations contrôlées

```mermaid
flowchart LR
    P[providers] -->|userId| U[users]
    P -->|profession.id| M[professions]
    R[reviews] -->|providerId| P
    R -->|clientId| U
```

### 16.3. Scénarios

| Référence | Vérification |
|---|---|
| DB-REF-01 | Chaque prestataire possède un utilisateur PROVIDER actif |
| DB-REF-02 | Chaque prestataire référence une profession active et cohérente |
| DB-REF-03 | Chaque avis référence un prestataire existant |
| DB-REF-04 | Chaque avis référence un utilisateur CLIENT |

### 16.4. Utilisation de $lookup

Les vérifications exploitent l'opérateur d'agrégation `$lookup`.

Cet opérateur permet de rapprocher les documents de différentes collections.

Exemple illustratif :

```javascript
db.providers.aggregate([
  {
    $lookup: {
      from: "users",
      localField: "userId",
      foreignField: "_id",
      as: "user"
    }
  },
  {
    $match: {
      user: { $size: 0 }
    }
  }
])
```

Cette requête recherche les prestataires dont l'utilisateur associé est absent.

Les tests réels comportent des contrôles complémentaires portant notamment sur les rôles et les états attendus.

### 16.5. Résultats

Aucune incohérence référentielle n'a été détectée dans le jeu de données validé.

Résultat local : 4 tests réussis.

### 16.6. Limite

La réussite de ces tests ne constitue pas une contrainte permanente de clé étrangère.

Les futurs services métier devront également préserver la cohérence des relations lors des insertions, modifications et suppressions.

## 17. Tests de cohérence des évaluations

### 17.1. Objectif

Les évaluations des prestataires sont dénormalisées dans le sous-document `rating`.

Les tests vérifient que ces valeurs correspondent aux avis publiés.

### 17.2. Distribution des avis

| Statut | Nombre attendu |
|---|---:|
| published | 183 |
| pending | 30 |
| rejected | 21 |
| **Total** | **234** |

### 17.3. Distribution des évaluations

| Catégorie | Nombre attendu |
|---|---:|
| Prestataires évalués | 67 |
| Prestataires sans évaluation | 13 |

### 17.4. Règles de calcul

Seuls les avis dont le statut est `published` participent au calcul.

La moyenne est arrondie à deux décimales.

Lorsqu'aucun avis publié n'existe, les valeurs attendues sont :

```javascript
{
  average: null,
  count: 0
}
```

### 17.5. Scénarios

| Référence | Vérification |
|---|---|
| DB-RAT-01 | Distribution des avis par statut |
| DB-RAT-02 | Distribution des prestataires évalués et non évalués |
| DB-RAT-03 | Correspondance entre les avis publiés et les évaluations stockées |

### 17.6. Opérations utilisées

Les contrôles exploitent notamment :

- `$lookup`
- `$match`
- `$group`
- `$avg`
- `$sum`
- `$round`

Les valeurs recalculées sont comparées aux évaluations enregistrées dans les documents prestataires.

Résultat local : 3 tests réussis.

## 18. Tests de validation des documents

### 18.1. Objectif

Ces tests vérifient que MongoDB refuse les documents ne respectant pas les validateurs définis.

Ils couvrent les cinq collections du projet.

### 18.2. Scénarios

| Référence | Collection | Donnée invalide |
|---|---|---|
| DB-VAL-01 | users | Rôle SUPERADMIN |
| DB-VAL-02 | professions | Slug non conforme |
| DB-VAL-03 | providers | Longitude hors limites |
| DB-VAL-04 | providers | Évaluation incohérente |
| DB-VAL-05 | providers | Statut de disponibilité inconnu |
| DB-VAL-06 | reviews | Note supérieure à 5 |
| DB-VAL-07 | refresh_tokens | Date d'expiration sous forme de chaîne |

### 18.3. Validation des utilisateurs

Un rôle non autorisé est utilisé pour vérifier le rejet de la modification.

Exemple :

```javascript
{
  role: "SUPERADMIN"
}
```

### 18.4. Validation des professions

Un slug ne respectant pas le format attendu est utilisé.

Exemple :

```text
Profession Test
```

### 18.5. Validation des positions géographiques

Une longitude supérieure à la limite autorisée est utilisée.

```javascript
{
  type: "Point",
  coordinates: [200, 33.5731]
}
```

### 18.6. Validation des évaluations

Le scénario utilise une moyenne non nulle associée à un nombre d'avis égal à zéro.

```javascript
{
  average: 4.5,
  count: 0
}
```

Cette combinaison ne respecte pas les règles de cohérence du modèle.

### 18.7. Validation de la disponibilité

Un statut ne figurant pas parmi les valeurs autorisées est utilisé.

Les statuts autorisés sont :

```text
available
busy
unavailable
```

### 18.8. Validation des avis

Une note égale à 6 est utilisée.

Les notes autorisées sont des valeurs entières comprises entre 1 et 5.

### 18.9. Validation des jetons de renouvellement

Le scénario utilise une date d'expiration sous forme de chaîne.

```javascript
{
  expiresAt: "2027-01-01"
}
```

Le modèle attend une date BSON.

Le document temporaire est construit avec les autres champs nécessaires afin de vérifier le rejet de la donnée invalide.

### 18.10. Code d'erreur attendu

Les tests vérifient le code MongoDB :

```text
121
```

Ce code correspond à un échec de validation de document.

### 18.11. Vérification de l'absence de modification

Les tests vérifient également que les opérations invalides ne modifient pas durablement les documents concernés.

Les modifications temporaires sont nettoyées ou restaurées lorsque nécessaire.

Résultat local : 7 tests réussis.

## 19. Tests des contraintes d'unicité

### 19.1. Objectif

Les tests vérifient que les index uniques empêchent les duplications interdites.

### 19.2. Index contrôlés

| Référence | Index unique |
|---|---|
| DB-UNI-01 | `idx_users_email` |
| DB-UNI-02 | `idx_professions_slug` |
| DB-UNI-03 | `idx_providers_user_id` |
| DB-UNI-04 | `idx_reviews_provider_client` |
| DB-UNI-05 | `idx_refresh_tokens_hash` |

### 19.3. Principe de vérification

Le test tente d'insérer un document possédant une valeur déjà utilisée pour un champ soumis à une contrainte d'unicité.

Un nouvel identifiant ObjectId est utilisé afin de ne pas confondre le conflit testé avec une duplication de l'identifiant `_id`.

### 19.4. Code d'erreur attendu

```text
11000
```

Ce code correspond à une violation d'une contrainte d'unicité MongoDB.

### 19.5. Vérifications complémentaires

Les tests contrôlent notamment :

- Le code d'erreur.
- Le nom de l'index concerné.
- L'absence d'insertion du document dupliqué.
- La stabilité des quantités de documents.
- La conservation du document original.

### 19.6. Cas des refresh tokens

La collection `refresh_tokens` est initialement vide.

Un document temporaire valide est donc créé pour vérifier la contrainte d'unicité du champ `tokenHash`.

Le document temporaire est ensuite supprimé.

La collection doit retrouver son état initial après le test.

Résultat local : 5 tests réussis.

## 20. Tests d'idempotence

### 20.1. Objectif

Ces tests vérifient que les scripts peuvent être réexécutés sur le même jeu de données sans produire de modifications supplémentaires inattendues.

### 20.2. Scénarios

| Référence | Vérification |
|---|---|
| DB-IDEM-01 | Réexécution du script init-db.js |
| DB-IDEM-02 | Réexécution du script seed-db.js |

### 20.3. Méthode de comparaison

Pour chaque scénario :

1. Capturer les documents.
2. Capturer la structure de la base.
3. Exécuter le script concerné.
4. Vérifier son code de sortie.
5. Capturer de nouveau les documents.
6. Capturer de nouveau la structure.
7. Comparer les représentations obtenues.

### 20.4. Assertions utilisées

Les comparaisons reposent notamment sur des assertions d'égalité profonde.

Exemple de principe :

```javascript
assert.deepEqual(documentsAfter, documentsBefore);

assert.deepEqual(structureAfter, structureBefore);
```

### 20.5. Résultat attendu

Les documents et les éléments structurels capturés doivent rester identiques dans les scénarios testés.

### 20.6. Limites

Ces comparaisons portent sur les représentations JavaScript des documents et sur les métadonnées sélectionnées.

Elles ne constituent pas une comparaison binaire exhaustive de tous les fichiers internes de MongoDB.

Elles ne garantissent pas non plus l'absence de modifications intermédiaires invisibles dans les captures finales.

Résultat local : 2 tests réussis.

## 21. Tests des fonctionnalités géospatiales

### 21.1. Objectif

La recherche géospatiale constitue la fonctionnalité principale de ServiceQrib.

Les tests vérifient le comportement réel des opérateurs MongoDB utilisés pour rechercher les prestataires par proximité.

### 21.2. Point de référence

```javascript
{
  type: "Point",
  coordinates: [-7.5898, 33.5731]
}
```

Ce point correspond au centre de référence utilisé pour Casablanca dans le jeu de données fictives.

### 21.3. Scénarios

| Référence | Vérification |
|---|---|
| GEO-01 | Validité des 80 positions GeoJSON |
| GEO-02 | Recherche avec `$near` |
| GEO-03 | Recherche avec `$geoNear` |
| GEO-04 | Comparaison des résultats des deux opérateurs |
| GEO-05 | Recherche avec plusieurs rayons |
| GEO-06 | Recherche géospatiale multicritère |

### 21.4. Validation des positions

Les tests vérifient :

- Le type Point.
- La présence de deux coordonnées.
- Le caractère numérique et fini des valeurs.
- Les limites de longitude et de latitude.
- Le nombre total de positions attendues.

### 21.5. Recherche avec $near

Le scénario utilise un rayon de 5 000 mètres.

Le résultat attendu contient quinze prestataires publiés.

Le premier prestataire attendu est Mohamed El Idrissi, de profession Plombier.

### 21.6. Recherche avec $geoNear

Le scénario vérifie notamment :

- Le nombre de résultats.
- La présence du champ de distance.
- Les distances positives ou nulles.
- Le respect du rayon maximal.
- Le classement par distance croissante.
- Le premier prestataire attendu.

La distance de référence du premier résultat est de 500,60 mètres.

Une tolérance d'un mètre est utilisée pour cette comparaison.

### 21.7. Comparaison des opérateurs

Les identifiants des résultats obtenus avec `$near` et `$geoNear` sont comparés dans leur ordre de proximité.

Les deux opérateurs ont retourné les mêmes identifiants dans le même ordre pour le scénario testé.

Cette observation ne garantit pas un ordre identique dans tous les cas possibles, notamment en présence de distances égales.

### 21.8. Recherche par rayon

| Rayon | Résultats attendus |
|---|---:|
| 1 km | 4 |
| 5 km | 15 |
| 10 km | 24 |

Les tests vérifient également que les résultats des rayons inférieurs sont inclus dans ceux des rayons supérieurs.

### 21.9. Recherche multicritère

Le scénario combine les conditions suivantes :

| Critère | Valeur |
|---|---|
| Position | Casablanca |
| Rayon | 10 km |
| Profession | Menuisier |
| Disponibilité | available |
| Note minimale | 4 |
| Profil publié | true |

Le résultat attendu contient un seul prestataire : Youssef El Idrissi.

### 21.10. Résultats et limites

Les six scénarios géospatiaux ont été validés.

Ils vérifient les fonctionnalités au niveau MongoDB.

Ces tests historiques ne testaient pas encore l'endpoint HTTP ; celui-ci est couvert par la suite Feature 05.

Les distances de référence ne sont pas recalculées par un moteur géographique indépendant dans cette suite.

Le contrôle de l'état actif des utilisateurs associés devra également être intégré aux futurs tests de recherche publique.

Documentation complémentaire : [Requêtes géospatiales](../database/geospatial-queries.md).

## 22. Tests de sécurité du peuplement

### 22.1. Objectif

Le script de peuplement contient des protections destinées à empêcher son exécution dans des environnements non autorisés.

Les tests vérifient le comportement de ces protections.

### 22.2. Scénarios

| Référence | Vérification |
|---|---|
| DB-SEC-01 | Rejet de l'environnement production |
| DB-SEC-02 | Rejet d'une base non autorisée |
| DB-SEC-03 | Rejet d'une correspondance environnement/base invalide |
| DB-SEC-04 | Rejet d'une URI non autorisée |
| DB-SEC-05 | Stabilité de la base d'intégration après les tentatives refusées |

### 22.3. Environnement production

Le scénario utilise :

```dotenv
NODE_ENV=production
```

Le message attendu est :

```text
Seeding is only allowed in development or test environments
```

### 22.4. Base non autorisée

Le scénario utilise un nom de base fictif non autorisé :

```text
serviceqrib_forbidden_test
```

Le message attendu est :

```text
Seeding is not allowed for this database
```

### 22.5. Correspondance environnement/base invalide

Le scénario utilise l'environnement `development` avec la base d'intégration réservée à l'environnement `test`.

Le message attendu est :

```text
Seeding is not allowed for this database
```

### 22.6. URI non autorisée

Le scénario utilise :

```text
mongodb://127.0.0.1:27018
```

Le message attendu est :

```text
Seeding is only allowed on the configured local MongoDB server
```

Cette configuration est utilisée pour vérifier le rejet préalable par la fonction de sécurité.

Elle ne doit pas correspondre à une instance contenant des données importantes pendant les vérifications.

### 22.7. Vérification des codes de sortie

Les scénarios refusés doivent retourner un code de sortie égal à 1.

Les tests vérifient également les messages d'erreur attendus.

La sortie standard ne doit pas contenir le message normal de connexion MongoDB.

### 22.8. Vérification de la stabilité

Le dernier scénario compare les documents et la structure de la base d'intégration avant et après les tentatives refusées.

Les représentations capturées doivent rester identiques.

### 22.9. Limites des vérifications

Les captures concernent uniquement la base d'intégration.

Elles ne constituent pas une inspection exhaustive des autres bases ou des autres instances MongoDB.

L'absence du message de connexion ne constitue pas à elle seule une preuve réseau indépendante de l'absence de tentative de connexion.

Ces tests vérifient les protections du script de peuplement et non la sécurité complète de MongoDB.

Résultat local : 5 tests réussis.

## 23. Procédure d'exécution locale

### 23.1. Prérequis

Avant l'exécution des tests d'intégration :

- Installer Node.js et npm.
- Installer les dépendances du backend.
- Démarrer le serveur MongoDB local.
- Vérifier la disponibilité du serveur.
- Ne pas modifier manuellement la base d'intégration pendant les tests.

### 23.2. Vérification de MongoDB

Sous Windows :

```powershell
Get-Service MongoDB
```

Puis :

```powershell
mongosh --quiet --eval "db.adminCommand({ ping: 1 })"
```

### 23.3. Installation des dépendances

Depuis la racine du projet :

```powershell
Set-Location backend
npm ci
```

### 23.4. Exécution des tests HTTP

```powershell
npm test
```

### 23.5. Exécution des tests MongoDB

```powershell
npm run test:integration
```

Les scripts d'initialisation et de peuplement sont exécutés automatiquement par la préparation de la suite.

Il n'est pas nécessaire de préparer manuellement la base d'intégration avant chaque exécution normale.

### 23.6. Exécution complète

```powershell
npm run test:all
```

### 23.7. Vérification du code de sortie

Immédiatement après l'exécution :

```powershell
$LASTEXITCODE
```

Un code égal à zéro indique que la commande s'est terminée avec succès.

## 24. Résultats de la validation locale

### 24.1. Tests HTTP

| Indicateur | Résultat |
|---|---:|
| Tests | 4 |
| Réussis | 4 |
| Échoués | 0 |
| Annulés | 0 |
| Ignorés | 0 |

### 24.2. Tests d'intégration

| Indicateur | Résultat |
|---|---:|
| Tests | 41 |
| Suites | 10 |
| Réussis | 41 |
| Échoués | 0 |
| Annulés | 0 |
| Ignorés | 0 |

### 24.3. Bilan global

| Indicateur | Résultat |
|---|---:|
| Total des tests | 45 |
| Tests réussis | 45 |
| Tests échoués | 0 |
| Taux de réussite | 100 % |
| Code de sortie final | 0 |

### 24.4. Durées observées

Lors de la validation locale de référence, les durées étaient approximativement :

| Catégorie | Durée observée |
|---|---:|
| Tests HTTP | 3,50 secondes |
| Tests MongoDB | 6,21 secondes |

Ces durées dépendent de l'environnement d'exécution, des ressources disponibles et de l'état du serveur MongoDB.

Elles ne constituent pas un benchmark de performance de l'application.

### 24.5. Taux de réussite et couverture

Le taux de réussite des tests est égal à 100 % pour l'exécution de référence.

Ce résultat ne doit pas être confondu avec un taux de couverture du code de 100 %.

Aucun rapport complet de couverture des lignes, branches et fonctions n'a encore été établi.

## 25. Intégration continue

### 25.1. Objectif

Les tests automatisés sont intégrés au workflow GitHub Actions du backend.

Cette intégration permet de vérifier automatiquement les modifications du projet.

### 25.2. Service MongoDB

Le workflow utilise un service MongoDB basé sur l'image Docker :

```text
mongo:9.0.4
```

Ce service fournit une instance MongoDB disponible pendant l'exécution du job.

### 25.3. Commandes exécutées

Le workflow exécute notamment :

```bash
npm ci
npm run test:all
npm audit --audit-level=high
```

### 25.4. Validation du pipeline

Le workflow intégrant les tests MongoDB a été exécuté avec succès sur la branche de développement.

L'exécution GitHub Actions numéro 7 a notamment confirmé le bon déroulement du job.

La durée globale observée était de 33 secondes.

Les résultats détaillés de référence des 45 tests proviennent également de leur validation locale.

### 25.5. Limites

La réussite du pipeline confirme que les vérifications configurées se sont terminées avec succès.

Elle ne garantit pas l'absence de toutes les vulnérabilités ni de toutes les erreurs possibles.

Le workflow ne constitue pas à lui seul une règle de protection de la branche principale.

Documentation complémentaire : [Intégration continue](continuous-integration.md).

## 26. Résolution des problèmes courants

### 26.1. MongoDB indisponible

Si les tests d'intégration ne peuvent pas établir la connexion, vérifier :

```powershell
Get-Service MongoDB
```

Puis :

```powershell
mongosh --quiet --eval "db.adminCommand({ ping: 1 })"
```

### 26.2. Dépendances manquantes

Depuis le dossier backend :

```powershell
npm ci
```

### 26.3. Quantités de documents incorrectes

Vérifier que la base utilisée est :

```text
local_services_integration_test
```

Des documents supplémentaires ou des modifications manuelles peuvent provoquer des écarts.

Ne pas supprimer automatiquement la base de développement pour résoudre un problème de test.

### 26.4. Échec des scripts de préparation

Examiner les messages retournés par `init-db.js` et `seed-db.js`.

Vérifier notamment :

- La configuration.
- Les validateurs.
- Les index.
- Les conflits éventuels.
- Les codes de sortie.

### 26.5. Échec d'un test géospatial

Vérifier :

- L'existence de l'index `2dsphere`.
- L'ordre des coordonnées GeoJSON.
- Les quantités de prestataires.
- Le rayon utilisé.
- Les critères de filtrage.
- L'état du jeu de données fictives.

### 26.6. Échec d'un test de validation

Examiner le validateur de la collection concernée.

Vérifier que le code d'erreur attendu correspond bien à l'erreur réellement déclenchée.

### 26.7. Échec après une interruption

Une interruption brutale peut laisser des données temporaires dans la base d'intégration.

Identifier précisément les modifications résiduelles avant toute opération corrective.

Éviter les opérations destructives non contrôlées.

## 27. Maintenance et évolution des tests

### 27.1. Ajout d'une fonctionnalité

Lorsqu'une nouvelle fonctionnalité est développée :

1. Identifier les comportements attendus.
2. Identifier les cas d'erreur.
3. Définir les scénarios de test.
4. Préparer les données nécessaires.
5. Écrire les assertions.
6. Vérifier l'isolation des tests.
7. Exécuter les tests localement.
8. Vérifier l'intégration continue.
9. Mettre à jour la documentation.

### 27.2. Modification des schémas

Une modification de validateur doit être accompagnée de vérifications adaptées.

Les données fictives et les tests d'intégration doivent rester compatibles avec le nouveau modèle.

### 27.3. Modification du jeu de données

Les tests actuels reposent sur plusieurs valeurs déterministes.

Une évolution du nombre de prestataires, des professions ou des coordonnées peut nécessiter une adaptation des résultats attendus.

### 27.4. Bonnes pratiques

Les nouveaux tests doivent privilégier :

- Des objectifs clairement identifiés.
- Des assertions explicites.
- Des résultats reproductibles.
- Une préparation contrôlée des données.
- Un nettoyage des modifications temporaires.
- Des noms de test compréhensibles.
- Une séparation entre les environnements.
- Une absence de dépendance inutile à l'ordre des tests.

### 27.5. Validation avant intégration

Avant l'intégration d'une modification dans la branche principale :

```powershell
Set-Location backend

npm run test:all
$testExitCode = $LASTEXITCODE

Set-Location ..

if ($testExitCode -ne 0) {
    throw "Backend tests failed. Integration aborted."
}

git diff --check

if ($LASTEXITCODE -ne 0) {
    throw "Git diff validation failed."
}

git status --short
```

Les résultats du workflow GitHub Actions doivent également être vérifiés.

## 28. Feature 03 — Authentification et autorisation

La Feature 03 ajoute `tests/unit/security.test.js` et `tests/integration/auth-security.test.js`. `npm run test:unit` exécute les tests unitaires ; `npm run test:auth` exécute séquentiellement les suites d'intégration d'authentification afin d'éviter toute concurrence entre les initialisations de la base de tests.

Les scénarios valident notamment les 19 cas Register, les réponses JSON structurées, les JWT, les cookies, CSRF, logout, l'empreinte SHA-256, la rotation transactionnelle, une course de renouvellement, la détection de réutilisation, RBAC et `/api/users/me`.

La documentation détaillée est disponible dans [Authentification et autorisation](authentication.md).

## 29. Limites actuelles et évolutions prévues

La stratégie actuelle couvre les fondations HTTP et MongoDB de ServiceQrib.

Les fonctionnalités suivantes restent à développer ou à renforcer :

- Tests unitaires des futurs services métier.
- Tests des endpoints de gestion des prestataires.
- Tests des opérations de gestion des avis.
- Tests de pagination.
- Tests de validation des paramètres HTTP.
- Tests du frontend React.
- Tests de l'intégration cartographique Leaflet.
- Tests de bout en bout.
- Mesure de la couverture du code.
- Tests de charge et de performance.
- Isolation renforcée des bases de test.
- Vérifications de sécurité plus approfondies.

Ces éléments constituent des perspectives d'évolution et ne sont pas considérés comme implémentés dans la version actuelle.

## 30. Matrice de traçabilité

| Exigence technique | Catégorie de test | État |
|---|---|---|
| Disponibilité du backend | HTTP | Validée |
| Health Check MongoDB | HTTP | Validée |
| Connexion MongoDB réelle | DB-CON | Validée |
| Cinq collections | DB-STR | Validée |
| Validation JSON Schema | DB-STR, DB-VAL | Validée |
| Index MongoDB | DB-STR, DB-UNI | Validée |
| 80 prestataires fictifs | DB-QTY | Validée |
| Distribution géographique | DB-DIST | Validée |
| Distribution professionnelle | DB-DIST | Validée |
| Cohérence des références | DB-REF | Validée |
| Agrégation des évaluations | DB-RAT | Validée |
| Contraintes d'unicité | DB-UNI | Validée |
| Initialisation reproductible | DB-IDEM | Validée |
| Peuplement idempotent | DB-IDEM | Validée |
| Format GeoJSON | GEO | Validée |
| Index 2dsphere | DB-STR, GEO | Validée |
| Recherche avec $near | GEO | Validée |
| Recherche avec $geoNear | GEO | Validée |
| Rayon configurable | GEO | Validée au niveau MongoDB |
| Filtrage multicritère | GEO | Validée au niveau MongoDB |
| Protection du peuplement | DB-SEC | Validée pour les scénarios testés |
| Intégration continue | GitHub Actions | Validée |
| API REST géospatiale | Tests HTTP Feature 05 | Validée localement |
| Authentification | Unitaires et intégration | Validée |
| Interface React et Leaflet | Tests futurs | Planifiée |

Les états de validation concernent les scénarios actuellement implémentés et exécutés.

## 31. Documentation complémentaire

- [Guide des scripts MongoDB](database-scripts.md)
- [Documentation de l'intégration continue](continuous-integration.md)
- [Présentation générale de MongoDB](../database/README.md)
- [Modèle de données](../database/data-model.md)
- [Documentation des index](../database/indexes.md)
- [Documentation des données fictives](../database/seed-data.md)
- [Requêtes géospatiales](../database/geospatial-queries.md)
- [Tests HTTP](../../backend/tests/health.test.js)
- [Tests d'intégration MongoDB](../../backend/tests/integration/database.test.js)
- [Configuration npm](../../backend/package.json)
- [Workflow GitHub Actions](../../.github/workflows/backend-ci.yml)
- [README principal](../../README.md)
- [Authentification et autorisation](authentication.md)

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Features 01, 02 et 03

**Version de référence :** v0.4.0 — Authentication & Authorization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027
