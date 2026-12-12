# Documentation de l'intégration continue — ServiceQrib

## 1. Introduction

L'intégration continue constitue une pratique essentielle du développement logiciel moderne.

Dans le projet ServiceQrib, GitHub Actions est utilisé pour automatiser les vérifications du backend et détecter les régressions introduites par les modifications du code source.

Une première version du pipeline a été mise en place pendant la Feature 01 — Backend Foundation.

Pendant la Feature 02 — Database Initialization, le pipeline a été enrichi afin d'exécuter les tests d'intégration sur une véritable instance MongoDB.

Cette documentation présente l'architecture, la configuration, le fonctionnement, les résultats et les limites du système d'intégration continue.

La version de référence est la version v0.3.0 — Database Initialization.

## 2. Objectifs de l'intégration continue

Le pipeline d'intégration continue répond aux objectifs suivants :

- Automatiser les vérifications du backend.
- Détecter rapidement les régressions.
- Vérifier les modifications apportées sur les branches de développement.
- Reproduire un environnement d'exécution indépendant du poste du développeur.
- Installer les dépendances de manière reproductible.
- Exécuter automatiquement les tests HTTP.
- Exécuter les tests d'intégration MongoDB.
- Vérifier les fonctionnalités spécifiques à MongoDB.
- Identifier certaines vulnérabilités des dépendances.
- Faciliter la validation des Pull Requests.
- Améliorer la qualité et la maintenabilité du projet.
- Préparer les futures étapes d'automatisation du déploiement.

L'intégration continue complète les vérifications locales réalisées par les développeurs.

Elle ne remplace pas la revue du code ni la validation fonctionnelle manuelle.

## 3. Concepts fondamentaux

### 3.1. Intégration continue

L'intégration continue, ou Continuous Integration (CI), consiste à vérifier régulièrement les modifications apportées au code source.

Chaque modification soumise au dépôt peut déclencher automatiquement une série de vérifications.

Ces vérifications permettent d'identifier rapidement les problèmes avant leur propagation dans le projet.

### 3.2. Livraison continue

La livraison continue, ou Continuous Delivery, consiste à préparer automatiquement une application afin qu'elle puisse être livrée dans un environnement cible.

Elle peut comprendre :

- La compilation de l'application.
- La création d'artefacts.
- La construction d'images Docker.
- La préparation d'une version déployable.
- Des validations supplémentaires.

### 3.3. Déploiement continu

Le déploiement continu, ou Continuous Deployment, consiste à déployer automatiquement les modifications ayant réussi les vérifications nécessaires.

Il implique généralement des environnements de déploiement, des mécanismes de sécurité et des procédures de retour arrière.

### 3.4. Périmètre actuel de ServiceQrib

| Pratique | État actuel |
|---|---|
| Continuous Integration | Implémentée |
| Tests automatisés | Implémentés |
| Audit des dépendances | Implémenté |
| Continuous Delivery | Non implémentée |
| Continuous Deployment | Non implémenté |
| Déploiement en production | Non implémenté |

Le workflow actuel constitue un pipeline CI.

Il ne doit pas être présenté comme un système CI/CD complet avec déploiement automatique.

## 4. Technologies utilisées

| Technologie | Responsabilité |
|---|---|
| Git | Gestion des versions |
| GitHub | Hébergement du dépôt |
| GitHub Actions | Automatisation des vérifications |
| YAML | Configuration du workflow |
| Ubuntu | Environnement d'exécution du runner |
| Node.js 24 | Exécution du backend et des tests |
| npm | Installation des dépendances et commandes |
| Docker | Exécution du service MongoDB |
| MongoDB 9.0.4 | Base de données réelle pour les tests |
| Node.js Test Runner | Exécution des tests automatisés |
| Supertest | Tests HTTP |
| npm audit | Audit des dépendances |

L'utilisation de Docker dans GitHub Actions concerne actuellement le service MongoDB.

Elle ne signifie pas que l'ensemble de l'application ServiceQrib est déjà conteneurisé.

## 5. Organisation des fichiers

### 5.1. Arborescence

```text
ServiceQrib/
├── .github/
│   └── workflows/
│       └── backend-ci.yml
├── backend/
│   ├── src/
│   ├── tests/
│   │   ├── health.test.js
│   │   └── integration/
│   │       └── database.test.js
│   ├── package.json
│   └── package-lock.json
├── database/
│   ├── data/
│   └── scripts/
│       ├── indexes.js
│       ├── init-db.js
│       └── seed-db.js
└── docs/
    └── development/
        ├── database-scripts.md
        ├── testing.md
        └── continuous-integration.md
```

### 5.2. Fichier principal

Le workflow est défini dans :

```text
.github/workflows/backend-ci.yml
```

GitHub Actions détecte les fichiers de workflow présents dans le dossier `.github/workflows/`.

### 5.3. Dépendances du workflow

Le workflow utilise indirectement :

- Le code source du backend.
- Les fichiers de configuration npm.
- Les tests HTTP.
- Les tests d'intégration MongoDB.
- Les schémas de validation.
- Les définitions des index.
- Les scripts d'initialisation et de peuplement.
- Les référentiels de données fictives.

Une modification de ces composants peut influencer les résultats du pipeline.

## 6. Architecture générale du pipeline

```mermaid
flowchart TD
    A[Modification du code] --> B[Git push ou Pull Request]
    B --> C[GitHub Actions]
    C --> D[Runner Ubuntu]
    D --> E[Initialisation du service MongoDB]
    E --> F[Verification Health Check MongoDB]
    F --> G[Checkout du depot]
    G --> H[Configuration Node.js 24]
    H --> I[npm ci]
    I --> J[Tests HTTP]
    J --> K[Tests integration MongoDB]
    K --> L[npm audit]
    L --> M[Resultat du workflow]
```

Ce diagramme représente le déroulement normal du pipeline.

Lorsqu'une étape obligatoire échoue, les étapes suivantes sont normalement ignorées et le job est signalé en échec.

Les opérations de nettoyage gérées par GitHub Actions peuvent néanmoins être exécutées après un échec.

## 7. Configuration complète du workflow

Le fichier `backend-ci.yml` utilise la configuration suivante :

