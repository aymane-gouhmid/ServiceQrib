# Documentation des données fictives — ServiceQrib

## Jeu complémentaire Khouribga

Le seed historique ci-dessous décrit les 80 profils de référence. Un jeu additionnel de 20 comptes et 20 profils a été ajouté à `local_services` le 15 décembre 2026, après autorisation, sauvegarde et restauration de contrôle isolée ; la base compte alors 100 profils et 465 documents. Le script exige une confirmation explicite et une empreinte de référence inchangée. Toute nouvelle application exige l'autorisation, une sauvegarde vérifiée et une fenêtre de maintenance adaptées à la cible. Voir [Frontend polish et démonstration](../development/frontend-polish.md).

## 1. Introduction

Dans le cadre du Sprint 02, Feature 02 — Database Initialization, un mécanisme de génération et de peuplement automatique de la base MongoDB a été développé.

Ce mécanisme, appelé seeding, permet de disposer d'un jeu de données cohérent, reproductible et adapté aux besoins de développement, de test et de démonstration de ServiceQrib.

Le jeu de données respecte notamment l'exigence académique de disposer de 80 prestataires fictifs géolocalisés.

La version de référence de cette documentation est la version v0.3.0.

## 2. Objectifs du seeding

Le mécanisme de peuplement répond aux objectifs suivants :

- Générer automatiquement les données nécessaires au développement.
- Disposer de 80 prestataires fictifs.
- Répartir les prestataires dans plusieurs villes marocaines.
- Représenter plusieurs catégories de métiers.
- Générer des coordonnées géographiques exploitables par MongoDB.
- Créer des utilisateurs associés aux profils prestataires.
- Générer des avis et des évaluations cohérents.
- Faciliter les tests des recherches géospatiales.
- Garantir la reproductibilité du jeu de données.
- Éviter la création de doublons lors des exécutions successives.
- Protéger les environnements non autorisés contre le peuplement accidentel.

## 3. Organisation des fichiers

Les données de référence et les scripts de peuplement sont séparés.

```text
database/
├── data/
│   ├── cities.js
│   ├── names.js
│   └── professions.js
└── scripts/
    ├── indexes.js
    ├── init-db.js
    └── seed-db.js
```

| Fichier | Responsabilité |
|---|---|
| `cities.js` | Villes, régions, coordonnées centrales et répartition des prestataires |
| `names.js` | Listes de prénoms et de noms fictifs |
| `professions.js` | Catalogue des métiers |
| `indexes.js` | Définition des index MongoDB |
| `init-db.js` | Initialisation des collections, validateurs et index |
| `seed-db.js` | Génération, insertion et mise en cohérence des données |

Cette organisation facilite la maintenance et permet de modifier les données de référence sans mélanger leur définition avec la logique de peuplement.

## 4. Données de référence

### 4.1. Catalogue des professions

Le fichier `professions.js` définit dix professions.

| Profession | Slug | Prestataires |
|---|---|---:|
| Plombier | `plombier` | 8 |
| Électricien | `electricien` | 8 |
| Menuisier | `menuisier` | 8 |
| Peintre | `peintre` | 8 |
| Maçon | `macon` | 8 |
| Jardinier | `jardinier` | 8 |
| Serrurier | `serrurier` | 8 |
| Technicien informatique | `technicien-informatique` | 8 |
| Réparateur électroménager | `reparateur-electromenager` | 8 |
| Technicien climatisation | `technicien-climatisation` | 8 |
| **Total** | | **80** |

Chaque profession possède un nom et un slug.

Le slug constitue un identifiant textuel normalisé permettant de retrouver une profession indépendamment de son identifiant MongoDB.

Les professions générées sont initialement actives.

Fichier source : [professions.js](../../database/data/professions.js).

### 4.2. Répartition géographique

Le fichier `cities.js` définit six villes marocaines.

Chaque ville possède :

- Un nom.
- Une région administrative.
- Une longitude de référence.
- Une latitude de référence.
- Un nombre de prestataires à générer.

