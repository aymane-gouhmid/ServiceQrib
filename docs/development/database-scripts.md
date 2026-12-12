# Guide des scripts MongoDB — ServiceQrib

## 1. Introduction

Ce document constitue un guide technique destiné aux développeurs participant au projet ServiceQrib.

Il présente l'organisation, la configuration, le fonctionnement et les procédures d'utilisation des scripts MongoDB développés dans le cadre du Sprint 02, Feature 02 — Database Initialization.

Les scripts permettent d'automatiser la préparation de la base de données et de disposer d'un environnement de développement reproductible.

La version de référence de cette documentation est la version cible v0.3.0.

## 2. Objectifs de l'automatisation

L'automatisation des opérations MongoDB répond aux objectifs suivants :

- Éviter la création manuelle des collections.
- Centraliser les règles de validation des documents.
- Automatiser la création des index.
- Générer un jeu de données fictives cohérent.
- Faciliter l'installation du projet par un nouveau développeur.
- Réduire les erreurs de configuration.
- Permettre la réexécution des scripts sans duplication des données.
- Préparer les environnements de test.
- Faciliter l'intégration continue.
- Garantir une meilleure maintenabilité du projet.

Les scripts constituent également un moyen de reproduire la structure de la base de données sur différents environnements autorisés.

## 3. Organisation des fichiers

### 3.1. Arborescence

```text
ServiceQrib/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.js
│   │   └── models/
│   │       ├── user.schema.js
│   │       ├── profession.schema.js
│   │       ├── provider.schema.js
│   │       ├── review.schema.js
│   │       └── refresh-token.schema.js
│   ├── tests/
│   │   ├── health.test.js
│   │   └── integration/
│   │       └── database.test.js
│   ├── .env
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
└── docs/
    ├── database/
    └── development/
```

Le fichier `.env` est un fichier local de configuration. Il ne doit pas être ajouté au dépôt Git.

### 3.2. Répartition des responsabilités

| Fichier | Responsabilité |
|---|---|
| `database.js` | Gestion de la connexion MongoDB |
| `user.schema.js` | Validation des utilisateurs |
| `profession.schema.js` | Validation des professions |
| `provider.schema.js` | Validation des prestataires |
| `review.schema.js` | Validation des avis |
| `refresh-token.schema.js` | Validation des jetons de renouvellement |
| `indexes.js` | Définition des index |
| `init-db.js` | Initialisation de la structure MongoDB |
| `seed-db.js` | Peuplement et calcul des évaluations |
| `cities.js` | Référentiel géographique |
| `names.js` | Référentiel des identités fictives |
| `professions.js` | Référentiel des métiers |
| `database.test.js` | Tests d'intégration MongoDB |

Cette séparation permet de modifier les schémas, les index ou les données de référence sans concentrer toute la logique dans un seul fichier.

## 4. Prérequis techniques

### 4.1. Environnement logiciel

| Technologie | Version de référence ou utilisation |
|---|---|
| Node.js | 24.15.0 |
| npm | 11.12.1 |
| MongoDB Server | 9.0.4 |
| MongoDB Shell | Exécution des commandes de vérification |
| MongoDB Compass | Inspection graphique de la base |
| Git | Gestion des versions |
| PowerShell | Exécution locale sous Windows |

Les versions indiquées correspondent à l'environnement utilisé pendant le développement et la validation de cette fonctionnalité.

### 4.2. Vérification des outils

```powershell
node --version
npm --version
mongosh --version
git --version
```

Pour vérifier la version du serveur MongoDB :

```powershell
mongosh --quiet --eval "db.version()"
```

La version de MongoDB Shell peut être différente de celle du serveur MongoDB.

### 4.3. Installation des dépendances

Depuis la racine du projet :

```powershell
Set-Location backend
npm ci
Set-Location ..
```

La commande `npm ci` installe les dépendances à partir du fichier `package-lock.json`.

Elle permet de reproduire les versions enregistrées dans le projet.

Les scripts MongoDB réutilisent les dépendances installées dans le dossier `backend/`.

Aucune installation npm supplémentaire dans le dossier `database/` n'est nécessaire dans l'architecture actuelle.

### 4.4. Dépendances principales

| Dépendance | Utilisation |
|---|---|
| `mongodb` | Communication avec le serveur MongoDB |
| `dotenv` | Chargement des variables d'environnement |
| `node:path` | Résolution des chemins de fichiers |

Le module de gestion des chemins appartient à la bibliothèque standard de Node.js.

Le projet utilise le pilote officiel MongoDB pour Node.js et non Mongoose.

## 5. Configuration des environnements

### 5.1. Fichier de configuration

Le fichier `backend/.env.example` sert de modèle pour la configuration locale.

Si le fichier `.env` n'existe pas encore, il peut être créé avec la commande suivante :

```powershell
Copy-Item backend/.env.example backend/.env
```

Cette commande ne doit pas être utilisée pour écraser une configuration locale existante.

### 5.2. Configuration de développement

```dotenv
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB_NAME=local_services
```

### 5.3. Description des variables

