"use client";

import { useState, useRef, useEffect, useCallback } from "react";

interface GuessInputProps {
  packId?: string;
  disabled: boolean;
  submitting?: boolean;
  onSubmit: (guess: string) => void;
  submitRef?: React.MutableRefObject<(() => void) | null>;
  feedbackMessage?: string | null;
  feedbackType?: "error" | "info" | null;
  didYouMean?: string | null;
  onAcceptDidYouMean?: () => void;
  onDismissDidYouMean?: () => void;
  underlineStyle?: boolean;
  flashError?: boolean;
}

export function GuessInput({
  disabled,
  submitting,
  onSubmit,
  submitRef,
  feedbackMessage,
  feedbackType,
  didYouMean,
  onAcceptDidYouMean,
  onDismissDidYouMean,
  underlineStyle,
  flashError,
}: GuessInputProps) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!disabled) inputRef.current?.focus({ preventScroll: true });
  }, [disabled]);

  useEffect(() => {
    if (!disabled) {
      setValue("");
    }
  }, [disabled]);

  const submit = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || disabled || submitting) return;
      onSubmit(trimmed);
      setValue("");
      inputRef.current?.focus({ preventScroll: true });
    },
    [disabled, submitting, onSubmit]
  );

  const handleSubmitAction = useCallback(() => {
    if (value.trim().length === 0 && didYouMean && onAcceptDidYouMean) {
      onAcceptDidYouMean();
      return;
    }
    submit(value);
  }, [value, didYouMean, onAcceptDidYouMean, submit]);

  useEffect(() => {
    if (!submitRef) return;
    submitRef.current = handleSubmitAction;
    return () => {
      submitRef.current = null;
    };
  }, [submitRef, handleSubmitAction]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmitAction();
    } else if (e.key === "Escape" && didYouMean && onDismissDidYouMean) {
      e.preventDefault();
      onDismissDidYouMean();
    }
  };

  const inputClass = underlineStyle
    ? `w-full border-0 border-b-2 bg-transparent px-0 py-3 text-xl text-foreground placeholder:text-dim focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 ${
        flashError
          ? "border-error focus:border-error"
          : didYouMean
            ? "border-accent focus:border-accent"
            : "border-card-border focus:border-accent"
      }`
    : `w-full rounded-lg border bg-card px-4 py-3 text-foreground placeholder:text-dim focus:outline-none focus:ring-1 disabled:opacity-40 disabled:cursor-not-allowed text-base transition-colors duration-200 ${
        flashError
          ? "border-error focus:border-error focus:ring-error/50"
          : "border-card-border focus:border-accent-secondary focus:ring-accent-secondary/50"
      }`;

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (didYouMean && onDismissDidYouMean) {
            onDismissDidYouMean();
          }
        }}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={disabled ? "" : "Type your answer..."}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        enterKeyHint="send"
        inputMode="text"
        spellCheck={false}
        className={inputClass}
      />

      {didYouMean && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm">
          <span className="text-muted">
            Did you mean{" "}
            <strong className="font-semibold text-foreground">{didYouMean}</strong>?
          </span>
          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => onAcceptDidYouMean?.()}
              className="rounded-md bg-accent px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1a1400] hover:brightness-110 transition cursor-pointer"
            >
              Yes ↵
            </button>
            <button
              type="button"
              onClick={() => {
                onDismissDidYouMean?.();
                inputRef.current?.focus();
              }}
              className="rounded-md border border-card-border px-2.5 py-1 text-xs font-medium text-muted hover:text-foreground hover:border-muted transition cursor-pointer"
            >
              No
            </button>
          </div>
        </div>
      )}

      {!didYouMean && feedbackMessage && (
        <p className={`mt-1.5 text-sm ${feedbackType === "error" ? "text-error" : "text-muted"}`}>
          {feedbackMessage}
        </p>
      )}
    </div>
  );
}
