import type { ResearchDashboard, ResearchParticipant } from '@workspace/api-client-react';

// ILLUSTRATIVE SAMPLE DATA ONLY. These are invented people and requests, generated in the browser, to show
// founders what the dashboard would look like with a full pilot. Nothing here came from a real participant.
// The mix is seeded with the kinds of requests used in my own test runs (running socks, cold medicine,
// a request for a store that is not supported) and then extended with plausible campus shopping.
type Template = { item: string; category: string; merchants: (string | null)[]; low: number; high: number; words: string[] };

const templates: Template[] = [
  { item: 'Running socks', category: 'Clothing', merchants: ['Under Armour', 'Nike', 'Target', null], low: 12, high: 30, words: ['a pair of running socks', 'some running socks'] },
  { item: 'Cold medicine', category: 'Health', merchants: ['CVS', 'Walgreens', null, null], low: 8, high: 15, words: ['something for a cold', 'cold medicine'] },
  { item: 'Phone charger', category: 'Electronics', merchants: ['Amazon', 'Target', 'Best Buy', null], low: 10, high: 30, words: ['a phone charger', 'a charging cable'] },
  { item: 'Protein bars', category: 'Groceries', merchants: ['Target', 'Walmart', null], low: 10, high: 25, words: ['protein bars', 'some snacks for the week'] },
  { item: 'Notebook and pens', category: 'School supplies', merchants: ['Target', 'Amazon', 'Walmart', null], low: 8, high: 20, words: ['a notebook and pens', 'school supplies'] },
  { item: 'Hoodie', category: 'Clothing', merchants: ['Notre Dame Bookstore', 'Nike', 'Lululemon', null], low: 40, high: 80, words: ['a Notre Dame hoodie', 'a warm hoodie'] },
  { item: 'Laundry detergent', category: 'Household', merchants: ['Target', 'Walmart', 'Amazon', null], low: 10, high: 20, words: ['laundry detergent', 'detergent pods'] },
  { item: 'Dorm lamp', category: 'Home', merchants: ['IKEA', 'Amazon', 'Target', null], low: 15, high: 40, words: ['a desk lamp for my dorm', 'a small lamp'] },
  { item: 'Birthday card and gift', category: 'Gifts', merchants: ['Target', 'Amazon', null], low: 20, high: 50, words: ['a birthday gift for a friend', 'a card and a small gift'] },
  { item: 'Textbook', category: 'Books', merchants: ['Amazon', 'Notre Dame Bookstore', 'Barnes & Noble'], low: 40, high: 150, words: ['a used textbook', 'my chemistry textbook'] },
  { item: 'Tennis grip tape', category: 'Sports', merchants: ['Dick’s Sporting Goods', 'Amazon', null], low: 8, high: 20, words: ['tennis grip tape', 'overgrips for my racket'] },
  { item: 'Laptop', category: 'Electronics', merchants: ['Best Buy', 'Amazon', 'Apple', null], low: 600, high: 1200, words: ['a laptop', 'a new laptop for school'] },
];

// Small seeded random generator, so the sample looks the same every time the page is opened.
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

export function buildSampleDashboard(): ResearchDashboard {
  const rand = seeded(42);
  const pick = <T,>(items: T[]) => items[Math.floor(rand() * items.length)];
  // Earlier templates are requested more often, like a real long tail.
  const weighted = templates.flatMap((t, i) => Array(Math.max(1, templates.length - i)).fill(t) as Template[]);
  const records: ResearchParticipant[] = Array.from({ length: 48 }, (_, index) => {
    const t = pick(weighted);
    const merchant = pick(t.merchants);
    const budgetCents = Math.round((t.low + rand() * (t.high - t.low)) / 1) * 100;
    const viewed = rand() < 0.9 ? 1 : 0;
    const started = viewed && rand() < 0.55 ? 1 : 0;
    const completed = started && rand() < 0.7 ? 1 : 0;
    const budgetText = rand() < 0.6 ? ` under $${Math.round(budgetCents / 100)}` : '';
    return {
      participantId: `sample-${String(index + 1).padStart(3, '0')}-0000`,
      role: rand() < 0.75 ? 'student' : 'staff',
      item: t.item, category: t.category, merchant, budgetCents,
      narrative: `${pick(t.words)}${budgetText}${merchant ? ` from ${merchant}` : ''}`,
      extractionSource: 'sample', editedSuggestion: rand() < 0.2,
      cardStepViews: viewed, setupStarts: started, setupCompletions: completed,
      abandoned: started > completed, feedback: null,
    } as ResearchParticipant;
  });
  const rank = (field: 'merchant' | 'category') => {
    const counts = new Map<string, number>();
    records.forEach(r => { const label = r[field] ?? (field === 'merchant' ? 'Unspecified' : 'Uncategorized'); counts.set(label, (counts.get(label) ?? 0) + 1); });
    return [...counts].map(([label, uniqueParticipants]) => ({ label, uniqueParticipants })).sort((a, b) => b.uniqueParticipants - a.uniqueParticipants);
  };
  return {
    paymentMode: 'test', participants: records.length,
    cardStepViews: records.reduce((n, r) => n + r.cardStepViews, 0),
    setupStarts: records.reduce((n, r) => n + r.setupStarts, 0),
    verifiedSetupCompletions: records.reduce((n, r) => n + r.setupCompletions, 0),
    abandoned: records.filter(r => r.abandoned).length,
    merchantRankings: rank('merchant'), categoryRankings: rank('category'), records,
  };
}