```yaml
name: Backend CI

on:
  push:
    branches:
      - main
      - "feature/**"

  pull_request:
    branches:
      - main

permissions:
  contents: read

jobs:
  backend-tests:
    name: Backend Tests
    runs-on: ubuntu-latest

    services:
      mongodb:
        image: mongo:9.0.4
        ports:
          - 27017:27017
        options: >-
          --health-cmd "mongosh --quiet --eval \"db.adminCommand('ping')\""
          --health-interval 10s
          --health-timeout 5s
          --health-retries 10
          --health-start-period 20s

    defaults:
      run:
        working-directory: backend

    steps:
      - name: Checkout repository
        uses: actions/checkout@v7

      - name: Setup Node.js
        uses: actions/setup-node@v7
        with:
          node-version: "24"
          cache: npm
          cache-dependency-path: backend/package-lock.json

      - name: Install dependencies
        run: npm ci

      - name: Run all backend tests
        run: npm run test:all

      - name: Security audit
        run: npm audit --audit-level=high
```

Cette configuration correspond au workflow mis en place pendant la Feature 02.

Les sections suivantes expliquent les responsabilités de chaque composant.

Fichier source : [backend-ci.yml](../../.github/workflows/backend-ci.yml).

## 8. Déclenchement automatique du workflow

### 8.1. Nom du workflow

```yaml
name: Backend CI
```

Cette propriété définit le nom affiché dans l'onglet Actions du dépôt GitHub.

### 8.2. Déclenchement sur push

```yaml
on:
  push:
    branches:
      - main
      - "feature/**"
```

Le workflow est déclenché lorsqu'un push est effectué sur :

- La branche `main`.
- Une branche correspondant au motif `feature/**`.

Exemples de branches concernées :

```text
main
feature/mongodb-connection
feature/database-initialization
feature/authentication
```

La branche `feature/authentication` est présentée comme un exemple de future branche de développement.

### 8.3. Déclenchement sur Pull Request

```yaml
pull_request:
  branches:
    - main
```

Le workflow est également déclenché pour les événements de Pull Request pris en charge par défaut lorsque la branche cible est `main`.

Cette configuration permet de vérifier les modifications proposées avant leur intégration.

### 8.4. Tableau des déclencheurs

| Événement | Branche concernée | Déclenchement |
|---|---|---|
| Push | main | Oui |
| Push | feature/database-initialization | Oui |
| Push | feature/authentication | Oui |
| Push | documentation | Non |
| Pull Request | Destination main | Oui |
| Pull Request | Destination autre que main | Non |
| Push d'un tag | v0.3.0 | Non |
| Déclenchement manuel | workflow_dispatch | Non configuré |

### 8.5. Absence de filtres de chemins

Le workflow ne possède pas actuellement de filtre `paths` ou `paths-ignore`.

Une modification limitée à la documentation peut donc déclencher les tests lorsqu'elle est poussée sur une branche concernée.

Ce comportement permet de conserver une configuration simple et de vérifier systématiquement l'état du backend.

Il pourra être optimisé ultérieurement.

### 8.6. Exécutions multiples

Lorsqu'une branche feature possède une Pull Request ouverte vers `main`, un nouveau push peut déclencher à la fois un workflow associé au push et un workflow associé à la Pull Request.

Aucune stratégie spécifique d'annulation des exécutions précédentes n'est actuellement configurée.

## 9. Gestion des permissions

### 9.1. Configuration

```yaml
permissions:
  contents: read
```

Cette configuration limite les permissions du jeton automatique `GITHUB_TOKEN` concernant le contenu du dépôt.

Le workflow dispose d'un accès en lecture au contenu nécessaire à son exécution.

### 9.2. Principe du moindre privilège

Le principe du moindre privilège consiste à accorder uniquement les permissions nécessaires à une opération.

Le pipeline actuel doit notamment pouvoir récupérer le code source du dépôt.

Il n'a pas besoin de modifier les fichiers du dépôt ni de publier automatiquement des versions.

### 9.3. Opérations non prévues

Le workflow ne contient pas de procédure permettant de :

- Pousser automatiquement des commits.
- Modifier la branche principale.
- Créer automatiquement des tags.
- Publier automatiquement des GitHub Releases.
- Déployer l'application.

La configuration des permissions devra être réévaluée si de nouvelles opérations sont ajoutées.

## 10. Job Backend Tests

### 10.1. Déclaration du job

```yaml
jobs:
  backend-tests:
    name: Backend Tests
    runs-on: ubuntu-latest
```

Le workflow contient un job principal identifié par `backend-tests`.

Son nom affiché dans GitHub Actions est `Backend Tests`.

### 10.2. Runner GitHub Actions

Le runner constitue l'environnement dans lequel les commandes sont exécutées.

Le projet utilise un runner hébergé par GitHub basé sur Ubuntu.

### 10.3. Différence avec l'environnement local

| Composant | Développement local | Intégration continue |
|---|---|---|
| Système | Windows | Ubuntu |
| Terminal | PowerShell | Shell Linux |
| MongoDB | Service local Windows | Conteneur de service |
| Node.js | 24.15.0 | Version majeure 24 |
| Dépendances | Installation locale | npm ci |
| Base de test | Persistante entre les exécutions | Temporaire pour le job |

Cette différence d'environnement permet de détecter certaines incompatibilités qui pourraient ne pas apparaître sur le poste du développeur.

### 10.4. Limites du runner

L'étiquette `ubuntu-latest` évolue avec les images proposées par GitHub.

Elle ne fixe pas définitivement une version précise du système Ubuntu.

De même, `node-version: "24"` sélectionne une version de la branche majeure 24 sans garantir l'utilisation exacte de la version locale 24.15.0.

## 11. Service MongoDB dans GitHub Actions

### 11.1. Problématique

Les tests d'intégration nécessitent une véritable instance MongoDB.

Une simple installation des dépendances Node.js ne suffit pas pour exécuter ces tests.

Le workflow doit disposer d'un serveur MongoDB accessible pendant l'exécution.

### 11.2. Solution retenue

GitHub Actions permet de déclarer des conteneurs de service associés à un job.

Le projet utilise cette fonctionnalité pour démarrer MongoDB automatiquement.

```yaml
services:
  mongodb:
    image: mongo:9.0.4
```

### 11.3. Choix de la version

La version MongoDB 9.0.4 a été retenue afin de rester cohérent avec l'environnement local utilisé pendant le développement.

Avant son intégration, la disponibilité de l'image Docker a été vérifiée avec :