| Variable | Responsabilité |
|---|---|
| `NODE_ENV` | Identification de l'environnement d'exécution |
| `PORT` | Port HTTP du backend Express |
| `MONGODB_URI` | Adresse de connexion au serveur MongoDB |
| `MONGODB_DB_NAME` | Nom de la base de données ciblée |

La variable `PORT` concerne le serveur HTTP. Elle n'est pas nécessaire au fonctionnement des opérations MongoDB elles-mêmes.

### 5.4. Bases utilisées

| Base | Environnement | Utilisation |
|---|---|---|
| `local_services` | development | Développement local |
| `local_services_test` | test | Vérifications manuelles |
| `local_services_integration_test` | test | Tests automatisés |

La séparation des bases limite les interactions accidentelles entre les données de développement et les données de test.

### 5.5. Priorité des variables d'environnement

Les scripts chargent la configuration du fichier `backend/.env` à l'aide de dotenv.

Avec le comportement standard de dotenv, les variables déjà présentes dans l'environnement du processus ne sont pas remplacées automatiquement par les valeurs du fichier `.env`.

Une variable temporairement définie dans PowerShell peut donc modifier la base ciblée.

Avant toute opération, il est important de vérifier la configuration effective.

### 5.6. Protection du fichier .env

Le fichier `.env` est exclu du dépôt Git.

Vérification :

```powershell
git check-ignore -v backend/.env
```

Le fichier `.env.example` peut être versionné, à condition de ne contenir aucune information confidentielle.

Les identifiants, mots de passe et URI contenant des informations sensibles ne doivent pas être ajoutés au dépôt.

## 6. Gestion centralisée de la connexion MongoDB

### 6.1. Présentation

Le fichier `backend/src/config/database.js` centralise la gestion de la connexion au serveur MongoDB.

Il est utilisé par le backend Express et par les scripts de gestion de la base.

Cette organisation évite de dupliquer la logique de connexion dans plusieurs composants.

### 6.2. Fonctions principales

| Fonction | Responsabilité |
|---|---|
| `connectDB()` | Initialiser et retourner la connexion à la base |
| `getDB()` | Récupérer la base déjà initialisée |
| `closeDB()` | Fermer la connexion et réinitialiser les références internes |

### 6.3. Fonctionnement de connectDB()

La fonction `connectDB()` réalise les opérations suivantes :

1. Vérifier si une connexion a déjà été initialisée.
2. Lire les variables de configuration MongoDB.
3. Vérifier la présence des paramètres nécessaires.
4. Créer une instance de `MongoClient`.
5. Établir la connexion au serveur.
6. Sélectionner la base de données configurée.
7. Exécuter une commande `ping`.
8. Conserver et retourner la référence à la base.

La commande `ping` permet de vérifier que le serveur répond avant de poursuivre les opérations.

### 6.4. Fonctionnement de getDB()

La fonction `getDB()` retourne la référence à la base initialisée.

Si aucune base n'a été initialisée, une erreur est déclenchée.

Cette fonction permet aux composants du backend d'utiliser une connexion déjà établie.

### 6.5. Fonctionnement de closeDB()

La fonction `closeDB()` ferme le client MongoDB lorsqu'il existe.

Elle réinitialise également les références internes utilisées par le module de connexion.

Les scripts d'initialisation et de peuplement appellent cette fonction dans un bloc `finally`.

### 6.6. Cycle de vie d'une connexion

```mermaid
flowchart TD
    A[Chargement de la configuration] --> B[connectDB]
    B --> C[Connexion MongoClient]
    C --> D[Verification ping]
    D --> E[Operations MongoDB]
    E --> F[closeDB]
    C -->|Erreur| G[Gestion de l'erreur]
    D -->|Erreur| G
    E -->|Erreur| G
    G --> F
```

Le diagramme représente le principe général du cycle de vie utilisé par les scripts.

Fichier source : [database.js](../../backend/src/config/database.js).

## 7. Script d'initialisation init-db.js

### 7.1. Responsabilité

Le script `init-db.js` prépare la structure de la base de données MongoDB.

Il assure :

- La création des collections absentes.
- L'installation des validateurs.
- La mise à jour des validateurs des collections existantes.
- La création des index nécessaires.
- La fermeture de la connexion après exécution.

Il ne génère pas les utilisateurs, les prestataires ou les avis fictifs.

### 7.2. Chargement de la configuration

Le script localise le dossier `backend/` à partir de son propre emplacement.

Il utilise les mécanismes de résolution de modules de Node.js pour accéder à dotenv, installé dans le backend.

La configuration MongoDB est ensuite chargée depuis `backend/.env`.

Cette approche permet de conserver les scripts dans le dossier `database/scripts/` sans créer un second projet npm.

### 7.3. Importation des validateurs

Le script importe les cinq schémas de validation définis dans `backend/src/models/`.

| Collection | Validateur |
|---|---|
| `users` | `user.schema.js` |
| `professions` | `profession.schema.js` |
| `providers` | `provider.schema.js` |
| `reviews` | `review.schema.js` |
| `refresh_tokens` | `refresh-token.schema.js` |

Chaque validateur repose sur l'opérateur MongoDB `$jsonSchema`.

