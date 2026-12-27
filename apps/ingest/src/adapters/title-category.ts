import type { Category } from "@jobdash/core";

/** Work that these sources file under tech, though the title says what it is. */
const OTHER_WORK =
  /\b(sales|business develop\w*|account (executive|manager|director|management)|marketing|marketer|seo|recruit\w*|talent|payroll|accountant|accounting|counsel|attorney|legal|copywriter|customer (success|service)|nurse|biostatistician|(executive|virtual|administrative) assistant|instructional designer)\b/;
/** Engineers of things that aren't software. */
const OTHER_ENGINEERS =
  /\b(mechanical|electrical|civil|structural|chemical|process|manufacturing|field|hvac|hardware|safety|statistical|clinical|building|automotive) (\w+ )?(engineer\w*|programmer|architect)\b/;

/** In Italian: those who program machines, plan what a factory makes, or sell. Anywhere in the title. */
const OTHER_PROGRAMMERS =
  /\bprogrammat\w+ (.* )?(cnc|plc)\b|\bprogrammat\w+ (macchine|(di|della) produzione)\b|\bsviluppat\w+ commercial\w+\b/;
/** They test things that aren't software. */
const OTHER_TESTERS =
  /\b(electrical|electronic|mechanical|hardware|battery|drug|clinical|crash|automotive) test\w*\b/;

/** The first one that fits decides. The Italian words came with iProgrammatori.it, but count for every source. */
const RULES: [Category, RegExp][] = [
  [
    "security",
    /\b(cyber ?security|infosec|penetration test\w*|pen ?test\w*|soc analyst|(security|threat|detection|vulnerability) (\w+ ){0,2}(engineer\w*|analyst|architect|researcher|specialist|consultant|operations|management|tester)|incident response)\b/,
  ],
  [
    "qa",
    /\b(qa|sdet|quality assurance|(test|quality) (automation )?engineer|(software|manual) tester|test automation)\b/,
  ],
  [
    "devops",
    /\b(dev(sec)?ops|sre|(site|customer) reliability|(platform|infrastructure|cloud|network|systems?|production|kubernetes|linux) (\w+ )?(engineer\w*|architect|administrator|admin)|sys ?admin|sistemist[aei])\b/,
  ],
  [
    "data",
    /\b(data (\w+ )?(engineer\w*|scientist|science|analyst|analytics|architect|platform|integration)|analytics engineer\w*|applied (\w+ )?scientist|(machine learning|ml|ai|llm|nlp|computer vision) (\w+ )?(engineer\w*|scientist|researcher|architect|developer)|business intelligence|bi (developer|analyst|engineer)|database (administrator|engineer)|dba)\b/,
  ],
  [
    "design",
    /\b((product|ux|ui|web|visual|interaction|graphic|brand|motion|service|user experience|user interface) (\w+ )?design\w*|ux (research\w*|writer)|designer)\b/,
  ],
  ["product", /\b(product (\w+ )?(manager|owner|management|lead|director)|head of product)\b/],
  [
    "it_support",
    /\b(help ?desk|service desk|desktop support|it support|technical support|support engineer|(it|information technology) (\w+ )?(specialist|technician|support|administrator|operations))\b/,
  ],
  [
    "software",
    /\b(developer|programmer|sviluppat(ore|ori|rice|rici)|programmat(ore|ori|rice|rici)|(software|web|mobile|application|front ?end|back ?end|full ?stack|java|javascript|typescript|python|ruby|rails|php|golang|go|rust|scala|kotlin|swift|ios|android|react|node|net|embedded|firmware|blockchain|smart contract|api|ux|solutions?|forward deployed|product|founding|principal|staff|senior|lead) (\w+ ){0,2}(engineer\w*|architect)|engineering (manager|lead)|tech lead|(director|head|vp|vice president) of engineering|software development manager)\b/,
  ],
  // Last, so that "Software Developer / Tester" is a developer.
  ["qa", /\b(tester|test (analyst|manager))\b/],
];

const wordsOf = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The kind of job a title names: "other" when it is one we don't keep, null when it says nothing. */
export function kindOfTitle(title: string): Category | "other" | null {
  // "Software Engineer, Marketing Tools": what follows the role matters only when the role says nothing.
  const role = title.split(/[,(|–—:]| - /)[0] ?? title;
  if (OTHER_PROGRAMMERS.test(wordsOf(title))) return "other";
  for (const part of [role, title]) {
    const words = wordsOf(part);
    if ([OTHER_WORK, OTHER_ENGINEERS, OTHER_TESTERS].some((other) => other.test(words)))
      return "other";
    const rule = RULES.find(([, pattern]) => pattern.test(words));
    if (rule) return rule[0];
  }
  return null;
}

/**
 * The kind of job a title names, or null when it isn't one we keep. For sources whose own categories
 * can't be trusted: one files a marketing manager under "devops".
 */
export function categoryOfTitle(title: string): Category | null {
  const kind = kindOfTitle(title);
  return kind === "other" ? null : kind;
}
