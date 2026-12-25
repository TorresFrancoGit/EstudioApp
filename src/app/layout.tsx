import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EstudioApp — Gestor Personal de Materias con Gemini',
  description:
    'Organizá bibliografía (PDF, PPTX, DOCX, ZIP) por unidades, generá integradores fieles, mapas conceptuales interactivos, hoja de ruta oral y estudiá con tutor Gemini.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
