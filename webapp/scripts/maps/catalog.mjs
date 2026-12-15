/* ------------------------------------------------------------------------- */
/* What the map build takes from which open source.                          */
/*                                                                           */
/* Everything here is our own selection. Sets defined by reality (states,    */
/* capitals, kraje, okresy, national parks, CHKO) are taken whole; curated   */
/* sets (rivers, cities, units, seas, ...) are chosen by the rules in        */
/* build-maps.mjs or listed below. OSM objects are pinned by id and Wikidata */
/* items by QID, so a rebuild from the same downloads is reproducible.       */
/* ------------------------------------------------------------------------- */

/** Natural Earth vector, pinned to one commit of nvkelso/natural-earth-vector. */
export const NATURAL_EARTH = {
  commit: 'ca96624a56bd078437bca8184e78163e5039ad19',
  files: [
    'ne_50m_admin_0_countries',
    'ne_50m_admin_1_states_provinces',
    'ne_50m_populated_places',
    'ne_10m_rivers_lake_centerlines',
    'ne_10m_lakes',
    'ne_10m_geography_regions_polys',
    'ne_10m_geography_regions_points',
    'ne_10m_geography_marine_polys',
  ],
};

/** Slovakia from OpenStreetMap (ODbL). */
export const SLOVAKIA = {
  border: 14296,
  /** admin_level=4, ISO3166-2 SK-* */
  kraje: [388265, 388266, 388267, 388268, 388269, 388270, 388271, 388272],
  /** admin_level=6 "okres …" relations inside this box are the 79 okresy. */
  bbox: [47.7, 16.8, 49.65, 22.6],
  nationalParks: [6757027, 2827630, 3572332, 6449148, 6757022, 6757026, 7216689, 10334253, 6757024],
  landscapeAreas: [
    6720726, 6757203, 4610709, 6897930, 6897966, 6757202, 4163631,
    6757025, 6757205, 6757206, 6757204, 14687021, 6757200, 7017139,
  ],
  /** waterway relations by blind-map id (js/rivers-core.js). Trnávka is two rivers. */
  rivers: {
    bodrog: [89118], dunaj: [89652], ipel: [89100], hornad: [2812750], hron: [5535853],
    kysuca: [5541943], laborec: [5538510], latorica: [3518626], 'maly-dunaj': [5535899],
    morava: [1741294], nitra: [5536151], ondava: [5538100], orava: [5540580],
    poprad: [5544271], slana: [89146], tisa: [88555], topla: [5538066], torysa: [1140214],
    vah: [3509398], bebrava: [5547926], bodva: [89207], cirocha: [5541714], dudvah: [4098117],
    dunajec: [2822415], hnilec: [7457591], krupinica: [5544319], myjava: [5547973],
    rajcianka: [5571117], rimava: [5536394], sikenica: [5571926], slatina: [5544287],
    trnavka: [5579092, 14926683], turiec: [5581331], uh: [5538081], zitava: [11171137],
  },
  /** Water areas by blind-map id: [OSM type, id]. */
  reservoirs: {
    gabcikovo: ['relation', 3062407],
    kralova: ['relation', 3752],
    'liptovska-mara': ['relation', 5626377],
    nosice: ['way', 4416556],
    'nova-bystrica': ['relation', 2573517],
    'oravska-priehrada': ['relation', 1454833],
    ruzin: ['relation', 3379038],
    slnava: ['relation', 3575299],
    starina: ['relation', 13698240],
    'velka-domasa': ['way', 97011831],
    'zemplinska-sirava': ['relation', 5298659],
    hrinova: ['way', 20166003],
    'palcmanska-masa': ['relation', 2078557],
    motova: ['way', 4429486],
    'cierny-vah': ['way', 87318436],
    malinec: ['relation', 14724112],
  },
  /** Towns: every okres seat, then the largest other towns up to this count. */
  cityCount: 74,
  /**
   * Geomorphological units shown as points at their Wikidata coordinates.
   * Our own choice for school use, in three levels; no open boundary data.
   */
  units: [
    [1, 'Tatry', 'Q194263'], [1, 'Nízke Tatry', 'Q558893'], [1, 'Malá Fatra', 'Q523671'],
    [1, 'Veľká Fatra', 'Q778954'], [1, 'Malé Karpaty', 'Q426712'], [1, 'Strážovské vrchy', 'Q1859297'],
    [1, 'Štiavnické vrchy', 'Q1471431'], [1, 'Kremnické vrchy', 'Q1437075'], [1, 'Poľana', 'Q1088187'],
    [1, 'Slovenský kras', 'Q576413'], [1, 'Slanské vrchy', 'Q990025'], [1, 'Vihorlatské vrchy', 'Q1640059'],
    [1, 'Podunajská rovina', 'Q1240894'], [1, 'Podunajská pahorkatina', 'Q1240940'],
    [1, 'Východoslovenská rovina', 'Q5330473'], [1, 'Borská nížina', 'Q2641417'],
    [1, 'Košická kotlina', 'Q957992'], [1, 'Zvolenská kotlina', 'Q231432'], [1, 'Biele Karpaty', 'Q1338173'],
    [1, 'Pieniny', 'Q677415'],
    [2, 'Považský Inovec', 'Q595178'], [2, 'Tribeč', 'Q1069966'], [2, 'Vtáčnik', 'Q913080'],
    [2, 'Pohronský Inovec', 'Q929751'], [2, 'Žiar', 'Q2628720'], [2, 'Chočské vrchy', 'Q1076846'],
    [2, 'Starohorské vrchy', 'Q1787739'], [2, 'Volovské vrchy', 'Q1524965'], [2, 'Veporské vrchy', 'Q1373236'],
    [2, 'Stolické vrchy', 'Q1248296'], [2, 'Revúcka vrchovina', 'Q4391855'],
    [2, 'Spišsko-gemerský kras', 'Q738955'], [2, 'Javorníky', 'Q1387301'], [2, 'Javorie', 'Q1684257'],
    [2, 'Krupinská planina', 'Q820888'], [2, 'Cerová vrchovina', 'Q1055598'], [2, 'Levočské vrchy', 'Q1821697'],
    [2, 'Spišská Magura', 'Q205547'], [2, 'Čergov', 'Q338764'], [2, 'Bukovské vrchy', 'Q1003384'],
    [2, 'Zemplínske vrchy', 'Q189398'], [2, 'Oravská Magura', 'Q2028436'], [2, 'Turčianska kotlina', 'Q3503995'],
    [2, 'Žilinská kotlina', 'Q394051'], [2, 'Podtatranská kotlina', 'Q1478827'],
    [2, 'Hornonitrianska kotlina', 'Q12020135'], [2, 'Horehronské podolie', 'Q12020110'],
    [2, 'Hornádska kotlina', 'Q1967773'], [2, 'Juhoslovenská kotlina', 'Q940964'],
    [2, 'Východoslovenská pahorkatina', 'Q5330474'], [2, 'Myjavská pahorkatina', 'Q3562692'],
    [2, 'Považské podolie', 'Q12046574'], [2, 'Branisko', 'Q430022'], [2, 'Šarišská vrchovina', 'Q391226'],
    [2, 'Kysucké Beskydy', 'Q2628599'], [2, 'Oravské Beskydy', 'Q2374250'],
    [3, 'Súľovské vrchy', 'Q1968153'], [3, 'Kozie chrbty', 'Q1785752'], [3, 'Čierna hora', 'Q341441'],
    [3, 'Ostrôžky', 'Q4339154'], [3, 'Burda', 'Q1120508'], [3, 'Bodvianska pahorkatina', 'Q42434091'],
    [3, 'Žiarska kotlina', 'Q3487852'], [3, 'Rožňavská kotlina', 'Q3508624'], [3, 'Skorušinské vrchy', 'Q4422404'],
    [3, 'Bachureň', 'Q4079968'], [3, 'Ľubovnianska vrchovina', 'Q345029'], [3, 'Ondavská vrchovina', 'Q1807053'],
    [3, 'Laborecká vrchovina', 'Q1581948'], [3, 'Busov', 'Q2374311'], [3, 'Chvojnická pahorkatina', 'Q1977306'],
    [3, 'Oravská vrchovina', 'Q4178341'], [3, 'Kysucká vrchovina', 'Q696326'], [3, 'Turzovská vrchovina', 'Q12777899'],
    [3, 'Podbeskydská vrchovina', 'Q42419929'], [3, 'Oravská kotlina', 'Q12773092'],
    [3, 'Beskydské predhorie', 'Q12763087'], [3, 'Spišsko-šarišské medzihorie', 'Q4402703'],
    [3, 'Podtatranská brázda', 'Q9325579'],
  ],
};
