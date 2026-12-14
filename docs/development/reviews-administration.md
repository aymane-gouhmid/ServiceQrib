# Avis et administration — Feature 06

## Périmètre et traçabilité

La Feature 06 applique les règles RM07, RM10 et RM12 ainsi que les besoins BF16 à BF19 des livrables Sprint 01. Le modèle MongoDB garde les avis dans `reviews` et l'agrégat dans `providers.rating`. Les opérations administratives sont isolées sous `/api/admin` et exigent un JWT ADMIN actif.

| Exigence | Opérations et règles | Tests |
|---|---|---|
| US15 / BF16 / RM12 | Avis CLIENT unique, `pending`, lecture publique des `published`, modération ADMIN | `reviews.test.js`, `review.test.js` |
| RM07 | Moyenne et nombre des seuls avis publiés, moyenne arrondie à deux décimales | `reviews.test.js` |
| US20 / US21 | Liste, création, modification, publication, disponibilité des prestataires par ADMIN | `administration.test.js` |
| US25 / RM10 | Suppression du profil et de ses avis sans suppression du compte | `administration.test.js` |
| US23 / BF19 | Catalogue des professions, nom normalisé unique, désactivation, renommage synchronisé, suppression protégée | `administration.test.js` |
| US22 / BF18 | Consultation et activation ou désactivation des utilisateurs ; révocation de sessions | `administration.test.js` |
| BF08 / BF09 | Visibilité et filtre de note dans la recherche publique | `reviews.test.js`, `geospatial.test.js` |

`PATCH /api/users/me` reste une exigence BF05/US05 du Sprint 01. La modification du profil personnel n'est pas une opération d'avis ou d'administration : elle est explicitement reportée à une tâche distincte, sans être considérée comme terminée ici.

## Contrat HTTP

| Méthode | Route | Autorisation | Succès |
|---|---|---|---|
| POST | `/api/providers/:id/reviews` | CLIENT actif | 201, avis `pending` |
| GET | `/api/providers/:id/reviews` | Public, profil visible | 200, avis publiés paginés |
| DELETE | `/api/reviews/:id` | CLIENT auteur | 204 |
| GET | `/api/admin/reviews` | ADMIN | 200, `status`, `providerId`, `page`, `limit` facultatifs |
| PATCH | `/api/admin/reviews/:id/moderation` | ADMIN | 200, statut `published` ou `rejected` |
| DELETE | `/api/admin/reviews/:id` | ADMIN | 204 |
| GET | `/api/admin/providers` | ADMIN | 200, `status`, `city`, `professionId`, `page`, `limit` facultatifs |
| POST | `/api/admin/providers` | ADMIN | 201, profil pour un compte PROVIDER actif |
| PATCH | `/api/admin/providers/:id` | ADMIN | 200, champs professionnels autorisés |
| PATCH | `/api/admin/providers/:id/publication` | ADMIN | 200, `{isPublished:boolean}` |
| PATCH | `/api/admin/providers/:id/availability` | ADMIN | 200, `{status}` |
| DELETE | `/api/admin/providers/:id` | ADMIN | 204, profil et avis supprimés |
| GET | `/api/admin/professions` | ADMIN | 200, `active` facultatif ; toutes par défaut |
| POST | `/api/admin/professions` | ADMIN | 201, `{name,slug}` |
| PATCH | `/api/admin/professions/:id` | ADMIN | 200, `name`, `slug`, `isActive` autorisés |
| DELETE | `/api/admin/professions/:id` | ADMIN | 204 si non référencée ; sinon 409 |
| GET | `/api/admin/users` | ADMIN | 200, filtres `role`, `isActive`, `page`, `limit` |
| PATCH | `/api/admin/users/:id/status` | ADMIN | 200, `{isActive:boolean}` |

La consultation administrative des avis, professions et utilisateurs ainsi que la disponibilité administrative complètent explicitement les parcours demandés, même si le tableau d'API Sprint 01 n'indique pas de chemin précis pour chacune de ces consultations. Le tableau Sprint 01 prévoit les autres chemins ci-dessus.

Exemple de dépôt :

```http
POST /api/providers/ID/reviews
Authorization: Bearer ACCESS_TOKEN_CLIENT
Content-Type: application/json

{ "score": 5, "comment": "Intervention rapide" }
```

La réponse `201` contient `{ "data": { "_id": "...", "providerId": "...", "clientId": "...", "score": 5, "comment": "Intervention rapide", "status": "pending", "createdAt": "...", "updatedAt": "..." } }`. Une lecture publique renvoie `{ "data": [], "pagination": { "page": 1, "limit": 20, "total": 0 } }` tant que l'avis n'est pas publié.