| Ville | Région | Longitude | Latitude | Prestataires |
|---|---|---:|---:|---:|
| Casablanca | Casablanca-Settat | -7.5898 | 33.5731 | 24 |
| Rabat | Rabat-Salé-Kénitra | -6.8498 | 34.0209 | 16 |
| Marrakech | Marrakech-Safi | -7.9811 | 31.6295 | 14 |
| Fès | Fès-Meknès | -4.9995 | 34.0331 | 10 |
| Tanger | Tanger-Tétouan-Al Hoceïma | -5.8340 | 35.7595 | 8 |
| Agadir | Souss-Massa | -9.5981 | 30.4278 | 8 |
| **Total** | | | | **80** |

La répartition a été définie pour disposer de plusieurs zones géographiques et faciliter la vérification des recherches par rayon.

Elle ne représente pas une étude statistique du marché marocain.

Fichier source : [cities.js](../../database/data/cities.js).

### 4.3. Identités fictives

Le fichier `names.js` contient :

- 30 prénoms.
- 20 noms de famille.

Ces listes permettent de former jusqu'à 600 combinaisons de noms complets.

Les identités sont générées de manière déterministe à partir de l'indice utilisé par la fonction `generateIdentity()`.

Aucune base de données contenant des informations personnelles réelles n'est utilisée.

Une éventuelle correspondance avec le nom d'une personne réelle est fortuite.

Fichier source : [names.js](../../database/data/names.js).

## 5. Génération déterministe

### 5.1. Principe

Le script de peuplement utilise des règles déterministes plutôt qu'une génération entièrement aléatoire.

À partir des mêmes données de référence et des mêmes indices, les fonctions produisent les mêmes valeurs métier.

Cette approche facilite :

- La reproductibilité des scénarios de test.
- La comparaison des résultats entre les environnements.
- La vérification des quantités attendues.
- La validation des recherches géospatiales.
- La détection des régressions.

### 5.2. Limites de la reproductibilité

Les identifiants ObjectId et les dates de création peuvent différer entre deux bases initialement vides.

La reproductibilité concerne principalement les valeurs métier, les distributions, les coordonnées et les relations générées.

Elle ne signifie pas que deux bases indépendantes possèdent des documents BSON strictement identiques.

## 6. Processus général de peuplement

Le script `seed-db.js` organise les opérations dans un ordre respectant les dépendances entre collections.

```mermaid
flowchart TD
    A[Verification de l'environnement] --> B[Connexion MongoDB]
    B --> C[seedProfessions]
    C --> D[seedUsers]
    D --> E[seedProviders]
    E --> F[seedReviews]
    F --> G[updateProviderRatings]
    G --> H[Fermeture de la connexion]
```

| Étape | Fonction | Responsabilité |
|---|---|---|
| 1 | `validateSeedEnvironment()` | Contrôle de l'environnement |
| 2 | `connectDB()` | Connexion à MongoDB |
| 3 | `seedProfessions()` | Peuplement du catalogue des métiers |
| 4 | `seedUsers()` | Génération des comptes utilisateurs |
| 5 | `seedProviders()` | Génération des profils prestataires |
| 6 | `seedReviews()` | Génération des avis |
| 7 | `updateProviderRatings()` | Calcul des évaluations agrégées |
| 8 | `closeDB()` | Fermeture de la connexion |

Les professions et les utilisateurs sont créés avant les prestataires afin de disposer des identifiants nécessaires aux références.

Les avis sont créés après les prestataires et les clients.

Les évaluations agrégées sont calculées après le peuplement des avis.

Le bloc `finally` assure l'appel à la fonction de fermeture de la connexion, y compris lorsqu'une erreur survient.

## 7. Peuplement des professions

La fonction `seedProfessions()` insère les professions définies dans les données de référence.

Chaque document contient notamment :

- `name`
- `slug`
- `isActive`
- `createdAt`

Le slug est utilisé comme clé de recherche lors du peuplement.

Le principe de l'opération est le suivant :

```javascript
{
  updateOne: {
    filter: { slug: profession.slug },
    update: {
      $setOnInsert: {
        name: profession.name,
        slug: profession.slug,
        isActive: true,
        createdAt: new Date()
      }
    },
    upsert: true
  }
}
```

Les opérations sont regroupées à l'aide de `bulkWrite()`.

