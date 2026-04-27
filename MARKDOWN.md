# Questions et reponses

Ce fichier regroupe les reponses attendues aux questions du TP afin de garder le `README.md` centre sur l'installation, l'execution et l'exploitation du projet.

## Partie A - API Node.js

### Comment recuperer le hostname dans Node.js ?

Le code utilise `os.hostname()` depuis le module natif `node:os`. Dans un conteneur Docker, cette valeur correspond generalement au hostname du conteneur en cours d'execution.

### Quelle difference entre `localhost` et `0.0.0.0` dans un conteneur ?

- `localhost` signifie que le serveur ecoute uniquement sur l'interface de loopback a l'interieur du conteneur
- `0.0.0.0` signifie que le serveur ecoute sur toutes les interfaces reseau du conteneur

Dans un conteneur, si l'application ecoute seulement sur `localhost`, Docker peut publier le port, mais le trafic externe n'atteindra pas correctement le processus applicatif. Pour qu'un port publie soit joignable depuis l'hote ou depuis d'autres services, l'application doit ecouter sur `0.0.0.0`.

## Partie B - Conteneurisation Docker

### Pourquoi ce Dockerfile est adapte a la prod ?

- l'image est reproductible grace a `package-lock.json` et `npm ci`
- le cache de build est optimise en copiant d'abord `package.json` et `package-lock.json`
- seuls les fichiers necessaires a l'execution sont copies dans l'image finale
- le processus applicatif ne tourne pas en root
- un probe de sante simple est deja prevu pour faciliter Docker et Swarm

### Quels fichiers doivent absolument etre ignores ? Pourquoi ?

Fichiers a ignorer absolument :

- `node_modules` : ils sont specifiques a la machine hote et doivent etre reconstruits proprement dans l'image
- `.git` : inutile dans l'image et augmente fortement le contexte de build
- `.env` et variantes : ils peuvent contenir des secrets qui ne doivent jamais entrer dans le contexte Docker
- `test` : les tests ne sont pas necessaires a l'execution de l'application en production
- logs et sorties de couverture : artefacts de developpement sans valeur pour l'image finale

Pourquoi :

- pour reduire la taille du contexte de build
- pour accelerer `docker build`
- pour eviter de casser la reproductibilite avec des fichiers locaux parasites
- pour limiter le risque de fuite d'informations sensibles

### Comment valider que l'image finale ne contient pas d'artefacts de dev ?

Commandes utiles :

```bash
docker image inspect docker-swarm-api:latest
docker run --rm --entrypoint sh docker-swarm-api:latest -c "find /app -maxdepth 3 -type f | sort"
```

Points a verifier :

- absence de dossier `test`
- absence de `.env`
- absence de `.git`
- absence de `node_modules` provenant de la machine hote
- presence uniquement des fichiers utiles a l'execution, par exemple `package.json`, `package-lock.json` et `src/`

## Partie C - Registry d'images

### Quelle strategie de tags adoptez-vous : `latest`, SHA, semver ?

La strategie retenue combine :

- `latest` : tag pratique pour les verifications rapides et les environnements de demo
- `sha-<commit>` : tag immuable derive du commit Git, genere par la CI

Exemple :

```text
ghcr.io/owner/repo:latest
ghcr.io/owner/repo:sha-3f6d9b1f5d3f8c1e2a4b6c7d8e9f0a1b2c3d4e5f
```

Si un versionnement applicatif formel apparait plus tard, on pourra ajouter des tags semver en plus, par exemple `1.2.0`, mais sans remplacer le tag SHA.

### Pourquoi un tag immuable est preferable pour un deploiement fiable ?

Un tag immuable comme un SHA de commit est preferable pour un deploiement fiable car :

- il pointe toujours vers exactement la meme image
- il evite qu'un redeploiement tire silencieusement une image differente sous le meme nom
- il permet de relier un conteneur en production a un commit precis
- il simplifie l'audit, le rollback et le diagnostic

En pratique :

- `latest` est utile pour l'ergonomie
- le tag SHA est celui a privilegier pour un deploiement deterministe

## Partie D - Acces distant au cluster Swarm

### Architecture retenue

L'approche choisie est `Docker context via SSH`.

