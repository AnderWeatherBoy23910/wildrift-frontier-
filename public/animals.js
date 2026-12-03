// Only species with a matching model assignment are listed.
// If only one sex model exists, the game reuses that model for the other sex.
// Failed model URLs are skipped; no unrelated animal substitutes are created.
const A = (id) => 'https://cdn.3dassets.dev/assets/' + id + '/v1/model.glb';
const T = (slug) => 'https://tevy.dev/models/' + slug + '/v1/lod0.glb';

export const ANIMALS = [
  { id: 'african_lion', name: 'African lion', region: 'Africa', male: A(30195), female: A(30194), height: 1.2 },
  { id: 'tiger', name: 'Bengal tiger', region: 'Asia', male: A(30200), height: 1.05 },
  { id: 'snow_leopard', name: 'Snow leopard', region: 'Asia', male: A(30196), height: 0.65 },
  { id: 'cheetah', name: 'Cheetah', region: 'Africa', male: A(30201), height: 0.85 },
  { id: 'jaguar', name: 'Jaguar', region: 'South America', male: A(30199), height: 0.75 },
  { id: 'gray_wolf', name: 'Gray wolf', region: 'North America', male: A(30197), height: 0.8 },
  { id: 'brown_bear_grizzly', name: 'Brown bear / grizzly', region: 'North America', male: A(30206), height: 1.2 },
  { id: 'polar_bear', name: 'Polar bear', region: 'Arctic', male: A(30204), height: 1.4 },
  { id: 'red_deer', name: 'Red deer', region: 'Europe', male: A(30203), height: 1.1 },
  { id: 'plains_zebra', name: 'Plains zebra', region: 'Africa', male: A(30202), height: 1.35 },
  { id: 'giraffe', name: 'Giraffe', region: 'Africa', male: A(30205), height: 4.5 },
  { id: 'black_rhinoceros', name: 'Black rhinoceros', region: 'Africa', male: A(30208), height: 1.6 },
  { id: 'hippopotamus', name: 'Hippopotamus', region: 'Africa', male: A(30207), height: 1.5 },
  { id: 'feral_camel', name: 'Dromedary camel', region: 'Africa / Asia', male: A(30209), height: 1.9 },
  { id: 'african_elephant', name: 'African elephant', region: 'Africa', male: A(30210), height: 3.1 },
  { id: 'red_kangaroo', name: 'Red kangaroo', region: 'Australia', male: A(30220), height: 1.5 },
  { id: 'cape_buffalo', name: 'Cape buffalo', region: 'Africa', male: A(6539), height: 1.6 },
  { id: 'capybara', name: 'Capybara', region: 'South America', male: A(21668), height: 0.55 },
  { id: 'muskox', name: 'Muskox', region: 'Arctic', male: A(6057), height: 1.4 },
  { id: 'caribou_reindeer', name: 'Caribou / reindeer', region: 'Arctic', male: T('reindeer'), height: 1.35, animated: true },
  { id: 'moose', name: 'Moose', region: 'North America', male: T('moose'), height: 2.0, animated: true },
  { id: 'roe_deer', name: 'Roe deer', region: 'Europe', male: T('roe-deer'), height: 0.75, animated: true },
  { id: 'red_fox', name: 'Red fox', region: 'North America / Europe', male: T('red-fox'), height: 0.45, animated: true }
];

export const RIFLE_MODEL = A(32655);