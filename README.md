# Kolonieteller

Telt de kolonies op een foto van een petrischaal. Daarna verbeter je de telling zelf door op kolonies te klikken.

*English: counts the colonies in a photo of a Petri dish, after which you correct the count by clicking. Use the English button at the top right.*

<!-- screenshots:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png"><img src="docs/screenshots/overview.png" alt="Het voorbeeld in Kolonieteller" width="1200"></picture>
<!-- screenshots:end -->

## Gebruiken

1. Download `Colony-Counter.html` bij [Releases](../../releases/latest).
2. Dubbelklik op het bestand. Het opent in je browser.
3. Sleep een of meer plaatfoto's (JPG of PNG) in het venster.

Installeren is niet nodig. Op het startscherm staat een voorbeeld met twee getekende platen.

## Wat het kan

- De schaal zoeken en alleen daarbinnen tellen. Je kunt de cirkel zelf verzetten.
- Kolonies vinden die lichter of donkerder zijn dan de agar, ook als ze elkaar raken.
- Kolonies met een klik toevoegen of weghalen, of een heel stuk tegelijk wissen. Alles is ongedaan te maken.
- Kolonies op kleur in twee groepen verdelen, bijvoorbeeld wit en blauw.
- Meerdere platen naast elkaar houden en met verdunning en volume de KVE/mL per plaat uitrekenen.
- De foto met markeringen (PNG) en een tabel van alle platen (CSV) opslaan. De tabel laat zien wat automatisch is gevonden en wat je zelf hebt veranderd.

## Hoe goed telt het?

Gemeten op 369 foto's met 56.865 met de hand aangewezen kolonies van 24 soorten ([Makrai e.a. 2023](https://doi.org/10.1038/s41597-023-02404-8)), zonder correcties en met de gevoeligheid op de beginstand. Elke soort is beoordeeld door een versie die van die soort geen foto had gezien.

| Platen | Aantal | Mediane afwijking | Hoogstens 10% ernaast | Hoogstens 25% ernaast |
| --- | --- | --- | --- | --- |
| 15 tot 300 kolonies | 256 | 9,3% | 53% | 87% |
| alle | 369 | 9,8% | 52% | 84% |

Bij 57 foto's in deze dataset staan de aanwijzingen een kwart of halve slag gedraaid ten opzichte van de foto. Die zijn voor het leren en meten teruggedraaid.

## Waar je op moet letten

- Controleer elke telling. Het programma is een begin, geen eindoordeel.
- De testfoto's zijn bijna allemaal bloedagar. LB, PCA en andere heldere agar zijn nauwelijks getest. Donkere en blauwe kolonies zijn alleen op getekende platen getest.
- Grote kolonies die tegen elkaar aan groeien, zwermende bacteriën en bijna doorzichtige kolonies worden vaak gemist.
- Vierkante platen en membraanfilters worden niet herkend. HEIC-foto's van een iPhone moet je eerst omzetten.
- Getest in Chromium, op computer- en telefoonformaat. Niet getest in Firefox en Safari.

## Internet en updates

Je foto's blijven op je eigen computer. Zodra je een foto opent, blokkeert de browser elke verbinding. Het programma kijkt hoogstens één keer per dag bij GitHub of er een nieuwe versie is; uitzetten kan bij *Uitleg*. Met *Bijwerken* vervangt het zichzelf in Chrome en Edge. In andere browsers download je zo het nieuwe bestand.

## Voor ontwikkelaars

Geschreven in JavaScript voor de browser, omdat die foto's al kan openen en er dan niets geïnstalleerd hoeft te worden. Er zijn geen dependencies.

- `count.js`: de schaal en de kolonies vinden. `model.js`: de geleerde beslisbomen.
- `app.js`, `index.html`, `style.css`, `text.js`: het scherm. `example.js`: de getekende platen.
- `train/`: het leren en meten, zie [train/README.md](train/README.md).
- De bestanden die met `kit` beginnen zijn in elke tool uit [tool-starter](https://github.com/svgbml/tool-starter) hetzelfde.

```
node --test       # tests
node build.js     # maakt dist/Colony-Counter.html
node look.js      # opent het programma in een browser en maakt schermafbeeldingen (heeft Playwright nodig)
```

Nieuwe versie uitbrengen: verhoog `version` in `tool.js`, pas `release-notes.md` aan en start bij *Actions* de workflow *Release*.

## Bronnen

- Makrai L. e.a. (2023). Annotated dataset for deep-learning-based bacterial colony detection. *Scientific Data* 10, 497. [Artikel](https://doi.org/10.1038/s41597-023-02404-8), [foto's](https://doi.org/10.6084/m9.figshare.22022540), CC BY 4.0. `model.js` is hiervan afgeleid; de foto's zelf staan niet in deze repository.