```powershell
docker manifest inspect mongo:9.0.4
```

Cette vérification a confirmé la disponibilité d'une image compatible avec l'architecture Linux AMD64.

### 11.4. Image Docker

```text
mongo:9.0.4
```

L'image fournit le serveur MongoDB nécessaire aux tests.

L'utilisation d'un tag de version précis permet de mieux contrôler la version du serveur qu'un tag générique tel que `latest`.

Cependant, un tag Docker n'offre pas la même garantie d'immuabilité qu'une référence fixée par digest.

### 11.5. Configuration réseau

```yaml
ports:
  - 27017:27017
```

Cette configuration associe le port MongoDB du conteneur au port 27017 du runner.

Les tests exécutés directement sur le runner peuvent accéder au serveur avec :

```text
mongodb://127.0.0.1:27017
```

Cette URI correspond à la configuration utilisée par les tests d'intégration.

### 11.6. Cycle de vie du service

Le conteneur MongoDB est démarré pendant la préparation du job.

Il reste disponible pendant l'exécution des étapes.

GitHub Actions gère ensuite l'arrêt et le nettoyage du service.

Aucun volume persistant spécifique n'est déclaré dans le workflow actuel.

Les données de cette instance ne constituent donc pas une base de développement ou de production permanente.

### 11.7. Différence avec Docker Compose

Le projet utilise actuellement un service Docker géré par GitHub Actions.

Il ne possède pas encore, dans le périmètre de cette fonctionnalité, une orchestration complète du backend, du frontend et de MongoDB avec Docker Compose.

Cette évolution pourra être étudiée ultérieurement.

## 12. Vérification de disponibilité de MongoDB

### 12.1. Nécessité du Health Check

Le démarrage d'un conteneur ne signifie pas nécessairement que le serveur qu'il contient est immédiatement disponible.

Sans vérification de disponibilité, les tests pourraient tenter de se connecter trop tôt.

Un mécanisme de Health Check a donc été configuré.

### 12.2. Configuration

```yaml
options: >-
  --health-cmd "mongosh --quiet --eval \"db.adminCommand('ping')\""
  --health-interval 10s
  --health-timeout 5s
  --health-retries 10
  --health-start-period 20s
```

### 12.3. Commande ping

La commande MongoDB utilisée est :

```javascript
db.adminCommand("ping")
```

Elle permet de vérifier que le serveur répond à une commande administrative simple.

Une réponse positive contient notamment :

```javascript
{
  ok: 1
}
```

### 12.4. Paramètres du Health Check

| Paramètre | Valeur | Responsabilité |
|---|---|---|
| health-cmd | Commande ping | Vérifier MongoDB |
| health-interval | 10 secondes | Intervalle entre vérifications |
| health-timeout | 5 secondes | Durée maximale d'une vérification |
| health-retries | 10 | Nombre d'échecs consécutifs tolérés avant l'état unhealthy |
| health-start-period | 20 secondes | Période initiale de démarrage |

La période initiale permet au service de démarrer sans comptabiliser immédiatement certains échecs de vérification.

Elle ne représente pas une attente obligatoire de vingt secondes dans tous les cas.

### 12.5. Fonctionnement général

```mermaid
flowchart TD
    A[Demarrage du conteneur MongoDB] --> B[Execution du Health Check]
    B --> C{MongoDB disponible}
    C -->|Oui| D[Service healthy]
    C -->|Non| E{Limite des echecs atteinte}
    E -->|Non| B
    E -->|Oui| F[Service unhealthy]
    D --> G[Execution du job]
    F --> H[Echec de preparation du job]
```

### 12.6. Limites du Health Check

La commande `ping` vérifie la disponibilité du serveur.

Elle ne vérifie pas directement :

- La présence des collections ServiceQrib.
- La conformité des validateurs.
- La présence des index.
- La cohérence des données fictives.
- Le fonctionnement des requêtes géospatiales.

Ces responsabilités sont assurées par les tests d'intégration.

## 13. Répertoire de travail

### 13.1. Configuration

```yaml
defaults:
  run:
    working-directory: backend
```

Cette configuration définit le dossier `backend/` comme répertoire de travail par défaut pour les étapes utilisant `run`.

### 13.2. Avantages

Elle permet :

- D'éviter la répétition des commandes de changement de dossier.
- D'exécuter npm dans le dossier contenant `package.json`.
- De simplifier la configuration du workflow.
- De réduire les erreurs liées aux chemins.

### 13.3. Portée de la configuration

Le répertoire de travail par défaut concerne les étapes exécutant des commandes shell avec `run`.

Il ne modifie pas automatiquement la résolution des chemins de toutes les actions déclarées avec `uses`.

Par exemple, le chemin du fichier de verrouillage npm est explicitement configuré dans l'action de préparation de Node.js.

## 14. Étape 1 — Checkout repository

### 14.1. Configuration

```yaml
- name: Checkout repository
  uses: actions/checkout@v7
```

### 14.2. Responsabilité

Cette étape récupère le code source nécessaire à l'exécution du workflow.

Elle rend les fichiers du dépôt disponibles dans l'environnement de travail du runner.

### 14.3. Importance

Sans cette étape, les fichiers suivants ne seraient pas disponibles pour les commandes du projet :

- Le code source du backend.
- Le fichier `package.json`.
- Le fichier `package-lock.json`.
- Les tests.
- Les scripts MongoDB.
- Les données de référence.

### 14.4. Version de l'action

La version majeure `v7` correspond à la configuration validée du workflow.

L'utilisation d'une référence de version majeure facilite les mises à jour compatibles.

Pour un niveau de reproductibilité et de sécurité plus strict, une référence fixée sur un commit précis pourra être étudiée.

## 15. Étape 2 — Setup Node.js

### 15.1. Configuration

```yaml
- name: Setup Node.js
  uses: actions/setup-node@v7
  with:
    node-version: "24"
    cache: npm
    cache-dependency-path: backend/package-lock.json
```

### 15.2. Responsabilité

Cette étape configure l'environnement Node.js nécessaire à l'exécution du backend et des tests.

### 15.3. Version de Node.js

```yaml
node-version: "24"
```

Le pipeline utilise la version majeure 24 de Node.js.

Ce choix est cohérent avec l'environnement local de référence.

### 15.4. Cache npm

```yaml
cache: npm
```

L'action configure un mécanisme de cache des données utilisées par npm.

