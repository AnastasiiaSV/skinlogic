import { createCn } from "cn/config";

// `cn` can't see the theme in globals.css. Without this list it takes
// `text-caption` for a color and drops it when merged with `text-muted-foreground`.
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "page-title",
            "section",
            "body",
            "reading",
            "caption",
            "field",
          ],
        },
      ],
    },
  },
});
