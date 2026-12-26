// What was happening on Earth when the light left. Only things that are well known and easy to check.
export const FACTS = [
  [1054, "people in China wrote about a new star, bright enough to see by day"], [1440, "the printing press was being invented in Europe"],
  [1543, "Copernicus wrote that Earth goes around the Sun"], [1610, "Galileo saw moons around Jupiter"], [1687, "Newton explained gravity"],
  [1781, "William Herschel found Uranus from his garden"], [1801, "the first asteroid was found"], [1843, "Ada Lovelace published notes that are often called the first computer program"],
  [1846, "Neptune was found"], [1876, "the first telephone call was made"], [1895, "X rays were discovered"], [1903, "the first plane flew, for 12 seconds"],
  [1912, "Henrietta Leavitt found the way to measure how far stars are"], [1925, "Cecilia Payne found that stars are mostly hydrogen"], [1929, "Edwin Hubble showed that space is growing"],
  [1936, "television was just starting"], [1945, "the Second World War ended"], [1953, "the shape of DNA was found"], [1957, "Sputnik became the first satellite"],
  [1961, "Yuri Gagarin became the first human in space"], [1963, "Valentina Tereshkova became the first woman in space"], [1969, "people walked on the Moon"], [1977, "the two Voyagers left Earth"],
  [1986, "Halley's Comet came back"], [1990, "Voyager 1 took the photo of Earth as a pale blue dot"], [1995, "the first planet around another Sun-like star was found"],
  [2000, "people moved into the Space Station, and space has had people in it ever since"], [2004, "two rovers landed on Mars"], [2007, "the first iPhone came out"], [2012, "the Curiosity rover landed on Mars"],
  [2015, "New Horizons flew past Pluto"], [2019, "we saw the first picture of a black hole"], [2021, "the Webb telescope was launched on Christmas Day"], [2024, "a total solar eclipse crossed North America"],
];
export function whatHappened(year) { // one full sentence, without the last dot
  if (year < -8000) return "Ice covered much of the north, and nobody had built a city yet";
  if (year < -3000) return "People were learning to farm, and almost nobody could write yet";
  if (year < 1054) return year < -2500 ? "Writing was new, and the great pyramid of Giza was not built yet" : year < 0 ? "The great pyramids already stood in Egypt" : "Nobody on Earth knew yet what a star is";
  let best = FACTS[0];
  for (const f of FACTS) if (f[0] <= Math.round(year)) best = f;
  const ago = Math.round(year) - best[0];
  return ago === 0 ? `That year ${best[1]}` : `${ago === 1 ? "One year" : ago + " years"} earlier, ${best[1]}`;
}
