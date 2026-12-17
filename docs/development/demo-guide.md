# Guide de démonstration — préparation humaine

La base de développement doit rester en lecture seule pendant la préparation. Les écritures de démonstration, y compris la création ou la désactivation d'un ADMIN, nécessitent une autorisation séparée et un plan de sauvegarde. Aucune donnée de connexion n'est fournie dans le dépôt. Ne pas modifier les comptes et sessions existants sans autorisation.

## Préparation

1. Vérifier le service Windows avec `Get-Service MongoDB`. S'il est arrêté, un administrateur Windows peut utiliser `Start-Service MongoDB`. Ne pas réinitialiser le Replica Set. Vérifier le primaire : `mongosh --quiet --eval "db.hello().isWritablePrimary"`.
2. Depuis la racine, lancer `mongosh --quiet mongodb://127.0.0.1:27017/local_services --file database/scripts/demo-nosql-readonly.js`. Le script affiche les comptages sans modifier la base.
3. Dans `backend`, configurer localement les variables nécessaires, sans les publier, puis `npm start`. Vérifier `GET http://127.0.0.1:5000/api/health`.
4. Dans `frontend`, exécuter `npm run dev` et ouvrir `http://localhost:3000`, qui doit correspondre exactement à `AUTH_ALLOWED_ORIGIN`.
5. Si une autorisation distincte est accordée, suivre [la procédure ADMIN](demo-administration.md) pour créer le compte distinct, puis le désactiver et révoquer ses sessions après la démonstration. La création ajouterait un utilisateur ; la connexion ajouterait un refresh token.

## Parcours proposé — 8 à 10 minutes

| Durée | Démonstration |
|---|---|
| 1 min | Présenter le problème, les cinq collections et la distinction documents imbriqués/références. |
| 2 min | Expliquer GeoJSON `[longitude, latitude]`, l'index `2dsphere` et les résultats à 1, 3, 5 et 10 km autour de la faculté. |
| 2 min | Exécuter le script en lecture seule et comparer `$near`, `$geoNear`, `$geoWithin`, `$lookup`, `$group` et `$facet` avec [le catalogue](../database/nosql-operations.md). |
| 2 min | Montrer recherche, filtres, carte et fiche ; préciser que les images et contacts du seed sont fictifs. |
| 1–3 min | Si l'ADMIN distinct a été autorisé et créé, montrer US24 ; expliquer modération, note publiée et transactions. |

La position navigateur exige un contexte sécurisé : `localhost` convient généralement ; une IP locale en HTTP sur téléphone ne suffit pas. Les tuiles nécessitent le réseau.

Captures à réaliser ultérieurement avec l'étudiant : santé MongoDB et `rs0`, collections et index dans Compass, résultat du script NoSQL, recherche et carte, filtres, fiche fictive, dashboard US24 et CI verte. Ne pas photographier de mot de passe, token, fichier d'environnement ou donnée personnelle. Les dossiers `docs/captures/` et `docs/rapport/` restent vides.
