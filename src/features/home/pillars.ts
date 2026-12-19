import type { InterestCategory } from '@/contracts';

export type StyliqPillar = 'people' | 'places' | 'life' | 'trends';

export const PILLAR_ITEMS: Array<{ id: StyliqPillar; label: string }> = [
  { id: 'people', label: 'People' },
  { id: 'places', label: 'Places' },
  { id: 'life', label: 'Life' },
  { id: 'trends', label: 'Trends' },
];

export function matchesStyliqPillar(category: InterestCategory, pillar: StyliqPillar): boolean {
  switch (pillar) {
    case 'people':
      return category === 'everyday-life' || category === 'photography';
    case 'places':
      return category === 'places-travel' || category === 'food-culture';
    case 'life':
      return category === 'creative-arts' || category === 'grooming-care' || category === 'everyday-life';
    case 'trends':
      return category === 'fashion-style' || category === 'grwm' || category === 'creative-arts';
  }
}
