// Names that people use for several ingredients, in normalized form. None of them
// may be an alias, even if only one ingredient in the seed claims it: matching
// "vitamin e" to tocopherol would be a guess.
export const ambiguousNames: ReadonlySet<string> = new Set([
  "vitamin a",
  "vitamin b3",
  "vitamin b5",
  "vitamin c",
  "vitamin e",
  "aha",
  "bha", // beta hydroxy acid, but also butylated hydroxyanisole
  "pha",
  "retinoid",
  "ceramide",
  "ceramides",
  "copper peptide",
  "copper peptides",
]);
