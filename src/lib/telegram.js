import TelegramBot from 'node-telegram-bot-api';

let bot = null;

function getBot() {
  if (!bot && process.env.TELEGRAM_BOT_TOKEN) {
    bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: false });
  }
  return bot;
}

const SHIFT_LABELS = {
  AM: '🌅 Mañana (7am–1pm)',
  PM: '🌆 Tarde (1pm–7pm)',
  NOCHE: '🌙 Noche (7pm–7am)',
  CENIZO: '🔥 Cenizo (4pm–11pm)',
};

const DAY_NAMES = {
  0: 'Domingo',
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
};

/**
 * Send assignment alert to a doctor via Telegram
 */
export async function sendAssignmentAlert(chatId, doctorName, assignments) {
  const telegramBot = getBot();
  if (!telegramBot || !chatId) return false;

  const date = new Date(assignments[0].date);
  const dayName = DAY_NAMES[date.getDay()];
  const dateStr = date.toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const shifts = assignments.map((a) => SHIFT_LABELS[a.shift] || a.shift).join('\n');

  const message = `
🛡️ *Guardiana - Recordatorio de Turno*

Hola *${doctorName}*,

📅 Mañana *${dayName}, ${dateStr}* tienes asignado:

${shifts}

⏰ _Este es un recordatorio automático enviado a mediodía._

Si necesitas hacer un cambio, ingresa a la app y solicita el cambio antes de tu turno.
  `.trim();

  try {
    await telegramBot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    return true;
  } catch (error) {
    console.error(`Error sending Telegram to ${chatId}:`, error.message);
    return false;
  }
}

/**
 * Send change request notification to coordinator
 */
export async function notifyCoordinatorChangeRequest(chatId, requesterName, requestType, date) {
  const telegramBot = getBot();
  if (!telegramBot || !chatId) return false;

  const typeLabels = {
    DAY_OFF: 'Día libre',
    SWAP: 'Intercambio de turno',
    MANUAL_CHANGE: 'Cambio manual',
  };

  const message = `
🔔 *Guardiana - Nueva Solicitud*

El Dr(a). *${requesterName}* ha solicitado:

📋 Tipo: *${typeLabels[requestType] || requestType}*
📅 Fecha: *${new Date(date).toLocaleDateString('es-CO')}*

Ingresa a la app para revisar y aprobar/rechazar.
  `.trim();

  try {
    await telegramBot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    return true;
  } catch (error) {
    console.error(`Error sending Telegram to coordinator:`, error.message);
    return false;
  }
}

/**
 * Send change approved/rejected notification
 */
export async function notifyChangeResolution(chatId, doctorName, approved, date, notes) {
  const telegramBot = getBot();
  if (!telegramBot || !chatId) return false;

  const status = approved ? '✅ Aprobada' : '❌ Rechazada';
  const message = `
🛡️ *Guardiana - Solicitud ${approved ? 'Aprobada' : 'Rechazada'}*

Hola *${doctorName}*,

Tu solicitud de cambio para el *${new Date(date).toLocaleDateString('es-CO')}* ha sido:

${status}

${notes ? `📝 Notas: _${notes}_` : ''}
  `.trim();

  try {
    await telegramBot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
    return true;
  } catch (error) {
    console.error(`Error sending Telegram notification:`, error.message);
    return false;
  }
}
