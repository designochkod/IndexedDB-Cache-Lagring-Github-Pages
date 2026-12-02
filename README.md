# IndexedDB Cache Lagring Github Pages
Ett enkelt cachesystem för statiska sidor som lagrar utvalda filer i IndexedDB som `Blob`-objekt. Startsidan hämtar och förnyar cachen. Övriga sidor fångar klick på cachade länkar och visar filen från cachen. När cachen är äldre än sju dagar visas en notis som uppmanar besökaren att besöka startsidan.

Lösningen är byggd för statiska webbplatser som hostas på GitHub Pages, både användarsidor (`användare.github.io`) och projektsidor (`användare.github.io/repo`).

## Innehåll

- [Översikt](#översikt)
- [Filstruktur](#filstruktur)
- [Snabbstart](#snabbstart)
- [Konfiguration](#konfiguration)
- [Så fungerar det](#så-fungerar-det)
- [Säkerhet](#säkerhet)
- [Begränsningar](#begränsningar)
- [Felsökning](#felsökning)
- [Uppdatera vid deploy](#uppdatera-vid-deploy)

## Översikt

Cachen fungerar i två steg.

1. **Startsidan** (`cache-init.js`) öppnar IndexedDB, begär persistent lagring och hämtar de filer som saknas eller är äldre än `maxAgeDays`. Filerna sparas som `Blob`-objekt tillsammans med version och tidsstämpel.
2. **Övriga sidor** (`cache-loader.js`) lyssnar på klick i dokumentet. Om länken pekar på en fil i listan hämtas den från cachen och visas via en Blob-URL. Om cachen saknas eller är utgången hämtas filen från servern. Om cachen är utgången visas även en toast i övre högra hörnet.

## Filstruktur

```
/
├── index.html            Startsidan, laddar cache-config.js och cache-init.js
├── om-oss.html           Övriga sidor, laddar cache-config.js och cache-loader.js
├── js/
│   ├── cache-config.js   Inställningar och lista över filer
│   ├── cache-init.js     Initierar och förnyar cachen (startsidan)
│   └── cache-loader.js   Fångar klick och visar cachade filer (övriga sidor)
├── dokument/
│   └── guide.pdf
├── bilder/
│   └── logo.png
└── sidor/
    └── om-oss.html
```

## Snabbstart

Lägg till `cache-config.js` före de andra två scripten. Ordningen är viktig, eftersom båda läser från `window.SITE_CACHE_CONFIG`.

På startsidan (`index.html`):

```html
<script src="js/cache-config.js"></script>
<script src="js/cache-init.js"></script>
```

På alla andra sidor:

```html
<script src="js/cache-config.js"></script>
<script src="js/cache-loader.js"></script>
```

Sätt sedan `siteRoot`, `homePath` och `files` i `cache-config.js` för din sida.

## Konfiguration

Alla inställningar ligger i `js/cache-config.js`.

| Nyckel | Typ | Beskrivning |
| --- | --- | --- |
| `dbName` | sträng | Namnet på IndexedDB-databasen. |
| `dbVersion` | tal | Databasens schemaversion. Höj värdet om objektlagret ändras. |
| `storeName` | sträng | Namnet på objektlagret. Nyckeln är `path`. |
| `cacheVersion` | sträng | Identifierar en build. Ändra värdet vid varje deploy med ändrade filer. |
| `maxAgeDays` | tal | Hur länge en post får vara giltig, i dagar. Standard är 7. |
| `siteRoot` | sträng | Sidans rot. Använd `/` för användarsidor och `/repo/` för projektsidor. |
| `homePath` | sträng | Länken i toasten. Samma som startsidan, relativt sidans rot. |
| `files` | array | Filer som ska cachas, relativt `siteRoot`, utan inledande snedstreck. |

Exempel för en projektsida:

```javascript
window.SITE_CACHE_CONFIG = Object.freeze({
  dbName: 'siteFileCache',
  dbVersion: 1,
  storeName: 'files',
  cacheVersion: '2026-12-01-1',
  maxAgeDays: 7,
  siteRoot: '/mitt-repo/',
  homePath: '/mitt-repo/',
  files: [
    'dokument/guide.pdf',
    'bilder/logo.png',
    'sidor/om-oss.html'
  ]
});
```

## Så fungerar det

### Initiering på startsidan

`cache-init.js` går igenom följande steg varje gång startsidan laddas.

1. Öppnar databasen och skapar objektlagret om det saknas.
2. Begär persistent lagring med `navigator.storage.persist()`.
3. Läser alla poster och tar bort de som har fel `version` eller som inte längre finns i listan.
4. Hämtar filer som saknas eller är äldre än `maxAgeDays`. Hämtningarna körs med `Promise.allSettled` varav ett misslyckat anrop inte stoppar övriga.

### Klickhantering på övriga sidor

`cache-loader.js` lyssnar på klick. Ett klick hanteras av cachen om villkoren passerat.

- Det är ett vanligt vänsterklick utan modifierartangenter.
- Länken har inte `target="_blank"` och saknar `download`.
- Länken pekar på samma origin.
- Sökvägen finns i `files`.

Om cachen är giltig visas filen via `URL.createObjectURL`. Blob-URL:en revokeras efter 60 sekunder. Om cachen är utgången eller saknas hämtas filen från servern.

### Toast och påminnelse

Toasten visas när någon fil i listan saknas, har fel version eller är utgången. Den innehåller en länk till startsidan som öppnas i ny flik med `rel="noopener noreferrer"`, samt en stängknapp.

När användaren stänger toasten sparas en nyckel i `localStorage`. Nyckeln bygger på `cacheVersion` och den äldsta tidsstämpeln i cachen. Därför visas toasten igen först när cachen har förnyats och blivit gammal igen.

## Säkerhet

- **Samma origin.** Endast sökvägar som börjar med ett snedstreck och tillhör samma sida hämtas. `isSafePath` avvisar `//`, absoluta URL:er och bakåtsnedstreck.
- **Inga cookies skickas till tredje part.** Alla hämtningar använder `credentials: 'same-origin'`.
- **Ingen `innerHTML`.** Toasten byggs med DOM-metoder, vilket undviker XSS via konfigurationen.
- **Blob-filer i stället för text.** Binärfiler som PDF och PNG bevaras oförändrade.
- **Säker länk i toasten.** `target="_blank"` kombineras med `rel="noopener noreferrer"`.

Notera att `cache-config.js` är offentlig, precis som all annan kod på en statisk sida. Lägg inga hemligheter där.

## Begränsningar

- **Relativa resurser i HTML.** Sidor som visas via Blob-URL bryter ofta relativa länkar, bilder och CSS. Testa varje HTML-fil som ligger i cachen.
- **Endast länkklick fångas.** Navigering via JavaScript, formulär, `window.location` eller tangentbordsgenvägar går förbi cachen.
- **Query-strängar och hash ignoreras.** En länk som `guide.pdf?v=2#sida3` hämtar basfilen, och query och hash tas inte med.
- **Safari kan rensa lagring.** Webbläsaren kan rensa IndexedDB vid långvarig inaktivitet, även med `persist()`.
- **GitHub Pages styr cachehuvuden.** Du kan inte sätta `Cache-Control` själv. Därför är `cacheVersion` viktig vid varje deploy.
- **Ingen Service Worker.** Lösningen fungerar utan Service Worker, men en Service Worker skulle ge bättre täckning, särskilt för relativa resurser.
- **Ingen testsvit.** Koden är inte automatiskt testad. Verifiera manuellt i flera webbläsare.

## Felsökning

| Symptom | Trolig orsak | Åtgärd |
| --- | --- | --- |
| Inga filer cachas | Scriptet för startsidan laddas inte, eller sökvägarna i `files` är fel | Kontrollera konsolen efter `[cache-init]` och kontrollera `siteRoot`. |
| Toasten visas direkt efter besök på startsidan | Någon fil saknas eller hämtningen misslyckades | Öppna konsolen och leta efter `Misslyckades:`. |
| Toasten visas inte trots gammal cache | `localStorage` har redan den aktuella nyckeln | Rensa `siteFileCacheToastClosed` i webbläsarens lagring. |
| Klick på cachad fil öppnar tom sida | Blob-URL:en revokeras för tidigt eller filtypen stöds inte av webbläsaren | Kontrollera att filen är en giltig fil och testa i en annan webbläsare. |
| Databasfel om schema | `dbVersion` ändrad utan att objektlagret skapats | Höj `dbVersion` och säkerställ att `onupgradeneeded` körs. |

## Uppdatera vid deploy

När du ändrar innehållet i en fil i listan måste du uppdatera `cacheVersion`, till exempel till ett datum med löpnummer (`2026-12-02-1`) eller en git-hash. Annars ser besökarnas webbläsare fortfarande den gamla versionen i cachen. Om du lägger till eller tar bort filer räcker det oftast att uppdatera `files` och `cacheVersion`.