Schema simple :

```text
GitHub Actions runner
        |
        | SSH (port 22)
        v
Manager Docker Swarm
        |
        | socket locale Docker
        v
/var/run/docker.sock
        |
        v
Services Swarm du cluster
```

Le flux important est le suivant :

- le runner GitHub Actions ouvre une session SSH vers le manager Swarm
- les commandes Docker sont executees sur le manager
- le manager applique ensuite les changements au cluster Swarm
- les noeuds du cluster tirent l'image depuis le registre si necessaire

### Quel mecanisme d'authentification est utilise ?

L'authentification recommandee repose sur une cle SSH dediee au deploiement.

Bonnes pratiques :

- generer une paire de cles reservee a GitHub Actions
- stocker la cle privee dans un secret GitHub, par exemple `SWARM_SSH_PRIVATE_KEY`
- stocker l'hote, l'utilisateur et l'empreinte du serveur dans des secrets ou variables GitHub
- utiliser un utilisateur dedie au deploiement, avec les droits minimums necessaires

Exemples de secrets GitHub a prevoir :

- `SWARM_MANAGER_HOST`
- `SWARM_MANAGER_USER`
- `SWARM_SSH_PRIVATE_KEY`
- `SWARM_SSH_KNOWN_HOSTS`

Pour un registre prive, il faudra aussi prevoir les secrets d'authentification au pull si necessaire.

### Quels ports sont exposes ?

Avec cette approche, le seul port a exposer vers le runner est :

- `22/tcp` pour SSH

Il n'est pas necessaire d'exposer l'API Docker distante en `2375/tcp` ou `2376/tcp` au runner si l'on pilote Docker via SSH.

### Quels sont les risques et les mitigations ?

Risque : vol ou fuite de la cle SSH de deploiement

Mitigations :

- cle dediee a la CI, jamais reutilisee ailleurs
- stockage exclusif dans les secrets GitHub
- rotation reguliere de la cle
- utilisateur dedie, non partage

Risque : acces trop large sur le manager

Mitigations :

- compte systeme dedie au deploiement
- restriction par `authorized_keys`, `from=`, ou bastion si besoin
- filtrage reseau pour n'autoriser que la source utile si l'architecture le permet
- audit des connexions SSH

Risque : compromission du manager

Mitigations :

- mises a jour de securite du systeme
- desactivation de l'authentification par mot de passe
- usage exclusif des cles SSH
- segmentation reseau

Risque : pull d'image privee impossible sur le cluster

Mitigations :

- utiliser `docker stack deploy --with-registry-auth`
- verifier que les noeuds peuvent atteindre `ghcr.io`
- limiter les droits du token de registry au strict necessaire

### Pourquoi exposer Docker en TCP sans TLS est dangereux ?

Exposer Docker en TCP sans TLS est dangereux car l'API Docker donne un controle extremement sensible sur la machine :

- creation et suppression de conteneurs
- montage de volumes de l'hote
- acces potentiel au systeme de fichiers
- elevation vers un controle quasi complet de la machine

Sans TLS :

- l'identite du serveur n'est pas verifiee
- le client n'est pas authentifie proprement
- le trafic peut etre intercepte ou modifie
- une personne qui atteint ce port peut souvent prendre le controle de l'hote

En pratique, exposer Docker sur `2375/tcp` sans chiffrement ni authentification revient souvent a exposer presque un acces root a distance.

### Quelle difference entre "le runner atteint le manager" et "le manager atteint le runner" ?

La difference est directionnelle et elle change completement le modele reseau.

- "le runner atteint le manager" : le runner GitHub Actions initie la connexion vers la machine distante
- "le manager atteint le runner" : ce serait la machine distante qui devrait initier une connexion vers le runner GitHub Actions

Dans notre cas, c'est bien le premier modele qui nous interesse :

- GitHub Actions doit ouvrir une connexion sortante vers le manager
- le manager n'a pas besoin de contacter le runner

C'est important car :

- on controle quels ports sont ouverts sur le manager
- on evite de dependre d'un retour reseau vers un runner ephemere
- on garde un modele simple : le deploiement est pousse depuis la CI vers l'infrastructure

## Partie E - Deploiement Swarm