Si une profession possédant le même slug existe déjà, ses données ne sont pas remplacées par cette opération.

Après insertion, les documents correspondants sont récupérés afin de disposer de leurs identifiants ObjectId.

## 8. Génération des utilisateurs

### 8.1. Distribution des rôles

Le jeu de données contient 101 utilisateurs.

| Rôle | Nombre |
|---|---:|
| `PROVIDER` | 80 |
| `CLIENT` | 20 |
| `ADMIN` | 1 |
| **Total** | **101** |

Chaque prestataire dispose d'un compte utilisateur associé.

Les clients permettent de générer des avis concernant les prestataires.

Le compte administrateur prépare les futurs besoins de gestion de la plateforme.

### 8.2. Génération des identités

La fonction `generateIdentity()` sélectionne un prénom et un nom à partir des listes définies dans `names.js`.

Le principe de sélection repose sur des opérations de modulo et de division entière.

```javascript
const firstName = firstNames[index % firstNames.length];

const lastName = lastNames[
  Math.floor(index / firstNames.length) % lastNames.length
];
```

Ce mécanisme permet de produire des identités reproductibles sans utiliser de données personnelles réelles.

### 8.3. Génération des adresses électroniques

Les adresses électroniques utilisent le domaine réservé aux tests :

```text
serviceqrib.test
```

Le format repose sur le rôle et un numéro complété par des zéros.

Exemples :

```text
provider001@serviceqrib.test
provider080@serviceqrib.test
client001@serviceqrib.test
client020@serviceqrib.test
admin001@serviceqrib.test
```

Le domaine `.test` est destiné aux usages de test et ne doit pas être utilisé pour l'envoi réel de courriers électroniques.

### 8.4. Informations de contact

Les numéros de téléphone sont représentés par des valeurs fictives.

Exemple :

```text
FICTIF-001
```

Ces valeurs permettent de respecter la structure actuelle des documents sans utiliser de véritables numéros de téléphone.

Elles ne constituent pas des numéros joignables.

### 8.5. Protection des comptes fictifs

Les utilisateurs générés possèdent la valeur sentinelle suivante dans le champ `passwordHash` :

```text
!SEED_ACCOUNT_DISABLED!
```

Cette valeur ne constitue pas une véritable empreinte de mot de passe.

Les comptes sont marqués actifs afin de permettre la vérification des relations et des recherches de prestataires.

Le futur système d'authentification devra explicitement rejeter cette valeur sentinelle avant toute vérification de mot de passe.

La présence de cette valeur ne constitue pas, à elle seule, un mécanisme d'authentification complet.

### 8.6. Insertion des utilisateurs

La fonction `seedUsers()` utilise les adresses électroniques comme clés de recherche.

Les opérations d'insertion conditionnelle utilisent :

- `bulkWrite()`
- `updateOne`
- `$setOnInsert`
- `upsert: true`

L'index unique sur le champ `email` constitue une protection supplémentaire contre les doublons.

## 9. Génération des prestataires

### 9.1. Association aux utilisateurs

La fonction `generateProviders()` génère 80 profils prestataires.

Chaque profil est associé à un utilisateur de rôle `PROVIDER` à travers le champ `userId`.

L'identifiant est récupéré depuis la collection `users`.

Le script vérifie notamment l'existence de l'utilisateur attendu et la conformité de son rôle.

L'index unique sur `userId` empêche la création de plusieurs profils prestataires associés au même identifiant utilisateur.

### 9.2. Attribution des professions

Les professions sont attribuées de manière cyclique à partir de l'indice global du prestataire.

Le principe est le suivant :

```javascript
professionIndex = providerIndex % professions.length;
```

Avec 80 prestataires et 10 professions, chaque profession est attribuée à huit prestataires.

Le document du prestataire contient à la fois l'identifiant et le nom de sa profession.

```javascript
profession: {
  id: profession._id,
  name: profession.name
}
```

### 9.3. Informations professionnelles

Les profils contiennent notamment :

- Le nom complet.
- Le métier.
- Une description des services.
- Les informations de contact.
- La position géographique.
- La ville et la région.
- La disponibilité.
- Les évaluations agrégées.
- L'état de publication.
- Les dates de création et de modification.

