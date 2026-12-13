# VAWES – Zenei streaming webalkalmazás

## Projekt leírás

A VAWES egy zenehallgató webalkalmazás, ahol a felhasználók zenét hallgathatnak, lejátszási listákat készíthetnek, és követhetik egymást. A név a „waves”, vagyis hanghullámok szóból jön. A projekt a Miskolci SZC Kandó Kálmán Informatikai Technikum záródolgozata, a fejlesztés áprilisig folytatódik.

**Élő oldal:** https://vawes.app
**Trello tábla:** https://trello.com/b/vRZPnzjU/vawe-%F0%9F%9A%80-software-project-board

### Főbb funkciók

- **Lejátszó:** valódi zene a szerverről, lejátszási sor, crossfade, equalizer, mini lejátszó és szinkronizált dalszöveg.
- **Lejátszási listák:** saját borítókép, közös szerkesztés, import és export, dalok húzása egérrel.
- **Közösség:** nyilvános profilok, követés, barátok és együtt hallgatás élőben.
- **Testreszabás:** témák, egyéni színek, profil díszítések és három nyelv (magyar, angol, kínai).
- **Fiókok:** regisztráció e-mailes megerősítő kóddal, botszűrés és jelszó-visszaállítás.
- **Admin felület:** zenék feltöltése, a felhasználók és a katalógus kezelése, napló minden admin műveletről.

## Technológiák

- **Frontend:**
  - React 18 és Vite 5
  - React Router
  - Saját CSS, „liquid glass” (üveghatású) dizájn
- **Backend:**
  - C# és ASP.NET Core 10 Web API
  - Entity Framework Core
  - SignalR az élő „együtt hallgatáshoz”
  - Scalar az API dokumentációhoz
- **Adatbázis:** MySQL 8.4
- **Futtatás és telepítés:** Docker Compose, GitHub Actions, GitHub Pages
- **Tesztek:** Node.js tesztfuttató (frontend) és xUnit (backend)
- **Projektmenedzsment:** Trello

## Branch-ek

- **main:** csak ez a README.
- **dev:** a teljes projekt, itt folyik a fejlesztés.
- **release:** az utolsó kész verzió. Minden feltöltéskor automatikusan frissül a weboldal.
- **backend:** csak az ASP.NET Core API, a tesztjei és a Docker beállítások.
- **frontend:** csak a React alkalmazás és a hozzá tartozó tesztek.
- **adatbazis:** csak az adatbázis séma és a migrációk.
- **dokumentacio:** a dokumentáció, a tervek és a prezentációk.

## Telepítés

Szükséges: Node.js 20+, .NET SDK 10+ és Docker (vagy egy helyi MySQL 8.4).

### 1. Repository klónozása

```
git clone https://github.com/hegedusmarcell15/VAWES-Project.git
cd VAWES-Project
git checkout dev
```

### 2. Backend és adatbázis

```
cp backend/.env.example backend/.env
docker compose -f backend/docker-compose.yml up --build
```

A `backend/.env` fájlban add meg az adatbázis jelszavakat és az e-mail küldés beállításait. Új adatbázisnál töltsd be a `backend/vawes.sql` fájlt.

Az API a `http://localhost:5121` címen indul, a dokumentáció a `http://localhost:5121/scalar` címen érhető el.

### 3. Frontend

```
npm ci
cp .env.example .env.local
npm run dev
```

A `.env.local` fájlban a `VITE_API_BASE_URL` értéke legyen `http://localhost:5121/api`.

### 4. Tesztek

```
npm test
dotnet test backend/Vawes.Tests/Vawes.Tests.csproj
```

## Dokumentációk

A projekt dokumentációi a **dokumentacio** branch-ben találhatók:

- **Záródolgozat:** a rendszer felépítése, használata és telepítése.
- **Sprint prezentációk:** a haladás bemutatása sprintenként.
- **API dokumentáció:** futó backend mellett a `/scalar` címen érhető el.

## Közreműködés

Ha hibát találsz vagy ötleted van, nyiss egy új issue-t, vagy küldj egy pull requestet a **dev** branch-re.

## Licenc

Iskolai záródolgozat. Jelenleg nincs hozzá nyílt forráskódú licenc.

## Kapcsolat

Fejlesztői csapat: Hegedűs Marcell, Babák Ádám, Barna Richárd
E-mail: hegedusm@kkszki.hu, babaka@kkszki.hu, barnar@kkszki.hu
Konzulens: Négyesi Gábor