Ce mécanisme peut réduire le temps nécessaire au téléchargement des dépendances lors des exécutions suivantes.

### 15.5. Fichier de verrouillage

```yaml
cache-dependency-path: backend/package-lock.json
```

Le fichier `package-lock.json` est utilisé pour déterminer notamment la clé du cache.

Lorsque les dépendances évoluent, le contenu du fichier de verrouillage peut entraîner l'utilisation d'une nouvelle clé de cache.

### 15.6. Limite du cache

Le cache npm ne remplace pas l'installation des dépendances.

Il ne correspond pas à une conservation systématique du dossier `node_modules`.

La commande `npm ci` reste nécessaire.

## 16. Étape 3 — Installation des dépendances

### 16.1. Configuration

```yaml
- name: Install dependencies
  run: npm ci
```

### 16.2. Responsabilité

Cette étape installe les dépendances du backend à partir des fichiers npm versionnés.

### 16.3. Différence entre npm install et npm ci

| Critère | npm install | npm ci |
|---|---|---|
| Usage principal | Développement et gestion des dépendances | Installation reproductible |
| Fichier de verrouillage | Peut être créé ou modifié | Obligatoire |
| Incohérence entre les fichiers npm | Peut mettre à jour le lockfile | Provoque un échec |
| node_modules existant | Peut être conservé et modifié | Supprimé avant installation |
| Utilisation dans la CI | Possible | Recommandée |

### 16.4. Choix de npm ci

Le pipeline utilise `npm ci` afin de respecter les versions enregistrées dans `package-lock.json`.

Ce choix réduit les différences liées à la résolution des dépendances entre les exécutions.

### 16.5. Conditions de réussite

Les fichiers `package.json` et `package-lock.json` doivent être cohérents.

Les dépendances doivent être accessibles depuis l'environnement d'exécution.

Une erreur d'installation entraîne l'échec du job avant l'exécution des tests.

## 17. Étape 4 — Exécution des tests automatisés

### 17.1. Configuration

```yaml
- name: Run all backend tests
  run: npm run test:all
```

### 17.2. Commande npm

La commande est définie dans `backend/package.json` :

```json
{
  "scripts": {
    "test": "node --test tests/health.test.js",
    "test:integration": "node --test tests/integration/database.test.js",
    "test:all": "npm test && npm run test:integration"
  }
}
```

Cet extrait présente uniquement les commandes de test.

### 17.3. Ordre d'exécution

```mermaid
flowchart TD
    A[npm run test:all] --> B[npm test]
    B --> C{Tests HTTP reussis}
    C -->|Non| D[Echec]
    C -->|Oui| E[npm run test:integration]
    E --> F{Tests MongoDB reussis}
    F -->|Non| D
    F -->|Oui| G[Etape reussie]
```

### 17.4. Tests HTTP

Les quatre tests HTTP vérifient :

- La route principale du backend.
- Le Health Check sans connexion initialisée.
- Le Health Check avec une connexion simulée fonctionnelle.
- Le Health Check avec une erreur simulée.

### 17.5. Tests d'intégration MongoDB

Les 41 tests d'intégration vérifient les fonctionnalités suivantes :

| Catégorie | Nombre de tests |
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

### 17.6. Bilan des tests configurés

| Type | Nombre |
|---|---:|
| Tests HTTP | 4 |
| Tests d'intégration MongoDB | 41 |
| **Total** | **45** |

### 17.7. Préparation automatique de la base

Les tests d'intégration exécutent automatiquement :

```text
init-db.js
seed-db.js
```

Cette préparation installe les collections, les validateurs, les index et les données fictives.

Le workflow ne nécessite donc pas d'étapes YAML supplémentaires pour lancer manuellement ces deux scripts.

### 17.8. Gestion des échecs

Lorsqu'un test échoue, la commande de test retourne un code de sortie non nul.

GitHub Actions considère alors l'étape comme échouée.

Le job est signalé en échec.

Documentation complémentaire : [Tests automatisés](testing.md).

## 18. Environnement MongoDB utilisé par la CI

### 18.1. Configuration des tests

Les tests d'intégration utilisent explicitement :

```dotenv
NODE_ENV=test
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB_NAME=local_services_integration_test
```

Ces valeurs sont préparées dans le fichier de tests et transmises aux processus exécutant les scripts MongoDB.

### 18.2. Base dédiée

```text
local_services_integration_test
```

Cette base est réservée aux tests automatisés.

Elle ne correspond pas à la base locale de développement `local_services`.

### 18.3. Absence de dépendance au fichier .env local

Le fichier `backend/.env` n'est pas versionné dans le dépôt.

Les tests d'intégration définissent les paramètres nécessaires explicitement.

Ils peuvent donc être exécutés dans GitHub Actions sans récupérer le fichier `.env` du poste du développeur.

### 18.4. Préparation des données

Après l'exécution normale des scripts, la base d'intégration contient :

| Collection | Documents |
|---|---:|
| users | 101 |
| professions | 10 |
| providers | 80 |
| reviews | 234 |
| refresh_tokens | 0 |
| **Total** | **425** |

Elle contient également cinq validateurs et seize index.

### 18.5. Isolation

Le service MongoDB utilisé par GitHub Actions est indépendant de l'instance MongoDB du poste de développement.

Les données locales du développeur ne sont pas transférées vers cette instance.

Le jeu de données est généré à partir des fichiers versionnés du projet.

### 18.6. Limites de sécurité

L'instance MongoDB du workflow ne possède pas actuellement de configuration d'authentification spécifique.

Cette configuration est destinée à un environnement de test temporaire.

Elle ne doit pas être reproduite sans adaptation dans un environnement public ou de production.

## 19. Étape 5 — Audit de sécurité

### 19.1. Configuration

```yaml
- name: Security audit
  run: npm audit --audit-level=high
```

### 19.2. Objectif

La commande `npm audit` analyse les dépendances npm afin d'identifier des vulnérabilités connues.

Elle exploite les informations de sécurité disponibles auprès du registre npm configuré.

### 19.3. Niveaux de sévérité

| Niveau | Signification générale |
|---|---|
| info | Information |
| low | Faible |
| moderate | Modérée |
| high | Élevée |
| critical | Critique |

### 19.4. Seuil retenu

```text
--audit-level=high
```

Cette option définit le niveau minimal de vulnérabilité entraînant normalement un code de sortie non nul lié aux vulnérabilités détectées.

