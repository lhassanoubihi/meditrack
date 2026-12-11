# Chapitre 8 — Annexes : Suivi Jira (Sprints 1–5) & Déploiement Docker

---

## Annexe A — Synthèse Jira Software & Captures SCRUM (Board 68)

- **Instance Jira :** `https://lhassanoubihi.atlassian.net/jira/software/projects/MED/boards/68`
- **Clé projet :** `MED` (`MediTrack - Gestion Medicale`)
- **Structure totale :** 7 Epics (`MED-1` → `MED-7`), 34 User Stories (`US-01` → `US-34`), 103 Sous-tâches, **140 Story Points**.

### A.1 Vélocité & Bilan des 5 Sprints

| Sprint | Période | Epics | Stories livrées | Story Points | Tag Release |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Sprint 1** | 22–25 nov. 2026 | `MED-1` | `US-01` → `US-07` (7/7) | 30 / 30 pts | `v0.1-sprint1` |
| **Sprint 2** | 26–29 nov. 2026 | `MED-2` | `US-08` → `US-14` (7/7) | 28 / 28 pts | `v0.2-sprint2` |
| **Sprint 3** | 30 nov.–03 déc. 2026 | `MED-3` | `US-15` → `US-21` (7/7) | 25 / 25 pts | `v0.3-sprint3` |
| **Sprint 4** | 04–07 déc. 2026 | `MED-4`, `MED-5` | `US-22` → `US-28` (7/7) | 29 / 29 pts | `v0.4-sprint4` |
| **Sprint 5** | 08–13 déc. 2026 | `MED-6`, `MED-7` | `US-29` → `US-34` (6/6) | 28 / 28 pts | `v1.0-final` |
| **Total** | **21 jours** | **7 Epics** | **34 / 34 Stories** | **140 / 140 pts (100 %)** | — |

### A.2 Rétrospectives Clés (Sprints 1 à 5)
- **Ce qui a très bien fonctionné :** revues croisées systématiques par Pull Request (`develop` protégée, CI GitHub Actions verte à chaque merge), convention stricte des branches `feature/MED-xx-usyy-*`, automatisation des tests dès le Sprint 1.
- **Points d'amélioration appliqués en cours de projet :** ajout de l'index unique partiel MongoDB dès le Sprint 3 pour fiabiliser l'anti-double-booking ; mise en place de `jest.config.js` avec seuil `coverageThreshold >= 60%` et de `CYPRESS_INSTALL_BINARY=0` dans le `Dockerfile` frontend pour accélérer les builds Docker.

### A.3 Captures d'Écran Jira à Insérer lors de l'Export PDF (`US-34-T4`)
> *Emplacements réservés pour l'assemblage PDF final (`docs/rapport/captures/`) :*
> - `[Figure A.1]` Vue Backlog Jira complet (`MED-1` → `MED-7`, 34 User Stories)
> - `[Figure A.2]` Vue Chronologie / Roadmap (Timeline des 7 Epics terminés)
> - `[Figure A.3]` Burndown Chart — Sprint 1 (`v0.1-sprint1`)
> - `[Figure A.4]` Burndown Chart — Sprint 2 (`v0.2-sprint2`)
> - `[Figure A.5]` Burndown Chart — Sprint 3 (`v0.3-sprint3`)
> - `[Figure A.6]` Burndown Chart — Sprint 4 (`v0.4-sprint4`)
> - `[Figure A.7]` Burndown Chart — Sprint 5 (`v1.0-final`) & Pipeline GitHub Actions CI verte

---

## Annexe B — Guide de Déploiement & Fichier `docker-compose.yml`

### B.1 Procédure de Lancement sur Machine Propre
```bash
git clone https://github.com/lhassanoubihi/meditrack.git
cd meditrack
cp .env.example .env
docker compose up --build -d
docker compose exec backend npm run seed
```

### B.2 Comptes de Démonstration (`npm run seed` — Mot de passe : `MediTrack@2026`)
- **Admin :** `admin@meditrack.ma`
- **Médecin (Cardiologie) :** `dr.alami@meditrack.ma`
- **Médecin (Pédiatrie) :** `dr.mansouri@meditrack.ma`
- **Infirmier :** `inf.chakir@meditrack.ma`
- **Pharmacien :** `pharma.bennani@meditrack.ma`
- **Patients :** `youssef.tazi@meditrack.ma`, `nadia.idrissi@meditrack.ma`

### B.3 Annexe Technique — `docker-compose.yml`

```yaml
services:
  mongo:
    image: mongo:7
    container_name: meditrack-mongo
    restart: unless-stopped
    ports:
      - "27017:27017"
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 15s
    networks:
      - meditrack-net

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: meditrack-backend
    restart: unless-stopped
    ports:
      - "5000:5000"
    env_file:
      - path: .env.example
        required: true
      - path: .env
        required: false
    environment:
      - NODE_ENV=development
      - MONGO_URI=mongodb://mongo:27017/meditrack
      - PORT=5000
      - FRONTEND_URL=http://localhost:4200
    depends_on:
      mongo:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:5000/api/health"]
      interval: 15s
      timeout: 5s
      retries: 5
      start_period: 15s
    networks:
      - meditrack-net

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: meditrack-frontend
    restart: unless-stopped
    ports:
      - "4200:80"
    depends_on:
      backend:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:80/"]
      interval: 15s
      timeout: 5s
      retries: 3
      start_period: 10s
    networks:
      - meditrack-net

volumes:
  mongo_data:
    driver: local

networks:
  meditrack-net:
    driver: bridge
```
