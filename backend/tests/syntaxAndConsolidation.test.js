const test = require('node:test');
const assert = require('node:assert/strict');
const { calcularEstadoFinanciero } = require('../services/tiendaCalculator');
const { fingerprint } = require('../services/monthlyConsolidation');

test('cálculo completo de tienda coincide con sufijo incremental', () => {
  const prefix = [
    { day: 1, tienda1: 100, tienda2: 50, tienda3: 0, bancoDepositado: 20, retiroTienda: 0, retiroBanco: 0 }
  ];
  const suffix = [
    { day: 2, tienda1: 200, tienda2: 100, tienda3: 50, bancoDepositado: 30, retiroTienda: 10, retiroBanco: 5 }
  ];
  const full = calcularEstadoFinanciero({ days: [...prefix, ...suffix] });
  const prefixResult = calcularEstadoFinanciero({ days: prefix });
  const suffixResult = calcularEstadoFinanciero({ days: suffix }, {
    initialAcumuladoTienda: prefixResult.resumen.saldoTienda,
    initialSaldoBanco: prefixResult.resumen.saldoBanco
  });

  assert.equal(suffixResult.resumen.saldoTienda, full.resumen.saldoTienda);
  assert.equal(suffixResult.resumen.saldoBanco, full.resumen.saldoBanco);
});

test('huellas detectan cambios en registros históricos', () => {
  const before = { day: 1, tienda1: 100, tienda2: 50 };
  const changed = { day: 1, tienda1: 101, tienda2: 50 };
  assert.notEqual(fingerprint(before), fingerprint(changed));
});