### Comment Swarm gere-t-il un rolling update ?

Swarm compare l'etat desire de la stack avec l'etat courant du service puis remplace progressivement les taches existantes selon la politique declaree dans `deploy.update_config`.

Dans cette configuration :

- `parallelism: 1` met a jour un replica a la fois
- `delay: 10s` laisse un delai entre deux remplacements
- `order: start-first` tente de demarrer la nouvelle tache avant d'arreter l'ancienne
- `monitor: 30s` observe la nouvelle tache apres son demarrage

Concretement, Swarm :

- cree une nouvelle tache avec la nouvelle version
- attend qu'elle demarre correctement
- arrete ensuite l'ancienne tache correspondante
- repete ce cycle jusqu'a ce que tous les replicas soient remplaces

Cette approche limite la coupure franche et permet de conserver de la capacite disponible pendant la mise a jour.

### Que se passe-t-il si le healthcheck echoue pendant l'update ?

Si le conteneur ne devient pas sain ou si la nouvelle tache echoue pendant la fenetre de surveillance, Swarm considere que la mise a jour a echoue.

Avec la configuration retenue :

- `failure_action: rollback` declenche un retour arriere automatique
- Swarm cesse d'avancer dans la mise a jour
- les taches deja remplacees peuvent etre restaurees vers la version precedente selon la politique de rollback

L'effet pratique attendu est :

- la nouvelle version n'est pas generalisee a tous les replicas
- le service revient vers un etat stable base sur l'ancienne version
- la commande de deploiement reste idempotente, mais l'operateur doit analyser la cause de l'echec avant de redeployer

### Pourquoi cette stack est compatible avec les criteres d'acceptation ?

- le deploiement est idempotent grace a `docker stack deploy`
- la mise a jour est progressive grace a `update_config`
- plusieurs replicas assurent une meilleure continuite de service
- le healthcheck sur `/health` permet de detecter rapidement une version deployee defaillante
- le rollback automatique reduit le risque de laisser le service dans un etat degrade

## Partie F - Workflow CD

### Comment eviter d'afficher des secrets dans les logs ?

Il faut eviter de passer les secrets directement dans des commandes qui les afficheraient en clair et s'appuyer sur les secrets GitHub injectes en variables d'environnement.

Bonnes pratiques :

- stocker les cles, tokens et URLs sensibles dans GitHub Secrets
- ecrire la cle SSH dans un fichier temporaire avec `printf` plutot que l'afficher
- utiliser `docker login --password-stdin` au lieu de mettre le mot de passe en argument
- ne jamais faire de `echo` des variables sensibles
- limiter les logs aux informations utiles : nom de service, etat, replicas, image

### Comment valider automatiquement que le service est "UP" apres deploy ?

Il faut combiner une verification cote orchestration et une verification fonctionnelle.

Dans ce projet, la validation se fait en deux temps :

- verification de convergence Swarm :
  - le service doit atteindre `3/3` replicas
  - l'image du service doit correspondre au tag SHA attendu
- smoke test HTTP :
  - `GET /health` doit retourner `200`
  - `GET /` doit retourner un JSON contenant `hostname`

Si une de ces etapes echoue, le workflow sort avec un code non nul et le pipeline est marque en echec.

## Partie G - Validation

### Quelle methode est fournie pour les tests fonctionnels ?

Deux niveaux de validation sont fournis :

- test applicatif local avec `npm test`
- smoke test post-deploiement avec `npm run test:smoke`

Le script `scripts/smoke-test.js` verifie :

- `GET /health` repond `200`
- `GET /` repond `200`
- la reponse de `GET /` contient un champ `hostname` non vide

Exemple :

```bash
APP_BASE_URL=http://localhost:3000 npm run test:smoke
```

### Quelle observabilite minimale est proposee ?

Au minimum :

- convention de logs JSON sur la sortie standard
- inspection de l'etat Swarm avec les commandes Docker

Convention de logs :

- `server_started` au demarrage
- `http_request` a chaque reponse HTTP

Commandes utiles :

```bash
docker --context swarm-prod stack services app
docker --context swarm-prod service ps app_api
docker --context swarm-prod service inspect --pretty app_api
docker --context swarm-prod service logs app_api
```