Exemple de modération :

```http
PATCH /api/admin/reviews/ID/moderation
Authorization: Bearer ACCESS_TOKEN_ADMIN
Content-Type: application/json

{ "status": "published" }
```

Les erreurs respectent le format existant `{error:{code,message,details?}}` : 400 pour une entrée invalide, 401 sans authentification, 403 pour un rôle ou une propriété interdits, 404 pour une ressource introuvable ou non visible, 409 pour un doublon ou une profession référencée, 500 sans détail interne pour une panne. La limitation 429 reste celle des routes d'authentification existantes.

## Avis et notes

Le corps d'un avis contient uniquement un entier `score` entre 1 et 5 et un `comment` non vide, limité à 2 000 caractères après retrait des espaces périphériques. L'identité client et le statut sont dérivés côté serveur. L'index unique `idx_reviews_provider_client` garantit un seul avis par couple, y compris en concurrence. Aucune modification d'avis par le client n'est exposée.

L'ADMIN peut passer un avis `pending`, `published` ou `rejected` à `published` ou `rejected`. Répéter le statut courant est idempotent et ne recalcule pas la note. La lecture publique utilise une agrégation qui vérifie simultanément profil publié et compte propriétaire actif PROVIDER, puis ne projette que les avis `published` et leurs champs publics ; elle n'expose pas les identifiants clients.

Après publication, retrait d'une publication ou suppression d'un avis publié, la transaction filtre `reviews` par prestataire et `status:published`, regroupe avec `$avg` et `$sum`, arrondit avec `$round` à deux décimales puis met à jour `providers.rating`. Par exemple, les notes 4, 5 et 4 donnent `{average:4.33,count:3}`. Sans avis publié, le résultat est `{average:null,count:0}`. La règle `$round` de MongoDB arrondit les égalités selon son comportement d'arrondi au pair.

## Transactions et concurrence

Le Replica Set est indispensable. La création d'avis, la modération, la suppression d'avis, la suppression administrative d'un profil, les modifications de profession et le statut utilisateur utilisent des sessions `withTransaction` du driver. Une erreur entraîne un rollback ; le driver réessaie les erreurs transitoires selon sa politique.

Une transaction ne suffit pas si deux opérations ne touchent pas les mêmes documents. Pour imposer des conflits détectables :

- Les opérations d'avis écrivent un compteur interne `reviewRevision` sur le prestataire ; la création verrouille également les comptes propriétaire et client par une écriture interne. Une suppression de profil concurrente entre donc en conflit avec la création d'un avis. Le recalcul et la modification de l'avis sont atomiques.
- La création ou modification de profession d'un profil écrit `providerRevision` sur la profession dans la même transaction. Un renommage, une désactivation ou une suppression administrative écrit le même document. Le renommage propage le nom embarqué à tous les profils dans cette transaction ; la suppression vérifie l'absence de références.
- La création de session à la connexion écrit `sessionRevision` sur le compte dans une transaction avec le Refresh Token. La désactivation modifie ce même compte et révoque ses Refresh Tokens actifs dans une transaction. Elle empêche l'auto-désactivation de l'ADMIN connecté. La modification de statut révalide et écrit aussi le compte ADMIN acteur : deux administrateurs ne peuvent pas se désactiver mutuellement en même temps sans qu'une transaction soit réessayée et refuse l'acteur devenu inactif.

Ces compteurs internes sont des champs supplémentaires permis par les validateurs actuels et exclus des projections publiques. Ces garanties supposent que toutes les écritures concurrentes passent par ces services ; un script ou un accès MongoDB direct peut les contourner. Les tests de concurrence utilisent MongoDB réel ; les tests de rollback injectent une erreur de driver pendant une transaction réelle.

À la désactivation, les JWT existants sont rejetés par le middleware et la date `tokensInvalidBefore` empêche leur réutilisation après réactivation. Comme `iat` a une précision d'une seconde, une connexion immédiatement après réactivation attend au besoin le début de la seconde suivante avant d'émettre son JWT. Les Refresh Tokens révoqués ne sont pas réactivés. Les changements de statut sont journalisés avec les seuls identifiants acteur/cible et l'état, sans mot de passe ni token.

## Professions et migration d'index

La désactivation d'une profession retire celle-ci du catalogue actif et empêche son choix pour un nouveau profil ou un changement de profession. Elle ne dépublie pas les profils déjà existants ; leur recherche publique reste inchangée. La republication administrative exige un compte PROVIDER actif et une profession active. Le nom est normalisé NFC, élagué et ses espaces consécutifs sont réduits avant écriture ; le slug est une chaîne minuscule de lettres ASCII et chiffres séparés par des tirets.

