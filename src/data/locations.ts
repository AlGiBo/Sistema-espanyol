export type LocationCategory = 'relleu' | 'rius' | 'costes';
export type LocationKind = 'mountain' | 'basin' | 'river' | 'coast' | 'islands';

export interface GeoLocation {
  id: string;
  name: string;
  category: LocationCategory;
  kind: LocationKind;
  /** Center / beacon coordinate in 1000x720 SVG viewBox */
  anchor: [number, number];
  /** Optional SVG paths for mountain polygons, basins, rivers, or island shapes */
  paths?: string[];
  /** Optional peak triangles (e.g., Aneto, Almanzor, Moncayo, Mulhacén, Teide) */
  peak?: [number, number];
  /** Concise Catalan study note shown in Explore mode or after answering */
  hint: string;
}

export const CATEGORY_LABELS: Record<'all' | LocationCategory, string> = {
  all: 'Tot',
  relleu: 'Relleu',
  rius: 'Rius',
  costes: 'Costes i illes',
};

export const GEO_LOCATIONS: GeoLocation[] = [
  // --- RELLEU (12) ---
  {
    id: 'massis-galaic',
    name: 'Massís Galaic',
    category: 'relleu',
    kind: 'mountain',
    anchor: [204, 152],
    paths: [
      'M 164 106 L 214 96 L 254 114 L 264 152 L 244 196 L 188 202 L 158 172 Z',
    ],
    hint: 'Massís antic i arrodonit al nord-oest de la península.',
  },
  {
    id: 'serralada-cantabrica',
    name: 'Serralada Cantàbrica',
    category: 'relleu',
    kind: 'mountain',
    anchor: [364, 114],
    paths: [
      'M 256 102 L 314 92 L 386 94 L 462 102 L 484 128 L 434 142 L 354 138 L 284 144 L 250 126 Z',
    ],
    hint: 'Serralada paral·lela al mar Cantàbric; inclou els Pics d’Europa.',
  },
  {
    id: 'pirineus',
    name: 'Pirineus',
    category: 'relleu',
    kind: 'mountain',
    anchor: [652, 148],
    paths: [
      'M 526 106 L 598 112 L 682 124 L 774 148 L 766 178 L 692 184 L 614 176 L 542 156 L 518 128 Z',
    ],
    peak: [656, 150],
    hint: 'Frontera natural entre la península i França; cim més alt: Aneto.',
  },
  {
    id: 'submeseta-nord',
    name: 'Submeseta Nord',
    category: 'relleu',
    kind: 'basin',
    anchor: [360, 224],
    paths: [
      'M 268 164 L 444 162 L 464 218 L 424 282 L 274 294 L 252 222 Z',
    ],
    hint: 'Altiplà elevat recorregut pel riu Duero.',
  },
  {
    id: 'sistema-central',
    name: 'Sistema Central',
    category: 'relleu',
    kind: 'mountain',
    anchor: [344, 344],
    paths: [
      'M 224 362 L 290 338 L 368 314 L 444 290 L 456 322 L 392 356 L 312 378 L 234 388 Z',
    ],
    peak: [358, 344],
    hint: 'Divideix la Meseta en Submeseta Nord i Submeseta Sud.',
  },
  {
    id: 'submeseta-sud',
    name: 'Submeseta Sud',
    category: 'relleu',
    kind: 'basin',
    anchor: [414, 438],
    paths: [
      'M 290 398 L 478 378 L 522 432 L 494 490 L 298 492 L 276 446 Z',
    ],
    hint: 'Plana interior situada entre el Sistema Central i Sierra Morena.',
  },
  {
    id: 'sistema-iberic',
    name: 'Sistema Ibèric',
    category: 'relleu',
    kind: 'mountain',
    anchor: [534, 292],
    paths: [
      'M 456 184 L 502 182 L 548 242 L 598 308 L 614 378 L 564 398 L 516 336 L 476 268 L 446 218 Z',
    ],
    peak: [524, 270],
    hint: 'Serralada interior que voreja la Meseta per l’est.',
  },
  {
    id: 'depressio-ebre',
    name: 'Depressió de l’Ebre',
    category: 'relleu',
    kind: 'basin',
    anchor: [618, 212],
    paths: [
      'M 516 168 L 682 186 L 672 262 L 596 286 L 526 216 Z',
    ],
    hint: 'Conca triangular entre els Pirineus, el Sistema Ibèric i el Mediterrani.',
  },
  {
    id: 'sistema-mediterrani',
    name: 'Sistema Mediterrani',
    category: 'relleu',
    kind: 'mountain',
    anchor: [726, 232],
    paths: [
      'M 774 176 L 786 196 L 740 256 L 680 294 L 664 274 L 716 226 Z',
    ],
    hint: 'Serralades costaneres catalanes paral·leles al mar Mediterrani.',
  },
  {
    id: 'sierra-morena',
    name: 'Sierra Morena',
    category: 'relleu',
    kind: 'mountain',
    anchor: [354, 524],
    paths: [
      'M 244 522 L 328 504 L 446 498 L 472 522 L 420 542 L 314 548 L 240 546 Z',
    ],
    hint: 'Esglaó muntanyós que separa la Meseta de la vall del Guadalquivir.',
  },
  {
    id: 'depressio-guadalquivir',
    name: 'Depressió del Guadalquivir',
    category: 'relleu',
    kind: 'basin',
    anchor: [374, 594],
    paths: [
      'M 278 574 L 446 544 L 434 596 L 344 636 L 274 618 Z',
    ],
    hint: 'Plana fèrtil triangular oberta a l’oceà Atlàntic.',
  },
  {
    id: 'serralades-betiques',
    name: 'Serralades Bètiques',
    category: 'relleu',
    kind: 'mountain',
    anchor: [496, 578],
    paths: [
      'M 366 632 L 444 584 L 516 534 L 596 498 L 614 532 L 562 588 L 478 624 L 388 648 Z',
    ],
    peak: [488, 584],
    hint: 'Serralades del sud-est peninsular; inclouen Sierra Nevada (Mulhacén).',
  },

  // --- RIUS (9) ---
  {
    id: 'riu-nalon',
    name: 'Riu Nalón',
    category: 'rius',
    kind: 'river',
    anchor: [308, 94],
    paths: ['M 326 122 Q 312 98 302 74'],
    hint: 'Riu curt i cabalós del vessant cantàbric (Astúries).',
  },
  {
    id: 'riu-nervion',
    name: 'Riu Nervión',
    category: 'rius',
    kind: 'river',
    anchor: [466, 108],
    paths: ['M 480 132 Q 466 110 456 88'],
    hint: 'Riu del País Basc que desemboca al golf de Biscaia.',
  },
  {
    id: 'riu-ebre',
    name: 'Riu Ebre',
    category: 'rius',
    kind: 'river',
    anchor: [554, 218],
    paths: ['M 438 118 C 492 162, 552 214, 614 256 C 646 276, 666 286, 686 294'],
    hint: 'El riu més cabalós d’Espanya; desemboca al Mediterrani.',
  },
  {
    id: 'riu-duero',
    name: 'Riu Duero',
    category: 'rius',
    kind: 'river',
    anchor: [270, 256],
    paths: ['M 468 232 C 414 244, 344 258, 284 256 C 230 254, 184 268, 148 272'],
    hint: 'Travessa la Submeseta Nord d’est a oest fins a l’Atlàntic.',
  },
  {
    id: 'riu-tajo',
    name: 'Riu Tajo',
    category: 'rius',
    kind: 'river',
    anchor: [244, 408],
    paths: ['M 518 352 C 454 378, 376 394, 300 400 C 234 404, 178 424, 128 446'],
    hint: 'El riu més llarg de la península Ibèrica; desemboca a Lisboa.',
  },
  {
    id: 'riu-guadiana',
    name: 'Riu Guadiana',
    category: 'rius',
    kind: 'river',
    anchor: [224, 514],
    paths: ['M 454 462 C 392 474, 314 470, 248 474 C 216 476, 206 526, 202 578'],
    hint: 'Recorre la Submeseta Sud i gira cap al sud fins al golf de Cadis.',
  },
  {
    id: 'riu-guadalquivir',
    name: 'Riu Guadalquivir',
    category: 'rius',
    kind: 'river',
    anchor: [306, 596],
    paths: ['M 476 528 C 428 548, 370 568, 326 592 C 300 606, 286 616, 276 626'],
    hint: 'Travessa Andalusia fins a desembocar al golf de Cadis.',
  },
  {
    id: 'riu-xuquer',
    name: 'Riu Xúquer',
    category: 'rius',
    kind: 'river',
    anchor: [584, 414],
    paths: ['M 544 378 C 562 412, 590 422, 628 416'],
    hint: 'Neix al Sistema Ibèric i desemboca al golf de València.',
  },
  {
    id: 'riu-segura',
    name: 'Riu Segura',
    category: 'rius',
    kind: 'river',
    anchor: [576, 496],
    paths: ['M 518 492 C 554 494, 586 502, 624 488'],
    hint: 'Riu del sud-est peninsular que desemboca al mar Mediterrani.',
  },

  // --- COSTES I ILLES (10) ---
  {
    id: 'cap-finisterre',
    name: 'Cap de Finisterre',
    category: 'costes',
    kind: 'coast',
    anchor: [130, 134],
    hint: 'Promontori atlàntic a l’extrem oest de Galícia.',
  },
  {
    id: 'golf-biscaia',
    name: 'Golf de Biscaia',
    category: 'costes',
    kind: 'coast',
    anchor: [492, 46],
    hint: 'Gran golf de l’oceà Atlàntic al nord de la península.',
  },
  {
    id: 'cap-creus',
    name: 'Cap de Creus',
    category: 'costes',
    kind: 'coast',
    anchor: [810, 156],
    hint: 'Punt més oriental de la península Ibèrica.',
  },
  {
    id: 'golf-roses',
    name: 'Golf de Roses',
    category: 'costes',
    kind: 'coast',
    anchor: [792, 192],
    hint: 'Badia de la Costa Brava situada just al sud del cap de Creus.',
  },
  {
    id: 'delta-ebre',
    name: 'Delta de l’Ebre',
    category: 'costes',
    kind: 'coast',
    anchor: [692, 294],
    hint: 'Plana deltaica formada pels sediments del riu Ebre.',
  },
  {
    id: 'golf-valencia',
    name: 'Golf de València',
    category: 'costes',
    kind: 'coast',
    anchor: [664, 384],
    hint: 'Ampli golf mediterrani a la costa llevantina.',
  },
  {
    id: 'golf-cadis',
    name: 'Golf de Cadis',
    category: 'costes',
    kind: 'coast',
    anchor: [242, 628],
    hint: 'Golf atlàntic situat al sud-oest d’Andalusia i l’Algarve.',
  },
  {
    id: 'estret-gibraltar',
    name: 'Estret de Gibraltar',
    category: 'costes',
    kind: 'coast',
    anchor: [324, 676],
    hint: 'Pas marítim que uneix l’oceà Atlàntic i el mar Mediterrani.',
  },
  {
    id: 'illes-balears',
    name: 'Illes Balears',
    category: 'costes',
    kind: 'islands',
    anchor: [786, 384],
    paths: [
      // Mallorca
      'M 770 364 L 800 350 L 818 364 L 806 394 L 784 398 L 764 382 Z',
      // Menorca
      'M 838 338 L 862 332 L 866 346 L 844 352 Z',
      // Eivissa
      'M 716 418 L 736 410 L 742 426 L 722 434 Z',
      // Formentera
      'M 718 446 L 732 442 L 732 452 L 716 452 Z',
    ],
    hint: 'Arxipèlag mediterrani: Mallorca, Menorca, Eivissa i Formentera.',
  },
  {
    id: 'illes-canaries',
    name: 'Illes Canàries',
    category: 'costes',
    kind: 'islands',
    anchor: [804, 626],
    paths: [
      // La Palma
      'M 672 580 L 682 586 L 678 608 L 668 600 Z',
      // El Hierro
      'M 664 642 L 676 640 L 672 654 L 662 650 Z',
      // La Gomera
      'M 710 630 L 722 630 L 724 642 L 710 642 Z',
      // Tenerife
      'M 736 626 L 758 606 L 778 602 L 768 634 L 746 640 Z',
      // Gran Canaria
      'M 802 630 L 822 632 L 826 652 L 808 660 L 796 646 Z',
      // Fuerteventura
      'M 886 602 L 902 606 L 892 648 L 870 656 L 874 632 Z',
      // Lanzarote
      'M 918 566 L 936 560 L 934 584 L 914 592 Z',
    ],
    peak: [756, 622],
    hint: 'Arxipèlag atlàntic d’origen volcànic; cim més alt d’Espanya: Teide.',
  },
];

export const LOCATION_BY_ID = new Map<string, GeoLocation>(
  GEO_LOCATIONS.map((loc) => [loc.id, loc])
);
