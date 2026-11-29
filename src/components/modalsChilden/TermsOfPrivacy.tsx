import { useTranslation } from "react-i18next";

const Row = ({ title, content }: { title: string; content: string }) => (
  <div className="rounded-xl bg-[#110d09] border border-[#2f2518] p-3.5">
    <span className="font-black text-[#ffe9a8]">{title}: </span>
    <span className="text-[#d8ccb2] leading-relaxed">{content}</span>
  </div>
);

const TermsOfPrivacy = () => {
  const { i18n } = useTranslation();
  const es = (i18n.language || "es").startsWith("es");

  const heading = es ? "Política de Privacidad de Crixus Games" : "Crixus Games Privacy Policy";
  const updated = es ? "Última actualización: 29/11/2026" : "Last updated: 11/29/2026";
  const intro = es
    ? "¡Bienvenido a Crixus Games! Esta Política de Privacidad explica qué datos recopilamos, cómo los usamos y cómo los protegemos cuando jugás en crixus.com.ar."
    : "Welcome to Crixus Games! This Privacy Policy explains what data we collect, how we use it, and how we protect it when you play at crixus.com.ar.";

  const rows = es
    ? [
        {
          title: "1. Información que recopilamos",
          content:
            "Recopilamos únicamente los datos necesarios para tu cuenta: correo electrónico (o inicio de sesión con Google), nombre de usuario, foto de perfil y estadísticas de juego (inventario virtual, nivel y partidas). Si decidís cargar de forma opcional tu alias de transferencia (CBU/CVU) en tu perfil, se guarda en modo estrictamente privado y nunca se muestra a otros jugadores.",
        },
        {
          title: "2. Uso de la información",
          content:
            "Usamos tus datos para autenticar tu cuenta, guardar tu progreso, prevenir abusos y mejorar la plataforma. Tu correo solo se utiliza para avisos importantes de cuenta o responder consultas de soporte.",
        },
        {
          title: "3. Seguridad de los datos",
          content:
            "Protegemos tu información con cifrado en tránsito (HTTPS), contraseñas hasheadas, cookies HttpOnly de sesión y verificación Provably Fair SHA-256 en las partidas.",
        },
        {
          title: "4. Servicios de terceros",
          content:
            "Utilizamos proveedores externos para infraestructura, autenticación con Google y analítica técnica. Cada proveedor opera bajo su propia política de privacidad.",
        },
        {
          title: "5. Cambios y eliminación de datos",
          content:
            "Podés borrar tu alias opcional en cualquier momento desde tu perfil o solicitar la eliminación de tu cuenta escribiendo a soporte@crixus.com.ar. Cualquier cambio a esta política se publicará con su fecha actualizada.",
        },
      ]
    : [
        {
          title: "1. Information we collect",
          content:
            "We collect only the minimum data required to run your account: email address (or Google sign-in), username, profile picture, and gameplay activity (virtual inventory, level, and rounds). If you voluntarily save a transfer alias (CBU/CVU) in your profile, it is stored privately and never shown to other players.",
        },
        {
          title: "2. How we use your data",
          content:
            "We use your information to authenticate your session, save game progress, prevent abuse, and improve the platform. Your email is used strictly for essential account notices or support replies.",
        },
        {
          title: "3. Data security",
          content:
            "We safeguard stored data using HTTPS encryption in transit, hashed passwords, HttpOnly session cookies, and SHA-256 Provably Fair round verification.",
        },
        {
          title: "4. Third-party services",
          content:
            "We rely on third-party providers for hosting, Google sign-in, and technical analytics. Each service operates under its own privacy policy.",
        },
        {
          title: "5. Updates & data deletion",
          content:
            "You can clear your optional transfer alias anytime from your profile or request account deletion by emailing soporte@crixus.com.ar. Updates to this policy will always display the latest revision date.",
        },
      ];

  return (
    <div className="flex flex-col gap-3 text-sm text-white">
      <h2 className="font-display font-black text-xl uppercase tracking-wider gold-text">
        {heading}
      </h2>
      <span className="text-xs text-[#9c8f73] italic -mt-2">{updated}</span>
      <p className="text-xs sm:text-sm text-[#c8bba0] leading-relaxed">{intro}</p>
      {rows.map((s, i) => (
        <Row key={i} title={s.title} content={s.content} />
      ))}
      <p className="text-xs text-[#b9a77a] pt-1">
        {es
          ? "Al usar Crixus Games, aceptás los términos de esta Política de Privacidad."
          : "By using Crixus Games, you agree to the terms outlined in this Privacy Policy."}
      </p>
    </div>
  );
};

export default TermsOfPrivacy;
