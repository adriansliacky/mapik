# Mapík

### ▶ Play it now: **https://mapik.adriansliacky.sk/**

**Mapik** (Slovak: Mapík) is a free browser game for learning the map of Slovakia and the world, with exam practice for the blind map of Slovak rivers and reservoirs. It replaces the Slovak school program Editor máp 2 (2010) right in your browser, with the same eight maps, the activities Vyskúšaj sa!, Traf sa! and Poskladaj!, the map editor, and the same controls and rules. It works on a phone, tablet or computer. There is nothing to install and no account to create.

Mapik is an independent project. It is not affiliated with Editor máp 2 or its authors.

**Study pages:** [rivers and reservoirs of Slovakia](https://mapik.adriansliacky.sk/en/slovakia-rivers-map-quiz/) · [cities of Slovakia](https://mapik.adriansliacky.sk/en/slovakia-cities-map-quiz/)  
**Na učenie:** [slepá mapa riek a vodných nádrží Slovenska](https://mapik.adriansliacky.sk/slepa-mapa-slovenska/) · [mestá Slovenska](https://mapik.adriansliacky.sk/mesta-slovenska/)

---

## English

### What is it?

**Mapik** is a small geography arcade. You can practise the rivers and reservoirs of Slovakia on a blind map, play three map games, browse an atlas of 74 Slovak cities, or open the map editor and change the maps yourself.

It has the same eight maps as Editor máp 2: Slovakia, Europe, the world, Africa, Asia, Australia, North America and South America, drawn again from open map data. The games, difficulty levels and controls work the same way.

### How to play

1. Open **https://mapik.adriansliacky.sk/**.
2. Choose an activity:
   - **Slepá mapa: rieky a nádrže** — find and name the 35 rivers and 16 reservoirs from the school worksheet, repeat your mistakes, or sit the whole mock exam.
   - **Vyskúšaj sa!** — a place name is shown and several pins appear. Pick the correct pin.
   - **Traf sa!** — click where you think the place is. The closer you are, the more points you get.
   - **Poskladaj!** — drag the object from the middle of the map to its real location.
3. On a phone, pinch to zoom, drag with one finger to move the map after zooming, and use the frame button to return to the full map.
4. No registration, download, or payment is required.

The homepage leads with the blind map exam until Wednesday, 16 December 2026. After that it recommends **Traf sa!** (hard, 10 questions, Slovakia) again and the blind map stays in the games list.

### Features

- **Blind map exam practice**: find, name, study and mock-exam modes for 35 Slovak rivers and 16 reservoirs, with progress for each name and an unfinished exam that can be resumed.
- **Three games** that play the way they did in Editor máp 2, on the same maps, with difficulty levels and scoring.
- **Eight maps** built from open map data.
- **Customisable map layers in games**: classic 2010 layers by default, with a Detailed preset in Settings and live per-map layer toggles during any game.
- **Map editor** with layers, colours, custom labels, freehand and shape drawing, `.mef` save/open, PNG/JPEG export and printing.
- **City atlas** of all 74 Slovak cities with search, filters, statistics and quick training.
- **Bilingual interface**: Slovak and English, automatic browser-language detection on the first visit and a language selector in Settings.
- **Subtle sound cues** for answers and results, with a speaker button, a Settings switch and the `M` shortcut to mute them.
- **What's new** changelog on the homepage with the latest releases and improvements.
- **Guess score and distance**: the distance game reports 0–100 points and kilometres computed from each map's projection.
- **Full review framing**: after a guess the camera fits both the guess and the correct location on screen, even when the map was zoomed far away.
- **Smooth HUD and Next action**: wrapped target names expand the mission HUD with a measured transition, and the floating Next action waits for the review camera before it appears.
- **Mobile-first controls**: pinch zoom, one-finger pan after zooming, double-tap and hold/slide one-finger zoom in every game (including Aim!), inertia and a locked full-map view.
- **Portrait and landscape layouts**: in landscape the game controls move to a compact side rail and the map gets the full height. Tablets have their own layouts.
- **Full screen**: a button on every screen. Safari on iPhone does not allow it, so there the button explains how to add the game to the home screen.
- **Light and dark themes**, keyboard shortcuts, an accessible focus order and fast motion that respects reduced-motion settings.
- **Static site** — no backend, database, tracking or build server.

### Screenshots

| Homepage | A game |
| --- | --- |
| ![Homepage](screenshots/home.png) | ![River blind map round](screenshots/game.png) |

| Map editor | City atlas |
| --- | --- |
| ![Map editor](screenshots/editor.png) | ![City atlas](screenshots/atlas.png) |

| Activity setup | Mobile |
| --- | --- |
| ![Activity setup](screenshots/setup.png) | ![Mobile homepage](screenshots/mobile.png) |

| Dark theme | Landscape game |
| --- | --- |
| ![Dark theme](screenshots/dark-home.png) | ![Landscape game](screenshots/landscape.png) |

### Technical information

- Pure HTML, CSS and JavaScript; no framework and no build step.
- The site is deployed from the `webapp/` folder to Cloudflare Workers.
- Node.js 18+ is only needed for local development.
- Full technical documentation: [`webapp/README.md`](webapp/README.md) (English).
- Development and preview workflow: [`DEVELOPMENT.md`](DEVELOPMENT.md).
- Deployment guide: [`DEPLOYMENT.md`](DEPLOYMENT.md) (English).
- Custom domain guide: [`CUSTOM_DOMAIN.md`](CUSTOM_DOMAIN.md) (English).

### Credits and licence

Mapik is made by **Adrian Sliacky** ([adriansliacky.sk](https://adriansliacky.sk/)). It is an independent open-source project, not affiliated with Editor máp 2 or its authors.

- Application code: [MIT License](LICENSE).
- Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL 1.0, Slovakia map data), Natural Earth (Public Domain) and Wikidata (CC0). See [`DATA_SOURCES.md`](DATA_SOURCES.md).
- Fonts: Alegreya Sans (SIL Open Font License 1.1).

This site used to run at em.adriansliacky.sk under the name Editor máp 2.

---

# Slovenčina

### ▶ Zahraj si teraz: **https://mapik.adriansliacky.sk/**

**Mapík** je bezplatná webová hra na učenie sa mapy Slovenska a sveta, s prípravou na slepú mapu riek a vodných nádrží Slovenska. Nahrádza program Editor máp 2 (2010) priamo v prehliadači: rovnakých osem máp, aktivity Vyskúšaj sa!, Traf sa! a Poskladaj!, editor máp, rovnaké ovládanie aj pravidlá hry. Funguje na telefóne, tablete aj počítači. Netreba nič inštalovať ani si vytvárať účet.

Mapík je nezávislý projekt. S programom Editor máp 2 ani jeho autormi nesúvisí.

### Čo to je?

**Mapík** je malá geografická arkáda. Môžeš trénovať rieky a vodné nádrže Slovenska na slepej mape, hrať tri mapové hry, prezerať atlas 74 slovenských miest alebo si otvoriť editor máp a upraviť mapy podľa seba.

Má rovnakých osem máp ako Editor máp 2: Slovensko, Európu, svet, Afriku, Áziu, Austráliu, Severnú a Južnú Ameriku, nakreslených nanovo z otvorených mapových dát. Hry, obtiažnosti a ovládanie fungujú rovnako.

### Ako hrať

1. Otvor **https://mapik.adriansliacky.sk/**.
2. Vyber aktivitu:
   - **Slepá mapa: rieky a nádrže** — nájdi a pomenuj 35 riek a 16 vodných nádrží z pracovného listu, precvič si chyby alebo skús celú skúšku nanečisto.
   - **Vyskúšaj sa!** — zobrazí sa názov miesta a niekoľko značiek. Vyber tú správnu.
   - **Traf sa!** — klikni tam, kde si myslíš, že miesto leží. Čím bližšie, tým viac bodov.
   - **Poskladaj!** — pretiahni objekt zo stredu mapy na jeho skutočné miesto.
3. Na telefóne priblížiš mapu štipcom, po priblížení ju posúvaš jedným prstom a tlačidlom s rámikom sa vrátiš na celú mapu.
4. Bez registrácie, inštalácie alebo platby.

Úvodná stránka do stredy 16. decembra 2026 ponúka skúšku zo slepej mapy. Potom znova odporučí **Traf sa!** (ťažká, 10 otázok, Slovensko) a slepá mapa ostane medzi hrami.

### Funkcie

- **Príprava na skúšku zo slepej mapy**: hľadanie, pomenovanie, prezeranie a skúška nanečisto pre 35 riek a 16 vodných nádrží, postup pri každom názve a možnosť pokračovať v rozpracovanej skúške.
- **Tri hry**, ktoré sa hrajú ako v programe Editor máp 2, na rovnakých mapách, s obtiažnosťami a bodovaním.
- **Osem máp** z otvorených mapových dát.
- **Vrstvy mapy v hrách**: predvolený klasický pohľad ako v roku 2010, podrobnejšia predvoľba v nastaveniach a prepínanie vrstiev priamo počas hry.
- **Editor máp** s vrstvami, farbami, vlastnými popiskami, kreslením, ukladaním `.mef`, exportom PNG/JPEG a tlačou.
- **Atlas 74 slovenských miest** s hľadaním, filtrami, štatistikami a rýchlym tréningom.
- **Dvojjazyčné rozhranie**: slovenčina a angličtina, automatické rozpoznanie jazyka prehliadača pri prvej návšteve a výber jazyka v nastaveniach.
- **Jemné zvukové signály** pri odpovediach a výsledkoch, s tlačidlami reproduktora, prepínačom v nastaveniach a skratkou `M` na stlmenie.
- **Novinky** na domovskej stránke s prehľadom posledných verzií a vylepšení.
- **Skóre tipu a vzdialenosť**: hra Traf sa! ukazuje 0–100 bodov a kilometre vypočítané z projekcie každej mapy.
- **Prehľad po odpovedi**: kamera vždy ukáže tip aj správne miesto, aj keď bola mapa predtým priblížená inde.
- **Plynulé HUD a tlačidlo Ďalej**: dvojriadkový názov rozbalí HUD bez skoku a plávajúce tlačidlo Ďalej sa zobrazí až po ustálení kamery.
- **Ovládanie na mobil**: pinch zoom, posun po priblížení, dvojité ťuknutie a podržanie s posunom na priblíženie jedným prstom vo všetkých hrách vrátane Traf sa!, zotrvačnosť a pevná mapa pri predvolenom oddialení.
- **Portrait aj landscape**: v landscape sa ovládanie presunie do kompaktného bočného panelu a mapa dostane celú výšku. Tablety majú vlastné rozloženie.
- **Celá obrazovka**: tlačidlo na každej obrazovke. Safari na iPhone to nedovolí, preto tam tlačidlo vysvetlí, ako si hru pridať na plochu.
- **Svetlá a tmavá téma**, klávesové skratky, prístupný fokus a rýchle animácie s rešpektovaním nastavenia zníženého pohybu.
- **Statická stránka** — bez servera, databázy, sledovania a bez build kroku.

### Obrázky

Rovnaká galéria ako v anglickej časti je v priečinku [`screenshots/`](screenshots/).

### Technické informácie

- Čisté HTML, CSS a JavaScript; bez frameworku a bez build kroku.
- Nasadenie z priečinka `webapp/` na Cloudflare Workers.
- Node.js 18+ je potrebný len na lokálny vývoj.
- Technická dokumentácia: [`webapp/README.md`](webapp/README.md) (anglicky).
- Vývoj a lokálny náhľad: [`DEVELOPMENT.md`](DEVELOPMENT.md).
- Návod na nasadenie: [`DEPLOYMENT.md`](DEPLOYMENT.md) (anglicky).
- Vlastná doména: [`CUSTOM_DOMAIN.md`](CUSTOM_DOMAIN.md) (anglicky).

### Autor a licencia

Mapík robí **Adrian Sliacky** ([adriansliacky.sk](https://adriansliacky.sk/)). Je to nezávislý open-source projekt a&nbsp;s&nbsp;programom Editor máp 2 ani jeho autormi nesúvisí.

- Zdrojový kód aplikácie: [MIT licencia](LICENSE).
- Mapové podklady: © [prispievatelia OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0, mapa Slovenska), Natural Earth (Public Domain) a&nbsp;Wikidata (CC0). Pozri [`DATA_SOURCES.md`](DATA_SOURCES.md).
- Písmo: Alegreya Sans (SIL Open Font License 1.1).

Táto stránka predtým fungovala na adrese em.adriansliacky.sk pod názvom Editor máp 2.
