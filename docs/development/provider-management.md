# Gestion des prestataires — Feature 04

La Feature 04 sépare le compte `users`, le profil professionnel `providers` et le catalogue `professions`. Un compte PROVIDER actif peut créer un seul profil ; la création du compte ne crée aucun profil.

## API et autorisations

| Méthode et chemin | Accès | Résultat |
|---|---|---|
| `GET /api/professions` | Public | `{data:[...]}` ; filtre `active=true` ou `active=false`, actif par défaut |
| `POST /api/providers` | PROVIDER actif | `201 {data:profil}` ; création publiée |
| `GET /api/providers` | Public | Liste, filtres et pagination |
| `GET /api/providers/:id` | Public | Détail publié et visible |
| `PATCH /api/providers/:id` | PROVIDER propriétaire | Modification du profil |
| `PATCH /api/providers/:id/publication` | PROVIDER propriétaire | Dépublication avec `{ "isPublished": false }` |
| `PATCH /api/providers/:id/availability` | PROVIDER propriétaire | Disponibilité avec `{ "status": "busy" }` |

Les rôles CLIENT et ADMIN ne peuvent pas utiliser les routes de gestion PROVIDER. Les opérations administratives sont exposées dans le namespace `/api/admin`.

Exemple de création :

```json
{
  "fullName": "Youssef Benali",
  "professionId": "665000000000000000000201",
  "description": "Dépannage plomberie",
  "contact": { "phone": "+212600000101" },
  "location": { "type": "Point", "coordinates": [-7.5898, 33.5731] }
}
```

La réponse contient les champs publics du profil dans `data`, avec `isPublished: true`, `rating: {average:null,count:0}` et une disponibilité initiale `available`. L'utilisateur est déduit du JWT. Les champs gérés par le serveur et les champs inconnus sont rejetés. La profession doit exister et être active ; son identifiant et son nom sont copiés depuis le catalogue.

Exemples de consultation et de modification, où `ID` désigne l'identifiant retourné à la création et `ACCESS_TOKEN` un JWT valide :

```http
GET /api/providers?page=1&limit=20&availability=available
```

```json
{ "data": [], "pagination": { "page": 1, "limit": 20, "total": 0 } }
```

```http
PATCH /api/providers/ID/availability
Authorization: Bearer ACCESS_TOKEN
Content-Type: application/json

{ "status": "busy" }
```

Le PATCH réussi répond `200` avec le profil public mis à jour dans `data`. Une erreur de validation répond par exemple :

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [{ "field": "status", "message": "Invalid value" }] } }
```

Les erreurs d'authentification et d'autorisation utilisent respectivement 401 et 403 ; 404 correspond à une ressource introuvable ou non visible, 409 à un profil déjà créé et 500 à une erreur interne sans détail technique public. La limitation existante des routes d'authentification peut renvoyer 429 ; aucun limiteur propre aux routes prestataires n'a été ajouté.

## Recherche et visibilité

`GET /api/providers?page=1&limit=20&professionId=...&availability=available&minRating=4` accepte une page positive, une limite de 1 à 100, un ObjectId de profession, un statut `available`, `busy` ou `unavailable`, et une note minimale comprise entre 1 et 5. Les paramètres inconnus, répétés ou invalides sont rejetés ; le décalage calculé doit rester un entier JavaScript sûr.

La réponse est `{ "data": [], "pagination": { "page": 1, "limit": 20, "total": 0 } }`. Une agrégation MongoDB applique d'abord les filtres et `isPublished:true`, joint `users` avec `$lookup`, puis conserve uniquement les propriétaires existants, actifs et de rôle PROVIDER. Un `$facet` calcule le total et la page, triée par `createdAt` puis `_id` décroissants. Une note `null` ne satisfait pas `minRating`. Les détails utilisent les mêmes règles et retournent 404 si le profil n'est pas visible.

La projection publique liste explicitement les champs de profil et de contact professionnel autorisés ; elle exclut `userId`, les champs du compte et les champs supplémentaires éventuels. L'index unique `idx_providers_user_id` garantit l'unicité du profil ; les index profession/disponibilité, note et géospatial existants restent inchangés. Leur utilisation effective dépend du plan MongoDB et n'a pas été benchmarkée.

## Modification et validation

Le PATCH de profil accepte `fullName`, `professionId`, `description`, `contact`, `location` et `address`. Les champs sont validés par liste autorisée. Un `contact` partiel met à jour uniquement les sous-champs fournis ; le téléphone et l'email existants ne sont pas effacés. `location`, si présent, remplace le Point complet ; `address`, si présent, doit fournir `city` et `region` et remplace l'objet complet. Le body vide est rejeté. Les coordonnées doivent être deux nombres finis `[longitude, latitude]` en WGS84, avec bornes respectives ±180 et ±90. Le nom est limité à 100 caractères, la description à 2 000 et les éléments d'adresse à 100.

Les mises à jour utilisent un filtre atomique `_id` et `userId`. Un profil d'autrui donne 403 ; un identifiant inexistant donne 404 et un identifiant mal formé 400. Les erreurs de validation utilisent `error.code`, `error.message` et `error.details` avec champ et message. Les doublons de profil donnent 409.

La dépublication conserve le document et les avis. Elle est idempotente et rend le profil invisible aux deux routes publiques. Le PROVIDER ne peut pas republier ; la Feature 06 fournit une route administrative de republication. La disponibilité met à jour son statut et sa date côté serveur.

## Vérification et limites

Depuis `backend/`, exécuter `npm run test:all` sur le Replica Set local ; les tests d'intégration ciblent `local_services_integration_test` et nettoient leurs propres identifiants. Les Features 05 et 06 ajoutent respectivement recherche par rayon, avis et administration ; le frontend reste à développer. `PATCH /api/users/me` reste à réaliser hors périmètre. Il manque aussi une route de lecture du profil professionnel non publié par son propriétaire ; une future route explicite authentifiée, par exemple `/api/providers/me`, pourra couvrir ce parcours après validation du contrat.

Depuis la Feature 06, la création et les modifications de profil utilisent une transaction qui écrit le compte et, lors d'un changement de profession, la profession concernée. Ces points de conflit permettent au driver de réessayer si une désactivation ou un renommage concurrent modifie les mêmes documents. Ces garanties supposent que les écritures passent par l'application ; les accès directs à MongoDB peuvent les contourner.

L'intelligence artificielle a servi à analyser les livrables, rédiger du code, des tests et cette documentation ; les résultats revendiqués doivent être confirmés par les commandes réellement exécutées.