### 7.4. Détection des collections existantes

Le script récupère la liste des collections présentes dans la base.

Cette information permet de distinguer deux situations :

- La collection n'existe pas encore.
- La collection existe déjà.

Les opérations utilisées dépendent de cette situation.

### 7.5. Création d'une collection

Lorsqu'une collection est absente, le script utilise `createCollection()`.

Exemple illustratif :

```javascript
await db.createCollection(collectionName, {
  validator,
  validationLevel: "strict",
  validationAction: "error"
});
```

Le validateur est associé à la collection dès sa création.

### 7.6. Mise à jour d'une collection existante

Lorsqu'une collection existe déjà, le script utilise la commande MongoDB `collMod`.

Exemple illustratif :

```javascript
await db.command({
  collMod: collectionName,
  validator,
  validationLevel: "strict",
  validationAction: "error"
});
```

Cette commande permet de mettre à jour les règles de validation sans supprimer la collection.

La modification du validateur ne constitue pas une migration automatique des documents existants.

Les documents déjà présents ne sont pas systématiquement réécrits ou corrigés par cette opération.

### 7.7. Configuration de la validation

Les collections utilisent les paramètres suivants :

```javascript
validationLevel: "strict"
validationAction: "error"
```

Le niveau `strict` applique les règles de validation aux insertions et aux mises à jour concernées.

L'action `error` provoque le rejet des opérations qui ne respectent pas les contraintes de validation.

### 7.8. Création des index

Après la préparation des collections, le script charge les définitions centralisées dans `indexes.js`.

Il utilise `createIndexes()` pour installer les index correspondants.

Cette étape permet notamment de préparer les contraintes d'unicité avant le peuplement.

### 7.9. Ordre d'exécution

```mermaid
flowchart TD
    A[Demarrage init-db.js] --> B[Chargement configuration]
    B --> C[Connexion MongoDB]
    C --> D[Liste des collections]
    D --> E{Collection existante}
    E -->|Non| F[createCollection]
    E -->|Oui| G[collMod]
    F --> H{Autres collections}
    G --> H
    H -->|Oui| E
    H -->|Non| I[Creation des index]
    I --> J[Fermeture connexion]
```

Ce diagramme représente le déroulement normal du script.

En cas d'erreur, le script interrompt les opérations restantes et appelle la fonction de fermeture de la connexion.

### 7.10. Exécution

Depuis la racine du projet :

```powershell
node database/scripts/init-db.js
```

### 7.11. Résultat attendu

Après une initialisation réussie, la base contient cinq collections configurées avec leurs validateurs.

| Collection | Index personnalisés | Index total |
|---|---:|---:|
| `users` | 1 | 2 |
| `professions` | 1 | 2 |
| `providers` | 5 | 6 |
| `reviews` | 2 | 3 |
| `refresh_tokens` | 2 | 3 |
| **Total** | **11** | **16** |

Les cinq index supplémentaires correspondent aux index automatiques `_id_`.

### 7.12. Réexécution

Le script peut être exécuté plusieurs fois sur une base correctement initialisée.

Les collections existantes sont conservées.

Les validateurs sont réappliqués et les index correspondants sont assurés.

Une réexécution avec les mêmes définitions ne doit pas créer de collections ou d'index en double.

Cette propriété a été vérifiée sur les environnements locaux de test.

### 7.13. Limites

Le script ne constitue pas un système complet de migration de base de données.

Il ne réalise pas automatiquement :

- La suppression des anciens index devenus inutiles.
- La transformation des documents existants.
- La résolution des conflits d'index.
- La correction des données incompatibles.
- La sauvegarde préalable des données.
- Le retour automatique à une version antérieure.

Une modification incompatible d'un index existant peut provoquer une erreur et nécessiter une migration spécifique.

Fichier source : [init-db.js](../../database/scripts/init-db.js).

## 8. Module de définition des index

### 8.1. Présentation

Le fichier `indexes.js` centralise les définitions des index MongoDB.

Il ne constitue pas un script autonome d'initialisation.

Il exporte les définitions utilisées par `init-db.js` et par les tests d'intégration.

### 8.2. Index définis

| Collection | Nom de l'index | Type |
|---|---|---|
| users | `idx_users_email` | Unique |
| professions | `idx_professions_slug` | Unique |
| providers | `idx_providers_user_id` | Unique |
| providers | `idx_providers_profession_availability` | Composé |
| providers | `idx_providers_rating` | Simple |
| providers | `idx_providers_city` | Simple |
| providers | `idx_providers_location` | 2dsphere |
| reviews | `idx_reviews_provider_date` | Composé |
| reviews | `idx_reviews_provider_client` | Composé unique |
| refresh_tokens | `idx_refresh_tokens_hash` | Unique |
| refresh_tokens | `idx_refresh_tokens_family` | Simple |

### 8.3. Avantages de la centralisation

La centralisation des index facilite :

- La lecture de la stratégie d'indexation.
- La maintenance des définitions.
- L'installation automatique.
- La comparaison entre les index attendus et les index réellement présents.
- La validation automatisée.