Les vulnérabilités élevées et critiques peuvent donc provoquer l'échec de l'étape.

Les vulnérabilités de niveaux inférieurs peuvent toujours apparaître dans le rapport.

### 19.5. Gestion des vulnérabilités

Lorsqu'une vulnérabilité est détectée, il convient de :

1. Identifier la dépendance concernée.
2. Examiner le niveau de sévérité.
3. Identifier si la dépendance est directe ou transitive.
4. Étudier les versions correctives disponibles.
5. Évaluer les conséquences d'une mise à jour.
6. Mettre à jour les dépendances si nécessaire.
7. Exécuter les tests.
8. Vérifier de nouveau le rapport d'audit.

### 19.6. Limites

Un audit réussi ne garantit pas que l'application ne contient aucune vulnérabilité.

Il ne vérifie pas notamment :

- Toutes les erreurs de sécurité du code métier.
- Les futures règles d'autorisation.
- La configuration réseau de production.
- Les secrets éventuellement exposés.
- Les vulnérabilités encore inconnues.
- Les erreurs de logique d'authentification.

De plus, l'étape d'audit est exécutée après les tests.

Si les tests échouent, cette étape peut être ignorée pendant l'exécution concernée.

## 20. Gestion des résultats du pipeline

### 20.1. Statuts principaux

| Statut | Signification |
|---|---|
| Queued | Exécution en attente |
| In progress | Exécution en cours |
| Success | Vérifications configurées réussies |
| Failure | Échec d'une vérification |
| Cancelled | Exécution annulée |
| Skipped | Étape ou job ignoré |

### 20.2. Cas de réussite

Le job est considéré comme réussi lorsque les étapes obligatoires se terminent normalement.

La réussite confirme que les vérifications configurées ont été satisfaites pour la révision testée.

### 20.3. Cas d'échec

Une étape peut échouer pour différentes raisons :

- Erreur de récupération du dépôt.
- Problème de configuration Node.js.
- Échec de démarrage de MongoDB.
- Échec du Health Check.
- Erreur d'installation des dépendances.
- Échec d'un test.
- Vulnérabilité atteignant le seuil d'audit.
- Erreur réseau ou problème temporaire du runner.

### 20.4. Consultation des journaux

Les journaux sont accessibles depuis l'onglet Actions du dépôt GitHub.

Chaque exécution permet de consulter :

- Le workflow concerné.
- La branche.
- Le commit.
- Le statut.
- La durée.
- Les jobs.
- Les étapes.
- Les sorties des commandes.
- Les messages d'erreur.

### 20.5. Importance de la révision testée

Un résultat positif concerne le commit ou la révision ayant déclenché l'exécution.

Il ne garantit pas automatiquement la validité des modifications ajoutées après cette exécution.

Une nouvelle vérification doit être réalisée après les modifications importantes.

## 21. Validation expérimentale du pipeline

### 21.1. Vérification préalable de MongoDB

Avant l'intégration du service MongoDB dans GitHub Actions, plusieurs vérifications ont été réalisées localement :

- Identification de la version du serveur MongoDB.
- Vérification de la disponibilité de l'image Docker.
- Vérification de la commande ping.
- Exécution complète des tests.
- Vérification des modifications du fichier YAML.

### 21.2. Commit d'intégration

Le commit ayant introduit l'exécution des tests MongoDB dans GitHub Actions est :

```text
eeb1b40
```

Message :

```text
ci(backend): run MongoDB integration tests in GitHub Actions
```

Ce commit a été poussé sur la branche :

```text
feature/database-initialization
```

### 21.3. Exécution de référence

| Indicateur | Résultat observé |
|---|---|
| Workflow | Backend CI |
| Exécution | #7 |
| Job | Backend Tests |
| Branche | feature/database-initialization |
| Statut | Success |
| Durée globale | 33 secondes |
| Service MongoDB | mongo:9.0.4 |
| Tests configurés | 45 |

Cette exécution a confirmé le fonctionnement du pipeline enrichi avec MongoDB.

### 21.4. Durées observées

Les principales durées affichées pendant cette exécution étaient les suivantes :

| Étape | Durée approximative |
|---|---:|
| Set up job | 1 seconde |
| Initialize containers | 19 secondes |
| Checkout repository | 1 seconde |
| Setup Node.js | 1 seconde |
| Install dependencies | 3 secondes |
| Run all backend tests | 4 secondes |
| Security audit | Moins d'une seconde affichée |
| Durée globale du job | 33 secondes |

Les durées individuelles sont arrondies par l'interface.

Leur somme ne correspond pas nécessairement exactement à la durée globale.

### 21.5. Interprétation

L'initialisation du conteneur MongoDB représente la partie la plus importante de la durée observée.

Les tests automatisés ont néanmoins pu être exécutés dans un délai compatible avec un processus de développement itératif.

Ces mesures correspondent à une seule exécution de référence.

Elles ne constituent pas un benchmark statistique des performances du pipeline.

### 21.6. Résultats des tests

La validation locale de référence a confirmé :

| Indicateur | Résultat |
|---|---:|
| Tests HTTP réussis | 4/4 |
| Tests MongoDB réussis | 41/41 |
| Total | 45/45 |
| Échecs | 0 |
| Taux de réussite local | 100 % |

Le statut positif du workflow numéro 7 confirme que les commandes configurées ont réussi.

Les nombres détaillés des tests proviennent de la validation locale.

Les journaux détaillés de chaque test n'ont pas été examinés intégralement dans la vérification de référence du workflow.

### 21.7. Résultat de l'audit

L'étape Security audit s'est terminée avec succès pendant l'exécution de référence.

Cela confirme que la commande n'a pas provoqué d'échec du job.

Ce résultat ne permet pas, sans consultation du rapport détaillé, d'affirmer que le nombre total de vulnérabilités détectées était égal à zéro.

## 22. Intégration avec la stratégie Git

### 22.1. Organisation des branches

ServiceQrib adopte une organisation inspirée de GitHub Flow.

La branche principale est :

```text
main
```

Les fonctionnalités sont développées dans des branches dédiées.

Exemple :

```text
feature/database-initialization
```

### 22.2. Cycle de développement

