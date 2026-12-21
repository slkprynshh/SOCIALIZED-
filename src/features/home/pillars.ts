import type { InterestCategory, StyliqPillar } from '@/contracts';

export type { StyliqPillar };

export interface PillarMeta {
  id: StyliqPillar;
  label: string;
  description: string;
  defaultCategory: InterestCategory;
}

export const PILLAR_ITEMS: PillarMeta[] = [
  {
    id: 'people',
    label: 'People',
    description: 'Portraits, style, community & moments',
    defaultCategory: 'everyday-life',
  },
  {
    id: 'places',
    label: 'Places',
    description: 'Architecture, travel, cafés & locations',
    defaultCategory: 'places-travel',
  },
  {
    id: 'life',
    label: 'Life',
    description: 'Everyday stories, routines & behind-the-scenes',
    defaultCategory: 'everyday-life',
  },
];

export function getPillarLabel(pillar: StyliqPillar): string {
  return PILLAR_ITEMS.find((p) => p.id === pillar)?.label ?? 'People';
}

export function getDefaultCategoryForPillar(pillar: StyliqPillar): InterestCategory {
  return PILLAR_ITEMS.find((p) => p.id === pillar)?.defaultCategory ?? 'everyday-life';
}

export function getPostPillar(post: {
  pillar?: StyliqPillar;
  category: InterestCategory;
}): StyliqPillar {
  if (post.pillar) return post.pillar;
  switch (post.category) {
    case 'places-travel':
    case 'food-culture':
      return 'places';
    case 'fashion-style':
    case 'grwm':
    case 'grooming-care':
    case 'creative-arts':
      return 'life';
    case 'everyday-life':
    case 'photography':
    default:
      return 'people';
  }
}

export function matchesStyliqPillar(
  category: InterestCategory,
  pillar: StyliqPillar,
  explicitPillar?: StyliqPillar,
): boolean {
  if (explicitPillar) return explicitPillar === pillar;
  switch (pillar) {
    case 'people':
      return category === 'everyday-life' || category === 'photography';
    case 'places':
      return category === 'places-travel' || category === 'food-culture';
    case 'life':
      return (
        category === 'creative-arts' ||
        category === 'grooming-care' ||
        category === 'everyday-life' ||
        category === 'fashion-style' ||
        category === 'grwm'
      );
  }
}