L'index unique existant `idx_professions_slug` protège les slugs. L'exigence US23 d'unicité des noms normalisés nécessite aussi `idx_professions_name_unique` sur `name`, collation française `strength:2` insensible à la casse. C'est un nouvel index : après migration, on attend 17 index au total. Les écritures administratives créant ou renommant une profession vérifient sa définition via `listIndexes` et échouent fermement si cet index est absent ou incompatible, afin de ne pas promettre une unicité inexistante ; le compte MongoDB de l'application doit donc posséder les droits nécessaires à cette lecture.

**La migration a été exécutée sur `local_services` le 14 décembre 2026, après autorisation explicite.** Le script `database/scripts/check-profession-name-index.js` vérifie en lecture seule les doublons selon la collation et les noms non NFC, non élagués ou contenant des espaces consécutifs. Avant migration, aucun groupe en double ni nom invalide ou non normalisé n'a été trouvé.

Pour appliquer ou rejouer la migration sur une base de développement locale admissible, après autorisation explicite, sauvegarde et arrêt des écritures concurrentes, la commande est :

```powershell
$env:NODE_ENV = "development"
$env:MONGODB_URI = "mongodb://127.0.0.1:27017"
$env:MONGODB_DB_NAME = "local_services"
node database/scripts/check-profession-name-index.js
node database/scripts/create-profession-name-index.js --apply --allow-development --confirm-database=local_services
```

Le second script répète les contrôles et exige ces confirmations ; il est idempotent si l'index correspond. Il refuse les URI autres que `mongodb://127.0.0.1:27017` et les bases/environnements non prévus. Pour une infrastructure distante, préparer une procédure adaptée plutôt que contourner ces garde-fous. Le script général `init-db.js` crée également les index déclarés : ne pas l'exécuter sur la base de développement sans l'autorisation et les vérifications nécessaires. Le serveur lui-même ne lance pas la migration.

## Validation et limites

Les nouveaux tests sont inclus dans `npm run test:all`. Ils couvrent les rôles, le mass assignment, la duplication concurrente d'avis et de professions, le calcul de note, la recherche par note, la réactivation, la suppression et ses rollbacks, les courses profil/avis et profil/profession, et l'idempotence de migration dans `local_services_integration_test`. Aucun test ne modifie `local_services`.

Validation locale : 197 tests réussis, aucun échec ni test ignoré ; `npm audit` et `git diff --check` réussis. Les scénarios métier utilisent des requêtes HTTP Supertest et MongoDB réel ; le démarrage séparé du serveur a aussi été vérifié avec la base de test. Les erreurs 500 journalisées par certains tests correspondent à des pannes injectées pour vérifier les rollbacks.

La sauvegarde préalable a été réalisée hors dépôt avec des droits restreints ; les sommes SHA-256 de ses 11 fichiers ont été vérifiées. Une restauration réelle dans une nouvelle base isolée a reproduit les 425 documents, 16 index, options et validateurs ; les UUID de collections restaurées étaient nouveaux, comme attendu. Cette base temporaire est conservée. Le dump ciblé ne comprend pas d'oplog ; les comparaisons constatent l'égalité aux moments des lectures et ne constituent pas une preuve d'instantané atomique.

Avant et après migration, les collections ont été lues avec documents triés par `_id`, index triés par nom, puis sérialisation BSON EJSON non relâchée et SHA-256 séparés. Les 425 documents et options/validateurs restent identiques : empreinte des documents `b94292e50f4236db0b044fd519dd5c2bea7b3556eb0b0fe17328d0788b556b03`, options `0f0b5f0a7301763b9b73135bba2134bb9cffeb58d8d7d7a76b3e6448467bb292`. Les 16 index précédents et UUID des collections ont été conservés ; seul l'index attendu a été ajouté, portant le total à 17. Une seconde exécution du script a confirmé son idempotence. Aucun test métier d'écriture n'a été réalisé sur la base de développement.

Les créations ou modifications de noms de professions ne sont opérationnelles dans un environnement existant qu'après application autorisée de l'index. L'API ne fournit pas la modification d'un avis, le changement de rôle, la réservation, la vérification d'une transaction commerciale ni l'interface d'administration. Le nombre d'avis et la recherche administrative utilisent une pagination par décalage ; les changements entre pages peuvent modifier les résultats.

L'intelligence artificielle a été utilisée pour l'analyse, la rédaction et la révision de code, de tests et de documentation. Les résultats ne doivent être considérés validés qu'après exécution réelle des commandes de test et de la CI.