```mermaid
flowchart TD
    A[Branche main] --> B[Creation branche feature]
    B --> C[Developpement]
    C --> D[Tests locaux]
    D --> E[Commit]
    E --> F[Push]
    F --> G[GitHub Actions]
    G --> H{Verification reussie}
    H -->|Non| I[Correction]
    I --> D
    H -->|Oui| J[Pull Request]
    J --> K[Revue et verification]
    K --> L[Merge dans main]
    L --> M[CI sur main]
    M --> N[Preparation de la release]
```

### 22.3. Vérifications locales

Avant de pousser des modifications, il est recommandé d'exécuter les tests localement.

Depuis la racine du projet :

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

### 22.4. Vérification après push

Après un push sur une branche feature, le développeur doit consulter le résultat du workflow.

En cas d'échec, les erreurs doivent être analysées et corrigées avant de poursuivre l'intégration.

### 22.5. Pull Request

Une Pull Request permet de proposer l'intégration des modifications dans la branche principale.

Elle facilite :

- La revue des changements.
- La consultation des commits.
- L'analyse des différences.
- La vérification des résultats CI.
- La discussion technique.

### 22.6. Protection de la branche principale

Le workflow actuel exécute automatiquement des vérifications.

Cependant, il ne bloque pas à lui seul toutes les possibilités de fusion d'une Pull Request en échec.

Pour rendre certaines vérifications obligatoires, une règle de protection de branche ou un ruleset GitHub approprié doit être configuré.

Cette protection n'a pas encore été confirmée dans le périmètre actuel.

### 22.7. Politique de validation

La pratique retenue pour ServiceQrib consiste à ne pas intégrer volontairement une fonctionnalité dont les vérifications obligatoires échouent.

Cette pratique doit être distinguée d'une règle techniquement imposée par GitHub.

## 23. Intégration avec la gestion des versions

### 23.1. Semantic Versioning

Le projet utilise une stratégie de versionnement inspirée de Semantic Versioning.

Le format général est :

```text
MAJOR.MINOR.PATCH
```

| Composant | Signification |
|---|---|
| MAJOR | Évolution majeure ou incompatible |
| MINOR | Nouvelle fonctionnalité |
| PATCH | Correction compatible |

Pendant la phase de développement initiale en version 0.x, les fonctionnalités et interfaces peuvent encore évoluer.

### 23.2. Versions du projet

| Version | Fonctionnalité | État |
|---|---|---|
| v0.1.0 | Initialisation du projet | Historique |
| v0.2.0 | Backend Foundation | Pré-release publiée |
| v0.3.0 | Database Initialization | Pré-release publiée |

### 23.3. Rôle de la CI dans une release

Avant la publication d'une nouvelle version, il est recommandé de vérifier :

- Les tests locaux.
- La réussite du workflow sur la branche feature.
- La cohérence de la documentation.
- La cohérence des versions npm.
- La mise à jour du CHANGELOG.
- La réussite des vérifications après intégration dans main.

### 23.4. Publication des versions

La création des tags Git et des GitHub Releases est actuellement réalisée manuellement.

Le workflow Backend CI ne publie pas automatiquement de release.

### 23.5. Vérification de la version finale

Le tag de release doit identifier le commit correspondant à la version effectivement validée.

Une exécution réussie sur une branche feature ne remplace pas la vérification de la révision finale intégrée dans `main`.

## 24. Procédure de consultation dans GitHub

### 24.1. Accès au dépôt

Ouvrir le dépôt ServiceQrib sur GitHub :

https://github.com/aymane-gouhmid/ServiceQrib

L'accès au dépôt dépend des autorisations de l'utilisateur.

### 24.2. Consultation des workflows

1. Ouvrir l'onglet Actions.
2. Sélectionner le workflow Backend CI.
3. Identifier l'exécution correspondant au commit concerné.
4. Ouvrir le job Backend Tests.
5. Consulter les étapes.

### 24.3. Vérification du service MongoDB

Examiner l'étape d'initialisation des conteneurs.

Vérifier notamment :

- Le téléchargement de l'image.
- Le démarrage du conteneur.
- La configuration du port.
- Le résultat du Health Check.

### 24.4. Vérification des tests

Ouvrir l'étape :

```text
Run all backend tests
```

Consulter les résultats des tests HTTP et des tests MongoDB.

### 24.5. Vérification de l'audit

Ouvrir l'étape :

```text
Security audit
```

Examiner le rapport détaillé et les éventuelles vulnérabilités signalées.

### 24.6. Nouvelle exécution

GitHub Actions permet, selon les autorisations disponibles, de relancer certaines exécutions existantes.

Une relance peut être utile en cas de problème temporaire.

Elle ne doit pas être utilisée pour masquer un défaut reproductible du code ou des tests.

## 25. Résolution des problèmes courants

### 25.1. Workflow non déclenché

Vérifier :

- La présence du fichier dans `.github/workflows/`.
- La syntaxe YAML.
- La branche concernée.
- Les événements configurés.
- L'activation de GitHub Actions dans le dépôt.
- Les éventuelles restrictions de l'organisation ou du dépôt.

### 25.2. Erreur de syntaxe YAML

YAML repose notamment sur l'indentation.

Une indentation incorrecte peut empêcher le chargement du workflow.

Il convient de vérifier :

- L'alignement des propriétés.
- L'utilisation des espaces.
- La structure des listes.
- Les chaînes contenant des caractères spéciaux.
- Les blocs multilignes.

### 25.3. Échec de récupération de l'image MongoDB

Causes possibles :

- Image indisponible.
- Tag incorrect.
- Problème réseau.
- Restriction du registre Docker.

Vérification locale :

```powershell
docker manifest inspect mongo:9.0.4
```

Cette commande nécessite Docker et un accès au registre.

### 25.4. MongoDB unhealthy

Si le service MongoDB est signalé comme indisponible, examiner :

- Les journaux du conteneur.
- La commande de Health Check.
- Les paramètres de délai.
- La disponibilité de mongosh dans l'image.
- Les erreurs de démarrage du serveur.

### 25.5. Échec de connexion MongoDB

Exemple :

```text
ECONNREFUSED 127.0.0.1:27017
```

Vérifier la correspondance entre :

- Le port déclaré dans le workflow.
- L'URI utilisée par les tests.
- L'état du conteneur.
- La configuration réseau du runner.

### 25.6. Échec de npm ci

Une cause possible est une incohérence entre `package.json` et `package-lock.json`.

Il convient de reproduire l'installation localement :

