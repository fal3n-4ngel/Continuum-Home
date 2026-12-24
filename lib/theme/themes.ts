export interface ThemeDefinition {
  id: string;
  name: string;
  description: string;
  type: 'light' | 'dark' | 'colored';
  mode: 'light' | 'dark';
  swatches: string[];
  chartPalette: string[];
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'continuum',
    name: 'Continuum',
    description: 'Crisp off-white canvas with muted sage, slate-blue tiles, and pitch-black architectural ink',
    type: 'light',
    mode: 'light',
    swatches: ['#F4F4F2', '#FFFFFF', '#B6C4B6', '#9FB3C8', '#111111'],
    chartPalette: ['#111111', '#9FB3C8', '#B6C4B6', '#F27D24', '#5B615D', '#7E95AB', '#8FA490', '#2E3330', '#C5CECA', '#6B7C8C'],
  },
  {
    id: 'continuum-dark',
    name: 'Continuum Dark',
    description: 'True black canvas with muted sage surfaces, slate-blue tiles, and crisp safety-orange accents',
    type: 'dark',
    mode: 'dark',
    swatches: ['#000000', '#0B0D0C', '#1F2622', '#B6C4B6', '#F27D24'],
    chartPalette: ['#B6C4B6', '#9FB3C8', '#F27D24', '#F4F4F2', '#7E9481', '#7C93AA', '#8FA490', '#C5CECA', '#6B7C8C', '#D8935A'],
  },
  {
    id: 'continuum-legacy',
    name: 'Continuum Legacy',
    description: 'The original warm paper canvas, terracotta, and golden ochre palette',
    type: 'light',
    mode: 'light',
    swatches: ['#F3EFEA', '#FAF8F5', '#DDD5CB', '#D99419', '#9E5D48'],
    chartPalette: ['#9E5D48', '#D99419', '#7C98A6', '#556B2F', '#CF7538', '#6A7B82', '#C5BFA0', '#B07A65', '#4A6D7C', '#8C4835'],
  },
  {
    id: 'continuum-legacy-dark',
    name: 'Continuum Legacy Dark',
    description: 'Original architectural blueprint midnight with slate surfaces, ochre, and terracotta',
    type: 'dark',
    mode: 'dark',
    swatches: ['#0F1013', '#181A20', '#2B2E38', '#E5A93C', '#E07A5F'],
    chartPalette: ['#E07A5F', '#E5A93C', '#7C98A6', '#6BA385', '#E58C4A', '#89A4B8', '#D6826B', '#9FB67E', '#4E7D96', '#C7935B'],
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    description: 'Cool mist canvas with crisp white cards, slate blue, and steel accents',
    type: 'light',
    mode: 'light',
    swatches: ['#F2F4F7', '#FFFFFF', '#DCE3EA', '#5E7A94', '#182026'],
    chartPalette: ['#5E7A94', '#94A8B8', '#3B566E', '#6B8E8E', '#849BB0', '#4A637A', '#A8B8C7', '#35495E', '#758A9D', '#526B82'],
  },
  {
    id: 'nordic-slate-dark',
    name: 'Nordic Slate Dark',
    description: 'Deep fjord midnight with steel-blue surfaces and mist accents',
    type: 'dark',
    mode: 'dark',
    swatches: ['#0F1419', '#171E26', '#26313D', '#7C9CB8', '#9FB3C8'],
    chartPalette: ['#7C9CB8', '#9FB3C8', '#5E7A94', '#769E9E', '#A8C2D6', '#4E6B85', '#B5CBD9', '#617F9A', '#87A5BF', '#6A89A3'],
  },
  {
    id: 'kyoto-linen',
    name: 'Kyoto Linen',
    description: 'Warm stone paper with muted matcha olive and sand accents',
    type: 'light',
    mode: 'light',
    swatches: ['#F4F3EE', '#FAF9F5', '#E5E2D8', '#6B7F5E', '#C2A878'],
    chartPalette: ['#6B7F5E', '#C2A878', '#8B9D7D', '#9E7F52', '#526647', '#B59B6D', '#7C8E6E', '#A68E64', '#4A5940', '#8E8872'],
  },
  {
    id: 'kyoto-linen-dark',
    name: 'Kyoto Linen Dark',
    description: 'Quiet charcoal moss with muted olive and warm sand accents',
    type: 'dark',
    mode: 'dark',
    swatches: ['#141612', '#1C1F1A', '#2B3028', '#8CA37E', '#C2A878'],
    chartPalette: ['#8CA37E', '#C2A878', '#A4BA96', '#D1B88C', '#6B7F5E', '#B59B6D', '#7C946E', '#9E8D6A', '#B8C9AE', '#8A846E'],
  },
  {
    id: 'graphite-mono',
    name: 'Graphite Mono',
    description: 'Architectural monochrome light canvas with a single cobalt accent',
    type: 'light',
    mode: 'light',
    swatches: ['#F7F7F7', '#FFFFFF', '#E4E4E7', '#3F3F46', '#3B82F6'],
    chartPalette: ['#18181B', '#3B82F6', '#52525B', '#71717A', '#60A5FA', '#27272A', '#93C5FD', '#3F3F46', '#A1A1AA', '#2563EB'],
  },
  {
    id: 'graphite-mono-dark',
    name: 'Graphite Mono Dark',
    description: 'High-contrast obsidian graphite with a crisp cobalt accent',
    type: 'dark',
    mode: 'dark',
    swatches: ['#0B0B0C', '#141416', '#27272A', '#A1A1AA', '#60A5FA'],
    chartPalette: ['#E4E4E7', '#60A5FA', '#A1A1AA', '#71717A', '#93C5FD', '#D4D4D8', '#3B82F6', '#52525B', '#BFDBFE', '#3F3F46'],
  },
  {
    id: 'dusk-clay',
    name: 'Dusk Clay',
    description: 'Soft plum-tinted alabaster with muted lavender and dusty clay',
    type: 'light',
    mode: 'light',
    swatches: ['#F5F3F7', '#FCFBFD', '#E7E2EC', '#8B7E9E', '#C79A8B'],
    chartPalette: ['#8B7E9E', '#C79A8B', '#6E6182', '#B38072', '#A697BA', '#D4A596', '#7C7090', '#9E786E', '#5D5270', '#B8A8C8'],
  },
  {
    id: 'dusk-clay-dark',
    name: 'Dusk Clay Dark',
    description: 'Calm twilight plum dark canvas with soft lavender and warm clay',
    type: 'dark',
    mode: 'dark',
    swatches: ['#131118', '#1B1822', '#2B2636', '#A697BA', '#D4A596'],
    chartPalette: ['#A697BA', '#D4A596', '#8B7E9E', '#C79A8B', '#BEB0D0', '#E0B8AA', '#776A8B', '#B8897A', '#9687AA', '#685D7A'],
  },
];

