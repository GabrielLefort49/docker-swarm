# API Node.js minimale pour Docker Swarm

Petit projet Node.js prevu pour etre build, pousse dans un registre puis deploie sur un cluster Docker Swarm via GitHub Actions.

## Prerequis

- Node.js 20+ (teste ici avec Node.js 24)

## Installation

```bash
npm install
```

Le projet n'utilise pas de dependance externe, mais `npm install` permet quand meme de garder un fonctionnement classique.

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

Smoke test :

```bash
APP_BASE_URL=http://localhost:3000 npm run test:smoke
```

Test E2E :

```bash
APP_BASE_URL=http://localhost:3000 npm run test:e2e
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

## Format des reponses

- `GET /` retourne un JSON avec `hostname`
- `GET /health` retourne un JSON avec `status`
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
|   |-- e2e-test.js
|   `-- smoke-test.js
|-- src
|   |-- index.js
|   `-- server.js
|-- stack.yml
`-- test
    `-- server.test.js
```

## Docker

### Dockerfile

Le `Dockerfile` est pense pour un usage simple en prod :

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

### Lancer le conteneur en local

```bash
docker run --rm -p 3000:3000 -e PORT=3000 docker-swarm-api:latest
```

Ensuite :

```bash
curl http://localhost:3000/
curl http://localhost:3000/health
```

## Registre d'images

### Choix du registre

Le registre choisi est `ghcr.io`.

Le workflow CI est defini dans [.github/workflows/ci.yml](c:\Users\gabri\Documents\Cours\Docker%20Swarm\.github\workflows\ci.yml).

### Ce que fait la CI

A chaque push sur `main`, le workflow :

- recupere le code
- execute `npm test`
- construit l'image Docker
- pousse l'image dans `ghcr.io`

### Ce qu'il faut cote GitHub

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

## Acces au cluster Swarm

### Approche retenue

L'approche choisie est `Docker context via SSH`.

Exemple :

```bash
docker context create swarm-prod --docker "host=ssh://deploy@manager.example.com"
docker --context swarm-prod info
docker --context swarm-prod stack deploy --with-registry-auth -c stack.yml app
```

## Stack Swarm

### Fichier de stack

La stack est definie dans [stack.yml](c:\Users\gabri\Documents\Cours\Docker%20Swarm\stack.yml).

Elle contient :

- un service `api`
- `3` replicas
- une publication de port externe `3000:3000`
- un healthcheck HTTP base sur `GET /health`
- une politique de rolling update avec `parallelism: 1`
- un rollback automatique si la mise a jour echoue

### Comportement du deploiement

Le deploiement est idempotent :

- relancer `docker stack deploy` avec le meme fichier ne casse pas l'etat existant
- Swarm reconcilie l'etat courant avec l'etat desire

La mise a jour se fait progressivement :

- un replica est mis a jour a la fois
- `order: start-first` essaie de demarrer la nouvelle tache avant d'arreter l'ancienne
- `failure_action: rollback` demande un retour arriere si l'update se passe mal

### Commande de deploiement

```bash
docker --context swarm-prod stack deploy --with-registry-auth -c stack.yml app
```

### Verifications utiles

```bash
docker --context swarm-prod stack services app
docker --context swarm-prod service ps app_api
docker --context swarm-prod service inspect --pretty app_api
```

## Deploiement automatique

Le workflow CD est defini dans [.github/workflows/cd.yml](c:\Users\gabri\Documents\Cours\Docker%20Swarm\.github\workflows\cd.yml).

Il :

- attend la fin reussie de la CI sur `main` ou peut etre lance manuellement
- se connecte au manager Swarm uniquement via SSH
- deploie la stack avec `docker stack deploy --with-registry-auth`
- affiche des logs utiles sur les services et les taches
- echoue si le deploiement, la convergence ou le smoke test echouent

### Secrets GitHub a prevoir

- `SWARM_MANAGER_HOST`
- `SWARM_MANAGER_USER`
- `SWARM_SSH_PRIVATE_KEY`
- `SWARM_SSH_KNOWN_HOSTS`
- `GHCR_PULL_USER`
- `GHCR_PULL_TOKEN`
- `APP_BASE_URL`

### Validation apres deploiement

Le workflow verifie automatiquement :

- que le service `app_api` converge vers `3/3` replicas
- que l'image deployee correspond bien au tag SHA attendu
- qu'un smoke test HTTP passe sur `GET /health` et `GET /`

## Logs et inspection

### Logs

L'application ecrit des logs JSON sur la sortie standard :

- `server_started` au demarrage
- `http_request` a chaque requete

### Etat du service

Pour verifier l'etat du service :

```bash
docker --context swarm-prod stack services app
docker --context swarm-prod service ps app_api
docker --context swarm-prod service inspect --pretty app_api
docker --context swarm-prod service logs app_api
```

## Questions du sujet

Les reponses detaillees sont dans [MARKDOWN.md](c:\Users\gabri\Documents\Cours\Docker%20Swarm\MARKDOWN.md).