Les profils sont initialement publiés afin de permettre leur utilisation dans les recherches géospatiales.

### 9.4. Disponibilité

La disponibilité est attribuée selon une séquence déterministe de cinq valeurs :

```javascript
[
  "available",
  "available",
  "available",
  "busy",
  "unavailable"
]
```

La séquence est parcourue à l'aide d'une opération de modulo.

Pour 80 prestataires générés, cette règle conduit théoriquement à la distribution suivante :

| Disponibilité | Nombre attendu | Pourcentage |
|---|---:|---:|
| `available` | 48 | 60 % |
| `busy` | 16 | 20 % |
| `unavailable` | 16 | 20 % |
| **Total** | **80** | **100 %** |

Cette distribution découle de l'algorithme de génération. Elle peut évoluer si les disponibilités sont modifiées après le peuplement.

### 9.5. Insertion des prestataires

La fonction `seedProviders()` utilise le champ `userId` comme clé de recherche.

Les profils existants ne sont pas remplacés lors d'une nouvelle exécution du peuplement.

Les données initiales sont insérées uniquement lorsqu'aucun profil correspondant n'existe.

## 10. Génération des coordonnées géographiques

### 10.1. Objectif

La fonction `generateLocation()` génère des positions géographiques autour des coordonnées de référence des villes.

L'objectif est de disposer de prestataires répartis à différentes distances afin de tester les recherches par proximité.

Les coordonnées générées sont stockées au format GeoJSON Point.

### 10.2. Paramètres de génération

L'algorithme utilise notamment :

- Les coordonnées centrales de la ville.
- L'indice global du prestataire.
- Un rayon terrestre de référence de 6 371 000 mètres.
- Une distance déterministe.
- Une direction angulaire déterministe.

La distance est calculée selon la formule suivante :

```javascript
const distance = 500 + ((index * 1379) % 9500);
```

Pour les indices utilisés, cette formule produit des distances théoriques comprises entre 500 mètres inclus et 10 000 mètres exclus.

La direction est calculée à partir de l'indice :

```javascript
const angle = (index * 137.508) % 360;
```

L'angle est ensuite converti en radians pour les calculs trigonométriques.

L'utilisation de ces deux formules permet de répartir les positions dans différentes directions et à différentes distances.

### 10.3. Calcul sphérique

La génération utilise des formules de destination géographique sur une sphère.

Les variables utilisées sont :

- φ1 : latitude initiale en radians.
- λ1 : longitude initiale en radians.
- θ : direction en radians.
- d : distance en mètres.
- R : rayon terrestre de référence.
- δ : distance angulaire, égale à d/R.

La latitude de destination est calculée selon le principe suivant :

```text
φ2 = asin(
    sin(φ1) × cos(δ)
    + cos(φ1) × sin(δ) × cos(θ)
)
```

La longitude de destination est calculée selon le principe suivant :

```text
λ2 = λ1 + atan2(
    sin(θ) × sin(δ) × cos(φ1),
    cos(δ) - sin(φ1) × sin(φ2)
)
```

Les coordonnées obtenues sont reconverties en degrés et arrondies à six décimales.

### 10.4. Format GeoJSON

Exemple de position générée :

```javascript
{
  type: "Point",
  coordinates: [-7.5898, 33.577597]
}
```

L'ordre des coordonnées est obligatoirement :

```text
[longitude, latitude]
```

Le validateur MongoDB contrôle le type GeoJSON, le nombre de coordonnées et leurs intervalles de valeurs.

L'index `2dsphere` permet ensuite d'exploiter ces positions dans les recherches géospatiales.

### 10.5. Limites de la génération géographique

Les positions sont synthétiques.

L'algorithme ne vérifie pas :

- L'existence d'une adresse réelle.
- La présence d'un bâtiment.
- L'accessibilité par la route.
- Les limites administratives exactes des villes.
- La présence éventuelle d'une zone maritime.

Certaines positions peuvent donc se trouver en dehors des zones habitées.

Les distances calculées par MongoDB peuvent également différer légèrement des distances théoriques de génération en raison des conventions géospatiales et de l'arrondi des coordonnées.

