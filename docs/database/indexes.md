# Documentation des index MongoDB — ServiceQrib

**Feature 06 :** l'index unique `idx_professions_name_unique` sur `name`, collation `fr` de force 2, est ajouté aux définitions afin de garantir l'unicité insensible à la casse. Il porte le total cible à 17 index après migration ; la base de développement de référence en conserve 16 tant que la migration n'est pas autorisée. Pré-vérification, procédure et limites : [Avis et administration](../development/reviews-administration.md). Les chiffres v0.4 des sections historiques ci-dessous décrivent l'état avant cette évolution.

## 1. Introduction

L'indexation constitue un élément essentiel de l'architecture MongoDB de ServiceQrib.

Les index permettent d'améliorer l'efficacité de certaines opérations de recherche, de garantir des contraintes d'unicité et de prendre en charge les recherches géospatiales.

Cette documentation présente les index des Features 02 et 03 du Sprint 02, jusqu'à la version v0.4.0.

## 2. Objectifs de l'indexation

La stratégie d'indexation de ServiceQrib répond aux objectifs suivants :

- Garantir l'unicité des adresses électroniques.
- Garantir l'unicité des identifiants textuels des professions.
- Empêcher la création de plusieurs profils prestataires pour un même utilisateur.
- Empêcher la duplication des avis pour un même couple client-prestataire.
- Garantir l'unicité des empreintes des jetons de renouvellement.
- Faciliter les recherches par métier et disponibilité.
- Faciliter les recherches par évaluation et par ville.
- Permettre les recherches géographiques par proximité.
- Faciliter la consultation des avis.
- Préparer la gestion des familles de jetons.

## 3. Types d'index utilisés

### 3.1. Index automatique

MongoDB crée automatiquement un index unique sur le champ `_id` lors de la création d'une collection standard.

Cet index est nommé `_id_`.

Il garantit l'unicité de l'identifiant de chaque document dans sa collection.

ServiceQrib possède cinq collections et donc cinq index automatiques.

### 3.2. Index simple

Un index simple porte sur un seul champ.

Exemple :

```javascript
{
  "address.city": 1
}
```

La valeur `1` représente un ordre croissant.

La valeur `-1` représente un ordre décroissant.

Un index simple peut faciliter les recherches et les tris portant sur le champ indexé.

### 3.3. Index composé

Un index composé porte sur plusieurs champs.

Exemple :

```javascript
{
  "profession.id": 1,
  "availability.status": 1
}
```

L'ordre des champs est important, car MongoDB peut notamment exploiter les préfixes d'un index composé.

Cet index peut faciliter une recherche par profession seule ou une recherche combinant profession et disponibilité.

Il ne constitue pas nécessairement un index efficace pour une recherche portant uniquement sur la disponibilité.

### 3.4. Index unique

Un index unique empêche plusieurs documents de posséder la même valeur indexée ou la même combinaison de valeurs indexées.

Exemple :

```javascript
db.users.createIndex(
  { email: 1 },
  { unique: true }
)
```

L'unicité constitue une propriété d'un index. Elle peut être appliquée à un index simple ou composé.

### 3.5. Index géospatial

MongoDB propose notamment le type d'index `2dsphere` pour les opérations géographiques reposant sur une représentation sphérique de la Terre.

ServiceQrib utilise cet index sur le champ `location` de la collection `providers`.

Il permet notamment l'exécution des opérations `$near` et `$geoNear` avec des données GeoJSON.

## 4. Organisation générale des index

La cible après migration autorisée possède 17 index ; la référence v0.6.0 en possède 16.

| Collection | Index automatiques | Index personnalisés | Total |
|---|---:|---:|---:|
| `users` | 1 | 1 | 2 |
| `professions` | 1 | 2 | 3 |
| `providers` | 1 | 5 | 6 |
| `reviews` | 1 | 2 | 3 |
| `refresh_tokens` | 1 | 2 | 3 |
| **Total** | **5** | **12** | **17** |

Les 12 index personnalisés après migration comprennent :

- 6 index uniques.
- 5 index classiques non uniques.
- 1 index géospatial.

Les cinq index automatiques sur `_id` sont également uniques.

## 5. Index de la collection users

### 5.1. Liste des index

| Nom | Champs | Type | Unique |
|---|---|---|---|
| `_id_` | `_id: 1` | Automatique | Oui |
| `idx_users_email` | `email: 1` | Simple | Oui |

### 5.2. Index idx_users_email

Définition :

```javascript
{
  key: { email: 1 },
  name: "idx_users_email",
  unique: true
}
```

