"use client";

import { useState } from "react";

export interface FaqItem {
  question: string;
  answer: string;
}

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-2.5">
      {items.map((item, i) => {
        const isOpen = openIndex === i;
        return (
          <div
            key={item.question}
            className="rounded-xl border border-card-border bg-card/70 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : i)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <span className="text-sm sm:text-base font-semibold text-foreground">
                {item.question}
              </span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 12 12"
                className={`shrink-0 text-muted transition-transform duration-200 ${
                  isOpen ? "rotate-180" : ""
                }`}
              >
                <path
                  d="M3 4.5l3 3 3-3"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <div
              className={`px-5 pb-4 pt-0 text-sm text-muted leading-relaxed border-t border-white/[0.05] ${
                isOpen ? "block" : "hidden"
              }`}
            >
              <p className="pt-3">{item.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
