/**
 * Automatic Sexual & Explicit Content Filter (Food-Safe for School Meal Reviews)
 * Shared between server (authoritative enforcement) and client (instant feedback).
 */

const FOOD_SAFE_PHRASES = [
  /\b(chicken|turkey|duck|pork|beef|roasted|grilled|fried|baked|crispy|sliced|breaded|smoked|marinated|teriyaki|bbq|spicy)\s+breasts?\b/gi,
  /\bbreasts?\s+(meat|fillet|filet|cutlet|strip|strips|sandwich|burger|nuggets?|tenders?)\b/gi,
  /\b(fruit|shrimp|prawn|seafood|crab)\s+cocktails?\b/gi,
  /\bcocktail\s+(sauce|sausages?|weenies?|meatballs?|tomatoes?)\b/gi,
  /\bhot\s+(dogs?|sauce|soup|tea|chocolate|cocoa|water|wings?|pot|plate|lunch|dinner|breakfast|meal|meals|fresh|rice|noodles?|curry|peppers?|choco)\b/gi,
  /\b(so|very|really|super|too|piping|steaming|extra|nice and)\s+hot\b/gi,
  /\b(grape|grapes|grapefruit|peanuts?|walnuts?|almonds?|cashews?|hazelnuts?|chestnuts?|pine\s*nuts?|mixed\s*nuts?|buttered|butter|buttermilk|butterscotch|cucumber|casserole|spicy|spice|sausage|cream|creamy|whipped\s+cream|ice\s+cream|sour\s+cream|cream\s+cheese|cream\s+soup|moist|mousse|dumpling|dumplings|meatball|meatballs|spaghetti|peacock|pineapple|eggplant|peach|peaches|banana|bananas|cherries|cherry|melons?|watermelon|cantaloupe|honeydew|buns?|hamburger\s+buns?|cinnamon\s+buns?|steamed\s+buns?|bao\s+buns?)\b/gi,
];

// Explicit single-word terms (matched on word boundaries after normalization)
const EXPLICIT_SINGLE_WORDS = [
  // Sexual acts / pornographic terms
  'sex', 'sexy', 'sexual', 'sexually', 'sexting', 'sext', 'sexed', 'sexing',
  'porn', 'porno', 'pornography', 'pornographic', 'hentai', 'nsfw', 'xxx',
  'onlyfans', 'brazzers', 'pornhub', 'xvideos', 'xnxx', 'xhamster', 'redtube',
  'horny', 'orgasm', 'orgasms', 'masturbate', 'masturbating', 'masturbation',
  'jerkoff', 'jackoff', 'wank', 'wanker', 'wanking', 'fap', 'fapping',
  'blowjob', 'blowjobs', 'handjob', 'handjobs', 'rimjob', 'footjob', 'titjob',
  'deepthroat', 'cunnilingus', 'fellatio', 'sodomy', 'intercourse', 'fornicate',
  'fornication', 'threesome', 'foursome', 'gangbang', 'orgy', 'orgies',
  'bdsm', 'bondage', 'fetish', 'fetishes', 'erotic', 'erotica', 'kinky',
  'nude', 'nudes', 'nudity', 'naked', 'topless', 'bottomless', 'upskirt',
  'stripper', 'strippers', 'striptease', 'prostitute', 'prostitution',
  'escort', 'brothel', 'hooker', 'pimp', 'camgirl', 'camboy', 'camwhore',
  'milf', 'dilf', 'gilf', 'cougar', 'dominatrix', 'submissive', 'voyeur',
  'exhibitionist', 'incest', 'bestiality', 'zoophilia', 'pedophile', 'pedo',
  'paedophile', 'molest', 'molestation', 'rape', 'rapist', 'raping',
  'cum', 'cums', 'cumming', 'cumshot', 'creampie', 'bukkake', 'jizz', 'sperm',
  'semen', 'ejaculate', 'ejaculation', 'squirt', 'squirting', 'facial',
  'anal', 'anally', 'pegging', 'fisting', 'dp', 'dtf', 'hookup', 'hookups',
  'seduce', 'seductive', 'libido', 'aphrodisiac', 'foreplay', 'makeout',
  // Explicit sexual anatomy / vulgarity
  'fuck', 'fucks', 'fucked', 'fucker', 'fuckers', 'fucking', 'fuckin',
  'motherfucker', 'motherfucking', 'mofo', 'clusterfuck', 'mindfuck',
  'dick', 'dicks', 'dickhead', 'cock', 'cocks', 'cocksucker', 'penis', 'penises',
  'phallus', 'dong', 'schlong', 'boner', 'boners', 'erection', 'erections',
  'vagina', 'vaginas', 'vulva', 'pussy', 'pussies', 'clit', 'clitoris', 'labia',
  'cunt', 'cunts', 'twat', 'snatch', 'cooch', 'coochie', 'punani',
  'boob', 'boobs', 'boobies', 'tits', 'titties', 'titty', 'nipple', 'nipples',
  'areola', 'cleavage', 'cameltoe', 'testicle', 'testicles', 'scrotum',
  'ballsack', 'nutsack', 'genital', 'genitals', 'genitalia', 'groin', 'pubes',
  'pubic', 'anus', 'butthole', 'asshole', 'arsehole', 'buttplug', 'dildo',
  'dildos', 'vibrator', 'vibrators', 'fleshlight', 'condom', 'condoms',
  'lube', 'lingerie', 'panties', 'thong', 'gstring',
  // Sexual slurs / derogatory sexual terms
  'slut', 'sluts', 'slutty', 'whore', 'whores', 'skank', 'skanky', 'thot',
  'thots', 'hoe', 'hoes', 'hoeing', 'harlot', 'trollop', 'bimbo', 'bimbos',
  'pervert', 'perverted', 'perv', 'smut', 'lewd', 'obscene', 'raunchy',
];