## 11. Génération des avis

### 11.1. Principe général

La fonction `generateReviews()` génère des avis associés aux prestataires et aux utilisateurs de rôle CLIENT.

Les clients sont triés selon leur adresse électronique.

Les prestataires sont également triés selon leur adresse électronique de contact.

Ce tri permet de maintenir un ordre déterministe lors de la génération des avis.

### 11.2. Nombre d'avis par prestataire

Le nombre d'avis générés pour chaque prestataire dépend de son indice.

```javascript
const reviewCount = providerIndex % 7;
```

Chaque prestataire reçoit donc entre zéro et six avis.

Pour 80 prestataires indexés de 0 à 79, le nombre total est :

```text
11 cycles complets de 7 prestataires :

11 × (0 + 1 + 2 + 3 + 4 + 5 + 6) = 231

3 prestataires supplémentaires :

0 + 1 + 2 = 3

Total = 231 + 3 = 234 avis
```

### 11.3. Sélection des clients

Les clients sont sélectionnés selon une règle déterministe.

Le principe est le suivant :

```javascript
const clientIndex =
  (providerIndex * 3 + reviewIndex) % clients.length;
```

Cette règle permet d'attribuer différents clients aux avis d'un même prestataire.

L'index composé unique sur `providerId` et `clientId` garantit également l'absence de plusieurs documents d'avis pour un même couple client-prestataire.

### 11.4. Génération des notes

Les notes sont générées selon la formule suivante :

```javascript
const score =
  1 + ((providerIndex * 7 + reviewIndex * 3) % 5);
```

Cette formule produit des notes entières comprises entre 1 et 5.

Le validateur de la collection `reviews` contrôle également cet intervalle.

Les commentaires sont sélectionnés en fonction des notes afin de disposer de données de démonstration cohérentes.

### 11.5. Attribution des statuts

Les avis sont répartis entre trois statuts de modération.

Le principe de génération est le suivant :

```javascript
const value = providerIndex + reviewIndex;

if (value % 11 === 0) {
  status = "rejected";
} else if (value % 7 === 0) {
  status = "pending";
} else {
  status = "published";
}
```

La condition de rejet est évaluée avant la condition de mise en attente.

Cette priorité fait partie du caractère déterministe de l'algorithme.

### 11.6. Distribution obtenue

| Statut | Nombre d'avis | Pourcentage |
|---|---:|---:|
| `published` | 183 | 78,21 % |
| `pending` | 30 | 12,82 % |
| `rejected` | 21 | 8,97 % |
| **Total** | **234** | **100 %** |

Seuls les avis publiés participent au calcul des évaluations agrégées.

### 11.7. Insertion des avis

La fonction `seedReviews()` utilise une combinaison de deux champs comme clé de recherche :

- `providerId`
- `clientId`

Les opérations d'insertion conditionnelle permettent d'éviter les doublons lors des exécutions successives.

Les avis existants ne sont pas automatiquement remplacés par leurs valeurs initiales.

## 12. Calcul des évaluations agrégées

### 12.1. Objectif

La collection `providers` contient un sous-document `rating` permettant de consulter directement les évaluations agrégées d'un prestataire.

Cette dénormalisation évite de recalculer systématiquement les notes lors de chaque recherche.

### 12.2. Valeurs initiales

Lors de la génération des profils, les évaluations sont initialisées comme suit :

```javascript
rating: {
  average: null,
  count: 0
}
```

### 12.3. Agrégation des avis publiés

La fonction `updateProviderRatings()` calcule les statistiques à partir de la collection `reviews`.

Le pipeline repose sur les étapes suivantes :

1. Sélection des avis publiés associés aux prestataires concernés.
2. Regroupement des avis par identifiant prestataire.
3. Calcul de la moyenne des notes.
4. Calcul du nombre d'avis.
5. Arrondi de la moyenne à deux décimales.

Exemple de pipeline équivalent pour consulter les statistiques de tous les prestataires évalués :

```javascript
db.reviews.aggregate([
  {
    $match: {
      status: "published"
    }
  },
  {
    $group: {
      _id: "$providerId",
      average: { $avg: "$score" },
      count: { $sum: 1 }
    }
  },
  {
    $project: {
      average: { $round: ["$average", 2] },
      count: 1
    }
  }
])
```

