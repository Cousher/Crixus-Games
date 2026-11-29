import { useTranslation } from "react-i18next";
import { FaShieldAlt, FaEnvelope } from "react-icons/fa";

interface PolicySubItem {
  title: string;
  content: string;
}

interface PolicySection {
  title: string;
  content: string | PolicySubItem[];
}

const PrivacyPolicy = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  const heading = es ? "Política de Privacidad" : "Privacy Policy";
  const subtitle = es ? "Crixus Games · Casino Social" : "Crixus Games · Social Casino";
  const updated = es ? "Última actualización: 29/11/2026" : "Last updated: 11/29/2026";

  const sections: PolicySection[] = es
    ? [
        {
          title: "1. Información que recopilamos",
          content: [
            {
              title: "1.1 Datos de Cuenta",
              content:
                "Al registrarte recopilamos tu correo electrónico (o perfil verificado de Google), tu nombre de usuario y tu foto de perfil opcional para gestionar tu acceso a la plataforma.",
            },
            {
              title: "1.2 Alias Opcional Privado",
              content:
                "Si elegís cargar un alias bancario o de billetera virtual (CBU/CVU) en tu perfil, ese dato es estrictamente opcional, se almacena en privado solo para tu cuenta y nunca es visible para otros jugadores. Podés editarlo o eliminarlo en cualquier momento.",
            },
            {
              title: "1.3 Datos de Juego",
              content:
                "Almacenamos estadísticas, historial de partidas, inventario virtual, nivel, misiones y clasificaciones para ofrecerte la experiencia completa de casino social con fichas virtuales.",
            },
          ],
        },
        {
          title: "2. Uso de la información",
          content: [
            {
              title: "2.1 Operación y Seguridad",
              content:
                "Usamos estos datos para autenticar tu sesión, balancear el sistema, prevenir fraudes o multicuentas y resolver incidentes técnicos.",
            },
            {
              title: "2.2 Comunicación",
              content:
                "Utilizamos tu correo electrónico únicamente para avisos importantes de cuenta o para responder tus consultas de soporte.",
            },
          ],
        },
        {
          title: "3. Seguridad de los datos",
          content:
            "Aplicamos medidas técnicas y organizativas razonables —cifrado en tránsito (HTTPS), contraseñas hasheadas, cookies HttpOnly y verificación Provably Fair SHA-256— para proteger tu información contra accesos no autorizados.",
        },
        {
          title: "4. Servicios de terceros",
          content:
            "Crixus Games puede utilizar proveedores externos de alojamiento, autenticación con Google o analítica técnica. Cada proveedor externo se rige por su propia política de privacidad.",
        },
        {
          title: "5. Tus derechos y cambios en esta política",
          content:
            "Podés actualizar tus datos, eliminar tu alias opcional desde el perfil o solicitar la baja de tu cuenta escribiendo a soporte@crixus.com.ar. La fecha de vigencia de cualquier actualización siempre figurará en el encabezado de esta página.",
        },
        {
          title: "6. Contacto",
          content:
            "Si tenés preguntas o solicitudes sobre esta Política de Privacidad, escribinos directamente a nuestro equipo de soporte.",
        },
      ]
    : [
        {
          title: "1. Information We Collect",
          content: [
            {
              title: "1.1 Account Information",
              content:
                "When you register, we collect your email address (or verified Google profile), chosen username, and optional avatar to manage your access to the platform.",
            },
            {
              title: "1.2 Optional Private Transfer Alias",
              content:
                "If you choose to save a bank or e-wallet transfer alias (CBU/CVU) in your profile, it is strictly optional, kept private to your account, and never exposed to other players. You may edit or clear it at any time.",
            },
            {
              title: "1.3 Gameplay Data",
              content:
                "We store gameplay statistics, round history, virtual inventory, level progression, missions, and leaderboard rankings to deliver our virtual-chip social casino experience.",
            },
          ],
        },
        {
          title: "2. Use of Information",
          content: [
            {
              title: "2.1 Operations & Security",
              content:
                "We use this data to authenticate sessions, keep gameplay fair, prevent abuse or multi-accounting, and troubleshoot technical issues.",
            },
            {
              title: "2.2 Communication",
              content:
                "We use your email strictly for important account notices or to reply to your support requests.",
            },
          ],
        },
        {
          title: "3. Data Security",
          content:
            "We apply industry-standard safeguards—HTTPS encryption in transit, hashed passwords, HttpOnly session cookies, and SHA-256 Provably Fair verification—to protect stored data from unauthorized access.",
        },
        {
          title: "4. Third-Party Services",
          content:
            "Crixus Games may use third-party hosting, Google authentication, or analytics providers. Each external service operates under its own privacy policy.",
        },
        {
          title: "5. Your Rights & Policy Updates",
          content:
            "You can update your profile, delete your optional transfer alias anytime, or request account removal at soporte@crixus.com.ar. Any updates to this policy will be published here with a new revision date.",
        },
        {
          title: "6. Contact Us",
          content:
            "If you have any questions or requests regarding this Privacy Policy, reach out to our support team anytime.",
        },
      ];

  return (
    <div className="w-full flex justify-center px-3 sm:px-6 py-6 sm:py-10">
      <article className="w-full max-w-[920px] rounded-2xl sm:rounded-3xl border border-[#d4af37]/30 bg-gradient-to-b from-[#17120c] via-[#120e09] to-[#0e0b08] p-5 sm:p-10 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <header className="border-b border-[#d4af37]/20 pb-6 mb-7">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#d4af37]/12 border border-[#d4af37]/35 text-[11px] font-bold uppercase tracking-[0.18em] text-[#ffe9a8] mb-3">
            <FaShieldAlt className="text-[#ffd966]" />
            <span>{subtitle}</span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-[0.06em] gold-text">
            {heading}
          </h1>

          <p className="text-xs sm:text-sm text-[#9c8f73] mt-2 font-medium">{updated}</p>

          <p className="text-sm sm:text-base text-[#e6dcc6] leading-relaxed mt-4">
            {es ? (
              <>
                ¡Bienvenido a <strong className="text-[#ffe9a8]">Crixus Games</strong>! Esta Política de
                Privacidad explica cómo recopilamos, usamos y protegemos tu información cuando jugás en
                nuestro casino social en{" "}
                <a
                  href="https://crixus.com.ar"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#ffd966] underline decoration-[#d4af37]/60 underline-offset-4 hover:text-[#fff2c2] transition-colors"
                >
                  crixus.com.ar
                </a>
                .
              </>
            ) : (
              <>
                Welcome to <strong className="text-[#ffe9a8]">Crixus Games</strong>! This Privacy Policy
                explains how we collect, use, and safeguard your information when playing on our social
                casino at{" "}
                <a
                  href="https://crixus.com.ar"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#ffd966] underline decoration-[#d4af37]/60 underline-offset-4 hover:text-[#fff2c2] transition-colors"
                >
                  crixus.com.ar
                </a>
                .
              </>
            )}
          </p>
        </header>

        {/* Sections */}
        <div className="space-y-6">
          {sections.map((section, idx) => (
            <section
              key={idx}
              className="rounded-2xl border border-[#d4af37]/15 bg-[#100c08]/75 p-4 sm:p-6"
            >
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wide text-[#ffe9a8] mb-3">
                {section.title}
              </h2>

              {Array.isArray(section.content) ? (
                <div className="space-y-3.5 pl-3 border-l-2 border-[#d4af37]/30">
                  {section.content.map((sub, subIdx) => (
                    <div key={subIdx}>
                      <h3 className="text-sm font-bold text-[#f5efe0] mb-1">{sub.title}</h3>
                      <p className="text-sm text-[#d8ccb2] leading-relaxed">{sub.content}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm sm:text-[15px] text-[#d8ccb2] leading-relaxed">
                  {section.content}
                </p>
              )}
            </section>
          ))}
        </div>

        {/* Contact + Acceptance Footer */}
        <footer className="mt-8 pt-6 border-t border-[#d4af37]/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-[#b9a77a] leading-relaxed">
            {es
              ? "Al usar Crixus Games, aceptás los términos descritos en esta Política de Privacidad."
              : "By using Crixus Games, you agree to the terms outlined in this Privacy Policy."}
          </p>

          <a
            href="mailto:soporte@crixus.com.ar"
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d150c] hover:bg-[#2a1f10] border border-[#d4af37]/40 text-xs sm:text-sm font-bold text-[#ffe9a8] transition-colors"
          >
            <FaEnvelope className="text-[#ffd966]" />
            <span>soporte@crixus.com.ar</span>
          </a>
        </footer>
      </article>
    </div>
  );
};

export default PrivacyPolicy;