Cet index garantit qu'une même adresse électronique ne peut pas être enregistrée plusieurs fois avec exactement la même valeur.

Il prépare également les futures opérations de recherche de comptes lors de l'authentification.

Exemple de requête :

```javascript
db.users.findOne({
  email: "provider001@serviceqrib.test"
})
```

La normalisation des adresses électroniques, notamment la gestion des majuscules et des espaces, devra être assurée par la logique applicative.

L'index ne garantit pas à lui seul l'existence réelle de l'adresse électronique.

## 6. Index de la collection professions

### 6.1. Liste des index

| Nom | Champs | Type | Unique |
|---|---|---|---|
| `_id_` | `_id: 1` | Automatique | Oui |
| `idx_professions_slug` | `slug: 1` | Simple | Oui |
| `idx_professions_name_unique` | `name: 1`, collation `fr` force 2 | Simple | Oui |

### 6.2. Index idx_professions_slug

Définition :

```javascript
{
  key: { slug: 1 },
  name: "idx_professions_slug",
  unique: true
}
```

Cet index garantit l'unicité du slug de chaque profession.

Il facilite également la recherche d'un métier à partir de son identifiant textuel.

Exemple :

```javascript
db.professions.findOne({
  slug: "plombier",
  isActive: true
})
```

Le champ `isActive` ne fait pas partie de cet index. MongoDB peut utiliser l'index sur le slug puis vérifier la condition supplémentaire.

Le format du slug est contrôlé séparément par le validateur JSON Schema.

## 7. Index de la collection providers

### 7.1. Liste des index

| Nom | Champs | Type | Unique |
|---|---|---|---|
| `_id_` | `_id: 1` | Automatique | Oui |
| `idx_providers_user_id` | `userId: 1` | Simple | Oui |
| `idx_providers_profession_availability` | `profession.id: 1`, `availability.status: 1` | Composé | Non |
| `idx_providers_rating` | `rating.average: -1` | Simple | Non |
| `idx_providers_city` | `address.city: 1` | Simple | Non |
| `idx_providers_location` | `location: 2dsphere` | Géospatial | Non |

La collection `providers` possède le plus grand nombre d'index, car elle constitue la collection centrale des futures recherches de ServiceQrib.

### 7.2. Index idx_providers_user_id

Définition :

```javascript
{
  key: { userId: 1 },
  name: "idx_providers_user_id",
  unique: true
}
```

Cet index garantit qu'un même identifiant utilisateur ne peut pas être associé à plusieurs profils prestataires.

Il permet également de retrouver le profil professionnel correspondant à un compte utilisateur.

Exemple :

```javascript
const user = db.users.findOne({
  email: "provider001@serviceqrib.test"
})

db.providers.findOne({
  userId: user._id
})
```

Cette contrainte ne garantit pas automatiquement que l'utilisateur référencé existe ou possède le rôle PROVIDER.

Ces conditions doivent être vérifiées par les scripts et les services applicatifs.

### 7.3. Index idx_providers_profession_availability

Définition :

```javascript
{
  key: {
    "profession.id": 1,
    "availability.status": 1
  },
  name: "idx_providers_profession_availability"
}
```

Cet index composé est destiné aux recherches combinant le métier et la disponibilité du prestataire.

Exemple :

```javascript
const profession = db.professions.findOne({
  slug: "plombier"
})

db.providers.find({
  "profession.id": profession._id,
  "availability.status": "available",
  isPublished: true
})
```

L'ordre des champs a été choisi pour privilégier les recherches commençant par le métier.

L'index peut également être exploité pour une recherche portant uniquement sur `profession.id`.

Le champ `isPublished` ne fait pas partie de cet index.

L'utilisation effective de cet index dépend du plan d'exécution choisi par MongoDB.

### 7.4. Index idx_providers_rating

Définition :

```javascript
{
  key: {
    "rating.average": -1
  },
  name: "idx_providers_rating"
}
```

Cet index est destiné aux recherches et aux tris portant sur la note moyenne des prestataires.

Exemple :

```javascript
db.providers.find({
  "rating.average": { $gte: 4 },
  isPublished: true
}).sort({
  "rating.average": -1
})
```

Cette requête recherche les prestataires publiés possédant une note moyenne supérieure ou égale à 4.

L'ordre décroissant correspond à un cas d'utilisation fréquent consistant à afficher les prestataires les mieux évalués en premier.

Un index simple peut également être parcouru dans le sens inverse par MongoDB.

### 7.5. Index idx_providers_city

