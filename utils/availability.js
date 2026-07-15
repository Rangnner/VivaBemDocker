/**
 * Gera as datas e horários disponíveis para agendamento.
 * Regra de negócio simples: próximos `daysAhead` dias úteis (sem sábado/domingo),
 * a partir de amanhã, com um conjunto fixo de horários por dia.
 */

const TIME_SLOTS = ["08:00", "09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"];

function toISODate(date) {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

function isWeekend(date) {
  const day = date.getDay(); // 0 = domingo, 6 = sábado
  return day === 0 || day === 6;
}

/**
 * Retorna um array de datas úteis (YYYY-MM-DD) a partir de amanhã.
 */
function getUpcomingBusinessDates(daysAhead = 14) {
  const dates = [];
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  cursor.setDate(cursor.getDate() + 1); // começa amanhã

  while (dates.length < daysAhead) {
    if (!isWeekend(cursor)) {
      dates.push(toISODate(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}

/**
 * Monta a agenda de disponibilidade de um profissional, removendo os horários
 * já ocupados por agendamentos ativos.
 */
function buildAvailability(bookedSlots, daysAhead = 14) {
  const bookedSet = new Set(bookedSlots.map((slot) => `${slot.date}|${slot.time}`));

  return getUpcomingBusinessDates(daysAhead).map((date) => {
    const times = TIME_SLOTS.filter((time) => !bookedSet.has(`${date}|${time}`));
    return { date, times };
  });
}

module.exports = { TIME_SLOTS, getUpcomingBusinessDates, buildAvailability };