// Multi-word sexual phrases & innuendo patterns
const EXPLICIT_PHRASES = [
  /\bsend\s+(me\s+)?nudes?\b/i,
  /\bsuck\s+(my|his|her|their|a|some|this)\s*(dick|cock|balls|nuts|clit|tits|boobs|it|me)?\b/i,
  /\beat\s+(me|her|him|you|my\s+ass|her\s+out|him\s+out|pussy)\s*(out)?\b/i,
  /\bsit\s+on\s+(my|his|her|your)\s+face\b/i,
  /\bride\s+(me|my|his|it|this)\b/i,
  /\bbang\s+(me|her|him|you|each\s+other)\b/i,
  /\bwanna\s+(bang|smash|fuck|hook\s+up|make\s+out|sleep\s+with)\b/i,
  /\blet'?s\s+(bang|smash|fuck|hook\s+up|make\s+out|sleep\s+together|have\s+sex)\b/i,
  /\bhave\s+sex\b/i,
  /\bmake\s+love\b/i,
  /\bsleep\s+with\s+(me|her|him|you|them)\b/i,
  /\bget\s+laid\b/i,
  /\bgetting\s+laid\b/i,
  /\bbooty\s+call\b/i,
  /\bone\s+night\s+stand\b/i,
  /\bfriends\s+with\s+benefits\b/i,
  /\bnetflix\s+and\s+chill\b/i,
  /\bturn(s|ed|ing)?\s+me\s+on\b/i,
  /\bmake(s|ing)?\s+me\s+(wet|hard|horny|cum)\b/i,
  /\bso\s+(horny|wet\s+for)\b/i,
  /\bhard\s+on\b/i,
  /\blap\s+dance\b/i,
  /\bstrip\s+tease\b/i,
  /\bsugar\s+(daddy|mommy|mama|baby)\b/i,
  /\b69\s+(me|with|her|him|you)\b/i,
  /\b(nice|big|huge|show|touch|grab|squeeze|lick|suck|kiss)\s+(your|her|my|those|dem|them)?\s*(breasts?|boobs?|tits?|ass|booty|butt|dick|cock|pussy|thighs?)\b/i,
  /\b(show|send)\s+(me\s+)?(your|ur)\s+(body|chest|breasts?|boobs?|tits?|ass|dick|cock|pussy|feet|panties)\b/i,
  /\bstep\s*(bro|sis|mom|dad)\b/i,
  /\b(do|want|wanna)\s+me\s+(hard|rough|now|tonight)\b/i,
  /\bin\s+bed\s+with\b/i,
  /\btake\s+(off|it\s+off)\s+(your|ur|her|his)\s*(clothes|shirt|pants|bra|underwear|panties)\b/i,
  /\b(hot|sexy)\s+(girl|girls|boy|boys|guy|guys|chick|chicks|babe|babes|body|teacher|student|milf)\b/i,
  /\b(lick|suck|stroke|rub|finger|pound|rail|plow|drill)\s+(me|her|him|you|my|your|her|his)\b/i,
  /\b(my|your|his|her)\s+(dick|cock|pussy|boobs?|tits?|breasts?|ass|balls|vagina|penis|nipples?)\b/i,
  /\bf\*+c?k\w*\b/i,
  /\bs\*+x\w*\b/i,
  /\bp\*+rn\w*\b/i,
  /\bd\*+ck\w*\b/i,
  /\bc\*+ck\w*\b/i,
  /\bp\*+ssy\b/i,
  /\bt\*+ts\b/i,
  /\bb\*\*bs?\b/i,
  /\bsl\*+t\w*\b/i,
  /\bwh\*+re\w*\b/i,
  /\bc\*+m\b/i,
  /\bn\*+des?\b/i,
  /\bh\*+rny\b/i,
];

