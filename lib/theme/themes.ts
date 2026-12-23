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
    description: 'The signature architectural warm paper canvas, terracotta, and golden ochre',
    type: 'light',
    mode: 'light',
    swatches: ['#F3EFEA', '#FAF8F5', '#DDD5CB', '#D99419', '#9E5D48'],
    chartPalette: ['#9E5D48', '#D99419', '#7C98A6', '#556B2F', '#CF7538', '#6A7B82', '#C5BFA0', '#B07A65', '#4A6D7C', '#8C4835'],
  },
  {
    id: 'continuum-dark',
    name: 'Continuum Dark',
    description: 'Architectural CAD blueprint midnight with crisp slate surfaces, ochre, and terracotta',
    type: 'dark',
    mode: 'dark',
    swatches: ['#0F1013', '#181A20', '#2B2E38', '#E5A93C', '#E07A5F'],
    chartPalette: ['#E07A5F', '#E5A93C', '#7C98A6', '#6BA385', '#E58C4A', '#89A4B8', '#D6826B', '#9FB67E', '#4E7D96', '#C7935B'],
  },
  {
    id: 'swiss-sage',
    name: 'Swiss Sage',
    description: 'Crisp off-white canvas with muted sage cards, slate-blue tiles, safety-orange accents, and pitch-black ink',
    type: 'light',
    mode: 'light',
    swatches: ['#F4F4F2', '#FFFFFF', '#B6C4B6', '#9FB3C8', '#111111'],
    chartPalette: ['#111111', '#9FB3C8', '#B6C4B6', '#F27D24', '#5B615D', '#7E95AB', '#8FA490', '#2E3330', '#C5CECA', '#6B7C8C'],
  },
  {
    id: 'swiss-sage-dark',
    name: 'Swiss Sage Dark',
    description: 'Deep eucalyptus charcoal with muted sage surfaces, slate-blue tiles, and safety-orange accents',
    type: 'dark',
    mode: 'dark',
    swatches: ['#121513', '#1B201D', '#2D3530', '#B6C4B6', '#F27D24'],
    chartPalette: ['#B6C4B6', '#9FB3C8', '#F27D24', '#F4F4F2', '#7E9481', '#7C93AA', '#8FA490', '#C5CECA', '#6B7C8C', '#D8935A'],
  },
];

export const DEFAULT_THEME_ID = 'continuum';

export function getTheme(id: string): ThemeDefinition {
  const migrations: Record<string, string> = {
    'continuum-paper': 'continuum',
    'paper-classic': 'continuum',
    'sage-atelier': 'swiss-sage',
    'alpine-emerald': 'swiss-sage',
    'nordic-linen': 'swiss-sage',
    'botanical-matcha': 'swiss-sage',
    'isabelline-botanical': 'swiss-sage',
    'obsidian-noir': 'continuum-dark',
    'obsidian': 'continuum-dark',
    'monolith-dark': 'continuum-dark',
    'monolith-slate': 'continuum-dark',
    'monolith': 'continuum-dark',
    'dark-academia': 'continuum-dark',
    'espresso-dark': 'continuum-dark',
    'monochrome-dark': 'swiss-sage-dark',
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
