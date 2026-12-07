/** @type {import("prettier").Config & import("prettier-plugin-tailwindcss").PluginOptions} */
const prettierConfig = {
  plugins: ["prettier-plugin-tailwindcss"],
  tailwindStylesheet: "./app/globals.css",
  tailwindFunctions: ["cn", "cva"],
};

export default prettierConfig;
