# Audit technique final — Feature 08

Référence historique de la Feature 08 : `main` v0.8.0, commit `64ce37cf81d9cd3a0a41714c2b4464c891c2e862`. La Feature 09 part de `main` `f33d90a00195ee6a13d44dc1bbf23217adabd378`, portant le tag v0.9.0 ; v1.0.0 est préparée sans tag ni release.

## Modèle et intégrité

`users` contient identité et rôle ; `professions` est un référentiel ; `providers` référence un propriétaire et embarque profession, contact, position GeoJSON, disponibilité et note ; `reviews` référence client et profil ; `refresh_tokens` référence utilisateur et famille, avec hash et révocation. La dénormalisation de profession accélère la lecture, mais le renommage doit être propagé transactionnellement. Les validateurs `$jsonSchema` protègent la forme ; les références intercollections sont vérifiées par l'application et les tests, pas par des clés étrangères MongoDB.

L'inspection initiale du 17 décembre a trouvé 126 utilisateurs, 10 professions, 101 profils, 235 avis, 12 refresh tokens et 17 index. Aucun propriétaire de profil incorrect, métier incohérent, avis orphelin, note incohérente, position invalide ou doublon de propriétaire n'a été trouvé. Les 121 comptes de seed portent la sentinelle de connexion désactivée. Les transactions nécessitent `rs0`, qui ne fournit pas de haute disponibilité avec un seul membre. Les sessions et comptes évoluent normalement après les essais.

Lors de la comparaison finale, le nombre de refresh tokens était 13 et l'empreinte globale des documents avait changé. Une comparaison en lecture seule, reconstruisant uniquement en mémoire l'état antérieur d'une rotation et retirant son successeur de l'ensemble haché, retrouve exactement l'empreinte initiale ; cela identifie une rotation compatible et indique que les autres documents sont identiques, sous réserve du risque théorique de collision SHA-256. Les index, options et validateurs conservent leurs empreintes. L'origine précise de la rotation n'a pas été attribuée ; des services de l'étudiant étaient actifs. Aucun document ou session de `local_services` n'a été modifié par la procédure de comparaison.

Les index uniques couvrent e-mail, slug et nom de profession, propriétaire de profil, couple client/prestataire et hash de refresh token. `idx_providers_location` est `2dsphere` ; les index composés couvrent profession/disponibilité et avis par prestataire/date. Les autres index couvrent ville, note et famille de sessions. Voir [index](../database/indexes.md) et [mesures](performance-analysis.md).

## Sécurité et limites

Argon2id, JWT HS256 et claims contrôlés, refresh tokens opaques hachés et rotatifs, cookies HttpOnly, CSRF double-submit avec Origin, limitation de débit, RBAC et contrôle de propriété sont couverts par les suites existantes. Les erreurs 500 ne renvoient pas leur pile. Les tests injectent volontairement certaines erreurs 500 pour vérifier les rollbacks. Les audits npm initiaux ne signalent aucune vulnérabilité ; un audit n'est pas un test d'intrusion.

Un constat LOW d'exposition inutile de l'en-tête `X-Powered-By` a été corrigé ; les réponses API définissent aussi `X-Content-Type-Options`, `X-Frame-Options` et `Referrer-Policy`, contrôlés sur succès et erreur. Ces en-têtes API ne constituent pas une politique CSP ni une configuration TLS du serveur frontend ou du proxy.

Un échec intermittent CI a mis en évidence un refus du nouveau jeton immédiatement après réactivation. Un réveil anticipé du temporisateur est une explication possible, sans être démontrée par les journaux. Le code revérifie maintenant l'horloge jusqu'au début de la seconde suivant la révocation, sans accepter les anciens jetons ; un test reproduit un réveil anticipé et le test d'intégration conserve ses assertions de révocation et de reconnexion.

La base locale ne doit pas être exposée comme infrastructure de production : le 17 décembre, `getCmdLineOpts` indiquait `bindIp=127.0.0.1`, sans option d'autorisation MongoDB configurée, et `rs0`. Une infrastructure réelle nécessite authentification, comptes à privilèges minimaux, TLS, réseau protégé, sauvegardes et supervision. Aucun changement de configuration ou de compte MongoDB n'a été effectué pour cette feature. En l'absence de Web Locks ou BroadcastChannel, les rotations entre onglets peuvent nécessiter une reconnexion. Les e-mails de compte ne sont pas modifiables dans le MVP, faute de procédure de vérification définie. Toute utilisation du script ADMIN sur la base de développement nécessite une autorisation distincte.

L'audit a corrigé l'absence de repère `main` sur l'accueil et rendu la cible du lien d'évitement focalisable ; un test clavier vérifie le trajet. Les contrôles Axe et les tests navigateur ne constituent pas une certification WCAG. Les constats pédagogiques et leurs sources sont détaillés dans [la matrice](requirements-traceability.md).

Les fichiers de captures et le rapport final restent hors du dépôt. L'IA a assisté l'analyse, le code, les tests et la documentation ; les 14 images ont été générées par IA et sont signalées comme illustratives. Les résultats d'exécution documentés correspondent aux contrôles réellement effectués.
