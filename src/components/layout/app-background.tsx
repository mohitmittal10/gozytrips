"use client";

import React from "react";
import { usePathname } from "next/navigation";

export const AppBackground = () => {
  const pathname = usePathname();

  // The home page renders its own opaque backdrop, so skip painting hidden layers behind it.
  if (pathname === "/") {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[-1] pointer-events-none overflow-hidden bg-[#EFECE5] dark:bg-[#030507] transition-colors duration-300"
    >
      {/* Top Left Glow — pure radial gradient avoids expensive full-viewport blur filters */}
      <div
        className="absolute -top-[18%] -left-[14%] w-[58%] h-[58%] dark:hidden"
        style={{
          background:
            "radial-gradient(circle, rgba(168, 85, 247, 0.14) 0%, rgba(168, 85, 247, 0) 68%)",
        }}
      />
      <div
        className="hidden dark:block absolute -top-[18%] -left-[14%] w-[58%] h-[58%]"
        style={{
          background:
            "radial-gradient(circle, rgba(168, 85, 247, 0.10) 0%, rgba(168, 85, 247, 0) 68%)",
        }}
      />

      {/* Bottom Right Glow */}
      <div
        className="absolute -bottom-[18%] -right-[14%] w-[58%] h-[58%] dark:hidden"
        style={{
          background:
            "radial-gradient(circle, rgba(255, 92, 51, 0.14) 0%, rgba(255, 92, 51, 0) 68%)",
        }}
      />
      <div
        className="hidden dark:block absolute -bottom-[18%] -right-[14%] w-[58%] h-[58%]"
        style={{
          background:
            "radial-gradient(circle, rgba(255, 92, 51, 0.09) 0%, rgba(255, 92, 51, 0) 68%)",
        }}
      />

      {/* Center Subtle Glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80%] h-[80%] dark:hidden"
        style={{
          background:
            "radial-gradient(circle, rgba(99, 102, 241, 0.06) 0%, rgba(99, 102, 241, 0) 65%)",
        }}
      />
      <div
        className="hidden dark:block absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80%] h-[80%]"
        style={{
          background:
            "radial-gradient(circle, rgba(99, 102, 241, 0.04) 0%, rgba(99, 102, 241, 0) 65%)",
        }}
      />
    </div>
  );
};
