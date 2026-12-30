# Audit de l'implémentation MKS

Code relu : ESP3D, branche `MKS_protocol_refactoring`, commit 8ad566af (identique à ta copie locale).
Références : Marlin 2.1.2.5, Marlin en développement (`bugfix-2.1.x`, 29 décembre 2026), firmware MKS-WIFI d'origine, ta doc
`docs/mks_protocol.md` et le document MKS.

**Le protocole n'est pas remis en cause.** Toutes les corrections proposées sont dans ESP3D.

- « Simulé » : reproduit sur PC avec le vrai code d'ESP3D et le vrai code de Marlin 2.1.2.5.
- « Lu » : constaté dans le code, pas rejoué.
- Rien n'a été testé sur une carte.

## Ce qui est bon (simulé)

- Le format des trames, les longueurs et les numéros de fragments correspondent à Marlin.
- Les fichiers de 0 à 1 000 000 octets, remplis d'octets A5 et FC, arrivent identiques (1 Mo en 12 s).
- La carte répond aux commandes après un envoi. Une coupure réseau de moins de 7 s est sans effet, et une coupure de
  9 s donne bien une erreur.
- Le débit de 1 958 400 bauds est atteignable par l'ESP32 avec un écart très faible (calcul seulement).

## Défauts et risques, par gravité

### 1. Un envoi est accepté pendant une impression (simulé, sécurité)

ESP3D ne regarde pas si la carte imprime. Marlin ferme alors le fichier en cours d'impression et reste bloqué dans la
réception : 19,8 s pour 2 Mo, sans sa boucle normale, donc sans la surveillance des températures qui en dépend.
Le firmware MKS d'origine refuse l'envoi si la machine n'est pas au repos.

Correction : demander l'état (`M997`) avant l'envoi et refuser si la réponse n'est pas `IDLE`.
Reste un risque si les chauffes sont allumées au repos.

### 2. Le navigateur affiche un succès alors que le fichier n'est pas enregistré (simulé)

- La carte ne peut pas créer le fichier : HTTP 200, aucun fichier.
- Erreur d'écriture à la fin : HTTP 200, fichier supprimé par la carte.
- Création du fichier plus longue qu'environ 1 s : HTTP 200, fichier faux ou absent.

Correction : à la fin de l'envoi, attendre que la ligne « prêt » passe à l'état haut puis revienne à l'état bas, sinon
renvoyer une erreur. Un prototype a corrigé tous ces cas sur le banc, sans casser les bons envois (0,4 s plus rapides).

Limite : si seule la toute dernière écriture échoue, Marlin 2.1.2.5 annonce lui-même un succès. ESP3D ne peut pas le voir.

### 3. Un mauvais mot de passe Wi-Fi saisi sur l'écran emballe la liaison (simulé)

ESP3D repasse en point d'accès, la carte renvoie sa configuration, ESP3D répond tout de suite, et ainsi de suite :
1103 échanges en 10 s au lieu de 0 ou 1. Cela s'arrête avec le bon mot de passe.

Correction : dans `messageWiFiConfig()`, ne pas répondre immédiatement si rien n'a changé, ou limiter la cadence.

### 4. Du G-code en plusieurs lignes est perdu sans erreur avec Marlin 2.1.2.5 (simulé)

Avec 2 lignes par message, 65 à 200 lignes sur 400 sont perdues selon la vitesse de la boucle de la carte (aucune si
elle est très rapide). Avec 20 lignes par message, plus de la moitié. Ligne par ligne, aucune perte.
Le défaut est dans Marlin (corrigé en développement en novembre 2026), mais c'est l'envoi d'une trame par ligne qui le
déclenche.

Correction : grouper les lignes dans une même trame. Sur le banc, aucune perte avec 2, 5 et 10 lignes.

### 5. Après un envoi annulé, les commandes sont perdues pendant environ 20 s (simulé)

ESP3D revient tout de suite au débit normal, mais la carte attend encore la suite du fichier.

Piste : envoyer un fragment au numéro volontairement faux. D'après le code, Marlin abandonne et supprime le fichier.
Pas encore simulé. L'idée en commentaire dans `upload-mks-files.cpp` (envoyer un dernier fragment) est à éviter : la
carte garderait un fichier tronqué comme s'il était bon.

### 6. Marlin en développement envoie maintenant la trame de résultat 0x03 (lu)

Codes : 1 échec, 2 enregistré, 3 commencé. ESP3D la range dans `_uploadStatus` sans jamais s'en servir, et ta doc dit
qu'elle n'est jamais envoyée.

Correction : l'utiliser quand elle arrive, et garder la ligne « prêt » pour les versions plus anciennes.

### 7. Particularités de Marlin 2.1.2.5 (simulé), à corriger dans la doc

- `M998` choisit toujours l'USB.
- `M23` échoue sans `/` devant le nom, et après un envoi il échoue toujours jusqu'au prochain `M20`.
- Les noms sont coupés à 5 caractères : `piece_v1` et `piece_v2` deviennent tous deux `PIECE~1.GCO`, et le second
  écrase le premier.

### 8. Noms de plus de 29 octets refusés (simulé)

La limite, chemin compris, est nécessaire pour Marlin 2.1.2.5. La version de développement accepte 255 octets.
C'est un choix de produit : refuser avec un message clair, ou raccourcir le nom.

## ESP3D-X (PiBot)

Il n'y a pas encore de code MKS dans la branche `idf-6_1_1`. `docs/roadmap/release_plan.md` prévoit de porter le module
d'ESP3D. Il vaut donc mieux corriger ESP3D d'abord, puis porter la version corrigée.

## Essais à faire sur une vraie carte

| Essai | Résultat attendu |
|---|---|
| Envoi de 1 Mo, puis relecture du fichier | Fichier identique, sur ESP32 puis ESP8266 |
| Ligne « prêt » à l'oscilloscope en fin d'envoi | Un passage à l'état haut puis bas, sur carte F1 et carte F4 |
| Envoi vers une carte SD lente ou presque pleine | Temps de création du fichier inférieur à 1 s |
| Retrait de la carte SD pendant l'envoi | Erreur dans le navigateur |
| Envoi annulé à la moitié, puis `M115` | Mesurer le délai avant la réponse |
| Message de 20 lignes `M117` | Compter les lignes reçues |
| Mauvais puis bon mot de passe Wi-Fi depuis l'écran | Connexion rétablie, pas de trafic continu |
| Recherche de réseaux en mode point d'accès | Liste affichée, page web toujours accessible |
| Démarrage à froid, 10 fois | L'ESP32 démarre toujours, câblage de reset et des lignes de contrôle correct |

L'essai d'envoi pendant une impression est à faire à vide, chauffes éteintes, et seulement après la correction 1.