export const DEFAULT_THEME_ID = 'continuum';

export function getTheme(id: string): ThemeDefinition {
  const migrations: Record<string, string> = {
    'swiss-sage': 'continuum',
    'swiss-sage-dark': 'continuum-dark',
    'continuum-paper': 'continuum-legacy',
    'paper-classic': 'continuum-legacy',
    'sage-atelier': 'continuum',
    'alpine-emerald': 'continuum',
    'nordic-linen': 'continuum',
    'botanical-matcha': 'continuum',
    'isabelline-botanical': 'continuum',
    'obsidian-noir': 'continuum-legacy-dark',
    'obsidian': 'continuum-legacy-dark',
    'monolith-dark': 'continuum-legacy-dark',
    'monolith-slate': 'continuum-legacy-dark',
    'monolith': 'continuum-legacy-dark',
    'dark-academia': 'continuum-legacy-dark',
    'espresso-dark': 'continuum-legacy-dark',
    'monochrome-dark': 'continuum-dark',
  };

  const resolvedId = migrations[id] || id;
  const found = THEMES.find((t) => t.id === resolvedId);
  return found || THEMES[0];
}

const CATEGORY_SLOT_MAP: Record<string, number> = {
  Food: 0,
  Dining: 0,
  Groceries: 0,
  Transport: 1,
  Travel: 1,
  Commute: 1,
  Housing: 2,
  Rent: 2,
  Home: 2,
  Shopping: 3,
  Retail: 3,
  Entertainment: 4,
  Leisure: 4,
  Hobbies: 4,
  'Personal Care': 5,
  Health: 5,
  Medical: 5,
  Utilities: 6,
  Bills: 6,
  Subscriptions: 6,
  Gifts: 7,
  Donations: 7,
  Drinks: 8,
  Social: 8,
  Other: 9,
  General: 9,
  Uncategorized: 9,
};

export function getThemeChartPalette(themeId: string): string[] {
  const theme = getTheme(themeId);
  return theme.chartPalette || THEMES[0].chartPalette;
}

export function getThemeCategoryColor(themeId: string, category: string, index: number): string {
  const palette = getThemeChartPalette(themeId);
  if (category && typeof CATEGORY_SLOT_MAP[category] === 'number') {
    const slot = CATEGORY_SLOT_MAP[category];
    return palette[slot % palette.length];
  }
  return palette[index % palette.length];
}
