// backend/controllers/inventarioController.js
const inventarioService = require('../services/inventarioService');

const getInventarioPublico = async (req, res) => {
    try {
        const inv = await inventarioService.getInventarioPublico();
        res.json(inv);
    } catch (error) {
        res.status(500).json({ message: 'Error al obtener inventario público' });
    }
};

const getInventarioAdmin = async (req, res) => {
    try {
        const inv = await inventarioService.getInventario();
        res.json(inv);
    } catch (error) {
        res.status(500).json({ message: 'Error al obtener inventario' });
    }
};

const getInventario = async (req, res) => {
    try {
        if (req.session?.user?.role === 'ADMIN') {
            return res.json(await inventarioService.getInventario());
        }
        return res.json(await inventarioService.getInventarioPublico());
    } catch (error) {
        res.status(500).json({ message: 'Error al obtener inventario' });
    }
};

const createInventario = async (req, res) => {
    try {
        const item = await inventarioService.createInventario(req.body);
        res.status(201).json(item);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Error al crear item' });
    }
};

const updateInventario = async (req, res) => {
    try {
        const item = await inventarioService.updateInventario(req.params.id, req.body);
        if (!item) return res.status(404).json({ message: 'Producto no encontrado' });
        res.json(item);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Error al actualizar item' });
    }
};

const adjustInventarioStock = async (req, res) => {
    try {
        const item = await inventarioService.adjustInventarioStock(req.params.id, req.body?.tienda, req.body?.delta);
        if (!item) return res.status(404).json({ message: 'Producto no encontrado' });
        res.json(item);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message || 'Error al ajustar el stock' });
    }
};

const deleteInventario = async (req, res) => {
    try {
        const deleted = await inventarioService.deleteInventario(req.params.id);
        if (!deleted) return res.status(404).json({ message: 'Producto no encontrado' });
        res.json({ message: 'Producto eliminado' });
    } catch (error) {
        res.status(500).json({ message: 'Error al eliminar item' });
    }
};

module.exports = {
    getInventario,
    getInventarioPublico,
    getInventarioAdmin,
    createInventario,
    updateInventario,
    adjustInventarioStock,
    deleteInventario
};