Dans le script réel, le filtrage porte également sur les identifiants des prestataires concernés par le peuplement.

### 12.4. Mise à jour des profils

Les statistiques obtenues sont associées aux prestataires correspondants.

Les prestataires sans avis publié conservent ou retrouvent les valeurs suivantes :

```javascript
{
  average: null,
  count: 0
}
```

Les mises à jour sont effectuées à l'aide de `bulkWrite()`.

Le script ne modifie les évaluations et la date `updatedAt` que lorsque les valeurs calculées diffèrent des valeurs stockées.

### 12.5. Résultats obtenus

| Catégorie | Nombre |
|---|---:|
| Prestataires possédant au moins un avis publié | 67 |
| Prestataires sans avis publié | 13 |
| **Total** | **80** |

La cohérence des évaluations a été vérifiée à l'aide d'agrégations MongoDB et de tests d'intégration.

Aucune incohérence n'a été détectée dans le jeu de données validé.

## 13. Idempotence du peuplement

### 13.1. Définition

Une opération est dite idempotente lorsque sa répétition, dans les mêmes conditions, ne produit pas de modifications supplémentaires après la première exécution réussie.

L'idempotence constitue un objectif important du processus d'initialisation et de peuplement.

### 13.2. Mécanismes utilisés

Le script utilise principalement :

- `bulkWrite()` pour regrouper les opérations.
- `updateOne` pour rechercher les documents correspondants.
- `$setOnInsert` pour définir les valeurs lors de l'insertion.
- `upsert: true` pour créer les documents absents.
- Des index uniques pour empêcher les doublons.

Exemple de principe :

```javascript
db.professions.updateOne(
  { slug: "plombier" },
  {
    $setOnInsert: {
      name: "Plombier",
      slug: "plombier",
      isActive: true,
      createdAt: new Date()
    }
  },
  { upsert: true }
)
```

Si le document existe déjà, les valeurs définies dans `$setOnInsert` ne sont pas réappliquées.

### 13.3. Clés de recherche utilisées

| Collection | Clé de recherche |
|---|---|
| `professions` | `slug` |
| `users` | `email` |
| `providers` | `userId` |
| `reviews` | `providerId` et `clientId` |

Ces clés correspondent aux contraintes d'unicité définies dans les index MongoDB.

### 13.4. Résultats de la première exécution

| Collection | Documents insérés |
|---|---:|
| `professions` | 10 |
| `users` | 101 |
| `providers` | 80 |
| `reviews` | 234 |
| **Total** | **425** |

La première exécution a également actualisé les évaluations de 67 prestataires.

### 13.5. Résultats de la seconde exécution

Sur le même jeu de données, sans modification intermédiaire :

| Collection | Nouveaux documents | Documents déjà existants |
|---|---:|---:|
| `professions` | 0 | 10 |
| `users` | 0 | 101 |
| `providers` | 0 | 80 |
| `reviews` | 0 | 234 |

Le nombre d'évaluations actualisées était également égal à zéro.

### 13.6. Vérification de la stabilité des documents

Une comparaison des documents avant et après la réexécution des scripts a été réalisée sur la base de test.

Les documents ont été triés et sérialisés au format Extended JSON non relaxé.

La comparaison des deux représentations a retourné `true`.

Cette vérification confirme que les documents observés n'ont pas changé lors de cette réexécution.

Des tests automatisés vérifient également la stabilité des documents et des définitions des collections et des index.

### 13.7. Limites de l'idempotence

Le script ne constitue pas un mécanisme de restauration complète du jeu de données initial.

Les documents existants peuvent conserver des modifications effectuées après le peuplement.

Les évaluations agrégées peuvent être actualisées lorsque les avis correspondants ont changé.

Les opérations ne sont pas regroupées dans une transaction globale.

Une interruption peut donc laisser un peuplement partiellement exécuté. Une nouvelle exécution peut compléter les données manquantes lorsque les conditions nécessaires restent satisfaites.

## 14. Sécurité du script de peuplement

### 14.1. Risque identifié

