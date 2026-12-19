import React, { useEffect, useState } from "react";

interface EncryptedTextProps {
  text: string;
  triggerKey?: string | number | boolean;
  durationMs?: number;
  className?: string;
}

const CIPHER_GLYPHS = "0123456789abcdef·x";

/**
 * 21st.dev-inspired Encrypted Text Decoder.
 * Scrambles confidential plaintext from hex cipher glyphs left-to-right over ~420ms
 * whenever `triggerKey` or `text` changes, with tabular-nums and reduced-motion support.
 */
export const EncryptedText: React.FC<EncryptedTextProps> = ({
  text,
  triggerKey,
  durationMs = 420,
  className = "",
}) => {
  const [display, setDisplay] = useState<string>(text);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplay(text);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const targetLen = text.length;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const revealedCount = Math.floor(progress * targetLen);

      let next = "";
      for (let i = 0; i < targetLen; i++) {
        const ch = text[i];
        if (i < revealedCount || ch === " " || ch === "," || ch === "." || ch === "$") {
          next += ch;
        } else {
          const glyphIdx = Math.floor((now * 0.08 + i * 7) % CIPHER_GLYPHS.length);
          next += CIPHER_GLYPHS[glyphIdx];
        }
      }

      setDisplay(next);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(text);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [text, triggerKey, durationMs]);

  return <span className={`tabular-nums ${className}`}>{display}</span>;
};
