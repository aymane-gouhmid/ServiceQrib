# Administrateur temporaire de démonstration

Le jeu initial contient uniquement des comptes fictifs dont la connexion est désactivée. `backend/scripts/demo-admin.js` prépare un compte distinct : il n'active ni ne modifie un compte de seed. La procédure a été testée exclusivement dans `local_services_integration_test` ; **aucun administrateur de démonstration n'a été créé dans `local_services`**.

Avant toute exécution sur la base de développement, obtenir une autorisation explicite pour cette écriture, préparer une sauvegarde vérifiée et une fenêtre de maintenance adaptées. Ne pas transmettre les identifiants dans une commande, une variable d'environnement, un fichier ou un journal. Choisir un e-mail réservé à la démonstration, absent de la base, et un mot de passe fort de 16 à 128 caractères ; ne pas utiliser le compte fictif existant. L'outil exige un terminal interactif et masque la saisie de l'e-mail et des deux entrées du mot de passe. Sur un terminal ou logiciel d'enregistrement non fiable, cette protection ne garantit pas la confidentialité.

Depuis la racine du dépôt, uniquement après cette autorisation :

```powershell
$env:NODE_ENV = "development"
$env:MONGODB_URI = "mongodb://127.0.0.1:27017"
$env:MONGODB_DB_NAME = "local_services"
node backend/scripts/demo-admin.js --create --allow-development --confirm-database=local_services
```

L'outil exige le primaire local `rs0`, valide les entrées, hache le mot de passe avec Argon2id et insère dans une transaction un nouveau compte ADMIN marqué pour cette procédure. Il refuse un e-mail déjà présent sans modifier le compte existant. Il ne crée pas de session ; la connexion normale établit ensuite une session et un refresh token selon les règles existantes. L'inscription publique ADMIN reste interdite.

Après la démonstration, avec la même configuration et l'autorisation appropriée, exécuter :

```powershell
node backend/scripts/demo-admin.js --deactivate --allow-development --confirm-database=local_services
```

Ressaisir les mêmes identifiants masqués. Seul un compte ADMIN actif créé par cet outil et dont le mot de passe est correct peut être désactivé. Dans une transaction, l'outil le désactive, invalide les access tokens antérieurs et révoque ses refresh tokens actifs. Le compte désactivé reste conservé ; la procédure ne supprime aucune donnée et ne permet pas de réutiliser son e-mail pour un nouveau compte.

À partir de l'état actuel de 465 documents, la création ajouterait un utilisateur, soit **122 utilisateurs et 466 documents**, sans modifier les 465 documents initiaux ni les 5 collections et 17 index. La connexion ajouterait un refresh token et mettrait à jour le nouveau compte ; la désactivation modifierait ce compte et révoquerait ses sessions. Le nombre exact de refresh tokens dépendrait des connexions et de leur expiration. Les opérations réelles restent soumises à une autorisation distincte.
