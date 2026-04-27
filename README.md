# API Node.js minimale pour Docker Swarm

Cette partie du projet fournit une API HTTP minimale, prete a etre conteneurisee et ensuite integree dans une pipeline CI/CD.

## Prerequis

- Node.js 20+ (teste ici avec Node.js 24)

## Installation

```bash
npm install
```

Cette commande ne telecharge aucune dependance applicative car le projet utilise uniquement les modules natifs de Node.js, mais elle reste utile pour les workflows habituels.

## Lancement

```bash
PORT=3000 npm start
```

Sous PowerShell :

```powershell
$env:PORT=3000
npm.cmd start
```

L'application ecoute sur `0.0.0.0` et utilise `3000` par defaut si `PORT` n'est pas defini.

## Tests

```bash
npm test
```

Sous PowerShell :

```powershell
npm.cmd test
```

Smoke test de deploiement :

```bash
APP_BASE_URL=http://localhost:3000 npm run test:smoke
```

## Endpoints

### `GET /`

Reponse :

```json
{
  "hostname": "nom-du-conteneur"
}
```

### `GET /health`

Reponse :

```json
{
  "status": "OK"
}
```

## Reponses stables

- `GET /` retourne toujours un JSON contenant la cle `hostname`
- `GET /health` retourne toujours un JSON contenant la cle `status`
- Les routes inconnues retournent aussi du JSON :

```json
{
  "error": "Not Found"
}
```

## Structure

```text
.
|-- .dockerignore
|-- Dockerfile
|-- MARKDOWN.md
|-- package-lock.json
|-- package.json
|-- scripts
|   `-- smoke-test.js
|-- src
|   |-- index.js
|   `-- server.js
|-- stack.yml
`-- test
    `-- server.test.js
```

## Conteneurisation Docker

### Dockerfile

Le projet utilise un `Dockerfile` de production avec les choix suivants :

- image de base epinglee : `node:24.11.0-alpine`
- repertoire de travail dedie : `/app`
- `NODE_ENV=production`
- installation reproductible avec `npm ci --omit=dev`
- execution en utilisateur non-root : `node`
- port expose : `3000`
- `HEALTHCHECK` HTTP sur `/health`

### Build de l'image

```bash
docker build -t docker-swarm-api:latest .
```

### Execution locale du conteneur

```bash
docker run --rm -p 3000:3000 -e PORT=3000 docker-swarm-api:latest
```

Puis :

```bash
curl http://localhost:3000/
curl http://localhost:3000/health
```

## Registry d'images

### Choix du registre

Le projet cible `ghcr.io`, le registre de conteneurs de GitHub.

Le workflow CI est defini dans [.github/workflows/ci.yml](c:\Users\gabri\Documents\Cours\Docker%20Swarm\.github\workflows\ci.yml).

### Ce que fait la CI

A chaque push sur `main`, le workflow :

- recupere le code
- execute `npm test`
- construit l'image Docker
- pousse l'image dans `ghcr.io`

### Pre-requis GitHub pour que le push fonctionne

- le workflow doit avoir la permission `packages: write`
- le package GitHub Container Registry doit etre autorise pour le repository
- si l'image reste privee, le cluster Swarm devra disposer d'identifiants de pull

### Acces du cluster Swarm au registre

Deux cas sont possibles :

- registre public : le cluster peut faire un `docker pull` sans authentification
- registre prive : chaque noeud Swarm doit pouvoir s'authentifier, ou bien le deploiement doit utiliser `--with-registry-auth`

Dans ce projet, la solution recommandee pour la suite est :

- push depuis GitHub Actions vers `ghcr.io`
- image potentiellement privee
- deploiement Swarm avec transmission de l'authentification registry au moment du `docker stack deploy` ou `docker service update`

## Acces distant au cluster Swarm

### Approche retenue

L'approche choisie est `Docker context via SSH`.

Exemple conceptuel :

```bash
docker context create swarm-prod --docker "host=ssh://deploy@manager.example.com"
docker --context swarm-prod info
docker --context swarm-prod stack deploy --with-registry-auth -c stack.yml app
```

## Deploiement Swarm

### Fichier de stack

Le deploiement Swarm est decrit dans [stack.yml](c:\Users\gabri\Documents\Cours\Docker%20Swarm\stack.yml).

La stack definit :

- un service `api`
- `3` replicas
- une publication de port externe `3000:3000`
- un healthcheck HTTP base sur `GET /health`
- une politique de rolling update avec `parallelism: 1`
- un rollback automatique si la mise a jour echoue

### Proprietes de deploiement

Le deploiement est idempotent :

- relancer `docker stack deploy` avec le meme fichier ne casse pas l'etat existant
- Swarm reconcilie l'etat courant avec l'etat desire

La mise a jour est progressive :

- un replica est mis a jour a la fois
- `order: start-first` essaie de demarrer la nouvelle tache avant d'arreter l'ancienne
- `failure_action: rollback` demande un retour arriere si l'update se passe mal

### Commande de deploiement

```bash
docker --context swarm-prod stack deploy --with-registry-auth -c stack.yml app
```

### Verification

Commandes utiles apres deploiement :

```bash
docker --context swarm-prod stack services app
docker --context swarm-prod service ps app_api
docker --context swarm-prod service inspect --pretty app_api
```

## Workflow CD

### Fichier de deploiement

Le workflow CD est defini dans [.github/workflows/cd.yml](c:\Users\gabri\Documents\Cours\Docker%20Swarm\.github\workflows\cd.yml).

Il :

- attend la fin reussie de la CI sur `main` ou peut etre lance manuellement
- se connecte au manager Swarm uniquement via SSH
- deploie la stack avec `docker stack deploy --with-registry-auth`
- affiche des logs utiles sur les services et les taches
- echoue si le deploiement, la convergence ou le smoke test echouent

### Secrets GitHub necessaires

- `SWARM_MANAGER_HOST`
- `SWARM_MANAGER_USER`
- `SWARM_SSH_PRIVATE_KEY`
- `SWARM_SSH_KNOWN_HOSTS`
- `GHCR_PULL_USER`
- `GHCR_PULL_TOKEN`
- `APP_BASE_URL`

### Validation automatique post-deploiement

Le workflow verifie automatiquement :

- que le service `app_api` converge vers `3/3` replicas
- que l'image deployee correspond bien au tag SHA attendu
- qu'un smoke test HTTP passe sur `GET /health` et `GET /`

## Observabilite minimale

### Convention de logs

L'application ecrit des logs JSON sur la sortie standard :

- `server_started` au demarrage
- `http_request` a chaque requete

### Inspection Swarm

Pour inspecter l'etat du service :

```bash
docker --context swarm-prod stack services app
docker --context swarm-prod service ps app_api
docker --context swarm-prod service inspect --pretty app_api
docker --context swarm-prod service logs app_api
```

## Questions et reponses

Toutes les reponses detaillees au sujet sont regroupees dans [MARKDOWN.md](c:\Users\gabri\Documents\Cours\Docker%20Swarm\MARKDOWN.md).
