(() => {
  const API = window.AppConfig?.apiBaseUrl || '/api';
  const grid = document.getElementById('inventoryGrid');
  const statusEl = document.getElementById('inventoryStatus');
  const searchInput = document.getElementById('searchInput');
  const categoryFilter = document.getElementById('categoryFilter');
  const storeFilter = document.getElementById('storeFilter');
  const availableOnly = document.getElementById('availableOnly');
  const dialog = document.getElementById('productDialog');
  const imageDialog = document.getElementById('imageDialog');
  const expandedImage = document.getElementById('expandedProductImage');
  const form = document.getElementById('productForm');
  const openCreateBtn = document.getElementById('openCreateBtn');
  const detailsRows = document.getElementById('detailsRows');
  let role = null;
  let products = [];

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[char]));
  const money = (value) => `${window.AppConfig?.currencySymbol || 'S/.'} ${Number(value || 0).toFixed(2)}`;
  const stockTotal = (product) => {
    if (Number.isFinite(Number(product.stockTotal))) return Number(product.stockTotal);
    return Object.values(product.stockPorTienda || {}).reduce((sum, value) => sum + Number(value || 0), 0);
  };

  const normalizeSearchText = (value) => String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const getSearchTerms = (value) => normalizeSearchText(value).split(/\s+/).filter(Boolean);

  function getProductSearchText(product) {
    const detailText = product.detalles && typeof product.detalles === 'object'
      ? Object.entries(product.detalles).map(([key, value]) => `${key} ${value}`).join(' ')
      : '';

    return normalizeSearchText([
      product.nombre || '',
      product.marca || '',
      product.categoria || '',
      detailText
    ].join(' '));
  }

  function getSearchScore(product, terms) {
    if (!terms.length) return 0;

    const name = normalizeSearchText(product.nombre || '');
    const brand = normalizeSearchText(product.marca || '');
    const category = normalizeSearchText(product.categoria || '');
    const fullText = getProductSearchText(product);

    return terms.reduce((score, term) => {
      if (name.startsWith(term)) return score + 100;
      if (name.includes(term)) return score + 60;
      if (brand.startsWith(term)) return score + 50;
      if (brand.includes(term)) return score + 35;
      if (category.includes(term)) return score + 25;
      if (fullText.includes(term)) return score + 10;
      return score;
    }, 0);
  }

  async function checkSession() {
    try {
      const response = await fetch(`${API}/auth/check`, { credentials: 'include', cache: 'no-store' });
      const data = await response.json();
      if (data.logged) {
        role = data.user.role;
        if (role === 'ADMIN') {
          openCreateBtn.hidden = false;
        }
      }
    } catch (_) {
      role = null;
    }
  }

  async function loadInventory() {
    statusEl.textContent = 'Cargando inventario...';
    try {
      const path = role === 'ADMIN' ? '/inventario/admin' : '/inventario/public';
      products = role === 'ADMIN'
        ? await window.DataService.get(path, { queue: false })
        : await window.DataService.get(path, { queue: false });
      updateCategoryFilter();
      render();
    } catch (error) {
      statusEl.textContent = 'No se pudo cargar el inventario.';
      grid.innerHTML = '';
    }
  }

  function updateCategoryFilter() {
    const selected = categoryFilter.value;
    const categories = [...new Set(products.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    categoryFilter.innerHTML = '<option value="">Todas</option>' + categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
    categoryFilter.value = categories.includes(selected) ? selected : '';
  }

  function getStoreLabel(key) {
    return key === 'tienda1' ? 'Tienda 1' : key === 'tienda2' ? 'Tienda 2' : key === 'tienda3' ? 'Tienda 3' : key;
  }

  function render() {
    const search = normalizeSearchText(searchInput.value);
    const searchTerms = getSearchTerms(search);
    const category = categoryFilter.value;
    const store = storeFilter.value;
    const filtered = products.filter((product) => {
      if (role !== 'ADMIN' && product.activo === false) return false;
      if (searchTerms.length) {
        const fullText = getProductSearchText(product);
        if (!searchTerms.every((term) => fullText.includes(term))) return false;
      }
      if (category && product.categoria !== category) return false;
      if (store && Number(product.stockPorTienda?.[store] || 0) <= 0) return false;
      if (availableOnly.checked && stockTotal(product) <= 0) return false;
      return true;
    }).sort((a, b) => {
      if (!searchTerms.length) return 0;
      return getSearchScore(b, searchTerms) - getSearchScore(a, searchTerms);
    });

    statusEl.textContent = `${filtered.length} producto${filtered.length === 1 ? '' : 's'} encontrado${filtered.length === 1 ? '' : 's'}`;
    grid.innerHTML = filtered.map((product) => {
      const stock = product.stockPorTienda || {};
      const keys = [...new Set([...Object.keys(stock), 'tienda1', 'tienda2', 'tienda3'])];
      const total = stockTotal(product);
      const image = product.imagen
        ? `<button type="button" class="product-image-button" data-image="${escapeHtml(product.imagen)}" data-image-name="${escapeHtml(product.nombre)}" aria-label="Ampliar imagen de ${escapeHtml(product.nombre)}"><img class="product-image" src="${escapeHtml(product.imagen)}" alt="${escapeHtml(product.nombre)}" loading="lazy"></button>`
        : '<div class="product-placeholder" aria-hidden="true">Sin imagen</div>';
      const cost = role === 'ADMIN' && product.precioCosto != null
        ? `<div class="product-meta"><span>Costo: ${money(product.precioCosto)}</span></div>`
        : '';
      const details = product.detalles && typeof product.detalles === 'object'
        ? Object.entries(product.detalles).map(([key, value]) => `<div class="product-meta"><span>${escapeHtml(key)}</span><strong>${escapeHtml(value)}</strong></div>`).join('')
        : '';
      const stockChips = keys.map((key) => {
        const quantity = Number(stock[key] || 0);
        if (role !== 'ADMIN') {
          return `<div class="stock-chip"><span>${escapeHtml(getStoreLabel(key))}</span><strong>${quantity}</strong></div>`;
        }
        return `<div class="stock-chip stock-chip-admin">
          <span>${escapeHtml(getStoreLabel(key))}</span>
          <strong>${quantity}</strong>
          <div class="stock-actions">
            <button type="button" class="stock-sold" data-adjust="-1" data-store="${escapeHtml(key)}" data-product="${escapeHtml(product.id)}" ${quantity <= 0 ? 'disabled' : ''} aria-label="Reducir una unidad en ${escapeHtml(getStoreLabel(key))}">−</button>
            <button type="button" class="stock-add" data-adjust="1" data-store="${escapeHtml(key)}" data-product="${escapeHtml(product.id)}" aria-label="Aumentar stock en ${escapeHtml(getStoreLabel(key))}">＋</button>
          </div>
        </div>`;
      }).join('');
      const adminActions = role === 'ADMIN'
        ? `<div class="admin-actions"><button type="button" class="secondary-btn" data-edit="${escapeHtml(product.id)}">Editar</button><button type="button" class="danger-btn" data-delete="${escapeHtml(product.id)}">Eliminar</button></div>`
        : '';

      return `<article class="product-card">
        ${image}
        <div class="product-body">
          <div class="product-meta"><span>${escapeHtml(product.categoria || 'Otros')}</span><span>${escapeHtml(product.marca || 'Sin marca')}</span></div>
          <h2>${escapeHtml(product.nombre)}</h2>
          <div class="price">${money(product.precioVenta)}</div>
          ${cost}${details}
          <div class="stock-row">${stockChips}</div>
          <span class="status ${total > 0 ? 'available' : 'out'}">${total > 0 ? `Disponible · ${total} unidades` : 'Agotado'}</span>
          ${adminActions}
        </article>`;
    }).join('');
  }

  function addDetailRow(key = '', value = '') {
    const row = document.createElement('div');
    row.className = 'detail-row';
    row.innerHTML = `<input class="detail-key" placeholder="Campo" value="${escapeHtml(key)}"><input class="detail-value" placeholder="Valor" value="${escapeHtml(value)}"><button type="button" class="remove-detail">Eliminar</button>`;
    row.querySelector('.remove-detail').addEventListener('click', () => row.remove());
    detailsRows.appendChild(row);
  }

  function openCreate() {
    form.reset();
    ensureCostField();
    document.getElementById('productId').value = '';
    document.getElementById('productFormTitle').textContent = 'Nuevo producto';
    document.getElementById('productActive').checked = true;
    document.getElementById('stockStore1').value = 0;
    document.getElementById('stockStore2').value = 0;
    document.getElementById('stockStore3').value = 0;
    detailsRows.innerHTML = '';
    addDetailRow();
    dialog.showModal();
  }

  function openEdit(product) {
    const costField = ensureCostField();
    document.getElementById('productId').value = product.id;
    document.getElementById('productFormTitle').textContent = 'Editar producto';
    document.getElementById('productName').value = product.nombre || '';
    document.getElementById('productCategory').value = product.categoria || 'Otros';
    document.getElementById('productBrand').value = product.marca || '';
    document.getElementById('productSalePrice').value = product.precioVenta ?? '';
    document.getElementById('productImage').value = product.imagen || '';
    document.getElementById('stockStore1').value = product.stockPorTienda?.tienda1 ?? 0;
    document.getElementById('stockStore2').value = product.stockPorTienda?.tienda2 ?? 0;
    document.getElementById('stockStore3').value = product.stockPorTienda?.tienda3 ?? 0;
    document.getElementById('productActive').checked = product.activo !== false;
    if (costField) costField.value = product.precioCosto ?? '';
    detailsRows.innerHTML = '';
    const entries = Object.entries(product.detalles || {});
    if (entries.length) entries.forEach(([key, value]) => addDetailRow(key, value));
    else addDetailRow();
    dialog.showModal();
  }

  function collectDetails() {
    const details = {};
    detailsRows.querySelectorAll('.detail-row').forEach((row) => {
      const key = row.querySelector('.detail-key').value.trim();
      const value = row.querySelector('.detail-value').value.trim();
      if (key) details[key] = value;
    });
    return details;
  }

  async function saveProduct(event) {
    event.preventDefault();
    const id = document.getElementById('productId').value;
    const body = {
      nombre: document.getElementById('productName').value.trim(),
      categoria: document.getElementById('productCategory').value.trim(),
      marca: document.getElementById('productBrand').value.trim(),
      precioVenta: Number(document.getElementById('productSalePrice').value),
      precioCosto: document.getElementById('productCostPrice')?.value === '' || !document.getElementById('productCostPrice') ? null : Number(document.getElementById('productCostPrice').value),
      imagen: document.getElementById('productImage').value.trim() || null,
      stockPorTienda: {
        tienda1: Number(document.getElementById('stockStore1').value || 0),
        tienda2: Number(document.getElementById('stockStore2').value || 0),
        tienda3: Number(document.getElementById('stockStore3').value || 0)
      },
      detalles: collectDetails(),
      activo: document.getElementById('productActive').checked
    };

    try {
      if (id) await window.DataService.update(`/inventario/${encodeURIComponent(id)}`, body, { queue: false });
      else await window.DataService.create('/inventario', body, { queue: false });
      dialog.close();
      await loadInventory();
    } catch (error) {
      statusEl.textContent = error.message || 'No se pudo guardar el producto.';
    }
  }

  async function deleteProduct(id) {
    if (!confirm('¿Eliminar este producto permanentemente?')) return;
    try {
      await window.DataService.delete(`/inventario/${encodeURIComponent(id)}`, { queue: false });
      await loadInventory();
    } catch (error) {
      statusEl.textContent = error.message || 'No se pudo eliminar el producto.';
    }
  }

  async function adjustStock(button) {
    if (button.disabled) return;
    const productId = button.dataset.product;
    const tienda = button.dataset.store;
    const delta = Number(button.dataset.adjust);

    button.disabled = true;
    const card = button.closest('.product-card');
    card?.classList.add('is-adjusting');

    try {
      const updated = await window.DataService.request(`/inventario/${encodeURIComponent(productId)}/stock`, {
        method: 'PATCH',
        queue: false,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tienda, delta })
      });
      const index = products.findIndex((item) => item.id === productId);
      if (index >= 0) products[index] = updated;
      render();
      statusEl.textContent = delta < 0 ? 'Venta registrada: stock reducido en 1 unidad.' : 'Stock aumentado en 1 unidad.';
    } catch (error) {
      statusEl.textContent = error.message || 'No se pudo ajustar el stock.';
      button.disabled = false;
      card?.classList.remove('is-adjusting');
    }
  }

  function ensureCostField() {
    if (role !== 'ADMIN') return null;
    let field = document.getElementById('productCostPrice');
    if (!field) {
      const label = document.createElement('label');
      label.innerHTML = 'Precio de costo (privado)<input id="productCostPrice" type="number" min="0" step="0.01">';
      const saleLabel = document.getElementById('productSalePrice').closest('label');
      saleLabel.after(label);
      field = document.getElementById('productCostPrice');
    }
    return field;
  }

  grid.addEventListener('click', (event) => {
    const imageButton = event.target.closest('[data-image]');
    if (imageButton) {
      expandedImage.src = imageButton.dataset.image;
      expandedImage.alt = imageButton.dataset.imageName || 'Imagen del producto';
      imageDialog.showModal();
      return;
    }

    const adjustButton = event.target.closest('[data-adjust][data-store][data-product]');
    if (adjustButton) {
      adjustStock(adjustButton);
      return;
    }

    const editButton = event.target.closest('[data-edit]');
    const deleteButton = event.target.closest('[data-delete]');
    if (editButton) {
      const product = products.find((item) => item.id === editButton.dataset.edit);
      if (product) openEdit(product);
    }
    if (deleteButton) deleteProduct(deleteButton.dataset.delete);
  });

  searchInput.addEventListener('input', render);
  categoryFilter.addEventListener('change', render);
  storeFilter.addEventListener('change', render);
  availableOnly.addEventListener('change', render);
  openCreateBtn.addEventListener('click', openCreate);
  document.getElementById('closeDialogBtn').addEventListener('click', () => dialog.close());
  document.getElementById('cancelDialogBtn').addEventListener('click', () => dialog.close());
  document.getElementById('addDetailBtn').addEventListener('click', () => addDetailRow());
  form.addEventListener('submit', saveProduct);
  document.getElementById('closeImageDialogBtn')?.addEventListener('click', () => imageDialog.close());
  imageDialog?.addEventListener('click', (event) => {
    if (event.target === imageDialog) imageDialog.close();
  });

  (async () => {
    await checkSession();
    await loadInventory();
    if (window.matchMedia('(min-width: 700px)').matches) searchInput.focus({ preventScroll: true });
  })();
})();
