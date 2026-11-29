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
  const updated = es ? "Última actualización: 14/06/2026" : "Last Updated: 06/14/2026";

  const sections: PolicySection[] = es
    ? [
        {
          title: "1. Información que recopilamos",
          content: [
            {
              title: "1.1 Información Personal",
              content:
                "No recopilamos información que te identifique personalmente, como nombres reales, domicilios o datos bancarios, ya que Crixus Games es un casino social que no involucra transacciones con dinero real.",
            },
            {
              title: "1.2 Datos de Juego",
              content:
                "Podemos recopilar y almacenar datos relacionados con tu actividad dentro de la plataforma (estadísticas, partidas, inventario virtual y progreso de nivel) para mejorar tu experiencia.",
            },
          ],
        },
        {
          title: "2. Uso de la información",
          content: [
            {
              title: "2.1 Optimización",
              content:
                "Usamos los datos de juego para optimizar el rendimiento, balancear las funciones, prevenir abusos y resolver incidentes técnicos.",
            },
            {
              title: "2.2 Comunicación",
              content:
                "Si nos proporcionás un correo electrónico de forma voluntaria, podemos utilizarlo únicamente para avisos importantes de cuenta o responder tus consultas.",
            },
          ],
        },
        {
          title: "3. Seguridad de los datos",
          content:
            "Aplicamos medidas técnicas y organizativas razonables (cifrado en tránsito, tokens de sesión y verificación Provably Fair) para proteger la información almacenada y prevenir accesos no autorizados.",
        },
        {
          title: "4. Servicios de terceros",
          content:
            "Crixus Games puede utilizar proveedores de infraestructura, alojamiento o analítica técnica. Cada servicio externo se rige por su propia política de privacidad.",
        },
        {
          title: "5. Cambios en esta política",
          content:
            "Esta política puede actualizarse periódicamente para reflejar mejoras o cambios legales. La fecha de vigencia siempre se mostrará en el encabezado de esta página.",
        },
        {
          title: "6. Contacto",
          content:
            "Si tenés preguntas o solicitudes sobre esta Política de Privacidad, podés escribirnos directamente a nuestro equipo de soporte.",
        },
      ]
    : [
        {
          title: "1. Information We Collect",
          content: [
            {
              title: "1.1 Personal Information",
              content:
                "We do not collect personally identifiable information such as real names, street addresses, or banking details, as Crixus Games is a social casino that involves no real-money transactions.",
            },
            {
              title: "1.2 Gameplay Data",
              content:
                "We may collect and store gameplay-related data—including statistics, rounds, virtual inventory, and level progression—to enhance your experience and improve our services.",
            },
          ],
        },
        {
          title: "2. Use of Information",
          content: [
            {
              title: "2.1 Gameplay Optimization",
              content:
                "We use collected gameplay data to optimize performance, deliver better features, prevent abuse, and troubleshoot technical issues.",
            },
            {
              title: "2.2 Communication",
              content:
                "If you voluntarily provide an email address, we may use it strictly for important account notices or to respond to your support inquiries.",
            },
          ],
        },
        {
          title: "3. Data Security",
          content:
            "We take reasonable technical and organizational measures—including encrypted transport, secure session tokens, and Provably Fair verification—to safeguard stored data from unauthorized access.",
        },
        {
          title: "4. Third-Party Services",
          content:
            "Crixus Games may utilize third-party hosting, infrastructure, or analytics providers. Those services operate under their own privacy policies.",
        },
        {
          title: "5. Changes to Privacy Policy",
          content:
            "This policy may be updated periodically. Any updates will be published on this page with an updated revision date at the top.",
        },
        {
          title: "6. Contact Us",
          content:
            "If you have any questions or concerns regarding this Privacy Policy, reach out to our support team anytime.",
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
              ? "Al utilizar Crixus Games, aceptás los términos descritos en esta Política de Privacidad."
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