Le détail des champs et des objectifs de chaque index est présenté dans la [documentation des index](../database/indexes.md).

### 8.4. Gestion des évolutions

Lorsqu'un nouvel index est nécessaire, sa définition doit être ajoutée dans le module centralisé.

La modification doit ensuite être accompagnée de vérifications adaptées.

La suppression ou la modification incompatible d'un index existant nécessite une procédure explicite.

Fichier source : [indexes.js](../../database/scripts/indexes.js).

## 9. Script de peuplement seed-db.js

### 9.1. Responsabilité

Le script `seed-db.js` génère et insère les données fictives nécessaires au développement et aux tests de ServiceQrib.

Il exploite les référentiels définis dans le dossier `database/data/`.

### 9.2. Constantes principales

| Constante | Valeur |
|---|---|
| `PROVIDER_COUNT` | 80 |
| `CLIENT_COUNT` | 20 |
| `ADMIN_COUNT` | 1 |
| `SEED_DOMAIN` | serviceqrib.test |
| `SEED_PASSWORD_HASH` | !SEED_ACCOUNT_DISABLED! |

Ces valeurs permettent de centraliser certains paramètres du jeu de données.

### 9.3. Fonctions de génération

| Fonction | Responsabilité |
|---|---|
| `generateIdentity()` | Générer les identités fictives |
| `generateEmail()` | Construire les adresses électroniques fictives |
| `generateUsers()` | Générer les comptes utilisateurs |
| `generateLocation()` | Calculer les positions GeoJSON |
| `generateProviders()` | Générer les profils prestataires |
| `generateReviews()` | Générer les avis fictifs |

La génération repose sur des règles déterministes.

Les valeurs métier sont reproductibles à partir des mêmes référentiels et des mêmes indices.

### 9.4. Fonctions de peuplement

| Fonction | Responsabilité |
|---|---|
| `seedProfessions()` | Insérer les professions absentes |
| `seedUsers()` | Insérer les utilisateurs absents |
| `seedProviders()` | Insérer les profils prestataires absents |
| `seedReviews()` | Insérer les avis absents |
| `updateProviderRatings()` | Recalculer les évaluations agrégées |

### 9.5. Fonction principale

La fonction `seedDatabase()` coordonne les différentes opérations.

Elle vérifie l'environnement avant la connexion, puis exécute les fonctions de peuplement dans un ordre respectant les dépendances entre les collections.

### 9.6. Ordre des opérations

```mermaid
flowchart TD
    A[Demarrage seed-db.js] --> B[validateSeedEnvironment]
    B --> C{Configuration autorisee}
    C -->|Non| D[Erreur et code de sortie 1]
    C -->|Oui| E[Connexion MongoDB]
    E --> F[seedProfessions]
    F --> G[seedUsers]
    G --> H[seedProviders]
    H --> I[seedReviews]
    I --> J[updateProviderRatings]
    J --> K[Fermeture connexion]
```

Les professions et les utilisateurs doivent être disponibles avant la génération des profils prestataires.

Les prestataires et les clients doivent être disponibles avant la génération des avis.

### 9.7. Exécution

Depuis la racine du projet :

```powershell
node database/scripts/seed-db.js
```

Il est recommandé d'exécuter le script d'initialisation avant le script de peuplement.

### 9.8. Résultat de la première exécution

Sur une base vide correctement initialisée :

| Collection | Documents insérés |
|---|---:|
| `professions` | 10 |
| `users` | 101 |
| `providers` | 80 |
| `reviews` | 234 |
| `refresh_tokens` | 0 |
| **Total** | **425** |

Les évaluations de 67 prestataires sont également actualisées.

La collection `refresh_tokens` reste vide, car le système d'authentification n'est pas encore implémenté.

### 9.9. Résultat d'une réexécution

Sur le même jeu de données, sans modification intermédiaire :

```text
Professions: 0 inserted, 10 already existing
Users: 0 inserted, 101 already existing
Providers: 0 inserted, 80 already existing
Reviews: 0 inserted, 234 already existing
Ratings: 0 providers updated
```

Ces résultats ont été observés pendant les vérifications locales.

Le détail des algorithmes est présenté dans la [documentation des données fictives](../database/seed-data.md).

Fichier source : [seed-db.js](../../database/scripts/seed-db.js).

## 10. Mécanismes d'idempotence

### 10.1. Principe

L'idempotence permet de répéter une opération sans produire de modifications supplémentaires lorsque les conditions initiales restent identiques.

Elle facilite la préparation des environnements de développement et de test.

### 10.2. Initialisation de la structure

Le script `init-db.js` distingue les collections existantes des collections absentes.

Il utilise :

- `createCollection()` pour les nouvelles collections.
- `collMod` pour les collections existantes.
- `createIndexes()` pour assurer les index définis.

### 10.3. Peuplement des documents

Le script `seed-db.js` utilise des opérations d'insertion conditionnelle.

Exemple de principe :

```javascript
{
  updateOne: {
    filter: {
      email: user.email
    },
    update: {
      $setOnInsert: user
    },
    upsert: true
  }
}
```