```powershell
Set-Location backend
npm ci
```

Si les dépendances doivent réellement évoluer, mettre à jour les fichiers npm avec une procédure contrôlée, puis vérifier et versionner les modifications correspondantes.

### 25.7. Échec des tests HTTP

Examiner les assertions et les réponses HTTP obtenues.

Vérifier notamment :

- Les routes.
- Les contrôleurs.
- Les mocks.
- Les codes de réponse.
- Les structures JSON attendues.

### 25.8. Échec des tests MongoDB

Examiner les journaux des scripts d'initialisation et de peuplement.

Vérifier notamment :

- Les validateurs.
- Les index.
- Les quantités de documents.
- Les références entre collections.
- Les évaluations.
- Les résultats géospatiaux.
- Les restrictions de sécurité.

### 25.9. Échec de l'audit

Reproduire l'audit depuis le dossier backend :

```powershell
npm audit
```

Puis :

```powershell
npm audit --audit-level=high
```

Identifier les dépendances concernées avant toute mise à jour.

Éviter l'utilisation automatique de `npm audit fix --force` sans analyser les changements incompatibles qu'elle pourrait introduire.

### 25.10. Différence entre Windows et Ubuntu

Une commande fonctionnelle sous Windows peut présenter un comportement différent sous Linux.

Les causes possibles comprennent :

- La sensibilité à la casse des chemins.
- Les séparateurs de chemins.
- Les fins de ligne.
- Les commandes spécifiques à PowerShell.
- Les permissions des fichiers.

Les scripts JavaScript utilisent notamment le module `node:path` pour faciliter la résolution portable des chemins.

## 26. Sécurité et reproductibilité du pipeline

### 26.1. Mesures actuellement mises en place

| Mesure | État |
|---|---|
| Permissions limitées du GITHUB_TOKEN | Implémentée |
| Installation avec npm ci | Implémentée |
| Fichier package-lock.json versionné | Implémentée |
| Version MongoDB définie | Implémentée |
| Health Check MongoDB | Implémenté |
| Base d'intégration dédiée | Implémentée |
| Audit des dépendances | Implémenté |
| Protection du fichier .env | Implémentée |

### 26.2. Gestion des secrets

Le workflow actuel ne nécessite pas de secret MongoDB de production.

Les tests utilisent une instance temporaire dédiée.

Les futurs secrets de déploiement devront être gérés avec des mécanismes appropriés, notamment les secrets GitHub Actions et les environnements protégés.

Ils ne devront pas être enregistrés directement dans le fichier YAML.

### 26.3. Actions tierces et versions

Les actions utilisées sont référencées par leur version majeure.

Cette approche facilite la maintenance, mais ne garantit pas une référence immuable.

Une amélioration possible consiste à fixer les actions sur des identifiants de commits vérifiés.

### 26.4. Image MongoDB

L'image est référencée par le tag `mongo:9.0.4`.

Une référence par digest permettrait de renforcer l'immuabilité de l'image utilisée.

### 26.5. Reproductibilité

Le pipeline améliore la reproductibilité grâce au fichier de verrouillage npm et à la configuration explicite des tests.

Toutefois, la reproductibilité n'est pas absolue.

Les éléments suivants peuvent évoluer :

- L'image du runner Ubuntu.
- La version mineure ou corrective de Node.js 24.
- Les références des actions.
- Les tags Docker.
- Les informations de sécurité du registre npm.

### 26.6. Protection des journaux

Les journaux de la CI ne doivent pas contenir d'informations confidentielles.

Les futures fonctionnalités utilisant des identifiants, des jetons ou des secrets devront prévoir des mécanismes adaptés de masquage et de gestion des erreurs.

## 27. Maintenance du workflow

### 27.1. Modification du fichier YAML

Toute modification du workflow doit être réalisée de manière contrôlée.

Il convient de :

1. Identifier le besoin.
2. Modifier la configuration.
3. Vérifier la syntaxe.
4. Examiner les différences Git.
5. Pousser les modifications sur une branche adaptée.
6. Consulter les résultats de GitHub Actions.
7. Corriger les éventuels problèmes.
8. Mettre à jour la documentation.

### 27.2. Mise à jour de Node.js

Une évolution de Node.js doit prendre en compte :

- La compatibilité du backend.
- La compatibilité des dépendances.
- Le comportement des tests.
- La version utilisée localement.
- La version configurée dans la CI.

### 27.3. Mise à jour de MongoDB

Avant de modifier la version MongoDB :

- Vérifier la disponibilité de l'image Docker.
- Étudier les changements de comportement.
- Vérifier la compatibilité du pilote Node.js.
- Exécuter les tests localement.
- Vérifier les validateurs.
- Vérifier les index.
- Vérifier les requêtes géospatiales.
- Vérifier le workflow GitHub Actions.

### 27.4. Ajout de nouveaux tests

Les nouveaux tests doivent être inclus dans les commandes npm exécutées par le pipeline.

L'ajout d'un fichier de test ne garantit pas automatiquement son exécution avec les commandes actuelles.

### 27.5. Ajout d'un nouveau job

Lorsque le projet évoluera, des jobs supplémentaires pourront être introduits pour séparer les responsabilités.

Par exemple :

- Vérification du backend.
- Vérification du frontend.
- Analyse statique.
- Tests de bout en bout.
- Construction des artefacts.
- Vérification des images Docker.

Ces jobs ne sont pas encore implémentés.

## 28. Limites actuelles et améliorations futures

### 28.1. Limites du pipeline actuel

Le workflow couvre les fondations du backend et de MongoDB.

Il ne couvre pas encore :

- Les tests du frontend React.
- La compilation du frontend.
- Les tests de bout en bout.
- Les tests de performance.
- Les tests de charge.
- La mesure automatique de couverture.
- L'analyse statique complète du code.
- La construction d'une image Docker du backend.
- La publication d'artefacts.
- Le déploiement automatique.
- Les vérifications après déploiement.

### 28.2. Qualité du code

Des outils complémentaires pourront être introduits ultérieurement, notamment :

- ESLint.
- Prettier.
- Analyse statique.
- Vérification automatique du formatage.
- Rapports de couverture.

Leur intégration devra être accompagnée d'une configuration adaptée au projet.

### 28.3. Optimisation des exécutions

Les améliorations possibles comprennent :

