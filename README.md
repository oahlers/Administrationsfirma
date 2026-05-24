# Administrationsfirma

En minimalistisk desktop-app til professionel ejendomsadministration, bygget med Electron og Supabase. Appen kører lokalt på macOS men synkroniserer data til Supabase Cloud, så data er tilgængeligt på tværs af enheder.

---

## Funktioner

### Beboer- & lejeradministration
Registrering af lejere med kontaktoplysninger, ind- og udflytningsdatoer, huslejestørrelse og status. Søgning og filtrering på tværs af alle beboere.

### Økonomi
Opkrævning og registrering af huslejebetalinger med betalingsstatus. Udgiftsstyring med kategorisering. Samlet oversigt med nettoresultat og udgifter pr. kategori.

### Drift & Vedligehold
Opgavestyring med prioritering (høj/middel/lav), status, ansvarlig håndværker og frist. Filtrering og sortering efter prioritet.

### Generalforsamlinger
Planlægning af møder med dagsorden og referat. Oversigt over kommende og afholdte møder.

### Kommunikation
- Besked til én beboer, en gruppe eller alle via Mail-appen (mailto-integration)
- Oprettelse af beboergrupper (fx bestyrelse, blok A)
- Opslagstavle med kategorier og udløbsdato
- Log over indgående henvendelser og klager

### Dokumentarkiv
Upload af PDF, Word, Excel, billeder m.fl. til Supabase Storage. Kategorisering, søgning og direkte åbning af filer. Kun administrator kan uploade og slette.

### Login & Roller
- **Administrator**: Fuld adgang til alle moduler
- **Beboer**: Begrænset adgang til Overblik, Dokumentarkiv og Kommunikation
- Adgangskode til administrator, PIN-kode pr. beboer

---

## Teknologi

| Lag | Teknologi |
|-----|-----------|
| Desktop-app | [Electron](https://electronjs.org) |
| Frontend | Vanilla HTML, CSS, JavaScript |
| Cloud-database | [Supabase](https://supabase.com) (PostgreSQL) |
| Fillagring | Supabase Storage |
| Lokal fallback | JSON-filer (kører uden cloud) |
| Build | electron-builder (universal macOS .dmg) |

---

## Krav

- macOS (Intel eller Apple Silicon)
- [Node.js](https://nodejs.org) v18 eller nyere
- En gratis [Supabase](https://supabase.com)-konto (valgfri – appen kører også lokalt)

---

## Installation og opstart

### 1. Klon repository

```bash
git clone https://github.com/dit-brugernavn/administrationsfirma.git
cd administrationsfirma/AdministrationApp
```

### 2. Start appen (udvikling)

```bash
bash start.sh
```

Scriptet installerer automatisk afhængigheder ved første kørsel.

### 3. Byg distribuerbar .app-fil

```bash
bash byg-app.sh
```

Den færdige `.dmg`-fil findes i mappen `dist/`. Installer ved at dobbeltklikke og trække til Applications.

---

## Opsætning af Supabase (valgfri)

Appen fungerer uden Supabase og gemmer da data lokalt. Med Supabase synkroniseres al data til cloud og er tilgængeligt fra flere enheder.

### 1. Opret projekt

Gå til [supabase.com](https://supabase.com), opret en gratis konto og et nyt projekt.

### 2. Kør database-schema

Gå til **SQL Editor** i Supabase Dashboard → **New query** → indsæt indholdet af [`supabase-schema.sql`](./supabase-schema.sql) → klik **Run**.

### 3. Opret storage bucket

Gå til **Storage** → **New bucket** → navn: `dokumenter` → sæt til **Public** → Save.

### 4. Find dine API-nøgler

Gå til **Settings → API** og kopiér:
- **Project URL** (fx `https://xxxxxxxx.supabase.co`)
- **Service Role Key** (under "Project API keys" → klik Reveal)

### 5. Forbind appen

Log ind som administrator → **Indstillinger** → indsæt URL og Service Role Key → klik **"Test forbindelse og forbind"**.

---

## Projektstruktur

```
AdministrationApp/
├── main.js               # Electron main process – IPC, database, auth, filer
├── preload.js            # Sikker bro mellem main og renderer
├── package.json          # Afhængigheder og build-konfiguration
├── supabase-schema.sql   # SQL-schema til Supabase (kør én gang ved opsætning)
├── start.sh              # Startscript til udvikling
├── byg-app.sh            # Buildscript til .app og .dmg
└── renderer/
    ├── index.html        # App-struktur og login-overlay
    ├── styles.css        # Minimalistisk dansk design
    ├── app.js            # Al applikationslogik og moduler
    └── supabase-db.js    # Supabase REST-adapter (erstatter lokal storage)
```

---

## Datalagring

| Tilstand | Placering |
|----------|-----------|
| Lokal (uden Supabase) | `~/Library/Application Support/Administrationsfirma/data/` |
| Cloud (med Supabase) | Supabase PostgreSQL + Storage |
| Auth & PIN | `~/Library/Application Support/Administrationsfirma/auth.json` |
| Supabase-config | `~/Library/Application Support/Administrationsfirma/supabase-config.json` |

---

## Sikkerhed

- Administratoradgangskode hashes med SHA-256 og gemmes lokalt
- Beboer-PINs hashes og gemmes lokalt
- Supabase Service Role Key gemmes kun lokalt på administratorens Mac
- Al kommunikation med Supabase sker over HTTPS

> **Bemærkning:** Service Role Key bør aldrig commites til et offentligt repository. Tilføj `supabase-config.json` til `.gitignore`.

---

## .gitignore

Opret en `.gitignore`-fil i roden med følgende indhold for at undgå at dele følsomme filer og unødvendige mapper:

```
node_modules/
dist/
```

Lokale datafiler og Supabase-konfiguration gemmes i macOS's Application Support-mappe og indgår ikke i projektmappen.

---

## Roadmap

- [ ] Beboer-webportal (React + Supabase Auth) – beboere logger ind fra browser
- [ ] Real-time notifikationer ved nye beskeder og henvendelser
- [ ] PDF-generering af huslejekvitteringer og årsopgørelser
- [ ] Eksport af regnskab til Excel
- [ ] Automatiske huslejepåmindelser via e-mail
- [ ] Windows-support

---

## Licens

MIT License – se [LICENSE](./LICENSE) for detaljer.