L'option `upsert` permet de créer un document lorsque le filtre ne trouve aucun document correspondant.

L'opérateur `$setOnInsert` applique les valeurs uniquement lors de l'insertion.

Les opérations sont regroupées avec `bulkWrite()`.

### 10.4. Clés d'identification

| Collection | Clé utilisée pour le peuplement |
|---|---|
| `professions` | `slug` |
| `users` | `email` |
| `providers` | `userId` |
| `reviews` | `providerId` et `clientId` |

Les index uniques correspondants renforcent la protection contre les doublons.

### 10.5. Mise à jour conditionnelle des évaluations

Les évaluations sont calculées à partir des avis publiés.

Les profils sont mis à jour uniquement lorsque la moyenne ou le nombre d'avis diffère des valeurs enregistrées.

Ce mécanisme évite notamment de modifier inutilement le champ `updatedAt`.

### 10.6. Vérification expérimentale

Une comparaison des documents avant et après réexécution des deux scripts a été effectuée sur la base de test.

Les documents ont été triés et sérialisés au format Extended JSON.

La comparaison a confirmé l'égalité des représentations observées.

Les tests automatisés vérifient également la stabilité des documents et de la structure de la base.

### 10.7. Limites

L'idempotence observée concerne les scénarios testés et les mêmes définitions de données.

Le script ne restaure pas automatiquement les documents modifiés à leurs valeurs initiales.

Il ne supprime pas les données supplémentaires ajoutées manuellement.

Il ne garantit pas non plus une exécution atomique de l'ensemble des opérations.

## 11. Sécurité des scripts

### 11.1. Protection du peuplement

Le script `seed-db.js` utilise la fonction `validateSeedEnvironment()` avant la connexion MongoDB.

Cette fonction vérifie :

- L'environnement d'exécution.
- Le nom de la base.
- L'adresse du serveur MongoDB.

### 11.2. Correspondances autorisées

| NODE_ENV | MONGODB_DB_NAME | Autorisation |
|---|---|---|
| development | local_services | Oui |
| test | local_services_test | Oui |
| test | local_services_integration_test | Oui |
| test | local_services | Non |
| development | local_services_test | Non |
| production | Toute base | Non |

### 11.3. URI autorisées

```text
mongodb://127.0.0.1:27017
mongodb://localhost:27017
```

Le contrôle repose sur une liste explicite d'URI autorisées.

Les autres valeurs sont refusées.

### 11.4. Comptes fictifs

Les comptes générés utilisent des adresses électroniques du domaine `serviceqrib.test`.

Le champ `passwordHash` contient une valeur sentinelle :

```text
!SEED_ACCOUNT_DISABLED!
```

Cette valeur ne représente pas une empreinte de mot de passe valide.

Le futur système d'authentification devra explicitement empêcher l'authentification de ces comptes.

### 11.5. Protection des données existantes

Le script de peuplement ne contient pas de procédure générale de suppression des collections.

Il utilise des opérations conditionnelles afin de conserver les documents existants correspondant aux clés de recherche.

Cependant, il peut actualiser les évaluations agrégées des prestataires concernés.

Il ne constitue donc pas un outil de sauvegarde ou de restauration.

### 11.6. Limites de sécurité

Le script `init-db.js` ne possède pas le même contrôle indépendant des environnements que `seed-db.js`.

Il est indispensable de vérifier la configuration avant son exécution.

Les restrictions du script de peuplement ne remplacent pas :

- L'authentification MongoDB.
- Les autorisations d'accès à la base.
- La configuration réseau.
- La protection des informations confidentielles.
- Les sauvegardes.
- Les mécanismes de sécurité nécessaires en production.

L'instance MongoDB locale utilisée pendant le développement ne dispose pas encore d'un contrôle d'accès activé.

Cette configuration ne doit pas être exposée publiquement.

## 12. Gestion des erreurs

### 12.1. Structure générale

Les scripts utilisent une structure de gestion des erreurs reposant sur `try`, `catch` et `finally`.

Exemple simplifié :

```javascript
async function executeScript() {
  try {
    const db = await connectDB();

    // Operations MongoDB
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
```

Cet exemple présente le principe général et ne constitue pas une reproduction intégrale des scripts.

### 12.2. Bloc try

Le bloc `try` contient les opérations principales :

- Vérification de la configuration lorsque nécessaire.
- Connexion à MongoDB.
- Exécution des opérations.
- Affichage des résultats.

### 12.3. Bloc catch

Le bloc `catch` intercepte les erreurs rencontrées pendant l'exécution.

Il permet d'afficher un message et de définir un code de sortie indiquant un échec.

### 12.4. Bloc finally

Le bloc `finally` appelle la fonction de fermeture de la connexion.

Il est exécuté après le traitement normal ou après une erreur interceptée.

Il ne garantit pas la fermeture normale de la connexion en cas d'arrêt brutal du processus ou du système.

### 12.5. Codes de sortie

| Code | Signification |
|---|---|
| 0 | Exécution terminée sans erreur signalée |
| 1 | Erreur signalée par le script |

Dans PowerShell, le code de sortie peut être consulté immédiatement après l'exécution :

