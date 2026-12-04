import { useEffect, useId, useRef, type ReactNode } from "react";
import WorkspaceIcon from "./WorkspaceIcon";

export default function WorkspaceDialog({ title, children, onClose, busy = false, wide = false }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={titleId}
      className={`ws-dialog w-[calc(100vw-2rem)] ${wide ? "max-w-2xl" : "max-w-md"}`}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div className="p-4 sm:p-6">
        <header className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="ws-heading min-w-0 wrap-anywhere">{title}</h2>
          <button type="button" className="ws-icon-button" disabled={busy} onClick={onClose} aria-label="Close dialog">
            <WorkspaceIcon name="close" size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
