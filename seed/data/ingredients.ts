import type { SeedIngredientInput } from "../schema";

// slug is the key for upserts and the public URL: changing it creates a new ingredient.
export const ingredients: SeedIngredientInput[] = [
  // Base and humectants
  {
    slug: "water",
    inciName: "Aqua",
    commonName: "Water",
    aliases: [
      "Eau",
      "Aqua/Water",
      "Water/Aqua",
      "Aqua (Water)",
      "Water (Aqua)",
      "Aqua/Water/Eau",
      "Purified Water",
    ],
    description:
      "The most common base of skincare products. It dissolves the water-soluble ingredients.",
    functions: ["solvent"],
  },
  {
    slug: "glycerin",
    inciName: "Glycerin",
    aliases: ["Glycerol", "Glycerine"],
    description:
      "A humectant that draws water into the outer layer of the skin. It is one of the most widely used moisturizing ingredients.",
    functions: ["humectant", "solvent"],
  },
  {
    slug: "butylene-glycol",
    inciName: "Butylene Glycol",
    aliases: ["1,3-Butylene Glycol", "1,3-Butanediol"],
    description:
      "A lightweight humectant that also helps dissolve other ingredients.",
    functions: ["humectant", "solvent"],
  },
  {
    slug: "hyaluronic-acid",
    inciName: "Hyaluronic Acid",
    aliases: ["Hyaluronan"],
    description:
      "A large sugar molecule that holds water on the skin surface and makes skin feel smoother.",
    functions: ["humectant", "skin-conditioning"],
  },
  {
    slug: "sodium-hyaluronate",
    inciName: "Sodium Hyaluronate",
    description:
      "The sodium salt of hyaluronic acid. It holds water on the skin and is the form most products use.",
    functions: ["humectant", "skin-conditioning"],
  },
  {
    slug: "panthenol",
    inciName: "Panthenol",
    commonName: "Provitamin B5",
    aliases: ["Pro-Vitamin B5", "D-Panthenol", "DL-Panthenol", "Dexpanthenol"],
    description:
      "A humectant that softens skin and helps it feel calm. Skin converts it to vitamin B5.",
    functions: ["humectant", "skin-conditioning", "soothing"],
  },
  {
    slug: "urea",
    inciName: "Urea",
    aliases: ["Carbamide"],
    description:
      "A humectant that is also part of the skin's own moisturizing factor. At higher concentrations it softens rough, flaky skin.",
    functions: ["humectant", "skin-conditioning"],
  },

  // Emollients and soothing ingredients
  {
    slug: "squalane",
    inciName: "Squalane",
    description:
      "A light, stable oil that softens skin and reduces water loss.",
    functions: ["emollient", "skin-conditioning"],
  },
  {
    slug: "dimethicone",
    inciName: "Dimethicone",
    aliases: ["Polydimethylsiloxane"],
    description:
      "A silicone that forms a light, breathable film, smooths the skin and reduces water loss.",
    functions: ["emollient", "skin-protecting"],
  },
  {
    slug: "caprylic-capric-triglyceride",
    inciName: "Caprylic/Capric Triglyceride",
    description:
      "A light emollient made from glycerin and fatty acids, often derived from coconut oil.",
    functions: ["emollient", "skin-conditioning"],
  },
  {
    slug: "shea-butter",
    inciName: "Butyrospermum Parkii Butter",
    commonName: "Shea butter",
    aliases: ["Butyrospermum Parkii (Shea) Butter"],
    description:
      "A rich plant butter that softens skin and reduces water loss.",
    functions: ["emollient", "skin-conditioning"],
  },
  {
    slug: "cetearyl-alcohol",
    inciName: "Cetearyl Alcohol",
    aliases: ["Cetostearyl Alcohol"],
    description:
      "A fatty alcohol that thickens creams and softens skin. Unlike denatured alcohol, it is not drying.",
    functions: ["emollient", "emulsifying", "viscosity-controlling"],
  },
  {
    slug: "ceramide-np",
    inciName: "Ceramide NP",
    aliases: ["Ceramide 3"],
    description:
      "A lipid that is naturally present in the skin barrier. It helps skin keep its moisture.",
    functions: ["skin-conditioning"],
  },
  {
    slug: "allantoin",
    inciName: "Allantoin",
    description: "A mild ingredient that soothes and softens skin.",
    functions: ["soothing", "skin-conditioning", "skin-protecting"],
  },
  {
    slug: "centella-asiatica-extract",
    inciName: "Centella Asiatica Extract",
    aliases: ["Gotu Kola Extract"],
    description: "A plant extract used to soothe and condition skin.",
    functions: ["soothing", "skin-conditioning"],
  },

  // Actives
  {
    slug: "retinol",
    inciName: "Retinol",
    description:
      "A form of vitamin A used to improve the look of fine lines and uneven texture. It can cause dryness, especially at first.",
    functions: ["skin-conditioning"],
    activeClass: "retinoid",
  },
  {
    slug: "retinal",
    inciName: "Retinal",
    commonName: "Retinaldehyde",
    description:
      "A form of vitamin A that is one conversion step closer to retinoic acid than retinol.",
    functions: ["skin-conditioning"],
    activeClass: "retinoid",
  },
  {
    slug: "retinyl-palmitate",
    inciName: "Retinyl Palmitate",
    aliases: ["Retinol Palmitate", "Vitamin A Palmitate"],
    description:
      "An ester of retinol and palmitic acid. It is one of the mildest retinoids.",
    functions: ["skin-conditioning"],
    activeClass: "retinoid",
  },
  {
    slug: "glycolic-acid",
    inciName: "Glycolic Acid",
    aliases: ["Hydroxyacetic Acid"],
    description:
      "The smallest alpha hydroxy acid. It exfoliates the skin surface and makes it look smoother.",
    functions: ["exfoliant", "buffering"],
    activeClass: "aha",
  },
  {
    slug: "lactic-acid",
    inciName: "Lactic Acid",
    description:
      "An alpha hydroxy acid that exfoliates and also helps skin hold water.",
    functions: ["exfoliant", "humectant", "buffering"],
    activeClass: "aha",
  },
  {
    slug: "mandelic-acid",
    inciName: "Mandelic Acid",
    description:
      "An alpha hydroxy acid with a larger molecule than glycolic acid, so it absorbs more slowly.",
    functions: ["exfoliant"],
    activeClass: "aha",
  },
  {
    slug: "salicylic-acid",
    inciName: "Salicylic Acid",
    aliases: ["2-Hydroxybenzoic Acid"],
    description:
      "An oil-soluble acid that exfoliates the skin surface and helps clear pores.",
    functions: ["exfoliant", "preservative"],
    activeClass: "bha",
  },
  {
    slug: "gluconolactone",
    inciName: "Gluconolactone",
    aliases: ["Glucono Delta-Lactone"],
    description:
      "A polyhydroxy acid that exfoliates gently and helps skin hold water.",
    functions: ["exfoliant", "humectant"],
    activeClass: "pha",
  },
  {
    slug: "ascorbic-acid",
    inciName: "Ascorbic Acid",
    commonName: "L-ascorbic acid",
    description:
      "Pure vitamin C: an antioxidant that brightens the look of skin. It breaks down easily in light and air.",
    functions: ["antioxidant", "skin-conditioning"],
    activeClass: "vitamin-c",
  },
  {
    slug: "ascorbyl-glucoside",
    inciName: "Ascorbyl Glucoside",
    aliases: ["Ascorbic Acid 2-Glucoside"],
    description: "A stable, water-soluble form of vitamin C bound to glucose.",
    functions: ["antioxidant", "skin-conditioning"],
    activeClass: "vitamin-c-derivative",
  },
  {
    slug: "sodium-ascorbyl-phosphate",
    inciName: "Sodium Ascorbyl Phosphate",
    description: "A stable, water-soluble salt form of vitamin C.",
    functions: ["antioxidant"],
    activeClass: "vitamin-c-derivative",
  },
  {
    slug: "niacinamide",
    inciName: "Niacinamide",
    aliases: ["Nicotinamide"],
    description:
      "A form of vitamin B3 that supports the skin barrier and helps even out skin tone.",
    functions: ["skin-conditioning"],
    activeClass: "niacinamide",
  },
  {
    slug: "azelaic-acid",
    inciName: "Azelaic Acid",
    aliases: ["Nonanedioic Acid"],
    description:
      "An acid used for mild exfoliation and a more even-looking skin tone.",
    functions: ["exfoliant", "skin-conditioning"],
    activeClass: "azelaic-acid",
  },
  {
    slug: "benzoyl-peroxide",
    inciName: "Benzoyl Peroxide",
    aliases: ["Dibenzoyl Peroxide"],
    description:
      "An antimicrobial ingredient that can dry the skin and bleach fabric. Skincare with it is regulated as a medicine in the EU, where cosmetics may use it only in professional artificial nail systems, and as an over-the-counter drug in the US.",
    functions: ["antimicrobial", "exfoliant"],
    activeClass: "benzoyl-peroxide",
  },
  {
    slug: "copper-tripeptide-1",
    inciName: "Copper Tripeptide-1",
    aliases: ["GHK-Cu"],
    description:
      "A small peptide bound to copper, used to condition skin and improve the look of firmness.",
    functions: ["skin-conditioning"],
    activeClass: "copper-peptide",
  },

  // Antioxidants, preservatives and texture
  {
    slug: "tocopherol",
    inciName: "Tocopherol",
    aliases: ["Alpha-Tocopherol"],
    description:
      "An antioxidant from the vitamin E family. It protects both the skin and the oils in a formula from oxidation.",
    functions: ["antioxidant", "skin-conditioning"],
  },
  {
    slug: "tocopheryl-acetate",
    inciName: "Tocopheryl Acetate",
    aliases: ["Vitamin E Acetate", "Alpha-Tocopheryl Acetate"],
    description: "A more stable ester of vitamin E that conditions skin.",
    functions: ["antioxidant", "skin-conditioning"],
  },
  {
    slug: "phenoxyethanol",
    inciName: "Phenoxyethanol",
    aliases: ["2-Phenoxyethanol"],
    description:
      "A common preservative that keeps bacteria from growing in the product.",
    functions: ["preservative"],
  },
  // Chemically an AHA, but without an active class on purpose: labels do not list
  // concentrations, so acids that mostly adjust pH are not classed as actives.
  {
    slug: "citric-acid",
    inciName: "Citric Acid",
    description:
      "An acid that is mostly used in small amounts to adjust the pH of a product.",
    functions: ["buffering"],
  },
  {
    slug: "xanthan-gum",
    inciName: "Xanthan Gum",
    description:
      "A thickener made by fermenting sugar. It gives gels and creams their texture.",
    functions: ["viscosity-controlling", "emulsifying"],
  },

  // Potential irritants
  {
    slug: "sodium-laureth-sulfate",
    inciName: "Sodium Laureth Sulfate",
    aliases: ["SLES", "Sodium Lauryl Ether Sulfate"],
    description:
      "A foaming cleansing agent. It removes oil well but can be drying for sensitive skin.",
    functions: ["cleansing", "emulsifying"],
    isPotentialIrritant: true,
  },
  {
    slug: "alcohol-denat",
    inciName: "Alcohol Denat.",
    commonName: "Denatured alcohol",
    aliases: ["Alcohol Denat"],
    description:
      "Ethanol that makes products feel light and dry quickly. High amounts can dry out or irritate skin.",
    functions: ["solvent", "antimicrobial", "astringent"],
    isPotentialIrritant: true,
  },

  // Fragrance and fragrance allergens
  {
    slug: "fragrance",
    inciName: "Parfum",
    commonName: "Fragrance",
    aliases: [
      "Perfume",
      "Parfum/Fragrance",
      "Fragrance/Parfum",
      "Parfum (Fragrance)",
      "Fragrance (Parfum)",
    ],
    description:
      "A blend of scent ingredients listed under one name, and a common trigger for sensitive skin. In the EU, known fragrance allergens such as limonene and linalool must be named separately above 0.001% in leave-on and 0.01% in rinse-off products, which is why they appear on labels.",
    functions: ["perfuming"],
    isFragrance: true,
  },
  {
    slug: "limonene",
    inciName: "Limonene",
    aliases: ["D-Limonene"],
    description:
      "A citrus-scented component of many essential oils. It is a known fragrance allergen, especially after contact with air.",
    functions: ["perfuming"],
    isFragrance: true,
  },
  {
    slug: "linalool",
    inciName: "Linalool",
    description:
      "A floral-scented component of lavender and other essential oils. It is a known fragrance allergen, especially after contact with air.",
    functions: ["perfuming"],
    isFragrance: true,
  },
];