- L'utilisation de filtres de chemins.
- L'annulation des exécutions devenues obsolètes.
- La séparation des jobs.
- La parallélisation des vérifications indépendantes.
- L'optimisation du cache.
- La définition de délais maximaux pour les jobs.

### 28.4. Renforcement de la sécurité

Les évolutions possibles comprennent :

- La protection de la branche principale.
- Les vérifications obligatoires avant fusion.
- La fixation des actions par commit.
- La fixation des images Docker par digest.
- L'analyse des secrets.
- L'analyse des vulnérabilités des images.
- Des contrôles de sécurité complémentaires.

### 28.5. Évolution vers CI/CD

Lorsque l'application disposera d'une architecture fonctionnelle complète, le pipeline pourra évoluer vers des mécanismes de livraison et de déploiement automatisés.

Cette évolution nécessitera notamment :

- Une stratégie de conteneurisation.
- Un environnement cible.
- Une gestion sécurisée des secrets.
- Des procédures de déploiement.
- Des vérifications de disponibilité.
- Des mécanismes de retour arrière.

Ces éléments constituent des perspectives et ne doivent pas être considérés comme déjà opérationnels.

## 29. Matrice de traçabilité

| Exigence | Mécanisme | État |
|---|---|---|
| Vérification automatique du backend | GitHub Actions | Validée |
| Déclenchement sur main | Push trigger | Configuré |
| Déclenchement sur les branches feature | Push trigger | Configuré |
| Vérification des Pull Requests vers main | Pull request trigger | Configurée |
| Environnement Node.js | Setup Node.js | Validé |
| Installation reproductible | npm ci | Validée |
| Cache des dépendances | Cache npm | Configuré |
| Instance MongoDB réelle | Service Docker | Validée |
| Disponibilité MongoDB | Health Check | Validée |
| Initialisation automatique | init-db.js | Validée |
| Peuplement automatique | seed-db.js | Validé |
| Tests HTTP | npm test | Validés |
| Tests MongoDB | npm run test:integration | Validés |
| Vérification complète | npm run test:all | Validée |
| Audit des dépendances | npm audit | Validé au seuil configuré |
| Permissions limitées | contents: read | Configurées |
| Protection obligatoire de main | Ruleset ou branch protection | Non confirmée |
| Tests frontend | Workflow futur | Planifiés |
| Couverture du code | Rapport futur | Planifiée |
| Livraison continue | Pipeline futur | Non implémentée |
| Déploiement continu | Pipeline futur | Non implémenté |

Les états correspondent aux fonctionnalités configurées et aux vérifications réalisées pendant le développement.

## 30. Référence rapide des commandes

### 30.1. Vérifications locales

Depuis le dossier `backend/` :

| Objectif | Commande |
|---|---|
| Installer les dépendances | `npm ci` |
| Exécuter les tests HTTP | `npm test` |
| Exécuter les tests MongoDB | `npm run test:integration` |
| Exécuter tous les tests | `npm run test:all` |
| Consulter l'audit | `npm audit` |
| Appliquer le seuil CI | `npm audit --audit-level=high` |

### 30.2. Vérifications MongoDB

Depuis PowerShell :

```powershell
Get-Service MongoDB
```

```powershell
mongosh --quiet --eval "db.adminCommand({ ping: 1 })"
```

```powershell
docker manifest inspect mongo:9.0.4
```

La dernière commande vérifie la disponibilité du manifeste de l'image Docker et non le fonctionnement d'une instance MongoDB locale.

### 30.3. Vérifications Git

Depuis la racine du projet :

```powershell
git branch --show-current
git status --short
git diff --check
```

### 30.4. Reproduction des principales commandes CI

Depuis la racine du projet :

```powershell
Set-Location backend

npm ci

if ($LASTEXITCODE -ne 0) {
    throw "Dependency installation failed"
}

npm run test:all

if ($LASTEXITCODE -ne 0) {
    throw "Backend tests failed"
}

npm audit --audit-level=high

if ($LASTEXITCODE -ne 0) {
    throw "Security audit failed"
}

Set-Location ..
```

Cette procédure reproduit les principales commandes npm du workflow.

Elle suppose que MongoDB est déjà disponible localement.

Elle ne reproduit pas intégralement le runner Ubuntu ni le cycle de vie du conteneur GitHub Actions.

## 31. Conclusion

L'intégration continue mise en place dans ServiceQrib constitue une étape importante vers un processus de développement structuré et reproductible.

Le pipeline permet désormais de vérifier automatiquement les fondations HTTP du backend et les fonctionnalités MongoDB sur une véritable instance de base de données.

L'utilisation de GitHub Actions, de Node.js 24, de MongoDB 9.0.4, des tests automatisés et de l'audit npm fournit une base technique adaptée à la poursuite du projet.

La validation du workflow numéro 7 a confirmé le fonctionnement de cette configuration sur la branche de développement.

La stratégie actuelle sera progressivement enrichie avec les futures fonctionnalités du projet, notamment l'authentification, les services métier, la recherche géospatiale REST et le frontend.

## 32. Documentation complémentaire

### Documentation interne

- [README principal](../../README.md)
- [Guide des scripts MongoDB](database-scripts.md)
- [Documentation des tests automatisés](testing.md)
- [Présentation générale de MongoDB](../database/README.md)
- [Modèle de données](../database/data-model.md)
- [Documentation des index](../database/indexes.md)
- [Documentation des données fictives](../database/seed-data.md)
- [Requêtes géospatiales](../database/geospatial-queries.md)

### Fichiers sources

- [Workflow Backend CI](../../.github/workflows/backend-ci.yml)
- [Configuration npm](../../backend/package.json)
- [Fichier de verrouillage npm](../../backend/package-lock.json)
- [Tests HTTP](../../backend/tests/health.test.js)
- [Tests d'intégration MongoDB](../../backend/tests/integration/database.test.js)
- [Script d'initialisation](../../database/scripts/init-db.js)
- [Script de peuplement](../../database/scripts/seed-db.js)

### Documentation officielle

- [GitHub Actions](https://docs.github.com/en/actions)
- [Node.js](https://nodejs.org/docs/latest-v24.x/api/)
- [npm](https://docs.npmjs.com/)
- [MongoDB](https://www.mongodb.com/docs/)
- [Docker](https://docs.docker.com/)
- [Semantic Versioning](https://semver.org/)

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Feature 02

**Version de référence :** v0.3.0 — Database Initialization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027