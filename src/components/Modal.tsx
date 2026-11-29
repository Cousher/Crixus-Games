import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { IoMdClose } from "react-icons/io";

interface ModalProps {
  children: JSX.Element;
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  width?: string;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const Modal: React.FC<ModalProps> = ({ children, open, setOpen, width = "600px" }) => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Focus dialog container or first focusable control on open
    const focusTimer = window.setTimeout(() => {
      const container = dialogRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, [open, setOpen]);

  if (!open) return null;

  const handleClose = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      setOpen(false);
    }
  };

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-black/75 md:backdrop-blur-sm z-[999] p-3 sm:p-4"
      id="wrapped"
      role="dialog"
      aria-modal="true"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="max-h-[90vh] w-full flex flex-col overflow-y-auto rounded-2xl border border-[#d4af37]/40 bg-gradient-to-b from-[#1f1912] via-[#15110c] to-[#0f0c08] shadow-[0_30px_80px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,233,168,0.12)] relative outline-none"
        style={{ maxWidth: width }}
      >
        {/* Top Imperial Accent Hairline */}
        <div className="w-full h-[2px] bg-gradient-to-r from-transparent via-[#d4af37]/80 to-transparent shrink-0" />

        {/* Close Button (40x40 touch target) */}
        <button
          type="button"
          className="absolute top-3 right-3 z-10 w-10 h-10 p-0 rounded-full bg-[#130f0a] border border-[#d4af37]/35 text-[#c8bba0] hover:text-[#ffe9a8] hover:border-[#ffd966] flex items-center justify-center transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#ffd966]"
          onClick={() => setOpen(false)}
          aria-label={es ? "Cerrar ventana" : "Close dialog"}
        >
          <IoMdClose className="w-5 h-5 shrink-0" />
        </button>

        {/* Modal Content */}
        <div className="p-5 sm:p-6 text-[#f5ead4]">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Modal;
