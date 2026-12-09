import type { SeedActiveClassInput } from "../schema";

// usageNote is practical advice on using the class on its own. It never says
// anything about combining it with other actives: that is the job of the conflict
// rules, and text in the database must not contradict them.
export const activeClasses: SeedActiveClassInput[] = [
  {
    slug: "retinoid",
    name: "Retinoids",
    description:
      "Vitamin A and its derivatives, used to improve the look of fine lines and uneven texture.",
    usageNote:
      "Usually used in the evening. Often introduced gradually, a few nights a week at first. Daily sunscreen is commonly recommended alongside it. If you are pregnant or breastfeeding, check with a doctor before using retinoids.",
  },
  {
    slug: "aha",
    name: "AHA",
    description:
      "Alpha hydroxy acids: water-soluble acids that exfoliate the skin surface.",
    usageNote:
      "Often used in the evening. AHAs can make skin more sensitive to the sun, so daily sunscreen is commonly recommended.",
  },
  {
    slug: "bha",
    name: "BHA",
    description:
      "Beta hydroxy acids: oil-soluble acids that exfoliate the surface and inside pores.",
    usageNote:
      "Can be used in the morning or evening. Often chosen for oily or blemish-prone areas.",
  },
  {
    slug: "pha",
    name: "PHA",
    description:
      "Polyhydroxy acids: larger molecules that exfoliate more gently than AHAs.",
    usageNote:
      "Can be used in the morning or evening. Often chosen when AHAs feel too strong.",
  },
  {
    slug: "vitamin-c",
    name: "Vitamin C (ascorbic acid)",
    description:
      "Pure ascorbic acid, an antioxidant that is usually formulated at a low pH.",
    usageNote:
      "Usually used in the morning, under sunscreen. Keep it away from light and air: a serum that turns dark orange has likely oxidized.",
  },
  {
    slug: "vitamin-c-derivative",
    name: "Vitamin C derivatives",
    description:
      "More stable forms of vitamin C, usually milder than pure ascorbic acid.",
    usageNote:
      "Can be used in the morning or evening. Usually gentler than pure ascorbic acid.",
  },
  {
    slug: "niacinamide",
    name: "Niacinamide",
    description:
      "A form of vitamin B3 used to support the skin barrier and even out skin tone.",
    usageNote: "Can be used in the morning or evening. Usually well tolerated.",
  },
  {
    slug: "azelaic-acid",
    name: "Azelaic acid",
    description:
      "A dicarboxylic acid used for mild exfoliation and a more even skin tone.",
    usageNote: "Can be used in the morning or evening, once or twice a day.",
  },
  {
    slug: "benzoyl-peroxide",
    name: "Benzoyl peroxide",
    description:
      "An oxidizing antimicrobial active used in products for blemish-prone skin.",
    usageNote:
      "Can bleach fabric, so towels and pillowcases may lose color. Often used as a short-contact wash or a thin layer on blemish-prone areas.",
  },
  {
    slug: "copper-peptide",
    name: "Copper peptides",
    description:
      "Peptides bound to copper, used to condition the skin and improve the look of firmness.",
    usageNote:
      "Can be used in the morning or evening, usually in a leave-on serum.",
  },
];