Définition :

```javascript
{
  key: {
    "address.city": 1
  },
  name: "idx_providers_city"
}
```

Cet index facilite les recherches textuelles portant sur la ville du prestataire.

Exemple :

```javascript
db.providers.find({
  "address.city": "Agadir",
  isPublished: true
})
```

La recherche par ville complète les fonctionnalités géospatiales.

Elle ne remplace pas la recherche par distance, car les limites administratives d'une ville ne correspondent pas nécessairement à un rayon géographique.

### 7.6. Index idx_providers_location

Définition :

```javascript
{
  key: {
    location: "2dsphere"
  },
  name: "idx_providers_location"
}
```

Cet index est essentiel au fonctionnement des recherches géospatiales de ServiceQrib.

Les positions des prestataires sont stockées sous forme de documents GeoJSON Point.

Exemple :

```javascript
{
  type: "Point",
  coordinates: [-7.5898, 33.577597]
}
```

L'ordre des coordonnées est :

```text
[longitude, latitude]
```

Exemple de recherche dans un rayon de 5 kilomètres :

```javascript
db.providers.find({
  location: {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [-7.5898, 33.5731]
      },
      $maxDistance: 5000
    }
  },
  isPublished: true
})
```

Cette requête recherche les prestataires publiés situés à une distance maximale de 5 000 mètres du point de référence.

L'opérateur `$near` retourne les résultats du plus proche au plus éloigné.

Avec des coordonnées GeoJSON et un index `2dsphere`, les distances sont exprimées en mètres.

Les distances obtenues sont des distances géographiques et non des distances routières.

L'index géospatial est également utilisé par l'étape d'agrégation `$geoNear`.

## 8. Index de la collection reviews

### 8.1. Liste des index

| Nom | Champs | Type | Unique |
|---|---|---|---|
| `_id_` | `_id: 1` | Automatique | Oui |
| `idx_reviews_provider_date` | `providerId: 1`, `createdAt: -1` | Composé | Non |
| `idx_reviews_provider_client` | `providerId: 1`, `clientId: 1` | Composé | Oui |

### 8.2. Index idx_reviews_provider_date

Définition :

```javascript
{
  key: {
    providerId: 1,
    createdAt: -1
  },
  name: "idx_reviews_provider_date"
}
```

Cet index est destiné à faciliter la consultation des avis d'un prestataire dans un ordre chronologique décroissant.

Exemple :

```javascript
const provider = db.providers.findOne({
  "contact.email": "provider001@serviceqrib.test"
})

db.reviews.find({
  providerId: provider._id,
  status: "published"
}).sort({
  createdAt: -1
})
```

Le champ `providerId` permet de sélectionner les avis associés au prestataire.

Le champ `createdAt` permet de les ordonner du plus récent au plus ancien.

Le statut de modération ne fait pas partie de cet index et constitue une condition de filtrage supplémentaire.

### 8.3. Index idx_reviews_provider_client

Définition :

```javascript
{
  key: {
    providerId: 1,
    clientId: 1
  },
  name: "idx_reviews_provider_client",
  unique: true
}
```

Cet index composé unique garantit qu'un même client ne peut pas posséder plusieurs documents d'avis concernant le même prestataire.

Exemple de recherche d'un avis existant :

```javascript
const provider = db.providers.findOne({
  "contact.email": "provider002@serviceqrib.test"
})

const client = db.users.findOne({
  email: "client004@serviceqrib.test"
})

db.reviews.findOne({
  providerId: provider._id,
  clientId: client._id
})
```

La contrainte d'unicité s'applique à la combinaison des deux identifiants.

Un client peut donc posséder plusieurs avis concernant différents prestataires.

Un prestataire peut également recevoir plusieurs avis provenant de clients différents.

La contrainte s'applique quel que soit le statut de modération de l'avis.

## 9. Index de la collection refresh_tokens

### 9.1. Liste des index

| Nom | Champs | Type | Unique |
|---|---|---|---|
| `_id_` | `_id: 1` | Automatique | Oui |
| `idx_refresh_tokens_hash` | `tokenHash: 1` | Simple | Oui |
| `idx_refresh_tokens_family` | `familyId: 1` | Simple | Non |

### 9.2. Index idx_refresh_tokens_hash

Définition :

```javascript
{
  key: {
    tokenHash: 1
  },
  name: "idx_refresh_tokens_hash",
  unique: true
}
```

Cet index garantit l'unicité des empreintes de jetons de renouvellement.

Il prépare la recherche d'un jeton à partir de son empreinte.

