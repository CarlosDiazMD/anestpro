const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const DOCTORS = [
  'SILVA GLORIA',
  'ABADIA CLAUDIA MERCEDES',
  'ARARAT HARVEY',
  'ARBELAEZ FERNANDO',
  'ASTUDILLO JAIME',
  'BONILLA CARLOS ALBERTO',
  'BORRERO SUSANA',
  'BUSTAMMANTE ANGELA',
  'CANDAMIL ANGELA MARIA',
  'CARDONA JUAN GERARDO',
  'CIFUENTES LEON ANTONIO',
  'CRUZ ADRIANA',
  'CRUZ CAMILO',
  'DE LA CRUZ CESAR A',
  'DE LAS SALAS EDGARDO',
  'DIAZ CARLOS HUGO',
  'DURAN DIANA',
  'ENRIQUEZ LUIS',
  'FAJARDO MARIA MERCEDES',
  'GALLEGO EDGAR',
  'GARCIA LUIS ALBERTO',
  'GOMEZ JUAN MANUEL',
  'GONZALEZ VANESSA',
  'GUTIERREZ ALFREDO',
  'HERNANDEZ JULIO CESAR',
  'HERRERA MONICA',
  'JARAMILLO OSCAR EDUARDO',
  'LONDOÑO ALEJANDRO',
  'LOZANO LYDA CONSTANZA',
  'MORENO JUAN DAVID',
  'MUÑOZ JAIME EDMUNDO',
  'OCHOA SERGIO DANIEL',
  'OSORIO ANA MARIA',
  'OSORIO CLAUDIA ELENA',
  'PACHON MAURICIO',
  'PALACIO LILIANA',
  'PAZ MARIA XIMENA',
  'PELAEZ DIEGO',
  'PEREZ MARTHA ELENA',
  'RAMIREZ JORGE ANDRES',
  'RODRIGUEZ ROBERTO',
  'RUBIANO GUSTAVO',
  'SANABRIA CARLOS',
  'SANCHEZ CONSTANZA',
  'SOTO ISABEL CRISTINA',
  'TORRES ANA MARIA',
  'URUETA VICTOR LEON',
  'VARGAS JORGE',
  'MORENO REINA RAMIRO',
  'VELEZ PAOLA',
  'VIDAL CARLOS A',
  'YORY GUILLERMO',
  'ZUÑIGA EDUARDO',
];

// Default availability based on the spreadsheet analysis
// Most doctors work AM on weekdays, some work PM, weekends have fewer
const AVAILABILITY_TEMPLATES = {
  // Template A: Full weekday AM
  A: {
    MONDAY: 'AM', TUESDAY: 'AM', WEDNESDAY: 'AM',
    THURSDAY: 'AM', FRIDAY: 'AM', SATURDAY: 'NONE', SUNDAY: 'NONE',
  },
  // Template B: Full weekday PM
  B: {
    MONDAY: 'PM', TUESDAY: 'PM', WEDNESDAY: 'PM',
    THURSDAY: 'PM', FRIDAY: 'PM', SATURDAY: 'NONE', SUNDAY: 'NONE',
  },
  // Template C: Full weekday BOTH
  C: {
    MONDAY: 'BOTH', TUESDAY: 'BOTH', WEDNESDAY: 'BOTH',
    THURSDAY: 'BOTH', FRIDAY: 'BOTH', SATURDAY: 'NONE', SUNDAY: 'NONE',
  },
  // Template D: AM weekdays + Saturday AM
  D: {
    MONDAY: 'AM', TUESDAY: 'AM', WEDNESDAY: 'AM',
    THURSDAY: 'AM', FRIDAY: 'AM', SATURDAY: 'AM', SUNDAY: 'NONE',
  },
  // Template E: PM weekdays + weekend PM
  E: {
    MONDAY: 'PM', TUESDAY: 'PM', WEDNESDAY: 'PM',
    THURSDAY: 'PM', FRIDAY: 'PM', SATURDAY: 'PM', SUNDAY: 'PM',
  },
  // Template F: Mixed
  F: {
    MONDAY: 'AM', TUESDAY: 'PM', WEDNESDAY: 'AM',
    THURSDAY: 'PM', FRIDAY: 'AM', SATURDAY: 'NONE', SUNDAY: 'NONE',
  },
};

// Assign templates to doctors in a semi-random but realistic pattern
const TEMPLATE_ASSIGNMENTS = [
  'C', 'A', 'A', 'D', 'D', 'A', 'A', 'C', 'D', 'B',
  'D', 'B', 'A', 'D', 'A', 'D', 'C', 'D', 'A', 'B',
  'D', 'C', 'A', 'D', 'D', 'A', 'D', 'A', 'A', 'C',
  'D', 'A', 'D', 'A', 'C', 'A', 'A', 'B', 'D', 'D',
  'A', 'D', 'A', 'B', 'D', 'D', 'D', 'B', 'D', 'A',
  'D', 'C', 'A',
];

async function main() {
  console.log('🌱 Starting seed...\n');

  // Create coordinator account
  const coordinatorPassword = await bcrypt.hash('admin123', 10);
  const coordinator = await prisma.user.upsert({
    where: { email: 'coordinador@anestpro.com' },
    update: {},
    create: {
      name: 'COORDINADOR',
      email: 'coordinador@anestpro.com',
      password: coordinatorPassword,
      role: 'COORDINATOR',
      active: true,
    },
  });
  console.log(`✅ Coordinador creado: ${coordinator.email}`);

  // Create doctor accounts
  const defaultPassword = await bcrypt.hash('doctor123', 10);

  for (let i = 0; i < DOCTORS.length; i++) {
    const name = DOCTORS[i];
    const nameParts = name.toLowerCase().split(' ');
    const email = `${nameParts[nameParts.length - 1]}.${nameParts[0]}@anestpro.com`;

    const doctor = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        name,
        email,
        password: defaultPassword,
        role: 'DOCTOR',
        active: true,
      },
    });

    // Set availability
    const template = AVAILABILITY_TEMPLATES[TEMPLATE_ASSIGNMENTS[i] || 'A'];
    for (const [day, shift] of Object.entries(template)) {
      await prisma.availability.upsert({
        where: {
          userId_dayOfWeek: {
            userId: doctor.id,
            dayOfWeek: day,
          },
        },
        update: { shift },
        create: {
          userId: doctor.id,
          dayOfWeek: day,
          shift,
        },
      });
    }

    console.log(`  👤 ${name} (${email}) - Template ${TEMPLATE_ASSIGNMENTS[i]}`);
  }

  console.log(`\n✅ ${DOCTORS.length} doctores creados con disponibilidad`);
  console.log('\n📋 Credenciales:');
  console.log('  Coordinador: coordinador@anestpro.com / admin123');
  console.log('  Doctores: [email generado] / doctor123');
  console.log('\n📧 Formato de email para doctores: apellido.nombre@anestpro.com');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