Un script de génération de données fictives ne doit pas être exécuté accidentellement sur une base de production ou sur une base non autorisée.

Une fonction de contrôle appelée `validateSeedEnvironment()` est exécutée avant la connexion à MongoDB.

### 14.2. Environnements autorisés

| NODE_ENV | Bases autorisées |
|---|---|
| `development` | `local_services` |
| `test` | `local_services_test`, `local_services_integration_test` |

Les autres environnements, notamment `production`, sont refusés.

La correspondance entre l'environnement et le nom de la base est également contrôlée.

### 14.3. Adresses MongoDB autorisées

Les seules URI autorisées par le script de peuplement sont :

```text
mongodb://127.0.0.1:27017
mongodb://localhost:27017
```

Ce contrôle repose sur une liste explicite de valeurs autorisées.

Une URI différente est refusée, même si elle correspond à une autre instance MongoDB locale.

### 14.4. Comportement en cas de configuration invalide

| Situation | Message d'erreur |
|---|---|
| Environnement non autorisé | Seeding is only allowed in development or test environments |
| Base non autorisée | Seeding is not allowed for this database |
| URI non autorisée | Seeding is only allowed on the configured local MongoDB server |

Le script se termine avec un code de sortie égal à 1 lorsqu'une erreur est rencontrée.

Les contrôles sont exécutés avant l'appel à la fonction de connexion.

### 14.5. Limites des protections

Ces mécanismes concernent spécifiquement le script de peuplement.

Ils ne constituent pas un système de contrôle des accès MongoDB.

Le script `init-db.js` ne dispose pas du même mécanisme indépendant de restriction des environnements.

Une configuration correcte des variables d'environnement reste donc indispensable avant son exécution.

La configuration locale de MongoDB devra être sécurisée avant tout déploiement réel.

La liste stricte des URI autorisées devra également être adaptée si le projet utilise ultérieurement une architecture Docker Compose avec un nom d'hôte différent.

## 15. Exécution des scripts

### 15.1. Prérequis

Avant le peuplement :

- Installer les dépendances du backend.
- Configurer le fichier `backend/.env`.
- Démarrer MongoDB.
- Vérifier la base de données ciblée.
- Initialiser les collections, les validateurs et les index.

### 15.2. Configuration de développement

Le fichier `backend/.env` contient notamment :

```dotenv
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB_NAME=local_services
```

### 15.3. Initialisation et peuplement

Depuis la racine du projet :

```bash
node database/scripts/init-db.js
node database/scripts/seed-db.js
```

### 15.4. Peuplement de la base de test sous PowerShell

Les variables d'environnement peuvent être temporairement définies dans la session PowerShell.

```powershell
$env:NODE_ENV = "test"
$env:MONGODB_DB_NAME = "local_services_test"
$env:MONGODB_URI = "mongodb://127.0.0.1:27017"

node database/scripts/init-db.js
node database/scripts/seed-db.js
```

Après les vérifications, supprimer ces variables temporaires afin de permettre la lecture de la configuration du fichier `.env` lors des prochaines exécutions :

```powershell
Remove-Item Env:NODE_ENV
Remove-Item Env:MONGODB_DB_NAME
Remove-Item Env:MONGODB_URI
```

Cette procédure suppose que ces variables n'étaient pas nécessaires à une autre configuration préexistante de la session.

### 15.5. Tests d'intégration

La suite de tests automatisés utilise la base :

```text
local_services_integration_test
```

Elle exécute automatiquement les scripts d'initialisation et de peuplement avant les vérifications.

Depuis le dossier `backend/` :

```bash
npm run test:integration
```

## 16. Vérification des données générées

Les commandes suivantes peuvent être exécutées dans MongoDB Shell.

Sélectionner la base de développement :

```javascript
use local_services
```

### 16.1. Vérification des quantités

```javascript
db.getCollectionNames().sort().map(name => ({
  collection: name,
  documents: db.getCollection(name).countDocuments({})
}))
```

Résultats attendus après un peuplement initial sur une base vide :

| Collection | Documents |
|---|---:|
| `users` | 101 |
| `professions` | 10 |
| `providers` | 80 |
| `reviews` | 234 |
| `refresh_tokens` | 0 |
| **Total** | **425** |

