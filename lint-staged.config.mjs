const lintAndFormat = ["eslint --fix --max-warnings=0", "prettier --write"];

/** @type {import("lint-staged").Configuration} */
const lintStagedConfig = {
  // A function drops the staged file names: given files, tsc ignores tsconfig.json.
  "*.{ts,tsx,mts}": [...lintAndFormat, () => "pnpm typecheck"],
  "*.{js,mjs}": lintAndFormat,
  "*.{json,css,yml,yaml}": "prettier --write",
};

export default lintStagedConfig;
