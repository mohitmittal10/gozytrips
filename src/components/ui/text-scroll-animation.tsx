"use client";

import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type CharacterProps = {
  char: string;
  index: number;
  totalChars: number;
  centerIndex: number;
  scrollYProgress: MotionValue<number>;
  isHighlighted?: boolean;
};

const CharacterV1 = ({
  char,
  index,
  totalChars,
  centerIndex,
  scrollYProgress,
  isHighlighted = false,
}: CharacterProps) => {
  const isSpace = char === " ";
  const distanceFromCenter = index - centerIndex;

  const x = useTransform(scrollYProgress, [0, 0.45], [distanceFromCenter * 35, 0]);
  const rotateX = useTransform(
    scrollYProgress,
    [0, 0.45],
    [distanceFromCenter * 28, 0]
  );

  // Smoothly interpolate hue from 18deg (Deep Orange) to 48deg (Bright Gold Yellow) across the word
  const progressRatio = totalChars > 1 ? index / (totalChars - 1) : 0;
  const hue = 18 + progressRatio * 30;
  const colorStyle = isHighlighted
    ? {
        color: `hsl(${hue}, 96%, 54%)`,
        textShadow: "0 0 18px rgba(249, 115, 22, 0.35)",
      }
    : undefined;

  return (
    <motion.span
      className={cn(
        "inline-block font-black",
        !isHighlighted && "text-slate-900 dark:text-white",
        isSpace && "w-3 sm:w-4"
      )}
      style={{ x, rotateX, ...colorStyle }}
    >
      {char}
    </motion.span>
  );
};

function ScrollWord({
  word,
  index,
  centerIndex,
  scrollYProgress,
  isHighlighted,
}: {
  word: string;
  index: number;
  centerIndex: number;
  scrollYProgress: MotionValue<number>;
  isHighlighted?: boolean;
}) {
  const dist = index - centerIndex;
  const x = useTransform(scrollYProgress, [0, 0.45], [dist * 26, 0]);
  const rotateX = useTransform(scrollYProgress, [0, 0.45], [dist * 22, 0]);

  return (
    <motion.span
      className={cn(
        "inline-block mx-[0.14em] font-black",
        !isHighlighted && "text-slate-900 dark:text-white"
      )}
      style={{
        x,
        rotateX,
        ...(isHighlighted
          ? {
              backgroundImage:
                "linear-gradient(90deg, hsl(18, 96%, 54%), hsl(48, 96%, 54%))",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }
          : undefined),
      }}
    >
      {word}
    </motion.span>
  );
}

interface Skiper31Props {
  customText?: string;
  lines?: { text: string; isHighlighted?: boolean }[];
  className?: string;
}

const Skiper31 = ({
  customText = "JUST ONE CLOSED CLIENT REPAYS\nWANDERLABS",
  lines,
  className,
}: Skiper31Props) => {
  const targetRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<"word" | "char" | "static">("word");

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mqDesktop = window.matchMedia("(min-width: 768px)");
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (mqMotion.matches) setMode("static");
      else if (mqDesktop.matches) setMode("char");
      else setMode("word");
    };
    sync();
    mqDesktop.addEventListener?.("change", sync);
    mqMotion.addEventListener?.("change", sync);
    return () => {
      mqDesktop.removeEventListener?.("change", sync);
      mqMotion.removeEventListener?.("change", sync);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ["start end", "end start"],
  });

  const parsedLines =
    lines ||
    (customText
      ? customText.split("\n").map((lineText, idx) => ({
          text: lineText,
          isHighlighted: idx > 0 || lineText.toUpperCase().includes("WANDERLABS"),
        }))
      : []);

  return (
    <div
      ref={targetRef}
      className={cn(
        "relative flex h-[45vh] min-h-[260px] w-full items-center justify-center overflow-hidden my-0 py-0",
        className
      )}
    >
      <div className="w-full max-w-6xl text-center px-4 flex flex-col items-center justify-center gap-1 sm:gap-3">
        {parsedLines.map((lineObj, lineIdx) => {
          const words = lineObj.text.split(" ");

          if (mode === "static") {
            return (
              <div
                key={lineIdx}
                className={cn(
                  "font-headline w-full text-center text-2xl sm:text-5xl md:text-6xl font-black uppercase tracking-tighter leading-tight",
                  lineObj.isHighlighted
                    ? "text-orange-500"
                    : "text-slate-900 dark:text-white"
                )}
              >
                {lineObj.text}
              </div>
            );
          }

          if (mode === "word") {
            const centerWordIdx = (words.length - 1) / 2;
            return (
              <div
                key={lineIdx}
                className="font-headline w-full text-center text-2xl sm:text-5xl md:text-6xl font-black uppercase tracking-tighter leading-tight"
                style={{ perspective: "500px" }}
              >
                {words.map((word, wIdx) => (
                  <ScrollWord
                    key={wIdx}
                    word={word}
                    index={wIdx}
                    centerIndex={centerWordIdx}
                    scrollYProgress={scrollYProgress}
                    isHighlighted={lineObj.isHighlighted}
                  />
                ))}
              </div>
            );
          }

          const totalChars = lineObj.text.length;
          const centerIndex = Math.floor(totalChars / 2);
          let runningIndex = 0;

          return (
            <div
              key={lineIdx}
              className="font-headline w-full text-center text-2xl sm:text-5xl md:text-6xl font-black uppercase tracking-tighter leading-tight"
              style={{ perspective: "500px" }}
            >
              {words.map((word, wIdx) => {
                const startIdx = runningIndex;
                runningIndex += word.length + 1;
                return (
                  <React.Fragment key={wIdx}>
                    <span className="inline-block whitespace-nowrap">
                      {word.split("").map((char, cIdx) => (
                        <CharacterV1
                          key={startIdx + cIdx}
                          char={char}
                          index={startIdx + cIdx}
                          totalChars={totalChars}
                          centerIndex={centerIndex}
                          scrollYProgress={scrollYProgress}
                          isHighlighted={lineObj.isHighlighted}
                        />
                      ))}
                    </span>
                    {wIdx < words.length - 1 && (
                      <CharacterV1
                        key={`sp-${startIdx + word.length}`}
                        char=" "
                        index={startIdx + word.length}
                        totalChars={totalChars}
                        centerIndex={centerIndex}
                        scrollYProgress={scrollYProgress}
                        isHighlighted={lineObj.isHighlighted}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export { CharacterV1, Skiper31 };