### 16.2. Distribution des utilisateurs par rôle

```javascript
db.users.aggregate([
  {
    $group: {
      _id: "$role",
      total: { $sum: 1 }
    }
  },
  {
    $sort: {
      total: -1
    }
  }
])
```

### 16.3. Distribution des prestataires par ville

```javascript
db.providers.aggregate([
  {
    $group: {
      _id: "$address.city",
      total: { $sum: 1 }
    }
  },
  {
    $sort: {
      total: -1,
      _id: 1
    }
  }
])
```

### 16.4. Distribution par profession

```javascript
db.providers.aggregate([
  {
    $group: {
      _id: "$profession.name",
      total: { $sum: 1 }
    }
  },
  {
    $sort: {
      _id: 1
    }
  }
])
```

### 16.5. Distribution par disponibilité

```javascript
db.providers.aggregate([
  {
    $group: {
      _id: "$availability.status",
      total: { $sum: 1 }
    }
  },
  {
    $sort: {
      total: -1
    }
  }
])
```

### 16.6. Distribution des avis par statut

```javascript
db.reviews.aggregate([
  {
    $group: {
      _id: "$status",
      total: { $sum: 1 }
    }
  },
  {
    $sort: {
      total: -1
    }
  }
])
```

### 16.7. Prestataires évalués

```javascript
db.providers.countDocuments({
  "rating.count": { $gt: 0 }
})
```

Résultat attendu :

```text
67
```

### 16.8. Prestataires sans évaluation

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

## 17. Validation expérimentale

Le jeu de données a été vérifié à travers MongoDB Shell, MongoDB Compass et les tests d'intégration.

| Vérification | Résultat local |
|---|---|
| Nombre de professions | 10 |
| Nombre d'utilisateurs | 101 |
| Nombre de prestataires | 80 |
| Nombre d'avis | 234 |
| Nombre de villes | 6 |
| Nombre de prestataires par profession | 8 |
| Nombre total de documents | 425 |
| Nombre total d'index | 16 |
| Prestataires possédant des coordonnées valides | 80 |
| Prestataires évalués | 67 |
| Prestataires sans évaluation | 13 |
| Incohérences référentielles détectées | 0 |
| Incohérences des évaluations détectées | 0 |
| Nouveaux documents après réexécution sans modification | 0 |
| Évaluations actualisées après réexécution sans modification | 0 |

Les contrôles de sécurité ont également confirmé le rejet des configurations de peuplement non autorisées testées.

Les tests d'intégration MongoDB ont été validés localement avec 41 tests réussis et aucun échec.

Le pipeline GitHub Actions intégrant une instance MongoDB a également été exécuté avec succès.

## 18. Limites et évolutions prévues

Le jeu de données actuel est adapté au développement et à la validation fonctionnelle de ServiceQrib.

Il présente néanmoins plusieurs limites :

- Volume limité à 80 prestataires.
- Absence de véritables adresses postales.
- Coordonnées géographiques synthétiques.
- Informations de contact non utilisables dans un contexte réel.
- Distribution des professions et des disponibilités définie artificiellement.
- Absence de véritable authentification des comptes fictifs.
- Absence de transaction globale pour le peuplement.
- Absence de gestion complète des conflits avec des données préexistantes.
- Absence de mécanisme de restauration automatique du jeu de données initial.

Le jeu de données ne constitue pas un échantillon représentatif du marché marocain des services de proximité.

Des jeux de données plus volumineux pourront être développés ultérieurement pour les tests de charge et les analyses de performances.

## 19. Documentation complémentaire

- [Présentation générale de la base MongoDB](README.md)
- [Modèle de données](data-model.md)
- [Documentation des index](indexes.md)
- [Requêtes géospatiales](geospatial-queries.md)
- [Script de peuplement](../../database/scripts/seed-db.js)
- [Script d'initialisation](../../database/scripts/init-db.js)
- [Tests d'intégration MongoDB](../../backend/tests/integration/database.test.js)
- [README principal](../../README.md)

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Feature 02

**Version de référence :** v0.3.0 — Database Initialization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027