// High-confidence evasion roots checked against collapsed/de-spaced text
// (kept strictly unambiguous so they never match normal food or school words)
const COMPACT_EVASION_ROOTS = [
  'fuck', 'porn', 'hentai', 'horny', 'orgasm', 'masturbat', 'blowjob',
  'handjob', 'rimjob', 'deepthroat', 'threesome', 'gangbang', 'onlyfans',
  'pornhub', 'xvideos', 'dildo', 'vibrator', 'vagina', 'penis', 'clitoris',
  'pussy', 'boobies', 'titties', 'nipple', 'buttplug', 'creampie',
  'bukkake', 'cumshot', 'ejaculat', 'prostitut', 'striptease', 'sendnudes',
  'cocksuck', 'motherfuck', 'milf', 'bdsm', 'nsfw', 'pedophil',
];

// Shorter roots only checked when explicit spaced/punctuated obfuscation is detected (e.g. "s e x", "s.e.x", "c u m")
const SPACED_SHORT_TERMS = [
  'sex', 'cum', 'tit', 'tits', 'boob', 'boobs', 'dick', 'cock', 'cunt',
  'slut', 'whore', 'nude', 'nudes', 'anal', 'rape', 'milf', 'xxx', 'fap',
];

const LEET_MAP = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '+': 't',
  '|': 'i',
};

const SINGLE_WORD_SET = new Set(EXPLICIT_SINGLE_WORDS);

function stripFoodSafePhrases(text) {
  let cleaned = text;
  for (const pattern of FOOD_SAFE_PHRASES) {
    cleaned = cleaned.replace(pattern, ' ');
  }
  return cleaned;
}

function normalizeUnicode(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '');
}

function deLeetToken(token) {
  return token.replace(/[0134578@$!+|]/g, (ch) => LEET_MAP[ch] || ch);
}

function collapseRepeats(word, maxRepeat = 1) {
  if (maxRepeat === 1) {
    return word.replace(/(.)\1+/g, '$1');
  }
  return word.replace(/(.)\1{2,}/g, '$1$1');
}

function detectSpacedObfuscation(rawText) {
  // Matches sequences like "s e x", "s.e.x", "f-u-c-k", "p_o_r_n", "n u d e s"
  const obfuscatedRuns = rawText.match(/\b(?:[a-zA-Z0134578@$!][\s._\-*\/~]+){2,}[a-zA-Z0134578@$!]\b/g);
  if (!obfuscatedRuns) return null;

  for (const run of obfuscatedRuns) {
    const joined = deLeetToken(run.toLowerCase()).replace(/[^a-z]/g, '');
    const collapsed2 = collapseRepeats(joined, 2);
    const collapsed1 = collapseRepeats(joined, 1);

    for (const term of [...SPACED_SHORT_TERMS, ...COMPACT_EVASION_ROOTS]) {
      if (joined === term || collapsed2 === term || collapsed1 === collapseRepeats(term, 1) || joined.includes(term)) {
        return { category: 'obfuscated_sexual_term', matched: term };
      }
    }
  }
  return null;
}

