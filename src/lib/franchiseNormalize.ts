/**
 * Normaliza nombres de anime / franquicias con subtítulos de saga o película
 * para que las figuras de la misma serie queden agrupadas bajo un solo nombre
 * en el catálogo y los filtros, sin perder el dato original en la búsqueda.
 */
const FRANCHISE_RULES: { canonical: string; pattern: RegExp }[] = [
  { canonical: 'Dragon Ball', pattern: /^dragon\s*ball\b/i },
  { canonical: 'Baki', pattern: /^baki\b|^hanma\s+baki\b/i },
  { canonical: 'Hatsune Miku', pattern: /hatsune\s*miku|vocaloid/i },
  { canonical: 'Bleach', pattern: /^bleach\b/i },
  { canonical: 'Chainsaw Man', pattern: /^chainsaw\s*man\b/i },
  { canonical: 'Date A Live', pattern: /^date\s*a\s*live\b/i },
  { canonical: 'Naruto', pattern: /^naruto\b/i },
  { canonical: 'Re:Zero', pattern: /^re\s*:\s*zero\b/i },
  {
    canonical: 'The Quintessential Quintuplets',
    pattern: /quintessential\s*quintuplets|go[-\s]?tob?un\s*no\s*hanayome/i,
  },
  { canonical: 'To Love-Ru', pattern: /^to\s*love[-\s]?ru\b/i },
  { canonical: 'Jujutsu Kaisen', pattern: /^jujutsu\s*kaisen\b/i },
  { canonical: 'My Dress-Up Darling', pattern: /my\s*dress[-\s]?up\s*darling|sono\s*bisque\s*doll/i },
  { canonical: 'My Hero Academia', pattern: /my\s*hero\s*academia|boku\s*no\s*hero/i },
  { canonical: 'Demon Slayer', pattern: /demon\s*slayer|kimetsu\s*no\s*yaiba/i },
  { canonical: 'One Piece', pattern: /^one\s*piece\b/i },
  { canonical: 'Attack on Titan', pattern: /attack\s*on\s*titan|shingeki\s*no\s*kyojin/i },
  { canonical: 'Hunter x Hunter', pattern: /^hunter\s*[x×]\s*hunter\b/i },
  { canonical: 'Tokyo Revengers', pattern: /^tokyo\s*revengers\b/i },
  { canonical: 'Spy x Family', pattern: /^spy\s*[x×]\s*family\b/i },
  { canonical: 'Evangelion', pattern: /evangelion/i },
  { canonical: "JoJo's Bizarre Adventure", pattern: /^jojo\b/i },
  { canonical: 'Solo Leveling', pattern: /^solo\s*leveling\b/i },
  { canonical: 'Overlord', pattern: /^overlord\b/i },
  { canonical: 'Death Note', pattern: /^death\s*note\b/i },
  { canonical: 'Super Sonico', pattern: /^super\s*sonico\b/i },
  { canonical: 'Oniichan wa Oshimai!', pattern: /^oniichan\s*wa\s*oshimai/i },
];

export function normalizeFranchiseName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Otros';

  for (const rule of FRANCHISE_RULES) {
    if (rule.pattern.test(cleaned)) {
      return rule.canonical;
    }
  }

  return cleaned;
}