```powershell
$LASTEXITCODE
```

### 12.6. Utilisation dans l'intégration continue

Les codes de sortie permettent aux tests automatisés et aux workflows GitHub Actions de détecter les échecs.

Un script qui signale un échec ne doit pas être considéré comme une initialisation réussie.

## 13. Procédure de préparation d'un environnement local

### 13.1. Vérification du dépôt

Depuis la racine du projet :

```powershell
git branch --show-current
git status --short
```

Ces commandes permettent d'identifier la branche active et les modifications locales.

### 13.2. Installation des dépendances

```powershell
Set-Location backend
npm ci
Set-Location ..
```

### 13.3. Configuration

Vérifier que `backend/.env` existe et contient une configuration adaptée au développement local.

La base attendue est `local_services`.

### 13.4. Vérification du service MongoDB

Sous Windows, lorsque MongoDB est installé comme service nommé MongoDB :

```powershell
Get-Service MongoDB
```

Si le service est arrêté :

```powershell
Start-Service MongoDB
```

Le démarrage du service peut nécessiter des droits administrateur.

### 13.5. Vérification de la disponibilité du serveur

```powershell
mongosh --quiet --eval "db.adminCommand({ ping: 1 })"
```

Une réponse contenant `ok: 1` indique que le serveur répond à la commande.

### 13.6. Initialisation

```powershell
node database/scripts/init-db.js
$LASTEXITCODE
```

Vérifier que le code de sortie est égal à zéro avant de poursuivre.

### 13.7. Peuplement

```powershell
node database/scripts/seed-db.js
$LASTEXITCODE
```

Vérifier les quantités affichées et le nom de la base utilisée.

### 13.8. Vérification dans MongoDB Shell

```powershell
mongosh
```

Puis :

```javascript
use local_services
```

```javascript
db.getCollectionNames()
```

```javascript
db.providers.countDocuments({})
```

Le résultat attendu pour les prestataires est 80 sur le jeu de données initial.

### 13.9. Démarrage du backend

Depuis la racine du projet :

```powershell
Set-Location backend
npm run dev
```

Le serveur Express utilise la connexion MongoDB configurée.

L'initialisation et le peuplement ne sont pas exécutés automatiquement à chaque démarrage du serveur.

### 13.10. Vérification de l'état du backend

Depuis un second terminal PowerShell :

```powershell
Invoke-RestMethod http://localhost:5000/api/health
```

Lorsque le backend et MongoDB fonctionnent correctement, l'endpoint doit retourner un état de santé positif.

Cet endpoint vérifie la disponibilité de MongoDB, mais ne garantit pas à lui seul que toutes les collections et données attendues sont présentes.

## 14. Préparation d'un environnement de test manuel

### 14.1. Objectif

La base `local_services_test` permet de réaliser des vérifications manuelles sans modifier les données de développement.

### 14.2. Configuration temporaire

Dans une session PowerShell dédiée :

```powershell
$env:NODE_ENV = "test"
$env:MONGODB_DB_NAME = "local_services_test"
$env:MONGODB_URI = "mongodb://127.0.0.1:27017"
```

Ces variables sont transmises aux processus Node.js lancés depuis cette session.

### 14.3. Initialisation

```powershell
node database/scripts/init-db.js
$LASTEXITCODE
```

### 14.4. Peuplement

```powershell
node database/scripts/seed-db.js
$LASTEXITCODE
```

### 14.5. Vérification

```powershell
mongosh
```

Puis :

```javascript
use local_services_test
```

```javascript
db.providers.countDocuments({})
```

La base de développement et la base de test doivent rester distinctes.

### 14.6. Retour à la configuration normale

Quitter la session PowerShell dédiée constitue une manière simple de supprimer les variables temporaires de cette session.

