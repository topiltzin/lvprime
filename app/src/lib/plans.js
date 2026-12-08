// The plans on sale (specs/019-plans-and-registration). Used by the public page and by the
// server, which takes the price from here and never from the browser.
// `added` marks what a plan offers beyond the cheaper one, to make comparing easy.

export const PLANS = [
  {
    id: 'essential',
    priceEur: 38,
    name: { es: 'Esencial', en: 'Essential' },
    features: ['routine', 'whatsapp', 'callsStartEnd'],
    added: [],
  },
  {
    id: 'nutrition',
    priceEur: 52,
    name: { es: 'Rutina + Alimentación', en: 'Training + Nutrition' },
    features: ['routine', 'foodGuide', 'whatsapp', 'callsStartEnd'],
    added: ['foodGuide'],
  },
  {
    id: 'premium',
    priceEur: 87,
    name: { es: 'Premium', en: 'Premium' },
    features: ['routine', 'macros', 'whatsapp', 'callsBiweekly'],
    added: ['macros', 'callsBiweekly'],
  },
];

export const getPlan = (id) => PLANS.find((p) => p.id === id) || null;
