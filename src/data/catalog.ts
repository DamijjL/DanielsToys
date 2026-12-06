import type { Franchise, Product } from '../types/store';

export const BRAND_LOGO_URL = '/assets/aistudio/logo_e59242c2.jpeg';

export const PROTECTOR_SURCHARGE_MXN = 8;
export const FREE_SHIPPING_THRESHOLD_MXN = 80;

export const FRANCHISE_OPTIONS: Franchise[] = [
  'Dragon Ball',
  'Demon Slayer',
  'Clásicos',
  'Edición Especial',
];

export const DEFAULT_CATALOG: Product[] = [
  {
    id: 'dt-guerrero-dorado-ssj',
    sku: 'DT-DB-001',
    name: 'Guerrero Super Saiyajin — Edición Despertar',
    franchise: 'Dragon Ball',
    line: 'Master Stars Collector',
    scale: 'Escala 1/7',
    heightCm: 25,
    material: 'PVC y ABS pintado a mano',
    priceMxn: 65,
    originalPriceMxn: 78,
    stock: 7,
    imageUrl: '/src/assets/images/figure_golden_saiyan_warrior_1796524989433.jpg',
    conditionTag: 'Últimas piezas',
    description:
      'Escultura de alto detalle con túnica azul desgarrada en batalla, relámpagos translúcidos y base rocosa en azul cristal. Acabado mate con sombreado muscular profundo y caja de ventana lista para exhibición.',
    featured: true,
    active: true,
    isLocalFallback: true,
  },
  {
    id: 'dt-pilar-de-la-llama',
    sku: 'DT-DS-002',
    name: 'Espadachín Pilar de la Llama — Postura Final',
    franchise: 'Demon Slayer',
    line: 'Figuarts Zero Deluxe',
    scale: 'Escala 1/8',
    heightCm: 23,
    material: 'PVC de alta densidad y resina translúcida',
    priceMxn: 79,
    originalPriceMxn: 0,
    stock: 5,
    imageUrl: '/src/assets/images/figure_flame_swordsman_1796524991411.jpg',
    conditionTag: 'Nuevo',
    description:
      'Pose dinámica en pleno corte con haori ondulante degradado en fuego y efecto de llamas translúcidas envolviendo la katana. Incluye base diorama de roca volcánica con anclaje metálico.',
    featured: true,
    active: true,
    isLocalFallback: true,
  },
  {
    id: 'dt-samurai-plateado-chibi',
    sku: 'DT-CL-003',
    name: 'Samurái Plateado — Versión Chibi Q-Style',
    franchise: 'Clásicos',
    line: 'Q-Series Nostalgia',
    scale: 'Sin escala',
    heightCm: 14,
    material: 'PVC suave acabado satinado',
    priceMxn: 32,
    originalPriceMxn: 38,
    stock: 14,
    imageUrl: '/src/assets/images/figure_silver_samurai_chibi_1796524991605.jpg',
    conditionTag: 'Nuevo',
    description:
      'Figura estilizada de ojos expresivos ámbar, cabellera plateada esculpida por capas, haori carmesí con detalles florales y collar de cuentas. Base circular tipo pizarra incluida.',
    featured: true,
    active: true,
    isLocalFallback: true,
  },
  {
    id: 'dt-dragon-esmeralda-diorama',
    sku: 'DT-ES-004',
    name: 'Dragón Ancestral Esmeralda — Estatua Diorama',
    franchise: 'Edición Especial',
    line: 'Ichiban Grand Scale',
    scale: 'Escala 1/6',
    heightCm: 31,
    material: 'PVC sólido reforzado con base diorama',
    priceMxn: 125,
    originalPriceMxn: 145,
    stock: 3,
    imageUrl: '/src/assets/images/figure_emerald_dragon_lord_1796524992627.jpg',
    conditionTag: 'Edición limitada',
    description:
      'Pieza central de gran formato con escamas texturizadas a relieve, alas extendidas y base de riscos oscuros rodeados de neblina esculpida. Se envía en caja rígida con espuma moldeada.',
    featured: true,
    active: true,
    isLocalFallback: true,
  },
  {
    id: 'dt-guerrero-armadura-estelar',
    sku: 'DT-DB-005',
    name: 'Comandante Saiyajin con Visor Táctico',
    franchise: 'Dragon Ball',
    line: 'Solid Edge Works',
    scale: 'Escala 1/7',
    heightCm: 26,
    material: 'PVC y ABS con visor acrílico verde',
    priceMxn: 59,
    originalPriceMxn: 0,
    stock: 9,
    imageUrl: '/src/assets/images/figure_space_knight_armor_1796524993865.jpg',
    conditionTag: '',
    description:
      'Cabellera oscura de gran volumen, armadura segmentada en blanco, azul marino y dorado con acabado semibrillante y visor táctico verde translúcido desmontable.',
    featured: true,
    active: true,
    isLocalFallback: true,
  },
  {
    id: 'dt-bio-guerrero-esmeralda',
    sku: 'DT-ES-006',
    name: 'Bio-Guerrero Perfecto — Armadura Moteada',
    franchise: 'Edición Especial',
    line: 'Masterlise Extra',
    scale: 'Escala 1/7',
    heightCm: 28,
    material: 'PVC y ABS con barniz obsidiana',
    priceMxn: 88,
    originalPriceMxn: 99,
    stock: 4,
    imageUrl: '/src/assets/images/figure_emerald_bio_warrior_1796524994822.jpg',
    conditionTag: 'Preventa',
    description:
      'Pintura moteada verde esmeralda de precisión, coraza pectoral negro brillante, articulaciones metálicas en tono ámbar y alas dorsales esculpidas sobre base de roca fracturada.',
    featured: true,
    active: true,
    isLocalFallback: true,
  },
];

export const COLLECTOR_REVIEWS = [
  {
    id: 'rev-1',
    name: 'Carlos Mendoza Rivas',
    role: 'Coleccionista de Dragon Ball',
    city: 'Guayaquil, Guayas',
    quote:
      'Antes pedía en tiendas donde las cajas llegaban aplastadas. Con Daniels Toys la estatua del dragón vino con esquineros y doble burbuja, intacta en 24 horas por Servientrega.',
  },
  {
    id: 'rev-2',
    name: 'Valeria Soto Paredes',
    role: 'Compradora verificada · 4 pedidos',
    city: 'Cuenca, Azuay',
    quote:
      'El protector acrílico opcional vale totalmente la pena para mantener las cajas selladas. El número de guía apareció en mi cuenta el mismo día del despacho.',
  },
  {
    id: 'rev-3',
    name: 'Diego Morales Andrade',
    role: 'Coleccionista de escalas 1/7 y 1/8',
    city: 'Quito, Pichincha',
    quote:
      'La pintura y los acabados del Pilar de la Llama superaron mis expectativas. Pedí pago contra entrega y llegó puntual dentro de la ventana estimada.',
  },
];
