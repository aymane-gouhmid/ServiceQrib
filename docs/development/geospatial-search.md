# Recherche géospatiale — Feature 05

## Objectif et contrat

La recherche publique trouve les prestataires proches, publiés et liés à un compte `PROVIDER` actif. Elle utilise la localisation et les filtres métier sans charger tous les profils en JavaScript.

```http
GET /api/providers/nearby?longitude=-7.5898&latitude=33.5731&radius=10000&availability=available&page=1&limit=20
```

| Paramètre | Règle |
|---|---|
| `longitude` | Décimal obligatoire de -180 à 180 |
| `latitude` | Décimal obligatoire de -90 à 90 |
| `radius` | **Mètres**, strictement positif ; défaut 10 000, maximum 100 000 |
| `professionId` | ObjectId MongoDB de 24 caractères hexadécimaux, facultatif |
| `availability` | `available`, `busy` ou `unavailable`, facultatif |
| `minRating` | Note numérique de 1 à 5, facultative |
| `page` | Entier positif, défaut 1 |
| `limit` | Entier de 1 à 100, défaut 20 |

Les nombres géographiques sont des décimaux explicites : chaînes vides, notation exponentielle, objets, tableaux, valeurs non finies, paramètres inconnus ou répétés sont refusés. Le décalage de pagination doit rester un entier JavaScript sûr. Les erreurs de validation utilisent HTTP 400 et la structure `error.code`, `error.message`, `error.details` avec `field` et `message`.

**Décision sur les unités :** les deux livrables Sprint 01, `01-analyse-besoins.md` (BF09 et RM06) et `08-specification-api.md` (§8.8), spécifient un rayon en mètres. La mission de Feature 05 proposait des kilomètres, mais donnait priorité aux livrables en cas de divergence. Les exemples ci-dessus utilisent donc `10000` pour 10 km. Les valeurs par défaut et maximale retenues correspondent aux 10 km et 100 km proposés, convertis en mètres.

Réponse illustrative (la liste vide conserve la même structure) :

```json
{
  "data": [{
    "_id": "665000000000000000000301",
    "fullName": "Youssef Benali",
    "profession": { "id": "665000000000000000000201", "name": "Plombier" },
    "description": "Dépannage plomberie",
    "contact": { "phone": "+212600000101" },
    "location": { "type": "Point", "coordinates": [-7.5898, 33.5731] },
    "rating": { "average": 4.5, "count": 2 },
    "availability": { "status": "available", "updatedAt": "2026-12-13T10:00:00.000Z" },
    "isPublished": true,
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z",
    "distanceMeters": 0
  }],
  "pagination": { "page": 1, "limit": 20, "total": 1 }
}
```

La projection explicite réutilise celle du catalogue public : aucun compte, `userId`, mot de passe ou champ privé ajouté aux sous-documents n'est exposé. Une note `null` ne satisfait pas le filtre `minRating`.

## GeoJSON, index et pipeline

Un point GeoJSON WGS84 prend la forme `{type:"Point", coordinates:[longitude, latitude]}`. L'ordre des coordonnées est essentiel. L'index `idx_providers_location` sur `location: "2dsphere"` existe déjà ; aucun index n'a été ajouté.

Le service applique les étapes suivantes dans MongoDB :

1. `$geoNear`, obligatoirement en première position, utilise `key: "location"`, le point demandé, `spherical: true` et `maxDistance` en mètres ; il calcule `distanceMeters`. Ses filtres portent sur la publication, la profession, la disponibilité et la note.
2. `$lookup` joint `users` puis `$match` exclut les comptes absents, inactifs ou non PROVIDER.
3. `$project` conserve les champs publics et `distanceMeters`.
4. `$facet` calcule le total après tous les filtres et une page triée par distance croissante puis `_id` croissant. Les distances égales ont ainsi un ordre déterministe sur un jeu de données stable.

Les données peuvent changer entre deux requêtes de page : cette pagination par décalage ne constitue pas un instantané partagé entre requêtes.

## `$near` et `$geoNear`

`$near` est un opérateur de `find` utilisant un index géospatial pour trier les documents par proximité ; avec GeoJSON, `$maxDistance` est en mètres. Il ne renvoie pas directement la distance calculée et n'est pas une étape de pipeline d'agrégation. Les tests MongoDB existants l'exécutent réellement. Le nouveau test compare aussi ses identifiants à ceux de l'API avec les mêmes critères de profession, disponibilité, note, rayon et propriétaires actifs du jeu de fixtures ; les identifiants propriétaires visibles sont explicitement fournis à `find` dans ce test.

`$geoNear` est la première étape d'une agrégation ; il calcule la distance et permet ensuite la jointure, la projection et le comptage paginé. Il est choisi ici parce que l'API doit calculer et exposer la distance tout en appliquant la visibilité avant le total.

## Mesures locales

Le 13 décembre 2026, `explain("executionStats")` a été exécuté en lecture seule sur `local_services`, autour de `[-7.5898, 33.5731]`, avec `$geoNear`, jointure utilisateur et filtre de visibilité. Ces mesures concernent cette pipeline d'analyse sans les étapes finales `$project` et `$facet`, et non une mesure de latence de l'endpoint complet.

| Rayon | Filtre supplémentaire | Résultats visibles | Documents examinés par la phase géospatiale | Clés examinées |
|---:|---|---:|---:|---:|
| 1 000 m | Aucun | 4 | 8 | 13 |
| 5 000 m | Aucun | 15 | 32 | 44 |
| 10 000 m | Aucun | 24 | 48 | 59 |
| 10 000 m | Plombier, disponible, note ≥ 4 | 0 | 48 | 59 |

Les plans observés contiennent `GEO_NEAR_2DSPHERE`, `IXSCAN` et `idx_providers_location`. Les compteurs d'examen ne correspondent pas nécessairement à des documents uniques. Avec seulement 80 profils synthétiques, ces chiffres ne démontrent ni capacité de passage à l'échelle ni latence de production. Les coûts de `$lookup`, du tri et du comptage complet doivent être mesurés avec un volume représentatif ; une pagination par curseur et des index adaptés aux requêtes réellement observées sont des pistes futures.

## Tests et exploitation

Les tests unitaires valident les bornes et les entrées malformées. Les tests d'intégration utilisent `local_services_integration_test`, des identifiants propres au test et un nettoyage ciblé : distances avec tolérance, bornes de rayon, égalités, filtres, visibilité, pagination, injection, routes et comparaison `$near`/`$geoNear`. Un `explain` automatisé vérifie le nom de l'index. Le workflow CI exécute `npm run test:all` et hérite des nouvelles suites.

Depuis `backend/` : `npm run test:all` puis `npm audit`. L'API requiert la configuration existante et MongoDB en Replica Set ; le point `/api/health` permet de vérifier sa disponibilité. Les tests HTTP utilisent l'application Express et la base dédiée, pas les données de développement.

La difficulté principale était la divergence d'unité entre la mission et le contrat Sprint 01 ; la priorité explicite du contrat a été appliquée. Les tests comparent des distances approchées avec une tolérance documentée plutôt qu'une égalité flottante. L'intelligence artificielle a été utilisée pour analyser les exigences, écrire et réviser le code, les tests et la documentation ; les mesures ci-dessus proviennent des commandes réellement exécutées.

La carte, l'acquisition de position, l'administration et les avis restent hors périmètre. Le code ajouté se trouve dans `backend/src/validators/search.validator.js`, `backend/tests/unit/geospatial.test.js` et `backend/tests/integration/geospatial.test.js` ; les routes, services, scripts npm, métadonnées de version et documents de projet ont été mis à jour.
