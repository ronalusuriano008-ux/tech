const { readTDiary, readTMonth, writeTMonth, deleteTDay } = require('./jsonStorage');
const { calcularEstadoFinanciero } = require('./tiendaCalculator');
const { fingerprint, sortedFingerprints } = require('./monthlyConsolidation');

function getMonthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

// Devuelve el resultado del motor para el mes solicitado.
async function getMonth(year, month) {
  return await recalculateMonth(year, month);
}

// Recalcula el mes usando únicamente los movimientos persistidos.
// No persiste valores calculados en el JSON.
async function recalculateMonth(year, month) {
  const diary = await readTDiary();
  const selectedKey = getMonthKey(year, month);
  const monthKeys = Object.keys(diary).sort((a, b) => a.localeCompare(b));

  let initialAcumulado = 0;
  let initialSaldoBanco = 0;

  for (const key of monthKeys) {
    if (key >= selectedKey) break;
    const prevMonth = diary[key];
    if (!prevMonth || !Array.isArray(prevMonth.days)) continue;
    const previousBuild = await buildConsolidatedMonth(prevMonth, initialAcumulado, initialSaldoBanco);
    initialAcumulado = previousBuild.result.resumen.saldoTienda;
    initialSaldoBanco = previousBuild.result.resumen.saldoBanco;
  }

  const selectedMonthData = diary[selectedKey] || { year, month, days: [] };
  const build = await buildConsolidatedMonth(selectedMonthData, initialAcumulado, initialSaldoBanco);

  if (selectedMonthData._consolidacion?.rawFingerprint !== build.consolidated.rawFingerprint
    || JSON.stringify(selectedMonthData._consolidacion?.dias) !== JSON.stringify(build.result.dias)) {
    selectedMonthData._consolidacion = build.consolidated;
    await writeTMonth({ year, month, days: selectedMonthData.days || [], _consolidacion: build.consolidated });
  }

  return build.result;
}

// Persistir únicamente los movimientos originales del día.
async function saveDay(year, month, dayData) {
  const day = Number(dayData.day);

  if (!day || day < 1 || day > 31) {
    throw new Error('Día inválido');
  }

  const bancoDepositado = Number(dayData.bancoDepositado || 0);
  const retiroBanco = Number(dayData.retiroBanco || 0);
  const retiroTienda = Number(dayData.retiroTienda || 0);
  const motivoRetiro = String(dayData.motivoRetiro || '').trim();
  const destinoRetiro = String(dayData.destinoRetiro || '').trim();
  const comentarioRetiro = String(dayData.comentarioRetiro || '').trim();
  const tipoRetiro = String(dayData.tipoRetiro || '').trim();

  if (bancoDepositado < 0) throw new Error('Banco Depositado no puede ser negativo');
  if (retiroBanco < 0) throw new Error('Retiro Banco no puede ser negativo');
  if (retiroTienda < 0) throw new Error('Retiro Tienda no puede ser negativo');

  const monthData = await readTMonth(year, month);
  if (!monthData.days) monthData.days = [];

  const existingIndex = monthData.days.findIndex(d => Number(d.day) === day);

  const rawDay = {
    day,
    tienda1: Number(dayData.tienda1) || 0,
    tienda2: Number(dayData.tienda2) || 0,
    tienda3: Number(dayData.tienda3) || 0,
    bancoDepositado: bancoDepositado,
    retiroBanco: retiroBanco,
    retiroTienda: retiroTienda,
    motivoRetiro: motivoRetiro || '',
    destinoRetiro: destinoRetiro || '',
    comentarioRetiro: comentarioRetiro || '',
    tipoRetiro: tipoRetiro || (retiroTienda > 0 && retiroBanco > 0 ? 'ambos' : retiroTienda > 0 ? 'tienda' : retiroBanco > 0 ? 'banco' : 'ninguno')
  };

  if (existingIndex !== -1) {
    monthData.days[existingIndex] = { ...monthData.days[existingIndex], ...rawDay };
  } else {
    monthData.days.push(rawDay);
  }

  monthData.days.sort((a, b) => Number(a.day) - Number(b.day));

  // Guardar solo movimientos (sin campos calculados)
  await writeTMonth({ year, month, days: monthData.days });

  return await recalculateMonth(year, month);
}

async function deleteDay(year, month, day) {
  await deleteTDay(year, month, day);
  return await recalculateMonth(year, month);
}

async function buildConsolidatedMonth(monthPayload, initialAcumulado, initialSaldoBanco) {
  const rawDays = Array.isArray(monthPayload.days) ? monthPayload.days : [];
  const sortedDays = [...rawDays].sort((a, b) => Number(a.day) - Number(b.day));
  const fingerprintsByDay = sortedFingerprints(sortedDays, (day) => day.day);
  const rawFingerprint = fingerprint(sortedDays);
  const previous = monthPayload._consolidacion;

  let result;
  if (previous?.rawFingerprint === rawFingerprint
    && Array.isArray(previous.dias)
    && Number(previous.initialAcumuladoTienda) === Number(initialAcumulado)
    && Number(previous.initialSaldoBanco) === Number(initialSaldoBanco)) {
    result = { resumen: previous.resumen, dias: previous.dias };
  } else {
    const previousMaxDay = Number(previous?.lastDay || 0);
    const canAppend = previous?.rawFingerprint && previous?.initialAcumuladoTienda !== undefined
      && Array.isArray(previous.dias)
      && sortedDays.every((day) => !previous.fingerprintsByDay?.[Number(day.day)] || previous.fingerprintsByDay[Number(day.day)] === fingerprint(day));

    if (canAppend) {
      const suffix = sortedDays.filter((day) => Number(day.day) > previousMaxDay);
      if (suffix.length > 0) {
        const suffixResult = calcularEstadoFinanciero({ days: suffix }, {
          initialAcumuladoTienda: previous.finalAcumuladoTienda,
          initialSaldoBanco: previous.finalSaldoBanco
        });
        result = { resumen: suffixResult.resumen, dias: [...previous.dias, ...suffixResult.dias] };
      } else {
        result = calcularEstadoFinanciero(monthPayload, {
          initialAcumuladoTienda: initialAcumulado,
          initialSaldoBanco: initialSaldoBanco
        });
      }
    } else {
      result = calcularEstadoFinanciero(monthPayload, {
        initialAcumuladoTienda: initialAcumulado,
        initialSaldoBanco: initialSaldoBanco
      });
    }
  }

  const consolidated = {
    rawFingerprint,
    fingerprintsByDay,
    lastDay: sortedDays.length ? Number(sortedDays[sortedDays.length - 1].day) : 0,
    initialAcumuladoTienda: initialAcumulado,
    initialSaldoBanco: initialSaldoBanco,
    finalAcumuladoTienda: result.resumen.saldoTienda,
    finalSaldoBanco: result.resumen.saldoBanco,
    resumen: result.resumen,
    dias: result.dias,
    updatedAt: new Date().toISOString()
  };

  return { result, consolidated };
}

module.exports = {
  getMonth,
  saveDay,
  deleteDay,
  recalculateMonth
};