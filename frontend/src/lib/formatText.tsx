import React from "react";

/**
 * Converts Markdown bold (**text**) into actual <strong> elements so users
 * never see raw double asterisks (**...**) in AI responses or feedback.
 */
export function renderBoldText(text: string): React.ReactNode {
  if (!text || !text.includes("**")) return text;
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#1D1D1F]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part.replace(/\*\*/g, "")}</React.Fragment>;
  });
}
