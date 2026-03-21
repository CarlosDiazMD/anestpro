# Guardiana - Sistema de Programación de Turnos

🏥 Sistema de gestión de turnos para anestesiólogos.

## Funcionalidades

- **Asignación automática** de turnos basada en disponibilidad declarada
- **Dashboard** con resumen diario y semanal
- **Calendario visual** tipo grilla (similar a la hoja de cálculo original)
- **Vista personal** para cada anestesiólogo con sus turnos
- **Solicitudes de cambio** (días libres, intercambios)
- **Aprobación de cambios** por el coordinador
- **Alertas por Telegram** a mediodía sobre turnos del día siguiente
- **Reportes mensuales** de asignaciones y cambios
- **Responsive** - optimizado para PC, tablet y móvil

## Stack Tecnológico

- **Next.js 16** (App Router)
- **PostgreSQL** (Railway)
- **Prisma ORM** 
- **NextAuth.js** (Google + Credenciales)
- **Telegram Bot API** para notificaciones

## Configuración

### 1. Variables de entorno

Copia `.env.example` a `.env` y configura las variables:

```bash
cp .env.example .env
```

Variables requeridas:
- `DATABASE_URL` - URL de PostgreSQL
- `NEXTAUTH_SECRET` - Secreto para JWT (generar con `openssl rand -base64 32`)
- `NEXTAUTH_URL` - URL de la app (http://localhost:3000 en dev)
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` - OAuth de Google
- `TELEGRAM_BOT_TOKEN` - Token del bot de Telegram
- `CRON_SECRET` - Secreto para el endpoint de alertas

### 2. Base de datos

```bash
# Aplicar esquema a la base de datos
npm run db:push

# Poblar con datos iniciales (53 anestesiólogos)
npm run seed
```

### 3. Ejecutar en desarrollo

```bash
npm run dev
```

### 4. Credenciales por defecto

- **Coordinador:** coordinador@guardiana.com / admin123
- **Doctores:** apellido.nombre@guardiana.com / doctor123

## Deploy en Railway

1. Crea un nuevo proyecto en Railway
2. Agrega un servicio PostgreSQL
3. Conecta tu repositorio de GitHub
4. Configura las variables de entorno
5. Railway detectará automáticamente Next.js y desplegará

### Cron Job para alertas

Configura un cron en Railway que llame al endpoint de alertas a mediodía:

```
GET /api/cron/alerts?secret=TU_CRON_SECRET
```

Programar para ejecutarse a las 12:00 PM (hora Colombia, UTC-5):
- Cron expression: `0 17 * * *` (17:00 UTC = 12:00 COT)

## Estructura del Proyecto

```
src/
├── app/
│   ├── api/              # API Routes
│   │   ├── assignments/  # Asignaciones
│   │   ├── availability/ # Disponibilidad
│   │   ├── change-requests/ # Solicitudes de cambio
│   │   ├── cron/alerts/  # Alertas automáticas
│   │   ├── doctors/      # Gestión de doctores
│   │   └── reports/      # Reportes
│   ├── admin/            # Páginas de administración
│   ├── calendario/       # Calendario semanal
│   ├── cambios/          # Gestión de cambios
│   ├── dashboard/        # Panel principal
│   ├── login/            # Login
│   ├── mis-turnos/       # Vista personal
│   └── reportes/         # Reportes mensuales
├── components/           # Componentes reutilizables
└── lib/                  # Lógica de negocio
    ├── assignments.js    # Motor de asignación
    ├── auth.js           # Configuración NextAuth
    ├── prisma.js         # Cliente Prisma
    └── telegram.js       # Servicio Telegram
```
