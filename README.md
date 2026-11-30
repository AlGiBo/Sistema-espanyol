# Relleu — Joc de Geografia Física

Joc web tàctil i minimalista per practicar el mapa físic d'Espanya (31 ubicacions: relleu, rius, costes i illes), preparat per executar-se completament amb **Docker Compose** (aplicació web + Redis persistent).

## Execució amb Docker Compose

```bash
docker compose up --build
```

Un cop arrencat, obre el navegador (o el mòbil dins la mateixa xarxa):

- `http://localhost:3000`

Per executar-lo en segon pla:

```bash
docker compose up -d --build
```

Per aturar els contenidors (mantenint les puntuacions de Redis):

```bash
docker compose down
```

Per reiniciar també les dades de Redis:

```bash
docker compose down -v
```