Si les variables ont été créées uniquement pour cette procédure, elles peuvent également être supprimées explicitement :

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
Remove-Item Env:MONGODB_DB_NAME -ErrorAction SilentlyContinue
Remove-Item Env:MONGODB_URI -ErrorAction SilentlyContinue
```

Si des valeurs existaient avant la procédure, elles doivent être restaurées plutôt que supprimées.

## 15. Intégration avec les tests automatisés

### 15.1. Base dédiée

Les tests d'intégration utilisent exclusivement la base prévue à cet effet :

```text
local_services_integration_test
```

### 15.2. Préparation automatique

Le fichier `database.test.js` exécute automatiquement les scripts `init-db.js` et `seed-db.js` avant les vérifications.

Les scripts sont lancés dans des processus Node.js distincts.

Les variables d'environnement nécessaires sont fournies explicitement aux processus.

### 15.3. Vérifications réalisées

Les tests couvrent notamment :

- La connexion à MongoDB.
- La présence des collections.
- Les validateurs.
- Les index.
- Les quantités de documents.
- Les relations entre collections.
- La cohérence des évaluations.
- Le rejet des documents invalides.
- Les contraintes d'unicité.
- L'idempotence des scripts.
- Les recherches géospatiales.
- Les restrictions de sécurité du peuplement.

### 15.4. Exécution

Depuis le dossier `backend/` :

```powershell
npm run test:integration
```

Pour exécuter les tests HTTP et MongoDB :

```powershell
npm run test:all
```

La validation locale de référence a obtenu 41 tests d'intégration et 4 tests HTTP réussis, soit 45 tests au total.

### 15.5. Limites de l'isolation

Les tests utilisent une base dédiée, mais ne suppriment pas systématiquement l'intégralité de cette base avant chaque exécution.

Ils reposent sur l'initialisation idempotente et sur le nettoyage des modifications temporaires effectuées pendant les tests.

Il est recommandé de ne pas utiliser cette base pour des modifications manuelles indépendantes.

Les exécutions concurrentes de plusieurs suites utilisant cette même base doivent être évitées.

## 16. Vérification de la base après exécution

### 16.1. Quantités de documents

Dans MongoDB Shell, après sélection de la base appropriée :

```javascript
db.getCollectionNames().sort().map(name => ({
  collection: name,
  documents: db.getCollection(name).countDocuments({})
}))
```

### 16.2. Nombre total de documents

```javascript
db.getCollectionNames().reduce(
  (total, name) =>
    total + db.getCollection(name).countDocuments({}),
  0
)
```

Résultat attendu sur le jeu de données initial :

```text
425
```

### 16.3. Nombre total d'index

```javascript
db.getCollectionNames().reduce(
  (total, name) =>
    total + db.getCollection(name).getIndexes().length,
  0
)
```

Résultat attendu :

```text
16
```

### 16.4. Vérification des validateurs

```javascript
db.getCollectionInfos().map(collection => ({
  collection: collection.name,
  validationLevel: collection.options.validationLevel,
  validationAction: collection.options.validationAction,
  hasJsonSchema: Boolean(
    collection.options.validator?.$jsonSchema
  )
}))
```

Les cinq collections doivent disposer d'un validateur `$jsonSchema`, avec le niveau `strict` et l'action `error`.

### 16.5. Vérification de l'index géospatial

```javascript
db.providers.getIndexes().find(
  index => index.name === "idx_providers_location"
)
```

La définition doit contenir :

```javascript
key: {
  location: "2dsphere"
}
```

### 16.6. Vérification des évaluations

```javascript
db.providers.countDocuments({
  "rating.count": { $gt: 0 }
})
```

Résultat attendu :

```text
67
```

```javascript
db.providers.countDocuments({
  "rating.count": 0,
  "rating.average": null
})
```

Résultat attendu :

```text
13
```

Ces quantités correspondent au jeu de données initial et peuvent évoluer après des modifications métier.

## 17. Résolution des problèmes courants

### 17.1. Erreur de connexion MongoDB

Exemple :

```text
ECONNREFUSED 127.0.0.1:27017
```

Causes possibles :

- Serveur MongoDB arrêté.
- Port incorrect.
- URI incorrecte.
- Configuration réseau incompatible.

Vérifications :

```powershell
Get-Service MongoDB
mongosh --quiet --eval "db.adminCommand({ ping: 1 })"
```

### 17.2. Dépendance introuvable

Exemple :

```text
Cannot find module
```

Vérifier que les dépendances du backend sont installées :

```powershell
Set-Location backend
npm ci
Set-Location ..
```

Il n'est pas nécessaire de créer un nouveau fichier `package.json` dans `database/`.

### 17.3. Configuration de peuplement refusée

Messages possibles :

```text
Seeding is only allowed in development or test environments
```

```text
Seeding is not allowed for this database
```

```text
Seeding is only allowed on the configured local MongoDB server
```

Vérifier la correspondance entre `NODE_ENV`, `MONGODB_DB_NAME` et `MONGODB_URI`.

Ne pas supprimer les protections du script pour contourner une erreur de configuration.

### 17.4. Erreur de validation MongoDB

Code d'erreur :

```text
121
```

Ce code peut indiquer qu'un document ne respecte pas les contraintes de validation de sa collection.

Vérifier :

- Les champs obligatoires.
- Les types BSON.
- Les valeurs autorisées.
- Les intervalles numériques.
- Les contraintes des sous-documents.

### 17.5. Erreur de duplication

Code d'erreur :

```text
11000
```

Cette erreur peut être provoquée par une violation d'un index unique.

Vérifier le nom de l'index indiqué dans le message et les valeurs déjà présentes dans la collection.

La suppression d'un index unique ne doit pas être utilisée comme solution automatique à un conflit de données.

### 17.6. Conflit de définition d'index

Un index existant peut posséder une définition incompatible avec celle attendue par le script.

Dans cette situation :

1. Identifier l'index concerné.
2. Examiner sa définition actuelle.
3. Comparer avec `indexes.js`.
4. Déterminer une procédure de migration adaptée.
5. Vérifier les conséquences avant toute suppression ou recréation.

### 17.7. Quantités différentes des valeurs attendues

Des quantités différentes peuvent résulter :

- De données supplémentaires.
- De modifications manuelles.
- D'un peuplement interrompu.
- D'une mauvaise base sélectionnée.
- D'une évolution des référentiels.

Les scripts ne suppriment pas automatiquement les documents supplémentaires.

Il convient d'identifier la cause avant d'entreprendre une opération corrective.

### 17.8. Erreur de chemin de fichier

Les commandes documentées sont généralement exécutées depuis la racine du projet.

Vérifier le dossier courant :

```powershell
Get-Location
```

Puis vérifier la présence du script :

```powershell
Test-Path database/scripts/init-db.js
Test-Path database/scripts/seed-db.js
```

## 18. Maintenance et évolution des scripts

### 18.1. Modification d'un validateur

Lorsqu'un schéma doit évoluer :

1. Identifier la collection concernée.
2. Modifier le fichier de validation correspondant.
3. Étudier la compatibilité avec les documents existants.
4. Adapter les données fictives si nécessaire.
5. Mettre à jour les tests.
6. Exécuter les vérifications sur une base de test.
7. Documenter les changements.

### 18.2. Modification d'un index

Toute évolution des index doit être centralisée dans `indexes.js`.

Les conséquences sur les requêtes, les contraintes d'unicité et les documents existants doivent être étudiées.

Les changements incompatibles peuvent nécessiter une migration spécifique.

### 18.3. Modification du jeu de données

Les référentiels peuvent être modifiés dans `database/data/`.

Cependant, les scripts utilisent des insertions conditionnelles.

Une modification des référentiels ne remplace donc pas automatiquement toutes les données existantes.

Les tests reposant sur des quantités ou des résultats déterministes doivent être adaptés lorsque le jeu de données évolue.

### 18.4. Vérification syntaxique

Depuis la racine du projet :

```powershell
node --check database/scripts/init-db.js
node --check database/scripts/seed-db.js
node --check database/scripts/indexes.js
```

La commande `node --check` vérifie la syntaxe JavaScript sans exécuter le script.

Elle ne vérifie pas la disponibilité de MongoDB ni le comportement fonctionnel.

### 18.5. Validation avant intégration

Après modification des scripts :

```powershell
Set-Location backend
npm run test:all
Set-Location ..
```

Puis :

```powershell
git diff --check
git status --short
```

Les nouveaux fichiers doivent également être pris en compte dans les vérifications Git.

Les modifications doivent être validées sur une branche de développement avant leur intégration dans la branche principale.

## 19. Limites et améliorations futures

Les scripts actuels répondent aux besoins d'initialisation et de peuplement de la version v0.3.0 en préparation.

Plusieurs améliorations pourront être étudiées ultérieurement :

- Mise en place d'un système de migrations versionnées.
- Renforcement des restrictions du script d'initialisation.
- Gestion plus complète des conflits avec les données existantes.
- Ajout de mécanismes de sauvegarde.
- Adaptation à Docker Compose.
- Configuration MongoDB sécurisée.
- Gestion des environnements de déploiement.
- Génération de jeux de données volumineux.
- Tests de performance.
- Amélioration des mécanismes d'isolation des tests.
- Mise en place de procédures de restauration contrôlées.

Ces améliorations ne sont pas considérées comme implémentées dans la version actuelle.

## 20. Référence rapide des commandes

Les commandes suivantes sont exécutées depuis la racine du projet, sauf indication contraire.

| Objectif | Commande |
|---|---|
| Vérifier Node.js | `node --version` |
| Vérifier npm | `npm --version` |
| Vérifier MongoDB Shell | `mongosh --version` |
| Vérifier le service MongoDB | `Get-Service MongoDB` |
| Initialiser la base | `node database/scripts/init-db.js` |
| Peupler la base | `node database/scripts/seed-db.js` |
| Vérifier la syntaxe de l'initialisation | `node --check database/scripts/init-db.js` |
| Vérifier la syntaxe du peuplement | `node --check database/scripts/seed-db.js` |
| Ouvrir MongoDB Shell | `mongosh` |
| Vérifier le code de sortie | `$LASTEXITCODE` |
| Vérifier les modifications Git | `git diff --check` |

Commandes à exécuter depuis le dossier `backend/` :

| Objectif | Commande |
|---|---|
| Installer les dépendances | `npm ci` |
| Démarrer le backend | `npm start` |
| Démarrer en mode développement | `npm run dev` |
| Exécuter les tests HTTP | `npm test` |
| Exécuter les tests MongoDB | `npm run test:integration` |
| Exécuter tous les tests | `npm run test:all` |

## 21. Documentation complémentaire

- [Présentation générale de MongoDB](../database/README.md)
- [Modèle de données](../database/data-model.md)
- [Documentation des index](../database/indexes.md)
- [Documentation des données fictives](../database/seed-data.md)
- [Requêtes géospatiales](../database/geospatial-queries.md)
- [Documentation des tests automatisés](testing.md)
- [Documentation de l'intégration continue](continuous-integration.md)
- [Module de connexion MongoDB](../../backend/src/config/database.js)
- [Script d'initialisation](../../database/scripts/init-db.js)
- [Définition des index](../../database/scripts/indexes.js)
- [Script de peuplement](../../database/scripts/seed-db.js)
- [README principal](../../README.md)

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Feature 02

**Version cible :** v0.3.0 — Database Initialization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027