Exemple illustratif :

```javascript
db.refresh_tokens.findOne({
  tokenHash: "EXAMPLE_TOKEN_HASH"
})
```

L'index ne constitue pas un mécanisme de chiffrement ou de hachage. La Feature 03 calcule l'empreinte SHA-256 avant l'écriture : le jeton opaque brut n'est jamais enregistré dans MongoDB.

### 9.3. Index idx_refresh_tokens_family

Définition :

```javascript
{
  key: {
    familyId: 1
  },
  name: "idx_refresh_tokens_family"
}
```

Cet index prépare la recherche des jetons appartenant à une même famille.

Exemple illustratif :

```javascript
db.refresh_tokens.find({
  familyId: ObjectId("650000000000000000000007")
})
```

Il facilite les opérations de rotation transactionnelle, de révocation et de détection de réutilisation d'une famille de sessions.

### 9.4. Absence d'index TTL

Aucun index TTL n'est défini sur le champ `expiresAt`. La présence d'une date d'expiration ne provoque donc pas automatiquement la suppression du document.

Ce choix est volontaire : la conservation des enregistrements permet de détecter la réutilisation d'un jeton ancien ou expiré. Une purge applicative pourra être ajoutée après définition d'une durée de rétention de sécurité.

## 10. Définition centralisée des index

Les index personnalisés sont définis dans le fichier :

[database/scripts/indexes.js](../../database/scripts/indexes.js)

Cette centralisation permet de :

- Regrouper les définitions dans un seul fichier.
- Éviter la duplication des configurations.
- Faciliter la maintenance des index.
- Réutiliser les définitions dans les tests automatisés.
- Garantir une configuration cohérente entre les environnements.

Le script [init-db.js](../../database/scripts/init-db.js) utilise ces définitions pour créer les index nécessaires à chaque collection.

La méthode du driver MongoDB utilisée est `createIndexes()`.

La réexécution du script avec les mêmes définitions ne crée pas de nouveaux index en double.

Une modification incompatible d'un index existant peut toutefois nécessiter une migration explicite.

## 11. Vérification des index

### 11.1. Vérification avec MongoDB Shell

Se connecter au serveur MongoDB local :

```bash
mongosh
```

Sélectionner la base de développement :

```javascript
use local_services
```

Afficher les index de chaque collection :

```javascript
db.users.getIndexes()
db.professions.getIndexes()
db.providers.getIndexes()
db.reviews.getIndexes()
db.refresh_tokens.getIndexes()
```

### 11.2. Vérification du nombre total d'index

```javascript
db.getCollectionNames().map(name => ({
  collection: name,
  indexes: db.getCollection(name).getIndexes().length
}))
```

Le nombre total attendu après migration et initialisation est de 17 index, en l'absence d'index supplémentaires.

### 11.3. Vérification de l'index géospatial

```javascript
db.providers.getIndexes().find(
  index => index.name === "idx_providers_location"
)
```

La définition retournée doit notamment contenir :

```javascript
{
  key: {
    location: "2dsphere"
  },
  name: "idx_providers_location"
}
```

MongoDB retourne également des métadonnées supplémentaires relatives à la version et à la configuration de l'index.

### 11.4. Vérification avec MongoDB Compass

Les index peuvent être consultés dans MongoDB Compass en suivant les étapes suivantes :

1. Se connecter au serveur MongoDB local.
2. Sélectionner la base de données.
3. Sélectionner une collection.
4. Ouvrir l'onglet Indexes.
5. Vérifier le nom, les champs, le type et les propriétés de chaque index.

Les 16 index de la référence v0.6.0 et les 17 index de la base de tests après migration ont été vérifiés séparément.

## 12. Analyse des performances

### 12.1. Utilisation de explain()

MongoDB fournit la méthode `explain()` pour examiner le plan d'exécution d'une requête.

Exemple :

```javascript
db.providers.find({
  "address.city": "Casablanca"
}).explain("executionStats")
```

Les informations à examiner comprennent notamment :

| Indicateur | Signification |
|---|---|
| `winningPlan` | Plan d'exécution sélectionné |
| `nReturned` | Nombre de documents retournés |
| `totalDocsExamined` | Nombre de documents examinés |
| `totalKeysExamined` | Nombre de clés d'index examinées |
| `executionTimeMillis` | Temps d'exécution mesuré en millisecondes |

### 12.2. Principales étapes d'exécution

Selon la requête et le moteur d'exécution, MongoDB peut notamment utiliser des étapes telles que :

