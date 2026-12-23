# Caching med Service Worker för Github Pages

Webbplatsen använder två skript för att cachelagra filer i webbläsaren i upp till sju dagar:
- `cache.js` är Service Workern. Den hämtar och sparar filer, och svarar med cachekopian när den fortfarande är giltig.
- `reg-cache.js` registrerar Service Workern och visar dess meddelanden i sidans vanliga Console.

## Filplacering
Lägg båda filerna i samma mapp som resten av dina filer, men ta hänsyn till deras sökväg:

```text
index.html
post.html
cache.js
reg-cache.js
app.js
post.js
parser.js
styles.css
posts/
```

De relativa sökvägarna (`./`) gör att registreringen fungerar även om webbplatsen ligger i en GitHub Pages-undermapp, till exempel `anvandare.github.io/repository/`.

## Registrera Service Workern
Lägg in detta i `index.html` före sidans övriga `<script>`-taggar:

```html
<script src="./reg-cache.js"></script>
```

`reg-cache.js` lyssnar efter meddelanden från Service Workern och registrerar sedan `cache.js`.

## Ange vilka filer som ska förinstalleras
I `cache.js` finns en lista som heter `FILES`. Den listar filer som ska hämtas och cachelagras när Service Workern installeras:

```js
const FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./posts/artikel-ett.md",
  "./posts/artikel-tva.md"
];
```

Byt ut filerna mot de faktiska filnamnen på webbplatsen. Om en fil saknas eller inte kan hämtas visas ett felmeddelande i Console.

Filer som inte finns i listan kan ändå cachelagras när webbläsaren begär dem, förutsatt att begäran går genom Service Workern.

## Sju dagars giltighet
Varje cachelagrad fil får en tidsstämpel. Om filen begärs inom sju dagar används cachekopian. När den har blivit äldre än sju dagar försöker Service Workern hämta en ny version från servern och uppdaterar cachen.

Om servern inte går att nå och en äldre cachekopia finns, används den kopian som reserv.

## Loggar i Console
När en fil sparas visas en grön bock och ett meddelande, till exempel:

```text
✓ [Cache] Sparad: ./index.html
```

Loggarna visas i sidans vanliga Console. Kontrollera att `reg-cache.js` innehåller meddelandelyssnaren och att `cache.js` skickar meddelanden med typen `SW_LOG`.

## Uppdatera cachen efter kodändringar
Ändra versionsnamnet högst upp i `cache.js` när du vill att en ny cacheversion ska skapas:

```js
const CACHE_NAME = "site-v1";
```

När versionen ändras installeras en ny cache. Gamla cacheversioner med prefixet `covid-site-` tas bort när den nya Service Workern aktiveras.

## Felsökning
- Öppna webbplatsen via GitHub Pages-adressen, inte genom att öppna filen som `file://`.
- Ladda om sidan efter att Service Workern har registrerats. Vid första besöket kan registreringen ske medan sidan laddas.
- Kontrollera att filnamnen i `FILES` stämmer exakt, inklusive stora och små bokstäver.
- Om ändringar inte verkar slå igenom, ändra `CACHE_NAME` till en ny version och ladda om.
- GitHub Pages-projektwebbplatser körs ofta under en sökväg med repository-namnet. Behåll därför relativa sökvägar som `./cache.js` och `./posts/...`, i stället för sökvägar som börjar med `/`.
