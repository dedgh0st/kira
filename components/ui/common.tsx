import { useReveal } from "./motion";
import { useId, useLayoutEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./button";
export function Brand() {
  return (
    <div className="brand">
      <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="currentColor">
        <path d="M2 3h7v26H2zm10 11L22 3h9L18 16l13 13h-9L12 18z" />
      </svg>
      Kira
    </div>
  );
}
export function Modal({
  title,
  className,
  close,
  children,
}: {
  title: string;
  className?: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useReveal<HTMLDialogElement>(title);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [ref]);
  return (
    <dialog
      className={className}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="row spread mb-5">
        <h2>{title}</h2>
        <Button variant="ghost" size="icon" title="Close" onClick={close}>
          <X />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
export function Field({
  name,
  value,
  update,
  reviewKey,
  rows,
  placeholder,
}: {
  name: string;
  value: string;
  update: (v: string) => void;
  reviewKey?: string;
  rows?: number;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <label htmlFor={id}>
      {name}
      {rows ? (
        <textarea
          data-review={reviewKey}
          id={id}
          rows={rows}
          value={value}
          placeholder={placeholder}
          onChange={(e) => update(e.target.value)}
        />
      ) : (
        <input
          data-review={reviewKey}
          id={id}
          value={value}
          placeholder={placeholder}
          onChange={(e) => update(e.target.value)}
        />
      )}
    </label>
  );
}
