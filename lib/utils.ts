import { createCn } from "cn/config"

/**
 * cn, taught the AIA Foundations utilities so merges keep them: without this,
 * `text-heading-xsmall` reads as a colour and loses to `text-heading`.
 */
export const cn = createCn({
  extend: {
    theme: {
      text: [
        "heading-xxlarge",
        "heading-xlarge",
        "heading-large",
        "heading-medium",
        "heading-small",
        "heading-xsmall",
        "heading-xxsmall",
        "body-large",
        "body-medium",
        "body-medium-strong",
        "body-small",
        "body-small-strong",
        "label-medium",
        "label-small",
        "metric-large",
        "metric-medium",
        "metric-small",
        "code",
      ],
      shadow: [
        "raised",
        "overlay",
        "overflow",
        "focus-ring",
        "focus-field",
        "control-raised",
        "control-glow",
        "control-pressed",
      ],
      spacing: [
        "control-small",
        "control-medium",
        "control-large",
        "row",
        "row-header",
        "cell",
        "control-inline",
        "page",
        "stack",
        "top-bar",
      ],
    },
  },
})