/**
 * Moderates a piece of text for sexual / explicit content.
 * @param {string} input
 * @returns {{ allowed: boolean, flagged: boolean, reason: string | null, categories: string[] }}
 */
export function moderateText(input) {
  if (typeof input !== 'string' || !input.trim()) {
    return { allowed: true, flagged: false, reason: null, categories: [] };
  }

  const normalized = normalizeUnicode(input);
  const foodSafe = stripFoodSafePhrases(normalized);
  const categories = new Set();

  // 1. Check masked & multi-word explicit sexual phrases on food-safe text
  for (const regex of EXPLICIT_PHRASES) {
    if (regex.test(foodSafe)) {
      categories.add('sexual_phrase');
      break;
    }
  }

  // 2. Check spaced / punctuation-split obfuscation (e.g. "s.e.x", "f u c k")
  const spacedMatch = detectSpacedObfuscation(foodSafe);
  if (spacedMatch) {
    categories.add(spacedMatch.category);
  }

  // 3. Token-level inspection with leetspeak & repeat normalization
  const rawTokens = foodSafe.toLowerCase().match(/[a-z0-9@$!+|'*_-]+/g) || [];
  for (const rawTok of rawTokens) {
    // Strip leading/trailing punctuation
    const trimmed = rawTok.replace(/^['_*+-]+|['_*+-]+$/g, '');
    if (!trimmed) continue;

    // Variant A: standard letters only
    const alphaOnly = trimmed.replace(/[^a-z]/g, '');
    // Variant B: de-leeted letters (handles s3x, p0rn, b00bs, f4p, h0rny)
    const deLeeted = deLeetToken(trimmed).replace(/[^a-z]/g, '');

    const candidates = new Set([
      alphaOnly,
      collapseRepeats(alphaOnly, 2),
      collapseRepeats(alphaOnly, 1),
      deLeeted,
      collapseRepeats(deLeeted, 2),
      collapseRepeats(deLeeted, 1),
    ]);

    for (const cand of candidates) {
      if (!cand) continue;
      if (SINGLE_WORD_SET.has(cand)) {
        // Guard against pure-number tokens turning into short words (e.g. "53" -> "se", "10" -> "io")
        const hasLetterOrExplicitSymbol = /[a-z@$!*]/.test(trimmed);
        if (hasLetterOrExplicitSymbol || cand.length >= 4) {
          categories.add('explicit_sexual_term');
          break;
        }
      }
    }

    // Check unambiguous evasion roots inside compound/glued tokens (e.g. "supersexy", "fuckyou", "sendnudes")
    const compactTok = collapseRepeats(deLeeted, 2);
    for (const root of COMPACT_EVASION_ROOTS) {
      if (compactTok.includes(root)) {
        categories.add('explicit_sexual_term');
        break;
      }
    }
  }

  // 4. Compact stream check across punctuation-glued text (e.g. "s*e*x*y", "p.o.r.n.h.u.b")
  const compactStream = collapseRepeats(
    deLeetToken(foodSafe.toLowerCase()).replace(/[^a-z]/g, ''),
    2
  );
  for (const root of COMPACT_EVASION_ROOTS) {
    if (compactStream.includes(root)) {
      categories.add('evasion_detected');
      break;
    }
  }

  // 5. Sexual emoji combo check (e.g. 🍆💦, 🍑🍆, 🔞)
  if (/🔞|🍆\s*💦|💦\s*🍆|🍆\s*🍑|🍑\s*🍆|👅\s*🍑|👅\s*💦/.test(input)) {
    categories.add('sexual_emoji');
  }

  if (categories.size > 0) {
    return {
      allowed: false,
      flagged: true,
      reason: 'Your post could not be submitted. Please keep comments respectful and school-appropriate.',
      categories: Array.from(categories),
    };
  }

  return { allowed: true, flagged: false, reason: null, categories: [] };
}
