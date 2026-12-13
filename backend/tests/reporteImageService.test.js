const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const sharp = require('sharp');
const { generarReporteJPG } = require('../services/reportes/reporteImageService');

test('generarReporteJPG crea una imagen JPEG sin depender de canvas', async () => {
    const result = await generarReporteJPG({
        tecnico: "Técnico <A&B>",
        fecha: '2026-10-27',
        servicios: [
            {
                hora: '10:30',
                servicio: 'Cambio <pantalla> & revisión',
                modelo: 'Modelo "X"',
                precio: 120,
                costo: 40,
                utilidad: 80
            }
        ],
        totalIngresos: 120,
        totalCostos: 40,
        utilidadTotal: 80
    });

    try {
        const image = fs.readFileSync(result.outputPath);
        const metadata = await sharp(image).metadata();
        const titlePixels = await sharp(image)
            .extract({ left: 100, top: 35, width: 650, height: 100 })
            .greyscale()
            .raw()
            .toBuffer();

        assert.equal(result.fileName.endsWith('.jpg'), true);
        assert.equal(metadata.format, 'jpeg');
        assert.equal(metadata.width, 1920);
        assert.ok(metadata.height >= 1080);
        assert.ok(titlePixels.some((pixel) => pixel < 120), 'El texto del título debe haberse renderizado');
    } finally {
        if (fs.existsSync(result.outputPath)) {
            fs.unlinkSync(result.outputPath);
        }
    }
});
