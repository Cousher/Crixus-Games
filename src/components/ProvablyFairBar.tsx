import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FaShieldAlt, FaCopy, FaCheck, FaCheckCircle, FaExclamationTriangle } from "react-icons/fa";

export interface ProvablyFairBarProps {
  hash?: string | null;
  serverSeed?: string | null;
  clientSeed?: string | null;
  seedLabel?: string;
  title?: string;
  compact?: boolean;
  className?: string;
}

export async function computeSha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API unavailable");
  }
  const encoded = new TextEncoder().encode(input);
  const digest = await subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const ProvablyFairBar: React.FC<ProvablyFairBarProps> = ({
  hash,
  serverSeed,
  clientSeed,
  seedLabel,
  title = "Provably Fair SHA-256",
  compact = false,
  className = "",
}) => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [verifyState, setVerifyState] = useState<"idle" | "checking" | "valid" | "mismatch" | "error">("idle");
  const [computedHex, setComputedHex] = useState<string | null>(null);

  useEffect(() => {
    setVerifyState("idle");
    setComputedHex(null);
  }, [hash, serverSeed]);

  if (!hash && !serverSeed) return null;

  const copyValue = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    });
  };

  const handleVerify = async () => {
    if (!hash || !serverSeed) return;
    setVerifyState("checking");
    try {
      const digest = await computeSha256Hex(serverSeed);
      setComputedHex(digest);
      setVerifyState(digest.toLowerCase() === hash.toLowerCase() ? "valid" : "mismatch");
    } catch {
      setVerifyState("error");
    }
  };

  const canVerify = Boolean(hash && serverSeed);

  return (
    <div
      className={`rounded-xl border border-[#3a2d1b] bg-[#0e0b08]/95 ${
        compact ? "p-3 flex flex-col gap-2" : "px-3.5 py-2.5 flex flex-col gap-2"
      } text-[11px] ${className}`}
    >
      <div
        className={`flex ${
          compact ? "flex-col gap-1.5" : "flex-wrap items-center justify-between gap-2"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[#ffd966] font-bold">
            <FaShieldAlt className="text-[#d4af37] shrink-0" />
            <span>{title}</span>
          </div>

          {canVerify && compact && (
            <button
              type="button"
              onClick={handleVerify}
              disabled={verifyState === "checking"}
              className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd966] ${
                verifyState === "valid"
                  ? "bg-emerald-950/80 border-emerald-400/60 text-emerald-300"
                  : verifyState === "mismatch"
                  ? "bg-red-950/80 border-red-400/60 text-red-300"
                  : "bg-[#1c150c] hover:bg-[#2a1f10] border-[#d4af37]/45 text-[#ffe9a8]"
              }`}
            >
              {verifyState === "valid"
                ? es
                  ? "✓ Verificado"
                  : "✓ Verified"
                : verifyState === "mismatch"
                ? es
                  ? "No coincide"
                  : "Mismatch"
                : es
                ? "Verificar"
                : "Verify"}
            </button>
          )}
        </div>

        <div
          className={`flex ${
            compact ? "flex-col gap-1.5" : "flex-wrap items-center gap-x-3 gap-y-1.5"
          } font-mono text-[#c8bba0]`}
        >
          {hash && (
            <button
              type="button"
              onClick={() => copyValue("hash", hash)}
              aria-label={es ? "Copiar hash SHA-256" : "Copy SHA-256 hash"}
              className={`inline-flex items-center ${
                compact ? "justify-between w-full" : "gap-1.5"
              } hover:text-[#ffe9a8] transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd966] rounded`}
            >
              <span className="truncate">
                Hash: <span className="text-[#e6dcc6]">{hash.slice(0, compact ? 14 : 16)}…</span>
              </span>
              {copiedKey === "hash" ? (
                <FaCheck className="text-emerald-400 shrink-0" />
              ) : (
                <FaCopy className="text-[#9b8d6f] shrink-0" />
              )}
            </button>
          )}

          {serverSeed && (
            <button
              type="button"
              onClick={() => copyValue("seed", serverSeed)}
              aria-label={es ? "Copiar server seed" : "Copy server seed"}
              className={`inline-flex items-center ${
                compact ? "justify-between w-full" : "gap-1.5"
              } hover:text-[#ffe9a8] transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd966] rounded`}
            >
              <span className="truncate">
                {seedLabel || "Seed"}:{" "}
                <span className="text-emerald-300/95">{serverSeed.slice(0, compact ? 12 : 14)}…</span>
              </span>
              {copiedKey === "seed" ? (
                <FaCheck className="text-emerald-400 shrink-0" />
              ) : (
                <FaCopy className="text-[#9b8d6f] shrink-0" />
              )}
            </button>
          )}

          {clientSeed && !compact && (
            <button
              type="button"
              onClick={() => copyValue("client", clientSeed)}
              aria-label={es ? "Copiar client seed" : "Copy client seed"}
              className="inline-flex items-center gap-1.5 hover:text-[#ffe9a8] transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd966] rounded"
            >
              <span>
                Client: <span className="text-[#e6dcc6]">{clientSeed.slice(0, 10)}</span>
              </span>
              {copiedKey === "client" ? (
                <FaCheck className="text-emerald-400 shrink-0" />
              ) : (
                <FaCopy className="text-[#9b8d6f] shrink-0" />
              )}
            </button>
          )}

          {canVerify && !compact && (
            <button
              type="button"
              onClick={handleVerify}
              disabled={verifyState === "checking"}
              className={`px-2.5 py-1 rounded-lg border font-sans text-[10px] font-black uppercase tracking-wider transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd966] ${
                verifyState === "valid"
                  ? "bg-emerald-950/80 border-emerald-400/60 text-emerald-300"
                  : verifyState === "mismatch"
                  ? "bg-red-950/80 border-red-400/60 text-red-300"
                  : "bg-[#1c150c] hover:bg-[#2a1f10] border-[#d4af37]/45 text-[#ffe9a8]"
              }`}
            >
              {verifyState === "valid"
                ? es
                  ? "✓ SHA-256 Válido"
                  : "✓ SHA-256 Valid"
                : verifyState === "mismatch"
                ? es
                  ? "No coincide"
                  : "Mismatch"
                : es
                ? "Verificar SHA-256"
                : "Verify SHA-256"}
            </button>
          )}
        </div>
      </div>

      {/* Live Browser Cryptographic Verification Feedback */}
      {verifyState === "valid" && computedHex && (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-950/50 border border-emerald-500/40 px-2.5 py-1.5 text-[11px] text-emerald-200">
          <FaCheckCircle className="text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold leading-snug">
              {es
                ? "Verificado en tu navegador: SHA-256(Seed) coincide exactamente con el Hash."
                : "Browser-verified: SHA-256(Seed) matches the published Hash."}
            </p>
            <p className="font-mono text-[10px] text-emerald-300/80 truncate mt-0.5">{computedHex}</p>
          </div>
        </div>
      )}

      {(verifyState === "mismatch" || verifyState === "error") && (
        <div className="flex items-center gap-2 rounded-lg bg-red-950/50 border border-red-500/40 px-2.5 py-1.5 text-[11px] text-red-200">
          <FaExclamationTriangle className="text-red-400 shrink-0" />
          <span>
            {verifyState === "mismatch"
              ? es
                ? "El hash calculado no coincide con el hash publicado."
                : "Computed hash does not match the published hash."
              : es
              ? "No se pudo ejecutar Web Crypto en este navegador."
              : "Web Crypto API is unavailable in this browser."}
          </span>
        </div>
      )}
    </div>
  );
};

export default ProvablyFairBar;
