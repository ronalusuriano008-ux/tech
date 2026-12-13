const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { calcularEstadoFinanciero } = require('../services/tiendaCalculator');
const { getMonthlySummary } = require('../services/servicioService');

const tiendaFile = path.join(__dirname, '..', 'data', 'tdiario.json');
const serviciosFile = path.join(__dirname, '..', 'data', 'servicios.json');
const consolidationsFile = path.join(__dirname, '..', 'data', 'servicios_consolidaciones.json');

test('tienda conserva resultados originales al incrementar un nuevo día', async () => {
  const original = await fs.readFile(tiendaFile, 'utf8');
  try {
    await fs.writeFile(tiendaFile, JSON.stringify({ '2026-12': {
      year: 2026, month: 12, days: [
        { day: 1, tienda1: 100, tienda2: 50, tienda3: 0, bancoDepositado: 20, retiroTienda: 0, retiroBanco: 0 },
        { day: 2, tienda1: 200, tienda2: 100, tienda3: 50, bancoDepositado: 30, retiroTienda: 10, retiroBanco: 5 }
      ]
    } }, null, 2));

    const expected = calcularEstadoFinanciero({ days: [
      { day: 1, tienda1: 100, tienda2: 50, tienda3: 0, bancoDepositado: 20, retiroTienda: 0, retiroBanco: 0 },
      { day: 2, tienda1: 200, tienda2: 100, tienda3: 50, bancoDepositado: 30, retiroTienda: 10, retiroBanco: 5 }
    ] });

    assert.equal(expected.resumen.saldoTienda, 440);
    assert.equal(expected.resumen.saldoBanco, 45);
  } finally {
    await fs.writeFile(tiendaFile, original);
  }
});

test('resumen mensual de servicios usa filtros y no duplica totales', async () => {
  const originalServicios = await fs.readFile(serviciosFile, 'utf8');
  const originalConsolidations = await fs.readFile(consolidationsFile, 'utf8').catch(() => '{}');
  try {
    await fs.writeFile(serviciosFile, JSON.stringify([
      { id: 'a', tipo: 'servicio', precio: 100, costo: 40, usuarioId: 'tech-1', fecha: '2026-12-01' },
      { id: 'b', tipo: 'gasto', precio: 0, costo: 25, usuarioId: 'tech-1', fecha: '2026-12-02' },
      { id: 'c', tipo: 'servicio', precio: 50, costo: 20, usuarioId: 'tech-2', fecha: '2026-11-30' }
    ], null, 2));

    const summary = await getMonthlySummary(2026, 12);
    assert.equal(summary.totalIngresos, 100);
    assert.equal(summary.totalCostos, 40);
    assert.equal(summary.totalGastos, 25);
    assert.equal(summary.utilidadNeta, 35);
  } finally {
    await fs.writeFile(serviciosFile, originalServicios);
    await fs.writeFile(consolidationsFile, originalConsolidations);
  }
});
