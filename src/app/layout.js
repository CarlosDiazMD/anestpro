import './globals.css';
import Providers from './providers';

export const metadata = {
  title: 'AnestPro - Programación de Turnos',
  description: 'Sistema de gestión de turnos para anestesiólogos',
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