- `COLLSCAN` : parcours des documents de la collection.
- `IXSCAN` : parcours d'un index.
- `FETCH` : récupération des documents correspondants.
- `GEO_NEAR_2DSPHERE` : opération de proximité géospatiale utilisant un index 2dsphere.

La structure exacte du plan dépend de la version de MongoDB et de la requête exécutée.

### 12.3. Limites des mesures actuelles

Le jeu de données contient seulement 80 prestataires.

Cette quantité est suffisante pour vérifier le fonctionnement des index et des recherches géospatiales, mais ne permet pas de démontrer les performances de l'application à grande échelle.

Aucun benchmark comparatif complet avec et sans index n'a été réalisé dans cette fonctionnalité.

Les exemples utilisant `explain()` constituent des méthodes d'analyse proposées et non des résultats de benchmarks déjà mesurés.

La présence d'un index ne garantit pas son utilisation systématique par MongoDB.

## 13. Validation automatisée

Les tests d'intégration vérifient notamment :

- L'existence des cinq collections.
- La présence des index attendus.
- La conformité des champs indexés.
- La conformité de l'ordre des champs des index composés.
- Les propriétés d'unicité.
- La présence de l'index géospatial 2dsphere.
- Le fonctionnement des recherches géospatiales.
- La stabilité de la structure des index après réexécution des scripts.

### 13.1. Contraintes d'unicité testées

| Index | Cas testé | Résultat local |
|---|---|---|
| `idx_users_email` | Adresse électronique dupliquée | Rejeté |
| `idx_professions_slug` | Slug dupliqué | Rejeté |
| `idx_providers_user_id` | Profil utilisateur dupliqué | Rejeté |
| `idx_reviews_provider_client` | Couple client-prestataire dupliqué | Rejeté |
| `idx_refresh_tokens_hash` | Empreinte de jeton dupliquée | Rejeté |

Une violation d'un index unique peut produire une erreur de type :

```text
MongoServerError: E11000 duplicate key error
```

Le code d'erreur MongoDB correspondant est `11000`.

Les tests automatisés vérifient ce code et l'index concerné.

### 13.2. Validation géospatiale

Les tests d'intégration ont confirmé le fonctionnement de `$near` et `$geoNear` sur les données fictives.

Pour le point de référence de Casablanca, les résultats suivants ont été obtenus :

| Rayon | Prestataires trouvés |
|---|---:|
| 1 km | 4 |
| 5 km | 15 |
| 10 km | 24 |

Ces résultats correspondent au jeu de données déterministe utilisé pendant les tests.

Ils ne représentent pas le nombre réel de prestataires disponibles dans ces zones géographiques.

## 14. Compromis et limites de l'indexation

Les index présentent plusieurs avantages, mais entraînent également des coûts.

### 14.1. Avantages

- Accélération potentielle de certaines recherches.
- Amélioration potentielle des opérations de tri.
- Application de contraintes d'unicité.
- Prise en charge des recherches géospatiales.

### 14.2. Coûts

- Occupation supplémentaire de l'espace de stockage.
- Maintenance des index lors des insertions, modifications et suppressions.
- Augmentation possible du coût des opérations d'écriture.
- Complexité supplémentaire lors des évolutions du modèle.

### 14.3. Évolutions prévues

La stratégie d'indexation pourra évoluer en fonction des requêtes réellement exécutées par la future API REST.

Des analyses supplémentaires seront nécessaires pour déterminer :

- Les index effectivement utilisés.
- Les éventuels index redondants.
- Les besoins en index composés supplémentaires.
- Les besoins en index adaptés aux filtres géospatiaux.
- Les besoins liés à l'expiration des jetons.
- Les performances avec un volume de données plus important.

Les index actuels constituent une première stratégie adaptée aux besoins identifiés pendant la conception et l'initialisation de la base.

## 15. Documentation complémentaire

- [Présentation générale de la base MongoDB](README.md)
- [Modèle de données](data-model.md)
- [Données fictives](seed-data.md)
- [Requêtes géospatiales](geospatial-queries.md)
- [Définition des index](../../database/scripts/indexes.js)
- [Script d'initialisation](../../database/scripts/init-db.js)
- [Tests d'intégration MongoDB](../../backend/tests/integration/database.test.js)
- [README principal](../../README.md)

---

**Projet :** ServiceQrib

**Sprint :** Sprint 02 — Feature 02

**Version de référence :** v0.4.0 — Authentication & Authorization

**Auteur :** Aymane GOUHMID

**Module :** Bases de données NoSQL

**Année universitaire :** 2026-2027
