let ar = {};
const { t } = window.i18n?.createPageHelpers?.(() => ar) || { t: (_k, fallback = '') => fallback };

const state = {
    page: 1,
    pageSize: 50,
    totalPages: 1,
    rows: [],
    editingId: null,
    isSaving: false,
    totalBaseAmount: 0,
    totalAmount: 0,
    totalSurplus: 0,
    totalCollected: 0,
    totalRemaining: 0,
    totalDiscount: 0,
    discountedCount: 0,
    discountedRows: [],
    totalBankRemainingUsd: 0,
    totalBankRemainingUsdRaw: 0,
    totalBankRemainingEgp: 0,
    bankRemainingCount: 0,
    bankRemainingRows: [],
    remainingCount: 0,
    remainingRows: [],
    totalCount: 0,
    customItemNames: [],
    existingInvoiceEntries: []
};

function buildTopNavHTML() {
    if (window.navManager && typeof window.navManager.getTopNavHTML === 'function') {
        return window.navManager.getTopNavHTML(t);
    }
    return '';
}

function today() {
    return new Date().toISOString().slice(0, 10);
}

function showMessage(message, type = 'info') {
    if (window.showToast) {
        window.showToast(message, type);
        return;
    }

    if (typeof Toast !== 'undefined' && typeof Toast.show === 'function') {
        Toast.show(message, type);
        return;
    }

    console.log(message);
}

function setSubmitButtonLoading(loading) {
    const submitBtn = document.querySelector('#underCollectionForm .submit-btn');
    if (!submitBtn) return;
    submitBtn.disabled = Boolean(loading);
    submitBtn.style.opacity = loading ? '0.6' : '1';
    submitBtn.style.cursor = loading ? 'not-allowed' : 'pointer';
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatMoney(value) {
    return (Number(value) || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function formatQuantity(value) {
    return (Number(value) || 0).toLocaleString('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 3
    });
}

function getRowById(id) {
    return state.rows.find((row) => String(row.id) === String(id));
}

function getContainerText(row) {
    const sizes = [];
    if (Number(row.container_20)) sizes.push('20');
    if (Number(row.container_40)) sizes.push('40');
    return `${row.container_count || 0} × ${sizes.join(' / ')}`;
}

let modalItems = [];
let modalInvoiceNumbers = [];
let availableItemsList = [];

function parseInvoiceNumbers(rawValue) {
    const raw = Array.isArray(rawValue) ? rawValue.join(',') : String(rawValue || '');
    const tokens = raw
        .split(/[,،;\n\r/|+]+|\s+و\s+|\s+/)
        .map((part) => part.trim())
        .filter(Boolean);
    const seen = new Set();
    const unique = [];
    tokens.forEach((token) => {
        const key = token.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        unique.push(token);
    });
    return unique;
}

function getExistingInvoiceConflictMap() {
    const map = new Map();
    const entries = Array.isArray(state.existingInvoiceEntries) ? state.existingInvoiceEntries : [];
    entries.forEach((entry) => {
        if (!entry || !entry.number) return;
        if (state.editingId && Number(entry.id) === Number(state.editingId)) return;
        const key = String(entry.number).trim().toLowerCase();
        if (key && !map.has(key)) {
            map.set(key, entry);
        }
    });
    return map;
}

function getDuplicateInvoiceConflicts() {
    const existingMap = getExistingInvoiceConflictMap();
    const inputVal = String(document.getElementById('invoiceNumber')?.value || '').trim();
    const pendingTokens = parseInvoiceNumbers(inputVal);
    const existingTagKeys = new Set(modalInvoiceNumbers.map((n) => n.toLowerCase()));
    const dbConflicts = [];
    const seenDbKeys = new Set();
    const localDuplicates = [];

    [...modalInvoiceNumbers, ...pendingTokens].forEach((num) => {
        const key = num.toLowerCase();
        const match = existingMap.get(key);
        if (match && !seenDbKeys.has(key)) {
            seenDbKeys.add(key);
            dbConflicts.push({ number: num, document_number: match.document_number });
        }
    });

    pendingTokens.forEach((num) => {
        if (existingTagKeys.has(num.toLowerCase())) {
            localDuplicates.push(num);
        }
    });

    return { dbConflicts, localDuplicates, conflictKeySet: seenDbKeys };
}

function updateInvoiceDuplicateWarningUI() {
    const warningEl = document.getElementById('invoiceDuplicateWarning');
    const inputEl = document.getElementById('invoiceNumber');
    const submitBtn = document.querySelector('#underCollectionForm .submit-btn');
    const { dbConflicts, localDuplicates, conflictKeySet } = getDuplicateInvoiceConflicts();

    document.querySelectorAll('#invoiceTagsList .uc-invoice-tag').forEach((tagEl) => {
        const num = String(tagEl.dataset.invoiceValue || '').toLowerCase();
        tagEl.classList.toggle('is-duplicate', conflictKeySet.has(num));
    });

    const pendingTokens = parseInvoiceNumbers(inputEl?.value || '');
    const inputHasConflict = pendingTokens.some((t) => conflictKeySet.has(t.toLowerCase())) || localDuplicates.length > 0;
    if (inputEl) {
        inputEl.classList.toggle('is-duplicate', inputHasConflict);
    }

    if (warningEl) {
        if (dbConflicts.length > 0) {
            const details = dbConflicts.map((c) => `${c.number} (${c.document_number})`).join('، ');
            warningEl.innerHTML = `<i class="fas fa-exclamation-triangle"></i><span>رقم الفاتورة متكرر ومسجل مسبقاً: ${escapeHtml(details)} — لا يمكن الحفظ</span>`;
            warningEl.style.display = 'flex';
        } else if (localDuplicates.length > 0) {
            warningEl.innerHTML = `<i class="fas fa-exclamation-circle"></i><span>رقم الفاتورة (${escapeHtml(localDuplicates.join('، '))}) مضاف بالفعل في نفس العملية</span>`;
            warningEl.style.display = 'flex';
        } else {
            warningEl.innerHTML = '';
            warningEl.style.display = 'none';
        }
    }

    if (submitBtn && !state.isSaving) {
        const hasBlockingConflict = dbConflicts.length > 0;
        submitBtn.disabled = hasBlockingConflict;
        submitBtn.style.opacity = hasBlockingConflict ? '0.55' : '1';
        submitBtn.style.cursor = hasBlockingConflict ? 'not-allowed' : 'pointer';
    }

    return { dbConflicts, localDuplicates };
}

function renderInvoiceTags() {
    const listEl = document.getElementById('invoiceTagsList');
    if (!listEl) return;
    listEl.innerHTML = modalInvoiceNumbers.map((num, idx) => `
        <span class="uc-invoice-tag" data-invoice-value="${escapeHtml(num)}">
            <span>${escapeHtml(num)}</span>
            <button type="button" class="uc-invoice-tag-remove" data-remove-invoice-index="${idx}" title="حذف رقم الفاتورة" aria-label="حذف">
                <i class="fas fa-times"></i>
            </button>
        </span>
    `).join('');

    listEl.querySelectorAll('[data-remove-invoice-index]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.removeInvoiceIndex);
            if (Number.isInteger(idx) && idx >= 0 && idx < modalInvoiceNumbers.length) {
                modalInvoiceNumbers.splice(idx, 1);
                renderInvoiceTags();
            }
        });
    });

    updateInvoiceDuplicateWarningUI();
}

function addInvoiceTagsFromValue(rawValue) {
    const incoming = parseInvoiceNumbers(rawValue);
    if (!incoming.length) return false;
    const existingKeys = new Set(modalInvoiceNumbers.map((n) => n.toLowerCase()));
    let added = false;
    incoming.forEach((token) => {
        const key = token.toLowerCase();
        if (!existingKeys.has(key)) {
            existingKeys.add(key);
            modalInvoiceNumbers.push(token);
            added = true;
        }
    });
    if (added) {
        renderInvoiceTags();
    }
    return added;
}

function commitPendingInvoiceInput() {
    const input = document.getElementById('invoiceNumber');
    if (!input) return;
    const raw = String(input.value || '').trim();
    if (!raw) {
        updateInvoiceDuplicateWarningUI();
        return;
    }
    const incoming = parseInvoiceNumbers(raw);
    const existingKeys = new Set(modalInvoiceNumbers.map((n) => n.toLowerCase()));
    const dbConflictMap = getExistingInvoiceConflictMap();
    const validToAdd = [];
    const keptDuplicates = [];
    let hasLocalDup = false;

    incoming.forEach((token) => {
        const key = token.toLowerCase();
        if (existingKeys.has(key)) {
            hasLocalDup = true;
            keptDuplicates.push(token);
        } else if (dbConflictMap.has(key)) {
            keptDuplicates.push(token);
        } else {
            existingKeys.add(key);
            validToAdd.push(token);
        }
    });

    if (validToAdd.length > 0) {
        addInvoiceTagsFromValue(validToAdd);
    }
    input.value = keptDuplicates.join(', ');
    if (hasLocalDup) {
        showMessage('رقم الفاتورة مضاف بالفعل في نفس العملية', 'warning');
    }
    updateInvoiceDuplicateWarningUI();
}

function getModalInvoiceNumbersString() {
    const inputVal = document.getElementById('invoiceNumber')?.value || '';
    const merged = parseInvoiceNumbers([...modalInvoiceNumbers, inputVal]);
    return merged.join(', ');
}

function formatUnderCollectionInvoicesHtml(rawValue, isDuplicateInvoice, dupTotalCount) {
    const numbers = parseInvoiceNumbers(rawValue);
    if (!numbers.length) {
        return escapeHtml(rawValue || '');
    }
    if (numbers.length === 1) {
        return isDuplicateInvoice
            ? `<span class="dup-invoice-badge" title="رقم فاتورة متكرر (${dupTotalCount} فواتير بنفس الرقم)"><i class="fas fa-clone"></i> ${escapeHtml(numbers[0])}</span>`
            : escapeHtml(numbers[0]);
    }
    const chipsHtml = numbers.map((num) => `<span class="uc-invoice-chip-badge">${escapeHtml(num)}</span>`).join('');
    return isDuplicateInvoice
        ? `<div class="uc-invoice-badges"><span class="dup-invoice-badge" title="رقم فاتورة متكرر (${dupTotalCount} فواتير بنفس الرقم)"><i class="fas fa-clone"></i></span>${chipsHtml}</div>`
        : `<div class="uc-invoice-badges">${chipsHtml}</div>`;
}
let activeProductDropdownIndex = null;
let highlightedProductOptionIndex = -1;

async function syncCustomItemsToMasterItems(rawNames = []) {
    try {
        if (!window.electronAPI || typeof window.electronAPI.getItems !== 'function') return;
        const currentItems = await window.electronAPI.getItems();
        if (Array.isArray(currentItems)) {
            availableItemsList = currentItems;
        }
        const existingSet = new Set(
            (Array.isArray(availableItemsList) ? availableItemsList : [])
                .map((it) => String(it?.name || '').trim().toLowerCase())
                .filter(Boolean)
        );

        const candidateNames = [];
        const pushCandidate = (val) => {
            const clean = String(val || '').trim();
            if (!clean) return;
            const key = clean.toLowerCase();
            if (existingSet.has(key)) return;
            existingSet.add(key);
            candidateNames.push(clean);
        };

        if (Array.isArray(rawNames)) {
            rawNames.forEach(pushCandidate);
        }
        if (Array.isArray(state.customItemNames)) {
            state.customItemNames.forEach(pushCandidate);
        }
        if (Array.isArray(state.rows)) {
            state.rows.forEach((row) => {
                if (!row || !row.items_json) return;
                try {
                    const parsed = JSON.parse(row.items_json);
                    if (Array.isArray(parsed)) {
                        parsed.forEach((it) => {
                            if (it) pushCandidate(it.name || it.item_name);
                        });
                    }
                } catch (_) {}
            });
        }

        if (!candidateNames.length || typeof window.electronAPI.addItem !== 'function') return;

        let defaultUnitId = null;
        if (typeof window.electronAPI.getUnits === 'function') {
            const units = await window.electronAPI.getUnits();
            if (Array.isArray(units) && units.length) {
                const preferred = units.find((u) => /طن|كجم|كيلو/i.test(String(u?.name || ''))) || units[0];
                defaultUnitId = preferred ? preferred.id : null;
            } else if (typeof window.electronAPI.addUnit === 'function') {
                const addedUnit = await window.electronAPI.addUnit('طن');
                if (addedUnit && addedUnit.id) {
                    defaultUnitId = addedUnit.id;
                }
            }
        }

        for (const cleanName of candidateNames) {
            try {
                await window.electronAPI.addItem({
                    name: cleanName,
                    barcode: '',
                    unit_id: defaultUnitId,
                    cost_price: 0,
                    sale_price: 0,
                    stock_quantity: 0,
                    reorder_level: 0
                });
            } catch (_) {}
        }

        const updatedItems = await window.electronAPI.getItems();
        if (Array.isArray(updatedItems)) {
            availableItemsList = updatedItems;
        }
    } catch (_) {}
}

async function loadAvailableItems() {
    try {
        if (window.electronAPI && typeof window.electronAPI.getItems === 'function') {
            const items = await window.electronAPI.getItems();
            if (Array.isArray(items)) {
                availableItemsList = items;
            }
        }
        await syncCustomItemsToMasterItems();
    } catch (_) {}
}

function getMergedProductNames() {
    const seen = new Set();
    const names = [];
    const pushName = (raw) => {
        const clean = String(raw || '').trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        names.push(clean);
    };

    if (Array.isArray(availableItemsList)) {
        availableItemsList.forEach((item) => {
            if (item && item.name) pushName(item.name);
        });
    }

    if (Array.isArray(state.customItemNames)) {
        state.customItemNames.forEach(pushName);
    }

    if (Array.isArray(state.rows)) {
        state.rows.forEach((row) => {
            if (!row || !row.items_json) return;
            try {
                const parsed = JSON.parse(row.items_json);
                if (Array.isArray(parsed)) {
                    parsed.forEach((it) => {
                        if (it) pushName(it.name || it.item_name);
                    });
                }
            } catch (_) {}
        });
    }

    return names;
}

function positionProductDropdown(inputEl) {
    const portal = document.getElementById('ucProductDropdownPortal');
    if (!portal || !inputEl || portal.classList.contains('hidden')) return;

    const wrap = inputEl.closest('.uc-item-dropdown-wrap') || inputEl;
    const rect = wrap.getBoundingClientRect();
    if (!rect.width && !rect.height) {
        closeProductDropdown();
        return;
    }

    const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;
    const viewportW = window.innerWidth || document.documentElement.clientWidth || 1200;
    const margin = 12;
    const gap = 6;
    const preferredMaxH = 250;

    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;

    const maxH = Math.max(120, Math.min(preferredMaxH, (openUpward ? spaceAbove : spaceBelow) - gap));
    const width = Math.max(rect.width, 200);
    const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - width - 8));

    portal.style.width = `${width}px`;
    portal.style.left = `${left}px`;
    portal.style.maxHeight = `${maxH}px`;

    if (openUpward) {
        portal.style.top = 'auto';
        portal.style.bottom = `${Math.max(8, viewportH - rect.top + gap)}px`;
        portal.classList.add('drop-up');
        portal.classList.remove('drop-down');
    } else {
        portal.style.bottom = 'auto';
        portal.style.top = `${rect.bottom + gap}px`;
        portal.classList.add('drop-down');
        portal.classList.remove('drop-up');
    }
}

function closeProductDropdown() {
    const portal = document.getElementById('ucProductDropdownPortal');
    if (portal) {
        portal.classList.add('hidden');
        portal.classList.remove('drop-up', 'drop-down');
        portal.innerHTML = '';
    }
    document.querySelectorAll('.uc-item-dropdown-wrap.is-open, .uc-item-dropdown-arrow.is-open').forEach((el) => {
        el.classList.remove('is-open');
    });
    activeProductDropdownIndex = null;
    highlightedProductOptionIndex = -1;
}

function highlightProductOption(options) {
    options.forEach((opt, idx) => {
        if (idx === highlightedProductOptionIndex) {
            opt.classList.add('is-highlighted');
            opt.scrollIntoView({ block: 'nearest' });
        } else {
            opt.classList.remove('is-highlighted');
        }
    });
}

function selectProductOption(rowIndex, value) {
    const cleanVal = String(value ?? '').trim();
    if (modalItems[rowIndex]) {
        modalItems[rowIndex].name = cleanVal;
        modalItems[rowIndex].item_name = cleanVal;
    }
    const container = document.getElementById('itemsContainer');
    const input = container?.querySelector(`.item-name[data-index="${rowIndex}"]`);
    if (input) {
        input.value = cleanVal;
    }
    closeProductDropdown();
}

function openProductDropdown(rowIndex, filterText = '', showAll = false) {
    const container = document.getElementById('itemsContainer');
    const inputEl = container?.querySelector(`.item-name[data-index="${rowIndex}"]`);
    const portal = document.getElementById('ucProductDropdownPortal');
    if (!inputEl || !portal) return;

    const allNames = getMergedProductNames();
    const rawQuery = String(filterText ?? '').trim();
    const queryLower = rawQuery.toLowerCase();

    const filtered = showAll || !queryLower
        ? allNames
        : allNames.filter((name) => name.toLowerCase().includes(queryLower));

    const exactMatch = rawQuery
        ? allNames.some((name) => name.toLowerCase() === queryLower)
        : true;

    activeProductDropdownIndex = rowIndex;
    highlightedProductOptionIndex = -1;

    document.querySelectorAll('.uc-item-dropdown-wrap.is-open, .uc-item-dropdown-arrow.is-open').forEach((el) => {
        el.classList.remove('is-open');
    });
    const wrap = inputEl.closest('.uc-item-dropdown-wrap');
    const arrowBtn = wrap?.querySelector('.uc-item-dropdown-arrow');
    wrap?.classList.add('is-open');
    arrowBtn?.classList.add('is-open');

    const currentValTrimmed = String(inputEl.value || '').trim();
    let html = '';

    if (rawQuery && !exactMatch) {
        html += `
            <div class="uc-product-option uc-product-custom-option" role="option" data-value="${escapeHtml(rawQuery)}">
                <span class="uc-product-option-main">
                    <i class="fas fa-plus-circle uc-product-option-icon"></i>
                    <span class="uc-product-option-text">اعتماد الاسم: <strong>${escapeHtml(rawQuery)}</strong></span>
                </span>
                <span class="uc-product-custom-badge">اسم مخصص</span>
            </div>
        `;
    }

    if (filtered.length) {
        html += filtered.map((name) => {
            const isSelected = currentValTrimmed && currentValTrimmed.toLowerCase() === name.toLowerCase();
            return `
                <div class="uc-product-option ${isSelected ? 'is-selected' : ''}" role="option" data-value="${escapeHtml(name)}">
                    <span class="uc-product-option-main">
                        <i class="fas fa-cube uc-product-option-icon"></i>
                        <span class="uc-product-option-text">${escapeHtml(name)}</span>
                    </span>
                    ${isSelected ? '<i class="fas fa-check uc-product-option-check"></i>' : ''}
                </div>
            `;
        }).join('');
    } else if (!rawQuery) {
        html = `
            <div class="uc-product-empty">
                <i class="fas fa-box-open"></i>
                <span>اكتب اسم المنتج مباشرة أو أضف أصنافاً من الإعدادات</span>
            </div>
        `;
    }

    portal.innerHTML = html;
    portal.classList.remove('hidden');
    positionProductDropdown(inputEl);

    const optionEls = Array.from(portal.querySelectorAll('.uc-product-option'));
    optionEls.forEach((optEl, idx) => {
        optEl.addEventListener('mousedown', (e) => {
            e.preventDefault();
            selectProductOption(rowIndex, optEl.dataset.value || '');
        });
        optEl.addEventListener('mouseenter', () => {
            highlightedProductOptionIndex = idx;
            highlightProductOption(optionEls);
        });
    });
}

function syncModalItemsFromDOM() {
    const container = document.getElementById('itemsContainer');
    if (!container) return;
    const rows = container.querySelectorAll('.item-row');
    rows.forEach((rowEl) => {
        const idx = Number(rowEl.dataset.index);
        if (!modalItems[idx]) return;
        const nameInput = rowEl.querySelector('.item-name');
        const tonsInput = rowEl.querySelector('.item-tons');
        const priceInput = rowEl.querySelector('.item-price');
        if (nameInput) {
            const cleanName = String(nameInput.value || '').trim();
            modalItems[idx].name = cleanName;
            modalItems[idx].item_name = cleanName;
        }
        if (tonsInput) {
            modalItems[idx].tons = tonsInput.value;
        }
        if (priceInput) {
            modalItems[idx].price = priceInput.value;
        }
        const tons = Number(modalItems[idx].tons) || 0;
        const price = Number(modalItems[idx].price) || 0;
        modalItems[idx].total = roundMoney(tons * price);
    });
}

function roundMoney(value) {
    const n = Number(value) || 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

function initModalItems(initialItems) {
    closeProductDropdown();
    if (Array.isArray(initialItems) && initialItems.length) {
        modalItems = initialItems.map((item) => {
            const name = item.name !== undefined && item.name !== null ? item.name : (item.item_name || '');
            const tons = item.tons !== undefined && item.tons !== null ? item.tons : '';
            const price = item.price !== undefined && item.price !== null ? item.price : '';
            const total = roundMoney((Number(tons) || 0) * (Number(price) || 0));
            return { name, item_name: name, tons, price, total };
        });
    } else {
        modalItems = [{ name: '', item_name: '', tons: '', price: '', total: 0 }];
    }
    renderModalItems();
}

function renderModalItems() {
    const container = document.getElementById('itemsContainer');
    if (!container) return;

    closeProductDropdown();
    const canDelete = modalItems.length > 1;
    container.innerHTML = modalItems.map((item, index) => `
        <div class="item-row" data-index="${index}">
            <div class="uc-item-dropdown-wrap" data-index="${index}">
                <input type="text" class="form-control item-name" data-index="${index}" placeholder="اسم المنتج (اختر أو اكتب)..." value="${escapeHtml(item.name || item.item_name || '')}" autocomplete="off">
                <button type="button" class="uc-item-dropdown-arrow" data-index="${index}" tabindex="-1" aria-label="عرض قائمة المنتجات">
                    <i class="fas fa-chevron-down"></i>
                </button>
            </div>
            <div class="input-with-unit">
                <input type="number" class="form-control item-tons" data-index="${index}" min="0" step="any" placeholder="عدد الأطنان" value="${item.tons}" required>
                <span class="unit-badge">طن</span>
            </div>
            <div class="input-with-unit">
                <input type="number" class="form-control item-price" data-index="${index}" min="0" step="any" placeholder="سعر الطن" value="${item.price}" required>
                <span class="unit-badge">$</span>
            </div>
            <div class="input-with-unit">
                <input type="text" class="form-control item-total uneditable" value="${formatMoney(item.total)}" readonly>
                <span class="unit-badge">$</span>
            </div>
            <button type="button" class="btn btn-outline remove-item-btn" data-index="${index}" style="${canDelete ? '' : 'visibility: hidden;'}" title="حذف هذا البند">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `).join('');

    container.querySelectorAll('.item-name').forEach((input) => {
        input.addEventListener('focus', (e) => {
            const idx = Number(e.target.dataset.index);
            openProductDropdown(idx, e.target.value, true);
        });

        input.addEventListener('click', (e) => {
            const idx = Number(e.target.dataset.index);
            const portal = document.getElementById('ucProductDropdownPortal');
            if (portal?.classList.contains('hidden') || activeProductDropdownIndex !== idx) {
                openProductDropdown(idx, e.target.value, true);
            }
        });

        input.addEventListener('input', (e) => {
            const idx = Number(e.target.dataset.index);
            if (modalItems[idx]) {
                modalItems[idx].name = e.target.value;
                modalItems[idx].item_name = e.target.value;
            }
            openProductDropdown(idx, e.target.value, false);
        });

        input.addEventListener('keydown', (e) => {
            const idx = Number(e.target.dataset.index);
            const portal = document.getElementById('ucProductDropdownPortal');
            const isOpen = portal && !portal.classList.contains('hidden') && activeProductDropdownIndex === idx;
            const options = isOpen ? Array.from(portal.querySelectorAll('.uc-product-option')) : [];

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!isOpen) {
                    openProductDropdown(idx, e.target.value, true);
                    return;
                }
                if (options.length) {
                    highlightedProductOptionIndex = (highlightedProductOptionIndex + 1) % options.length;
                    highlightProductOption(options);
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!isOpen) {
                    openProductDropdown(idx, e.target.value, true);
                    return;
                }
                if (options.length) {
                    highlightedProductOptionIndex = highlightedProductOptionIndex <= 0 ? options.length - 1 : highlightedProductOptionIndex - 1;
                    highlightProductOption(options);
                }
            } else if (e.key === 'Enter') {
                if (isOpen) {
                    e.preventDefault();
                    if (highlightedProductOptionIndex >= 0 && options[highlightedProductOptionIndex]) {
                        selectProductOption(idx, options[highlightedProductOptionIndex].dataset.value || '');
                    } else {
                        closeProductDropdown();
                    }
                }
            } else if (e.key === 'Escape') {
                if (isOpen) {
                    e.preventDefault();
                    e.stopPropagation();
                    closeProductDropdown();
                }
            } else if (e.key === 'Tab') {
                closeProductDropdown();
            }
        });
    });

    container.querySelectorAll('.uc-item-dropdown-arrow').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
        });
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const idx = Number(btn.dataset.index);
            const portal = document.getElementById('ucProductDropdownPortal');
            const isOpenForRow = portal && !portal.classList.contains('hidden') && activeProductDropdownIndex === idx;
            if (isOpenForRow) {
                closeProductDropdown();
                return;
            }
            const input = container.querySelector(`.item-name[data-index="${idx}"]`);
            if (input) {
                input.focus();
                openProductDropdown(idx, input.value, true);
            }
        });
    });

    container.querySelectorAll('.item-tons').forEach((input) => {
        input.addEventListener('input', (e) => {
            const idx = Number(e.target.dataset.index);
            if (modalItems[idx]) {
                modalItems[idx].tons = e.target.value;
                const tons = Number(e.target.value) || 0;
                const price = Number(modalItems[idx].price) || 0;
                modalItems[idx].total = roundMoney(tons * price);
                const totalEl = container.querySelector(`.item-row[data-index="${idx}"] .item-total`);
                if (totalEl) totalEl.value = formatMoney(modalItems[idx].total);
                updateTotalPreview();
            }
        });
    });

    container.querySelectorAll('.item-price').forEach((input) => {
        input.addEventListener('input', (e) => {
            const idx = Number(e.target.dataset.index);
            if (modalItems[idx]) {
                modalItems[idx].price = e.target.value;
                const tons = Number(modalItems[idx].tons) || 0;
                const price = Number(e.target.value) || 0;
                modalItems[idx].total = roundMoney(tons * price);
                const totalEl = container.querySelector(`.item-row[data-index="${idx}"] .item-total`);
                if (totalEl) totalEl.value = formatMoney(modalItems[idx].total);
                updateTotalPreview();
            }
        });
    });

    container.querySelectorAll('.remove-item-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.index);
            if (modalItems.length > 1) {
                modalItems.splice(idx, 1);
                renderModalItems();
                updateTotalPreview();
            }
        });
    });

    updateTotalPreview();
}

function updateTotalPreview() {
    let totalTons = 0;
    let totalUsd = 0;

    modalItems.forEach((item) => {
        const tons = Number(item.tons) || 0;
        const price = Number(item.price) || 0;
        totalTons += tons;
        totalUsd += roundMoney(tons * price);
    });

    totalTons = Math.round((totalTons + Number.EPSILON) * 1000) / 1000;
    totalUsd = roundMoney(totalUsd);
    const avgPrice = totalTons > 0 ? roundMoney(totalUsd / totalTons) : 0;

    const tonsInput = document.getElementById('tonsCount');
    if (tonsInput) {
        tonsInput.value = totalTons > 0 ? totalTons : '0.00';
    }

    const priceInput = document.getElementById('tonPrice');
    if (priceInput) {
        priceInput.value = avgPrice > 0 ? formatMoney(avgPrice) : '0.00';
    }

    const totalInput = document.getElementById('totalUsd');
    if (totalInput) {
        totalInput.value = formatMoney(totalUsd);
    }

    const discountInput = document.getElementById('discountUsd');
    let discount = Number(discountInput?.value) || 0;
    if (discount < 0) {
        discount = 0;
        if (discountInput) discountInput.value = '';
    }
    const net = Math.max(0, totalUsd - discount);
    const netInput = document.getElementById('netUsd');
    if (netInput) {
        netInput.value = formatMoney(net);
    }
}

function getTonsPriceDisplay(row) {
    let items = null;
    if (row.items_json) {
        try {
            items = JSON.parse(row.items_json);
        } catch (_) {}
    }
    if (Array.isArray(items) && items.length > 1) {
        const itemNames = items.map((it) => (it && (it.name || it.item_name)) || '').filter(Boolean);
        const subtitle = itemNames.length ? `<div style="font-size: 0.82rem; font-weight: 700; color: #0284c7; margin-top: 4px;"><i class="fas fa-cube" style="font-size: 0.74rem; margin-inline-end: 4px;"></i>${escapeHtml(itemNames.join(' ، '))}</div>` : '';
        return `<div><strong>${formatQuantity(row.tons_count)} طن</strong> <span class="discount-badge" style="background: rgba(59, 130, 246, 0.12); color: #2563eb; margin-inline-start: 4px;">(${items.length} أصناف)</span>${subtitle}</div>`;
    }
    const singleName = (Array.isArray(items) && items[0] && (items[0].name || items[0].item_name)) || '';
    if (singleName) {
        return `<div><div><strong>${formatQuantity(row.tons_count)} طن</strong> × ${formatMoney(row.ton_price)} $</div><div style="font-size: 0.82rem; font-weight: 700; color: #0284c7; margin-top: 4px;"><i class="fas fa-cube" style="font-size: 0.74rem; margin-inline-end: 4px;"></i>${escapeHtml(singleName)}</div></div>`;
    }
    return `${formatQuantity(row.tons_count)} طن × ${formatMoney(row.ton_price)} $`;
}

function formatRemainingText(row) {
    const value = Number(row.remaining_value) || 0;
    const amount = Number(row.remaining_usd) || 0;
    if (value <= 0 && amount <= 0) return '';

    if (String(row.remaining_type || 'percent') === 'usd') {
        return `المتبقي ${formatMoney(amount)} $`;
    }

    return `المتبقي ${formatMoney(value)}% = ${formatMoney(amount)} $`;
}

document.addEventListener('DOMContentLoaded', async () => {
    if (window.i18n && typeof window.i18n.loadArabicDictionary === 'function') {
        ar = await window.i18n.loadArabicDictionary();
    }

    renderPage();
    bindEvents();
    document.getElementById('recordDate').value = today();
    await refreshDocumentNumber();
    await loadRecords();
    await loadAvailableItems();
});

function renderPage() {
    document.getElementById('app').innerHTML = `
        ${buildTopNavHTML()}
        <main class="petty-page under-collection-page">
            <section class="petty-hero">
                <div class="hero-shapes">
                    <span class="hero-shape shape-1"></span>
                    <span class="hero-shape shape-2"></span>
                    <span class="hero-shape shape-3"></span>
                </div>
                <div class="hero-content">
                    <h1>تحت التحصيل</h1>
                    <p>تسجيل ومتابعة الفواتير التي لم يتم تحصيلها بعد</p>
                </div>
                <div class="hero-bottom">
                    <div class="petty-hero-actions">
                        <button type="button" class="btn btn-primary" id="openAddModalBtn" style="padding: 10px 24px; font-weight: bold; border-radius: 8px;">
                            <i class="fas fa-plus"></i>
                            تسجيل تحت التحصيل
                        </button>
                        <button type="button" class="btn btn-outline" id="exportPdfBtn">
                            <i class="fas fa-file-pdf"></i>
                            تصدير PDF
                        </button>
                    </div>
                </div>
            </section>

            <section class="stats-container petty-stats">
                <div class="stat-card stat-total">
                    <div class="stat-icon"><i class="fas fa-dollar-sign"></i></div>
                    <div class="stat-info">
                        <div class="stat-title" title="إجمالي الفواتير بالدولار">إجمالي الفواتير ($)</div>
                        <div class="stat-value" id="underCollectionTotalAmount">0.00</div>
                        <div id="underCollectionTotalSurplusNote" style="display: none;"></div>
                    </div>
                </div>
                <div class="stat-card stat-collected">
                    <div class="stat-icon"><i class="fas fa-check-double"></i></div>
                    <div class="stat-info">
                        <div class="stat-title" title="إجمالي المحصل بالدولار">إجمالي المحصل ($)</div>
                        <div class="stat-value" id="underCollectionTotalCollected">0.00</div>
                        <div id="underCollectionCollectedSurplusNote" style="display: none;"></div>
                    </div>
                </div>
                <div class="stat-card stat-remaining" id="underCollectionRemainingCard" role="button" tabindex="0" title="اضغط لعرض تفاصيل الفواتير المتبقية وفلترتها">
                    <div class="stat-icon"><i class="fas fa-clock"></i></div>
                    <div class="stat-info">
                        <div class="stat-title" title="إجمالي الفواتير بالدولار بعد التحصيل">المتبقي بعد التحصيل</div>
                        <div class="stat-value" id="underCollectionTotalRemaining">0.00</div>
                        <div id="underCollectionRemainingNote" class="stat-discount-note"></div>
                    </div>
                </div>
                <div class="stat-card stat-bank-remaining" id="underCollectionBankRemainingCard" role="button" tabindex="0" title="اضغط لعرض تفاصيل الفواتير الموجودة في حساب البنك">
                    <div class="stat-icon"><i class="fas fa-university"></i></div>
                    <div class="stat-info">
                        <div class="stat-title" title="إجمالي المتبقي في حساب البنك">المتبقي في البنك</div>
                        <div class="stat-value" id="underCollectionTotalBankRemaining">0.00</div>
                        <div id="underCollectionBankRemainingNote" class="stat-bank-note"></div>
                    </div>
                </div>
                <div class="stat-card stat-discount" id="underCollectionDiscountCard" role="button" tabindex="0" title="اضغط لعرض تفاصيل الفواتير المخصومة">
                    <div class="stat-icon"><i class="fas fa-tags"></i></div>
                    <div class="stat-info">
                        <div class="stat-title" title="إجمالي الخصم بالدولار">إجمالي الخصم ($)</div>
                        <div class="stat-value" id="underCollectionTotalDiscount">0.00</div>
                        <div id="underCollectionDiscountNote" class="stat-discount-note"></div>
                    </div>
                </div>
                <div class="stat-card stat-count">
                    <div class="stat-icon"><i class="fas fa-file-invoice"></i></div>
                    <div class="stat-info">
                        <div class="stat-title">عدد السجلات</div>
                        <div class="stat-value" id="underCollectionTotalCount">0</div>
                    </div>
                </div>
            </section>

            <section class="invoice-form-container petty-filters-card">
                <div class="invoice-shell">
                    <div class="form-title-row" style="padding-bottom: 0; border-bottom: none;"></div>
                    <div class="invoice-top-grid filter-grid">
                        <div class="form-group">
                            <label>التاريخ من</label>
                            <input type="date" id="startDate" class="form-control">
                        </div>
                        <div class="form-group">
                            <label>التاريخ إلى</label>
                            <input type="date" id="endDate" class="form-control">
                        </div>
                        <div class="form-group">
                            <label>رقم الفاتورة</label>
                            <input type="text" id="invoiceNumberFilter" class="form-control" placeholder="بحث برقم الفاتورة...">
                        </div>
                        <div class="form-group">
                            <label>البيان</label>
                            <input type="text" id="statementFilter" class="form-control" placeholder="بحث بالبيان...">
                        </div>
                        <div class="petty-filter-actions">
                            <button type="button" class="btn btn-primary" id="filterBtn" style="border-radius: 8px; flex: 1;">
                                <i class="fas fa-search" style="margin-inline-end: 5px;"></i> بحث
                            </button>
                            <button type="button" class="btn btn-outline" id="resetFilterBtn" style="border-radius: 8px; flex: 1;">
                                <i class="fas fa-times" style="margin-inline-end: 5px;"></i> مسح
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            <section class="invoice-form-container print-container">
                <div class="invoice-shell" style="padding-bottom: 10px;">
                    <div class="form-title-row" style="border-bottom: none; padding-bottom: 0;">
                        <h2 class="form-title">كشف تحت التحصيل</h2>
                    </div>

                    <div class="petty-print-title">
                        <h2>كشف تحت التحصيل</h2>
                        <p id="printRange"></p>
                    </div>

                    <div class="petty-table-wrap">
                        <table class="petty-table">
                            <thead>
                                <tr>
                                    <th>التسلسل</th>
                                    <th>التاريخ</th>
                                    <th>نوع الحاوية</th>
                                    <th>البيان</th>
                                    <th>رقم الفاتورة</th>
                                    <th>عدد الأطنان * السعر</th>
                                    <th>إجمالي الفاتورة بالدولار</th>
                                    <th>إجراءات</th>
                                    <th>تم التحصيل</th>
                                </tr>
                            </thead>
                            <tbody id="recordsBody"></tbody>
                        </table>
                    </div>
                    <div class="petty-pagination" id="pagination"></div>
                </div>
            </section>
        </main>

        <div id="addRecordModal" class="petty-modal-overlay hidden">
            <div class="petty-modal-card" role="dialog" aria-modal="true" aria-labelledby="underCollectionModalTitle">
                <div class="petty-modal-header">
                    <div class="petty-modal-title">
                        <i class="fas fa-file-invoice-dollar"></i>
                        <h2 id="underCollectionModalTitle">إضافة سجل تحت التحصيل</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeModalBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <form id="underCollectionForm">
                    <div class="petty-modal-body">
                        <div id="underCollectionLinkedAlert" style="display: none; align-items: center; gap: 8px; background: rgba(59, 130, 246, 0.12); color: #2563eb; padding: 10px 14px; border-radius: 8px; border: 1px solid rgba(59, 130, 246, 0.25); font-weight: 600; font-size: 0.9rem; margin-bottom: 14px;">
                            <i class="fas fa-link"></i>
                            <span>تنبيه: هذا السجل مرتبط بمستند تشغيل وحركة خزينة، وسيتم تحديثهما تلقائياً عند حفظ التعديلات.</span>
                        </div>
                        <div class="petty-modal-grid">
                            <div class="petty-modal-row three-cols">
                                <div class="form-group">
                                    <label><i class="fas fa-hashtag text-icon"></i> التسلسل</label>
                                    <input type="text" id="documentNumber" class="form-control uneditable" readonly>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-calendar-alt text-icon"></i> التاريخ</label>
                                    <input type="date" id="recordDate" class="form-control" required>
                                </div>
                                <div class="form-group">
                                    <div class="uc-invoice-label-row">
                                        <label><i class="fas fa-file-invoice text-icon"></i> أرقام الفواتير <span class="required-asterisk">*</span></label>
                                        <div class="uc-invoice-tags-list" id="invoiceTagsList"></div>
                                    </div>
                                    <div class="uc-invoice-tags-box" id="invoiceTagsBox">
                                        <div class="uc-invoice-input-row">
                                            <input type="text" id="invoiceNumber" class="form-control" placeholder="اكتب رقم الفاتورة واضغط Enter أو +" autocomplete="off">
                                            <button type="button" class="btn btn-outline uc-add-invoice-btn" id="addInvoiceTagBtn" title="إضافة رقم فاتورة">
                                                <i class="fas fa-plus"></i>
                                            </button>
                                        </div>
                                        <div id="invoiceDuplicateWarning" class="uc-invoice-duplicate-warning" style="display: none;"></div>
                                    </div>
                                </div>
                            </div>

                            <div class="petty-modal-row">
                                <div class="form-group">
                                    <label><i class="fas fa-box text-icon"></i> نوع الحاوية <span class="required-asterisk">*</span></label>
                                    <div class="container-type-box">
                                        <input type="number" id="containerCount" class="form-control" min="1" step="1" placeholder="عدد الحاويات" required>
                                        <div class="container-size-options">
                                            <label class="check-pill"><input type="checkbox" id="container20"> 20</label>
                                            <label class="check-pill"><input type="checkbox" id="container40"> 40</label>
                                        </div>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-pen text-icon"></i> البيان <span class="required-asterisk">*</span></label>
                                    <input type="text" id="statement" class="form-control statement-input" placeholder="اكتب البيان..." required>
                                </div>
                            </div>

                            <div class="items-breakdown-card" style="grid-column: 1 / -1;">
                                <div class="items-breakdown-header">
                                    <label style="margin: 0; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
                                        <i class="fas fa-cubes text-icon"></i> بنود الفاتورة (الأوزان والأسعار) <span class="required-asterisk">*</span>
                                    </label>
                                    <button type="button" class="btn btn-outline add-item-btn" id="addItemRowBtn">
                                        <i class="fas fa-plus"></i> إضافة بند آخر
                                    </button>
                                </div>
                                <div class="item-row-header">
                                    <div>اسم المنتج</div>
                                    <div>عدد الأطنان</div>
                                    <div>سعر الطن ($)</div>
                                    <div>الإجمالي ($)</div>
                                    <div></div>
                                </div>
                                <div id="itemsContainer" class="items-table-wrapper"></div>
                            </div>

                            <div class="petty-modal-row six-cols">
                                <div class="form-group">
                                    <label><i class="fas fa-weight-hanging text-icon"></i> إجمالي الأطنان</label>
                                    <div class="input-with-unit">
                                        <input type="text" id="tonsCount" class="form-control uneditable" value="0.00" readonly>
                                        <span class="unit-badge">طن</span>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-tag text-icon"></i> متوسط السعر</label>
                                    <div class="input-with-unit">
                                        <input type="text" id="tonPrice" class="form-control uneditable" value="0.00" readonly>
                                        <span class="unit-badge">$</span>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-dollar-sign text-icon"></i> إجمالي الفاتورة</label>
                                    <div class="input-with-unit">
                                        <input type="text" id="totalUsd" class="form-control uneditable" value="0.00" readonly>
                                        <span class="unit-badge">$</span>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-percent text-icon"></i> الخصم</label>
                                    <div class="input-with-unit">
                                        <input type="number" id="discountUsd" class="form-control" min="0" step="any" placeholder="0.00">
                                        <span class="unit-badge">$</span>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-receipt text-icon"></i> الصافي</label>
                                    <div class="input-with-unit">
                                        <input type="text" id="netUsd" class="form-control uneditable" value="0.00" readonly>
                                        <span class="unit-badge">$</span>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-hand-holding-usd text-icon"></i> المتبقي</label>
                                    <div class="remaining-alert-box">
                                        <select id="remainingType" class="form-control">
                                            <option value="percent" selected>%</option>
                                            <option value="usd">$</option>
                                        </select>
                                        <input type="number" id="remainingValue" class="form-control" min="0" step="any" placeholder="المتبقي">
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="petty-modal-footer">
                        <button type="button" class="btn btn-outline" id="previewOperationBtn" style="margin-inline-end: auto; display: inline-flex; align-items: center; gap: 8px; font-weight: 700; color: #0284c7; border-color: rgba(2, 132, 199, 0.4);">
                            <i class="fas fa-eye"></i> معاينة مستند التشغيل المتوقع
                        </button>
                        <button type="button" class="btn btn-outline" id="cancelModalBtn">إلغاء</button>
                        <button type="submit" class="btn btn-primary submit-btn">
                            <i class="fas fa-check-circle"></i> حفظ واعتماد
                        </button>
                    </div>
                </form>
            </div>
        </div>

        <div id="operationPreviewModal" class="petty-modal-overlay hidden" style="z-index: 100001;">
            <div class="petty-modal-card" style="width: min(92vw, 660px); max-width: 660px;" role="dialog" aria-modal="true" aria-labelledby="opPreviewTitle">
                <div class="petty-modal-header" style="padding: 14px 22px;">
                    <div class="petty-modal-title">
                        <i class="fas fa-cogs" style="color: #0284c7;"></i>
                        <h2 id="opPreviewTitle">معاينة مستند التشغيل وحركة الخزينة</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeOpPreviewBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="petty-modal-body" id="opPreviewContent" style="padding: 18px 22px; max-height: 80vh;"></div>
                <div class="petty-modal-footer" style="padding: 12px 22px; justify-content: flex-end;">
                    <button type="button" class="btn btn-primary" id="confirmOpPreviewBtn" style="border-radius: 8px; padding: 8px 24px;">
                        إغلاق المعاينة
                    </button>
                </div>
            </div>
        </div>
        <div id="discountDetailsModal" class="petty-modal-overlay hidden" style="z-index: 100001;">
            <div class="petty-modal-card discount-details-modal-card" role="dialog" aria-modal="true" aria-labelledby="discountDetailsTitle">
                <div class="petty-modal-header" style="padding: 14px 22px;">
                    <div class="petty-modal-title">
                        <i class="fas fa-tags" style="color: #e11d48;"></i>
                        <h2 id="discountDetailsTitle">تفاصيل الفواتير المخصومة (تحت التحصيل)</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeDiscountDetailsBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="petty-modal-body" id="discountDetailsContent" style="padding: 18px 22px; max-height: 80vh;"></div>
                <div class="petty-modal-footer" style="padding: 12px 22px; justify-content: flex-end;">
                    <button type="button" class="btn btn-primary" id="confirmDiscountDetailsBtn" style="border-radius: 8px; padding: 8px 24px;">
                        إغلاق
                    </button>
                </div>
            </div>
        </div>
        <div id="remainingDetailsModal" class="petty-modal-overlay hidden" style="z-index: 100001;">
            <div class="petty-modal-card remaining-details-modal-card" role="dialog" aria-modal="true" aria-labelledby="remainingDetailsTitle">
                <div class="petty-modal-header" style="padding: 14px 22px;">
                    <div class="petty-modal-title">
                        <i class="fas fa-percentage" style="color: #d97706;"></i>
                        <h2 id="remainingDetailsTitle">تفاصيل الفواتير المتبقية ونسب التحصيل</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeRemainingDetailsBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="petty-modal-body" id="remainingDetailsContent" style="padding: 18px 22px; max-height: 80vh;"></div>
                <div class="petty-modal-footer" style="padding: 12px 22px; justify-content: space-between;">
                    <button type="button" class="btn btn-outline" id="exportRemainingPdfBtn" style="border-radius: 8px; padding: 8px 18px; font-weight: 700; display: inline-flex; align-items: center; gap: 8px;">
                        <i class="fas fa-file-pdf"></i> تصدير PDF للنتيجة الحالية
                    </button>
                    <button type="button" class="btn btn-primary" id="confirmRemainingDetailsBtn" style="border-radius: 8px; padding: 8px 24px;">
                        إغلاق
                    </button>
                </div>
            </div>
        </div>
        <div id="bankRemainingDetailsModal" class="petty-modal-overlay hidden" style="z-index: 100001;">
            <div class="petty-modal-card bank-remaining-modal-card" role="dialog" aria-modal="true" aria-labelledby="bankRemainingDetailsTitle">
                <div class="petty-modal-header" style="padding: 14px 22px;">
                    <div class="petty-modal-title">
                        <i class="fas fa-university" style="color: #7c3aed;"></i>
                        <h2 id="bankRemainingDetailsTitle">تفاصيل الفواتير الموجودة في حساب الشركة بالبنك</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeBankRemainingDetailsBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="petty-modal-body" id="bankRemainingDetailsContent" style="padding: 18px 22px; max-height: 80vh;"></div>
                <div class="petty-modal-footer" style="padding: 12px 22px; justify-content: space-between;">
                    <button type="button" class="btn btn-outline" id="exportBankRemainingPdfBtn" style="border-radius: 8px; padding: 8px 18px; font-weight: 700; display: inline-flex; align-items: center; gap: 8px;">
                        <i class="fas fa-file-pdf"></i> تصدير PDF
                    </button>
                    <button type="button" class="btn btn-primary" id="confirmBankRemainingDetailsBtn" style="border-radius: 8px; padding: 8px 24px;">
                        إغلاق
                    </button>
                </div>
            </div>
        </div>
        <div id="ucProductDropdownPortal" class="uc-product-dropdown hidden" role="listbox"></div>
    `;
}

function bindEvents() {
    document.getElementById('underCollectionForm').addEventListener('submit', saveRecord);

    document.addEventListener('mousedown', (e) => {
        const portal = document.getElementById('ucProductDropdownPortal');
        if (!portal || portal.classList.contains('hidden')) return;
        if (portal.contains(e.target) || e.target.closest('.uc-item-dropdown-wrap')) return;
        closeProductDropdown();
    });

    window.addEventListener('resize', () => {
        if (activeProductDropdownIndex === null) return;
        const input = document.querySelector(`#itemsContainer .item-name[data-index="${activeProductDropdownIndex}"]`);
        if (input) positionProductDropdown(input);
    });

    window.addEventListener('scroll', (e) => {
        const portal = document.getElementById('ucProductDropdownPortal');
        if (!portal || portal.classList.contains('hidden') || activeProductDropdownIndex === null) return;
        if (e.target === portal || portal.contains(e.target)) return;
        const input = document.querySelector(`#itemsContainer .item-name[data-index="${activeProductDropdownIndex}"]`);
        if (input) positionProductDropdown(input);
    }, true);

    const triggerSearch = () => {
        state.page = 1;
        loadRecords();
    };

    document.getElementById('filterBtn').addEventListener('click', triggerSearch);
    document.getElementById('invoiceNumberFilter')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            triggerSearch();
        }
    });
    document.getElementById('statementFilter')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            triggerSearch();
        }
    });

    document.getElementById('resetFilterBtn').addEventListener('click', () => {
        document.getElementById('startDate').value = '';
        document.getElementById('endDate').value = '';
        const inv = document.getElementById('invoiceNumberFilter');
        if (inv) inv.value = '';
        const st = document.getElementById('statementFilter');
        if (st) st.value = '';
        state.page = 1;
        loadRecords();
    });

    document.getElementById('exportPdfBtn').addEventListener('click', exportPdf);
    document.getElementById('discountUsd')?.addEventListener('input', updateTotalPreview);

    const invoiceInputEl = document.getElementById('invoiceNumber');
    document.getElementById('addInvoiceTagBtn')?.addEventListener('click', () => {
        commitPendingInvoiceInput();
        invoiceInputEl?.focus();
    });
    invoiceInputEl?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ',' || e.key === '،') {
            e.preventDefault();
            commitPendingInvoiceInput();
        }
    });
    invoiceInputEl?.addEventListener('input', () => {
        updateInvoiceDuplicateWarningUI();
    });
    invoiceInputEl?.addEventListener('blur', () => {
        commitPendingInvoiceInput();
    });

    document.getElementById('addItemRowBtn')?.addEventListener('click', () => {
        syncModalItemsFromDOM();
        modalItems.push({ name: '', item_name: '', tons: '', price: '', total: 0 });
        renderModalItems();
    });

    const modal = document.getElementById('addRecordModal');
    document.getElementById('openAddModalBtn').addEventListener('click', async () => {
        closeProductDropdown();
        state.editingId = null;
        modalInvoiceNumbers = [];
        document.getElementById('underCollectionForm').reset();
        renderInvoiceTags();
        document.getElementById('recordDate').value = today();
        document.getElementById('discountUsd').value = '';
        document.getElementById('remainingType').value = 'percent';
        const alertEl = document.getElementById('underCollectionLinkedAlert');
        if (alertEl) alertEl.style.display = 'none';
        if (!availableItemsList.length) {
            await loadAvailableItems();
        }
        initModalItems([{ name: '', item_name: '', tons: '', price: '', total: 0 }]);
        await refreshDocumentNumber();
        modal.classList.remove('hidden');
    });

    const closeModal = () => {
        closeProductDropdown();
        state.editingId = null;
        modal.classList.add('hidden');
    };
    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    document.getElementById('previewOperationBtn')?.addEventListener('click', openOperationPreview);
    document.getElementById('closeOpPreviewBtn')?.addEventListener('click', closeOperationPreview);
    document.getElementById('confirmOpPreviewBtn')?.addEventListener('click', closeOperationPreview);
    const opPreviewModal = document.getElementById('operationPreviewModal');
    opPreviewModal?.addEventListener('click', (e) => {
        if (e.target === opPreviewModal) closeOperationPreview();
    });

    const discountCard = document.getElementById('underCollectionDiscountCard');
    discountCard?.addEventListener('click', openDiscountDetailsModal);
    discountCard?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openDiscountDetailsModal();
        }
    });
    document.getElementById('closeDiscountDetailsBtn')?.addEventListener('click', closeDiscountDetailsModal);
    document.getElementById('confirmDiscountDetailsBtn')?.addEventListener('click', closeDiscountDetailsModal);
    const discountDetailsModal = document.getElementById('discountDetailsModal');
    discountDetailsModal?.addEventListener('click', (e) => {
        if (e.target === discountDetailsModal) closeDiscountDetailsModal();
    });

    const remainingCard = document.getElementById('underCollectionRemainingCard');
    remainingCard?.addEventListener('click', openRemainingDetailsModal);
    remainingCard?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openRemainingDetailsModal();
        }
    });
    document.getElementById('closeRemainingDetailsBtn')?.addEventListener('click', closeRemainingDetailsModal);
    document.getElementById('confirmRemainingDetailsBtn')?.addEventListener('click', closeRemainingDetailsModal);
    document.getElementById('exportRemainingPdfBtn')?.addEventListener('click', exportRemainingDetailsPdf);
    const remainingDetailsModal = document.getElementById('remainingDetailsModal');
    remainingDetailsModal?.addEventListener('click', (e) => {
        if (e.target === remainingDetailsModal) closeRemainingDetailsModal();
    });

    const bankRemainingCard = document.getElementById('underCollectionBankRemainingCard');
    bankRemainingCard?.addEventListener('click', openBankRemainingDetailsModal);
    bankRemainingCard?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openBankRemainingDetailsModal();
        }
    });
    document.getElementById('closeBankRemainingDetailsBtn')?.addEventListener('click', closeBankRemainingDetailsModal);
    document.getElementById('confirmBankRemainingDetailsBtn')?.addEventListener('click', closeBankRemainingDetailsModal);
    document.getElementById('exportBankRemainingPdfBtn')?.addEventListener('click', exportBankRemainingDetailsPdf);
    const bankRemainingDetailsModal = document.getElementById('bankRemainingDetailsModal');
    bankRemainingDetailsModal?.addEventListener('click', (e) => {
        if (e.target === bankRemainingDetailsModal) closeBankRemainingDetailsModal();
    });

    window.financialPagination?.bind(document.getElementById('pagination'), {
        onPageChange: (page) => {
            state.page = page;
            loadRecords();
        },
        onPageSizeChange: (pageSize) => {
            state.pageSize = pageSize;
            state.page = 1;
            loadRecords();
        }
    });
}

function openOperationPreview() {
    closeProductDropdown();
    syncModalItemsFromDOM();
    let totalTons = 0;
    const itemNames = [];
    modalItems.forEach((item) => {
        totalTons += Number(item.tons) || 0;
        const n = String(item.name || item.item_name || '').trim();
        if (n) itemNames.push(n);
    });
    totalTons = Math.round((totalTons + Number.EPSILON) * 1000) / 1000;

    commitPendingInvoiceInput();
    const invoiceNumber = getModalInvoiceNumbersString() || '---';
    const recordDate = document.getElementById('recordDate')?.value || today();
    const statement = document.getElementById('statement')?.value?.trim() || '---';
    const operationAmount = roundMoney(totalTons * 2000);

    const containerCount = document.getElementById('containerCount')?.value || '0';
    const is20 = document.getElementById('container20')?.checked;
    const is40 = document.getElementById('container40')?.checked;
    const containerSizes = [];
    if (is20) containerSizes.push('20');
    if (is40) containerSizes.push('40');
    const containerText = `${containerCount} حاوية ${containerSizes.length ? `(${containerSizes.join(' + ')})` : ''}`;

    const contentEl = document.getElementById('opPreviewContent');
    if (!contentEl) return;

    contentEl.innerHTML = `
        <div class="op-preview-banner">
            <i class="fas fa-info-circle"></i>
            <span>سيتم إنشاء هذا القيد آلياً في شاشة (التشغيل) وحركة الخزينة فور الضغط على "حفظ واعتماد":</span>
        </div>

        <div class="op-preview-highlight">
            <div>
                <div style="font-size: 0.85rem; font-weight: 700; color: var(--text-muted);">قيمة مصروف التشغيل (2,000 ج.م / طن)</div>
                <div style="font-size: 1.4rem; font-weight: 900; color: #10b981; margin-top: 2px;">
                    ${formatMoney(operationAmount)} <span style="font-size: 0.9rem; font-weight: 700;">ج.م</span>
                </div>
            </div>
            <div style="text-align: left;">
                <span class="discount-badge" style="background: rgba(2, 132, 199, 0.12); color: #0284c7; padding: 6px 12px; border-radius: 8px; font-weight: 800; font-size: 0.9rem;">
                    ${formatQuantity(totalTons)} طن × 2,000 ج.م
                </span>
            </div>
        </div>

        <div class="op-preview-grid">
            <div class="op-preview-item">
                <span class="op-preview-label"><i class="fas fa-file-invoice text-icon"></i> رقم الفاتورة في التشغيل</span>
                <span class="op-preview-val">${escapeHtml(invoiceNumber)}</span>
            </div>
            <div class="op-preview-item">
                <span class="op-preview-label"><i class="fas fa-calendar-alt text-icon"></i> تاريخ القيد</span>
                <span class="op-preview-val">${escapeHtml(recordDate)}</span>
            </div>
            <div class="op-preview-item">
                <span class="op-preview-label"><i class="fas fa-layer-group text-icon"></i> التصنيف</span>
                <span class="op-preview-val">مصاريف تشغيل (operation)</span>
            </div>
            <div class="op-preview-item">
                <span class="op-preview-label"><i class="fas fa-box text-icon"></i> الحاويات</span>
                <span class="op-preview-val">${escapeHtml(containerText)}</span>
            </div>
            ${itemNames.length ? `
            <div class="op-preview-item full-width">
                <span class="op-preview-label"><i class="fas fa-cubes text-icon"></i> المنتجات / الأصناف</span>
                <span class="op-preview-val">${escapeHtml(itemNames.join('، '))}</span>
            </div>
            ` : ''}
            <div class="op-preview-item full-width">
                <span class="op-preview-label"><i class="fas fa-pen text-icon"></i> البيان المسجل في التشغيل</span>
                <span class="op-preview-val">${escapeHtml(statement)}</span>
            </div>
            <div class="op-preview-item full-width">
                <span class="op-preview-label"><i class="fas fa-university text-icon"></i> التأثير المالي على الخزينة</span>
                <span class="op-preview-val" style="color: #dc2626;">خصم مبلغ (${formatMoney(operationAmount)} ج.م) من رصيد الخزينة الرئيسية</span>
            </div>
        </div>

        <div class="op-preview-note">
            <i class="fas fa-shield-alt text-icon"></i>
            <span>تنبيه: هذا عرض توضيحي للمعاينة فقط، ولن يتم إجراء أي خصم أو تسجيل قيود في النظام إلا بعد النقر على "حفظ واعتماد".</span>
        </div>
    `;

    document.getElementById('operationPreviewModal')?.classList.remove('hidden');
}

function closeOperationPreview() {
    document.getElementById('operationPreviewModal')?.classList.add('hidden');
}

function getDiscountedRowsList() {
    if (Array.isArray(state.discountedRows) && state.discountedRows.length) {
        return state.discountedRows;
    }
    return (Array.isArray(state.rows) ? state.rows : []).filter((r) => (Number(r?.discount_usd) || 0) > 0);
}

function openDiscountDetailsModal() {
    const contentEl = document.getElementById('discountDetailsContent');
    const modalEl = document.getElementById('discountDetailsModal');
    if (!contentEl || !modalEl) return;

    const discountedList = getDiscountedRowsList();
    let totalBeforeDiscount = 0;
    let totalDiscountUsd = 0;
    let totalNetAfterDiscount = 0;

    discountedList.forEach((row) => {
        const totalUsd = Number(row.total_usd) || 0;
        const discountUsd = Number(row.discount_usd) || 0;
        const netUsd = row.net_usd !== undefined && row.net_usd !== null && (Number(row.net_usd) > 0 || discountUsd > 0)
            ? Number(row.net_usd)
            : Math.max(0, roundMoney(totalUsd - discountUsd));
        totalBeforeDiscount += totalUsd;
        totalDiscountUsd += discountUsd;
        totalNetAfterDiscount += netUsd;
    });

    const summaryHtml = `
        <div class="discount-summary-grid">
            <div class="discount-summary-box">
                <span class="discount-summary-label"><i class="fas fa-file-invoice"></i> عدد الفواتير المخصومة</span>
                <strong class="discount-summary-val">${discountedList.length.toLocaleString('en-US')} فاتورة</strong>
            </div>
            <div class="discount-summary-box">
                <span class="discount-summary-label"><i class="fas fa-dollar-sign"></i> إجمالي الفواتير قبل الخصم</span>
                <strong class="discount-summary-val">${formatMoney(totalBeforeDiscount)} $</strong>
            </div>
            <div class="discount-summary-box is-discount">
                <span class="discount-summary-label"><i class="fas fa-tags"></i> إجمالي المبلغ المخصوم</span>
                <strong class="discount-summary-val">-${formatMoney(totalDiscountUsd)} $</strong>
            </div>
            <div class="discount-summary-box is-net">
                <span class="discount-summary-label"><i class="fas fa-check-circle"></i> الصافي بعد الخصم</span>
                <strong class="discount-summary-val">${formatMoney(totalNetAfterDiscount)} $</strong>
            </div>
        </div>
    `;

    if (!discountedList.length) {
        contentEl.innerHTML = `
            ${summaryHtml}
            <div class="discount-empty-state">
                <i class="fas fa-tags"></i>
                <p>لا توجد فواتير مخصومة في السجلات الحالية</p>
            </div>
        `;
        modalEl.classList.remove('hidden');
        return;
    }

    const rowsHtml = discountedList.map((row, idx) => {
        const totalUsd = Number(row.total_usd) || 0;
        const discountUsd = Number(row.discount_usd) || 0;
        const netUsd = row.net_usd !== undefined && row.net_usd !== null && (Number(row.net_usd) > 0 || discountUsd > 0)
            ? Number(row.net_usd)
            : Math.max(0, roundMoney(totalUsd - discountUsd));
        const discountPercent = totalUsd > 0 ? roundMoney((discountUsd / totalUsd) * 100) : 0;
        const remainingUsd = Number(row.remaining_usd) || 0;
        const isFullyPaid = ((Number(row.is_collected) === 1) || (Number(row.total_paid) || 0) > 0) && remainingUsd <= 0;
        const statusHtml = isFullyPaid
            ? `<span class="discount-row-status is-paid"><i class="fas fa-check-circle"></i> مسددة بالكامل</span>`
            : `<span class="discount-row-status is-remaining"><i class="fas fa-clock"></i> متبقي: ${formatMoney(remainingUsd)} $</span>`;

        return `
            <tr>
                <td><span class="discount-doc-pill">${escapeHtml(row.document_number || idx + 1)}</span></td>
                <td>${escapeHtml(row.record_date || '')}</td>
                <td><strong class="discount-inv-num">${escapeHtml(row.invoice_number || '')}</strong></td>
                <td class="statement-cell">${escapeHtml(row.statement || '')}</td>
                <td>${formatMoney(totalUsd)} $</td>
                <td>
                    <span class="discount-amount-pill">
                        <i class="fas fa-tag"></i> -${formatMoney(discountUsd)} $
                        <small>(${formatMoney(discountPercent)}%)</small>
                    </span>
                </td>
                <td><strong class="discount-net-val">${formatMoney(netUsd)} $</strong></td>
                <td>${statusHtml}</td>
            </tr>
        `;
    }).join('');

    contentEl.innerHTML = `
        ${summaryHtml}
        <div class="discount-table-wrap">
            <table class="petty-table discount-details-table">
                <thead>
                    <tr>
                        <th>التسلسل</th>
                        <th>التاريخ</th>
                        <th>رقم الفاتورة</th>
                        <th>البيان</th>
                        <th>الإجمالي قبل الخصم</th>
                        <th>المبلغ المخصوم</th>
                        <th>الصافي بعد الخصم</th>
                        <th>حالة الفاتورة</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        </div>
    `;

    modalEl.classList.remove('hidden');
}

function closeDiscountDetailsModal() {
    document.getElementById('discountDetailsModal')?.classList.add('hidden');
}

const remainingModalFilter = {
    excludeFull: false,
    selectedPercents: new Set(),
    minPercent: '',
    maxPercent: '',
    search: ''
};

function getRemainingRowsList() {
    const source = Array.isArray(state.remainingRows) && state.remainingRows.length
        ? state.remainingRows
        : (Array.isArray(state.rows) ? state.rows : []).filter((r) => (Number(r?.remaining_usd) || 0) > 0.005);

    return source.map((row) => {
        const netUsd = row.net_usd !== undefined && row.net_usd !== null && (Number(row.net_usd) > 0 || (Number(row.discount_usd) || 0) > 0)
            ? Number(row.net_usd)
            : Math.max(0, roundMoney((Number(row.total_usd) || 0) - (Number(row.discount_usd) || 0)));
        const remainingUsd = Math.max(0, Number(row.remaining_usd) || 0);
        const totalPaid = Math.max(0, Number(row.total_paid) || 0);
        const rawPercent = row.remaining_percent !== undefined && row.remaining_percent !== null
            ? Number(row.remaining_percent)
            : (netUsd > 0 ? roundMoney((remainingUsd / netUsd) * 100) : 0);
        const remainingPercent = Math.max(0, Math.min(100, roundMoney(rawPercent)));
        return {
            ...row,
            _netUsd: netUsd,
            _totalPaid: totalPaid,
            _remainingUsd: remainingUsd,
            _remainingPercent: remainingPercent,
            _percentBucket: Math.round(remainingPercent)
        };
    });
}

function getFilteredRemainingRows(allRows) {
    const hasMin = remainingModalFilter.minPercent !== '' && Number.isFinite(Number(remainingModalFilter.minPercent));
    const hasMax = remainingModalFilter.maxPercent !== '' && Number.isFinite(Number(remainingModalFilter.maxPercent));
    const minVal = hasMin ? Number(remainingModalFilter.minPercent) : null;
    const maxVal = hasMax ? Number(remainingModalFilter.maxPercent) : null;
    const query = String(remainingModalFilter.search || '').trim().toLowerCase();

    return allRows.filter((row) => {
        const pct = row._remainingPercent;
        if (remainingModalFilter.excludeFull && pct >= 99.99) {
            return false;
        }
        if (remainingModalFilter.selectedPercents.size > 0) {
            const matchedExact = remainingModalFilter.selectedPercents.has(String(row._percentBucket));
            if (!matchedExact) return false;
        }
        if (minVal !== null && pct < minVal) {
            return false;
        }
        if (maxVal !== null && pct > maxVal) {
            return false;
        }
        if (query) {
            const haystack = `${row.document_number || ''} ${row.invoice_number || ''} ${row.statement || ''}`.toLowerCase();
            if (!haystack.includes(query)) return false;
        }
        return true;
    });
}

function renderRemainingDetailsModalBody() {
    const contentEl = document.getElementById('remainingDetailsContent');
    if (!contentEl) return;

    const allRows = getRemainingRowsList();
    const filteredRows = getFilteredRemainingRows(allRows);

    const percentCounts = new Map();
    allRows.forEach((row) => {
        const key = String(row._percentBucket);
        percentCounts.set(key, (percentCounts.get(key) || 0) + 1);
    });
    const sortedPercentBuckets = Array.from(percentCounts.keys()).sort((a, b) => Number(a) - Number(b));

    let sumNet = 0;
    let sumPaid = 0;
    let sumRemaining = 0;
    filteredRows.forEach((row) => {
        sumNet += row._netUsd;
        sumPaid += row._totalPaid;
        sumRemaining += row._remainingUsd;
    });

    const isAllActive = !remainingModalFilter.excludeFull
        && remainingModalFilter.selectedPercents.size === 0
        && remainingModalFilter.minPercent === ''
        && remainingModalFilter.maxPercent === ''
        && !remainingModalFilter.search;

    const under100Count = allRows.filter((r) => r._remainingPercent < 99.99).length;

    const percentChipsHtml = sortedPercentBuckets.map((bucket) => {
        const isActive = remainingModalFilter.selectedPercents.has(bucket);
        const count = percentCounts.get(bucket) || 0;
        return `
            <button type="button" class="rem-filter-chip ${isActive ? 'active' : ''}" data-rem-bucket="${escapeHtml(bucket)}">
                <span>${escapeHtml(bucket)}%</span>
                <span class="rem-chip-count">${count}</span>
            </button>
        `;
    }).join('');

    const filterBarHtml = `
        <div class="remaining-filter-bar">
            <div class="remaining-filter-top">
                <div class="remaining-quick-modes">
                    <button type="button" class="rem-filter-chip ${isAllActive ? 'active' : ''}" id="remFilterAllBtn">
                        <i class="fas fa-layer-group"></i> الكل <span class="rem-chip-count">${allRows.length}</span>
                    </button>
                    <button type="button" class="rem-filter-chip ${remainingModalFilter.excludeFull ? 'active' : ''}" id="remFilterUnder100Btn">
                        <i class="fas fa-filter"></i> أقل من 100% <span class="rem-chip-count">${under100Count}</span>
                    </button>
                </div>
                <div class="remaining-range-inputs">
                    <label for="remMinPercent">من %</label>
                    <input type="number" id="remMinPercent" min="0" max="100" step="1" placeholder="0" value="${escapeHtml(remainingModalFilter.minPercent)}">
                    <label for="remMaxPercent">إلى %</label>
                    <input type="number" id="remMaxPercent" min="0" max="100" step="1" placeholder="100" value="${escapeHtml(remainingModalFilter.maxPercent)}">
                    <input type="text" id="remSearchInput" class="remaining-search-input" placeholder="بحث برقم الفاتورة أو البيان..." value="${escapeHtml(remainingModalFilter.search)}">
                    <button type="button" class="btn btn-outline" id="remResetFiltersBtn" style="padding: 5px 12px; font-size: 0.8rem;">
                        <i class="fas fa-undo"></i> إعادة ضبط
                    </button>
                </div>
            </div>
            ${sortedPercentBuckets.length ? `
                <div class="remaining-percent-chips-row">
                    <span class="remaining-percent-chips-label"><i class="fas fa-check-double"></i> اختر نسبة أو أكثر:</span>
                    ${percentChipsHtml}
                </div>
            ` : ''}
        </div>
    `;

    const summaryHtml = `
        <div class="discount-summary-grid">
            <div class="discount-summary-box">
                <span class="discount-summary-label"><i class="fas fa-file-invoice"></i> عدد الفواتير المطابقة</span>
                <strong class="discount-summary-val">${filteredRows.length.toLocaleString('en-US')} فاتورة</strong>
            </div>
            <div class="discount-summary-box">
                <span class="discount-summary-label"><i class="fas fa-receipt"></i> إجمالي صافي الفواتير</span>
                <strong class="discount-summary-val">${formatMoney(sumNet)} $</strong>
            </div>
            <div class="discount-summary-box is-net">
                <span class="discount-summary-label"><i class="fas fa-check-double"></i> إجمالي المحصل</span>
                <strong class="discount-summary-val">${formatMoney(sumPaid)} $</strong>
            </div>
            <div class="discount-summary-box is-warning">
                <span class="discount-summary-label"><i class="fas fa-clock"></i> إجمالي المتبقي</span>
                <strong class="discount-summary-val">${formatMoney(sumRemaining)} $</strong>
            </div>
        </div>
    `;

    const tableBodyHtml = filteredRows.length
        ? filteredRows.map((row, idx) => {
            const pct = row._remainingPercent;
            const pillClass = pct >= 99.99 ? 'is-full' : (pct >= 30 ? 'is-mid' : 'is-low');
            return `
                <tr>
                    <td><span class="discount-doc-pill">${escapeHtml(row.document_number || idx + 1)}</span></td>
                    <td>${escapeHtml(row.record_date || '')}</td>
                    <td><strong class="discount-inv-num">${escapeHtml(row.invoice_number || '')}</strong></td>
                    <td class="statement-cell">${escapeHtml(row.statement || '')}</td>
                    <td>${formatMoney(row._netUsd)} $</td>
                    <td><strong class="discount-net-val">${formatMoney(row._totalPaid)} $</strong></td>
                    <td><strong style="color: #d97706;">${formatMoney(row._remainingUsd)} $</strong></td>
                    <td>
                        <div class="remaining-percent-cell">
                            <span class="remaining-percent-pill ${pillClass}">${pct.toFixed(pct % 1 === 0 ? 0 : 2)}%</span>
                            <div class="remaining-progress-track">
                                <div class="remaining-progress-fill" style="width: ${pct}%;"></div>
                            </div>
                        </div>
                    </td>
                </tr>
            `;
        }).join('')
        : `<tr><td colspan="8" class="petty-empty">لا توجد فواتير مطابقة لفلتر النسبة المحدد</td></tr>`;

    contentEl.innerHTML = `
        ${summaryHtml}
        ${filterBarHtml}
        <div class="discount-table-wrap">
            <table class="petty-table discount-details-table">
                <thead>
                    <tr>
                        <th>التسلسل</th>
                        <th>التاريخ</th>
                        <th>رقم الفاتورة</th>
                        <th>البيان</th>
                        <th>صافي الفاتورة</th>
                        <th>المحصل</th>
                        <th>المتبقي</th>
                        <th>نسبة المتبقي</th>
                    </tr>
                </thead>
                <tbody>
                    ${tableBodyHtml}
                </tbody>
            </table>
        </div>
    `;

    document.getElementById('remFilterAllBtn')?.addEventListener('click', () => {
        remainingModalFilter.excludeFull = false;
        remainingModalFilter.selectedPercents.clear();
        remainingModalFilter.minPercent = '';
        remainingModalFilter.maxPercent = '';
        remainingModalFilter.search = '';
        renderRemainingDetailsModalBody();
    });

    document.getElementById('remFilterUnder100Btn')?.addEventListener('click', () => {
        remainingModalFilter.excludeFull = !remainingModalFilter.excludeFull;
        if (remainingModalFilter.excludeFull) {
            remainingModalFilter.selectedPercents.delete('100');
        }
        renderRemainingDetailsModalBody();
    });

    document.getElementById('remResetFiltersBtn')?.addEventListener('click', () => {
        remainingModalFilter.excludeFull = false;
        remainingModalFilter.selectedPercents.clear();
        remainingModalFilter.minPercent = '';
        remainingModalFilter.maxPercent = '';
        remainingModalFilter.search = '';
        renderRemainingDetailsModalBody();
    });

    contentEl.querySelectorAll('[data-rem-bucket]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const bucket = btn.getAttribute('data-rem-bucket');
            if (!bucket) return;
            if (remainingModalFilter.selectedPercents.has(bucket)) {
                remainingModalFilter.selectedPercents.delete(bucket);
            } else {
                remainingModalFilter.selectedPercents.add(bucket);
                if (bucket === '100') {
                    remainingModalFilter.excludeFull = false;
                }
            }
            renderRemainingDetailsModalBody();
        });
    });

    const minInput = document.getElementById('remMinPercent');
    const maxInput = document.getElementById('remMaxPercent');
    const searchInput = document.getElementById('remSearchInput');

    minInput?.addEventListener('input', (e) => {
        remainingModalFilter.minPercent = e.target.value;
        renderRemainingDetailsModalBody();
        const nextEl = document.getElementById('remMinPercent');
        if (nextEl) {
            nextEl.focus();
            nextEl.selectionStart = nextEl.selectionEnd = nextEl.value.length;
        }
    });

    maxInput?.addEventListener('input', (e) => {
        remainingModalFilter.maxPercent = e.target.value;
        renderRemainingDetailsModalBody();
        const nextEl = document.getElementById('remMaxPercent');
        if (nextEl) {
            nextEl.focus();
            nextEl.selectionStart = nextEl.selectionEnd = nextEl.value.length;
        }
    });

    searchInput?.addEventListener('input', (e) => {
        remainingModalFilter.search = e.target.value;
        renderRemainingDetailsModalBody();
        const nextEl = document.getElementById('remSearchInput');
        if (nextEl) {
            nextEl.focus();
            nextEl.selectionStart = nextEl.selectionEnd = nextEl.value.length;
        }
    });
}

function openRemainingDetailsModal() {
    const modalEl = document.getElementById('remainingDetailsModal');
    if (!modalEl) return;
    renderRemainingDetailsModalBody();
    modalEl.classList.remove('hidden');
}

function closeRemainingDetailsModal() {
    document.getElementById('remainingDetailsModal')?.classList.add('hidden');
}

function getRemainingFilterDescription() {
    const parts = [];
    if (remainingModalFilter.excludeFull) {
        parts.push('أقل من 100%');
    }
    if (remainingModalFilter.selectedPercents.size > 0) {
        const sorted = Array.from(remainingModalFilter.selectedPercents).sort((a, b) => Number(a) - Number(b));
        parts.push(`النسب المختارة: ${sorted.map((p) => `${p}%`).join(' ، ')}`);
    }
    if (remainingModalFilter.minPercent !== '' || remainingModalFilter.maxPercent !== '') {
        const minLabel = remainingModalFilter.minPercent !== '' ? `${remainingModalFilter.minPercent}%` : '0%';
        const maxLabel = remainingModalFilter.maxPercent !== '' ? `${remainingModalFilter.maxPercent}%` : '100%';
        parts.push(`النطاق: من ${minLabel} إلى ${maxLabel}`);
    }
    if (remainingModalFilter.search) {
        parts.push(`بحث: "${remainingModalFilter.search}"`);
    }
    return parts.length ? parts.join(' | ') : 'جميع الفواتير المتبقية (بدون استبعاد)';
}

async function exportRemainingDetailsPdf() {
    const exporter = window.tablePdfExport;
    if (!exporter?.exportTablePdf) {
        showMessage('تعذر تحميل وحدة تصدير PDF', 'error');
        return;
    }

    const allRows = getRemainingRowsList();
    const filteredRows = getFilteredRemainingRows(allRows);
    if (!filteredRows.length) {
        showMessage('لا توجد نتائج حالية لتصديرها PDF', 'info');
        return;
    }

    let sumNet = 0;
    let sumPaid = 0;
    let sumRemaining = 0;
    filteredRows.forEach((row) => {
        sumNet += row._netUsd;
        sumPaid += row._totalPaid;
        sumRemaining += row._remainingUsd;
    });

    const filterSummary = getRemainingFilterDescription();
    const totalPct = sumNet > 0 ? roundMoney((sumRemaining / sumNet) * 100) : 0;
    const date = today();

    await exporter.exportTablePdf({
        title: 'كشف تفاصيل الفواتير المتبقية ونسب التحصيل',
        sectionTitle: `الفواتير المتبقية (${filteredRows.length.toLocaleString('en-US')})`,
        defaultName: `Remaining_Under_Collection_${date}.pdf`,
        landscape: true,
        metaItems: [
            { label: 'الفلتر المطبق', value: filterSummary },
            { label: 'عدد الفواتير', value: filteredRows.length.toLocaleString('en-US') }
        ],
        cards: [
            { label: 'عدد الفواتير', value: `${filteredRows.length.toLocaleString('en-US')} فاتورة`, icon: 'fa-file-invoice', tone: 'balance' },
            { label: 'إجمالي صافي الفواتير', value: `${exporter.formatMoney(sumNet)} $`, icon: 'fa-coins', tone: 'receipt' },
            { label: 'إجمالي المحصل', value: `${exporter.formatMoney(sumPaid)} $`, icon: 'fa-hand-holding-dollar', tone: 'sales' },
            { label: 'إجمالي المتبقي', value: `${exporter.formatMoney(sumRemaining)} $`, icon: 'fa-hourglass-half', tone: 'payment' }
        ],
        columns: [
            { header: 'م', cellClass: 'idx-cell', render: (_row, idx) => String(idx + 1) },
            { header: 'التسلسل', render: (row) => `<span class="doc-pill">${escapeHtml(row.document_number || '—')}</span>` },
            { header: 'التاريخ', cellClass: 'date-cell', render: (row) => escapeHtml(row.record_date || '') },
            { header: 'رقم الفاتورة', render: (row) => `<span class="doc-pill">${escapeHtml(row.invoice_number || '—')}</span>` },
            { header: 'البيان', cellClass: 'text-cell', render: (row) => escapeHtml(row.statement || '—') },
            { header: 'صافي الفاتورة', cellClass: 'amount', render: (row) => `${exporter.formatMoney(row._netUsd)} $` },
            { header: 'المحصل', cellClass: 'amount debit', render: (row) => `${exporter.formatMoney(row._totalPaid)} $` },
            { header: 'المتبقي', cellClass: 'amount credit', render: (row) => `${exporter.formatMoney(row._remainingUsd)} $` },
            {
                header: 'نسبة المتبقي',
                render: (row) => {
                    const pct = row._remainingPercent;
                    const pctText = `${pct.toFixed(pct % 1 === 0 ? 0 : 2)}%`;
                    const tone = pct >= 99.99 ? 'tone-payment' : (pct >= 30 ? 'tone-purchase' : 'tone-sales');
                    return `<span class="type-pill ${tone}">${pctText}</span>`;
                }
            }
        ],
        rows: filteredRows,
        totalsRow: [
            { text: 'الإجمالي النهائي', colspan: 5 },
            { text: `${exporter.formatMoney(sumNet)} $` },
            { text: `${exporter.formatMoney(sumPaid)} $`, cls: 'debit' },
            { text: `${exporter.formatMoney(sumRemaining)} $`, cls: 'credit' },
            { text: `${totalPct}%`, cls: 'closing' }
        ],
        closingItems: [
            { label: 'إجمالي المتبقي', value: `${exporter.formatMoney(sumRemaining)} $`, icon: 'fa-hourglass-half', cls: 'bal-negative' },
            { label: 'نسبة المتبقي الكلية', value: `${totalPct}%`, icon: 'fa-percent', cls: 'bal-negative' }
        ],
        savePdf: (payload) => window.electronAPI.saveUnderCollectionPdf(payload),
        notify: showMessage
    });
}

const bankRemainingModalFilter = {
    currency: 'all',
    search: ''
};

function getBankRemainingRowsList() {
    const source = Array.isArray(state.bankRemainingRows) && state.bankRemainingRows.length
        ? state.bankRemainingRows
        : (Array.isArray(state.rows) ? state.rows : []).filter((r) => (Number(r?.bank_remaining_usd) || 0) > 0.005);

    return source.map((row) => {
        const netUsd = row.net_usd !== undefined && row.net_usd !== null && (Number(row.net_usd) > 0 || (Number(row.discount_usd) || 0) > 0)
            ? Number(row.net_usd)
            : Math.max(0, roundMoney((Number(row.total_usd) || 0) - (Number(row.discount_usd) || 0)));
        return {
            ...row,
            _netUsd: netUsd,
            _totalPaid: Math.max(0, Number(row.total_paid) || 0),
            _bankUsd: Math.max(0, Number(row.bank_remaining_usd) || 0),
            _bankUsdRaw: Math.max(0, Number(row.bank_remaining_usd_raw) || 0),
            _bankEgp: Math.max(0, Number(row.bank_remaining_egp) || 0),
            _remainingUsd: Math.max(0, Number(row.remaining_usd) || 0)
        };
    });
}

function getFilteredBankRemainingRows(allRows) {
    const query = String(bankRemainingModalFilter.search || '').trim().toLowerCase();
    return allRows.filter((row) => {
        if (bankRemainingModalFilter.currency === 'usd' && row._bankUsdRaw <= 0) {
            return false;
        }
        if (bankRemainingModalFilter.currency === 'egp' && row._bankEgp <= 0) {
            return false;
        }
        if (query) {
            const haystack = `${row.document_number || ''} ${row.invoice_number || ''} ${row.statement || ''}`.toLowerCase();
            if (!haystack.includes(query)) return false;
        }
        return true;
    });
}

function renderBankRemainingDetailsModalBody() {
    const contentEl = document.getElementById('bankRemainingDetailsContent');
    if (!contentEl) return;

    const allRows = getBankRemainingRowsList();
    const filteredRows = getFilteredBankRemainingRows(allRows);

    let sumNet = 0;
    let sumPaid = 0;
    let sumBankUsd = 0;
    let sumBankUsdRaw = 0;
    let sumBankEgp = 0;
    let sumRemaining = 0;

    filteredRows.forEach((row) => {
        sumNet += row._netUsd;
        sumPaid += row._totalPaid;
        sumBankUsd += row._bankUsd;
        sumBankUsdRaw += row._bankUsdRaw;
        sumBankEgp += row._bankEgp;
        sumRemaining += row._remainingUsd;
    });

    const summaryHtml = `
        <div class="discount-summary-grid">
            <div class="discount-summary-box">
                <span class="discount-summary-label"><i class="fas fa-file-invoice"></i> عدد الفواتير بالبنك</span>
                <strong class="discount-summary-val">${filteredRows.length.toLocaleString('en-US')} فاتورة</strong>
            </div>
            <div class="discount-summary-box">
                <span class="discount-summary-label"><i class="fas fa-dollar-sign"></i> المتبقي بالبنك (دولار)</span>
                <strong class="discount-summary-val">${formatMoney(sumBankUsdRaw)} $</strong>
            </div>
            <div class="discount-summary-box">
                <span class="discount-summary-label"><i class="fas fa-coins"></i> المتبقي بالبنك (جنيه)</span>
                <strong class="discount-summary-val">${formatMoney(sumBankEgp)} ج.م</strong>
            </div>
            <div class="discount-summary-box is-net">
                <span class="discount-summary-label"><i class="fas fa-university"></i> إجمالي المعادل بالبنك ($)</span>
                <strong class="discount-summary-val">${formatMoney(sumBankUsd)} $</strong>
            </div>
        </div>
    `;

    const filterBarHtml = `
        <div class="rem-filter-bar" style="margin-bottom: 14px;">
            <div class="rem-filter-group">
                <span class="rem-filter-title"><i class="fas fa-filter"></i> تصفية حسب العملة:</span>
                <div class="rem-filter-chips">
                    <button type="button" class="rem-filter-chip ${bankRemainingModalFilter.currency === 'all' ? 'active' : ''}" data-bank-curr="all">
                        <span>الكل</span>
                        <span class="rem-chip-count">${allRows.length}</span>
                    </button>
                    <button type="button" class="rem-filter-chip ${bankRemainingModalFilter.currency === 'usd' ? 'active' : ''}" data-bank-curr="usd">
                        <span>دولار ($)</span>
                        <span class="rem-chip-count">${allRows.filter((r) => r._bankUsdRaw > 0).length}</span>
                    </button>
                    <button type="button" class="rem-filter-chip ${bankRemainingModalFilter.currency === 'egp' ? 'active' : ''}" data-bank-curr="egp">
                        <span>جنيه (ج.م)</span>
                        <span class="rem-chip-count">${allRows.filter((r) => r._bankEgp > 0).length}</span>
                    </button>
                </div>
            </div>
            <div class="rem-filter-controls">
                <div class="rem-search-box" style="min-width: 240px;">
                    <i class="fas fa-search"></i>
                    <input type="text" id="bankRemSearchInput" value="${escapeHtml(bankRemainingModalFilter.search)}" placeholder="بحث بالتسلسل أو رقم الفاتورة أو البيان...">
                </div>
            </div>
        </div>
    `;

    if (!filteredRows.length) {
        contentEl.innerHTML = `
            ${summaryHtml}
            ${filterBarHtml}
            <div class="discount-empty-state">
                <i class="fas fa-university" style="color: #7c3aed;"></i>
                <p>${allRows.length ? 'لا توجد فواتير مطابقة لخيارات البحث الحالية' : 'لا توجد فواتير لها مبالغ متبقية في حساب البنك حالياً'}</p>
            </div>
        `;
    } else {
        const rowsHtml = filteredRows.map((row, idx) => {
            const isFullyCovered = row._remainingUsd <= 0.005;
            const bankParts = [];
            if (row._bankUsdRaw > 0) bankParts.push(`<span class="bank-table-badge">${formatMoney(row._bankUsdRaw)} $</span>`);
            if (row._bankEgp > 0) bankParts.push(`<span class="bank-table-badge">${formatMoney(row._bankEgp)} ج.م</span>`);
            const statusHtml = isFullyCovered
                ? `<span class="discount-row-status is-paid"><i class="fas fa-check-circle"></i> مكتملة التحصيل</span>`
                : `<span class="discount-row-status is-remaining"><i class="fas fa-clock"></i> متبقي: ${formatMoney(row._remainingUsd)} $</span>`;

            return `
                <tr>
                    <td><span class="discount-doc-pill">${escapeHtml(row.document_number || idx + 1)}</span></td>
                    <td>${escapeHtml(row.record_date || '')}</td>
                    <td><strong class="discount-inv-num">${escapeHtml(row.invoice_number || '')}</strong></td>
                    <td class="statement-cell">${escapeHtml(row.statement || '')}</td>
                    <td>${formatMoney(row._netUsd)} $</td>
                    <td style="color:#059669;font-weight:700;">${formatMoney(row._totalPaid)} $</td>
                    <td>${bankParts.join(' ') || '—'}</td>
                    <td style="color:#6d28d9;font-weight:800;">${formatMoney(row._bankUsd)} $</td>
                    <td style="color:${isFullyCovered ? '#059669' : '#d97706'};font-weight:800;">${formatMoney(row._remainingUsd)} $</td>
                    <td>${statusHtml}</td>
                </tr>
            `;
        }).join('');

        contentEl.innerHTML = `
            ${summaryHtml}
            ${filterBarHtml}
            <div class="discount-table-wrap">
                <table class="petty-table discount-details-table">
                    <thead>
                        <tr>
                            <th>التسلسل</th>
                            <th>التاريخ</th>
                            <th>رقم الفاتورة</th>
                            <th>البيان</th>
                            <th>صافي الفاتورة ($)</th>
                            <th>المسحوب بإيرادات التصدير ($)</th>
                            <th>المتبقي بالبنك (بالعملة)</th>
                            <th>المعادل بالبنك ($)</th>
                            <th>المتبقي على العميل ($)</th>
                            <th>الحالة</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td colspan="4">الإجمالي (${filteredRows.length} فاتورة)</td>
                            <td>${formatMoney(sumNet)} $</td>
                            <td style="color:#059669;">${formatMoney(sumPaid)} $</td>
                            <td>-</td>
                            <td style="color:#6d28d9;">${formatMoney(sumBankUsd)} $</td>
                            <td>${formatMoney(sumRemaining)} $</td>
                            <td>-</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        `;
    }

    contentEl.querySelectorAll('[data-bank-curr]').forEach((btn) => {
        btn.addEventListener('click', () => {
            bankRemainingModalFilter.currency = btn.getAttribute('data-bank-curr') || 'all';
            renderBankRemainingDetailsModalBody();
        });
    });

    const searchInput = document.getElementById('bankRemSearchInput');
    searchInput?.addEventListener('input', (e) => {
        bankRemainingModalFilter.search = e.target.value;
        renderBankRemainingDetailsModalBody();
        const nextEl = document.getElementById('bankRemSearchInput');
        if (nextEl) {
            nextEl.focus();
            nextEl.selectionStart = nextEl.selectionEnd = nextEl.value.length;
        }
    });
}

function openBankRemainingDetailsModal() {
    const modalEl = document.getElementById('bankRemainingDetailsModal');
    if (!modalEl) return;
    renderBankRemainingDetailsModalBody();
    modalEl.classList.remove('hidden');
}

function closeBankRemainingDetailsModal() {
    document.getElementById('bankRemainingDetailsModal')?.classList.add('hidden');
}

async function exportBankRemainingDetailsPdf() {
    const exporter = window.tablePdfExport;
    if (!exporter?.exportTablePdf) {
        showMessage('تعذر تحميل وحدة تصدير PDF', 'error');
        return;
    }

    const allRows = getBankRemainingRowsList();
    const filteredRows = getFilteredBankRemainingRows(allRows);
    if (!filteredRows.length) {
        showMessage('لا توجد نتائج حالية لتصديرها PDF', 'info');
        return;
    }

    let sumNet = 0;
    let sumPaid = 0;
    let sumBankUsd = 0;
    let sumBankUsdRaw = 0;
    let sumBankEgp = 0;
    let sumRemaining = 0;

    filteredRows.forEach((row) => {
        sumNet += row._netUsd;
        sumPaid += row._totalPaid;
        sumBankUsd += row._bankUsd;
        sumBankUsdRaw += row._bankUsdRaw;
        sumBankEgp += row._bankEgp;
        sumRemaining += row._remainingUsd;
    });

    const currLabels = { all: 'الكل', usd: 'دولار ($)', egp: 'جنيه (ج.م)' };
    const filterParts = [`العملة: ${currLabels[bankRemainingModalFilter.currency] || 'الكل'}`];
    if (bankRemainingModalFilter.search) {
        filterParts.push(`بحث: "${bankRemainingModalFilter.search}"`);
    }

    await exporter.exportTablePdf({
        title: 'كشف الفواتير الموجودة في حساب الشركة بالبنك',
        sectionTitle: `فواتير حساب البنك (${filteredRows.length.toLocaleString('en-US')})`,
        defaultName: `المتبقي_في_البنك_تحت_التحصيل_${today()}.pdf`,
        landscape: true,
        metaItems: [
            { label: 'التصفية', value: filterParts.join(' | ') },
            { label: 'عدد الفواتير', value: filteredRows.length.toLocaleString('en-US') }
        ],
        cards: [
            { label: 'عدد الفواتير', value: `${filteredRows.length.toLocaleString('en-US')} فاتورة`, icon: 'fa-file-invoice', tone: 'balance' },
            { label: 'بالبنك (دولار $)', value: `${formatMoney(sumBankUsdRaw)} $`, icon: 'fa-dollar-sign', tone: 'receipt' },
            { label: 'بالبنك (جنيه ج.م)', value: `${formatMoney(sumBankEgp)} ج.م`, icon: 'fa-coins', tone: 'purchase' },
            { label: 'إجمالي المعادل بالبنك ($)', value: `${formatMoney(sumBankUsd)} $`, icon: 'fa-university', tone: 'sales' }
        ],
        columns: [
            { header: 'م', cellClass: 'idx-cell', render: (_row, idx) => String(idx + 1) },
            { header: 'التسلسل', render: (row) => `<span class="doc-pill">${escapeHtml(row.document_number || '—')}</span>` },
            { header: 'التاريخ', cellClass: 'date-cell', render: (row) => escapeHtml(row.record_date || '') },
            { header: 'رقم الفاتورة', render: (row) => `<span class="doc-pill">${escapeHtml(row.invoice_number || '—')}</span>` },
            { header: 'البيان', cellClass: 'text-cell', render: (row) => escapeHtml(row.statement || '—') },
            { header: 'صافي الفاتورة ($)', cellClass: 'amount', render: (row) => `${formatMoney(row._netUsd)} $` },
            { header: 'المسحوب ($)', cellClass: 'amount debit', render: (row) => `${formatMoney(row._totalPaid)} $` },
            {
                header: 'في البنك (دولار / جنيه)',
                cellClass: 'amount',
                render: (row) => {
                    const parts = [];
                    if (row._bankUsdRaw > 0) parts.push(`${formatMoney(row._bankUsdRaw)} $`);
                    if (row._bankEgp > 0) parts.push(`${formatMoney(row._bankEgp)} ج.م`);
                    return parts.join(' + ') || '—';
                }
            },
            { header: 'المعادل بالبنك ($)', cellClass: 'amount', render: (row) => `<b>${formatMoney(row._bankUsd)} $</b>` },
            { header: 'المتبقي على العميل ($)', cellClass: 'amount credit', render: (row) => `${formatMoney(row._remainingUsd)} $` },
            {
                header: 'الحالة',
                render: (row) => row._remainingUsd <= 0.005
                    ? '<span class="type-pill tone-sales">مكتملة التحصيل</span>'
                    : '<span class="type-pill tone-purchase">متبقي جزئي</span>'
            }
        ],
        rows: filteredRows,
        totalsRow: [
            { text: 'الإجمالي النهائي', colspan: 5 },
            { text: `${formatMoney(sumNet)} $` },
            { text: `${formatMoney(sumPaid)} $`, cls: 'debit' },
            { text: sumBankEgp > 0 ? `${formatMoney(sumBankUsdRaw)} $ + ${formatMoney(sumBankEgp)} ج.م` : `${formatMoney(sumBankUsdRaw)} $` },
            { text: `${formatMoney(sumBankUsd)} $`, cls: 'closing' },
            { text: `${formatMoney(sumRemaining)} $`, cls: 'credit' },
            { text: '' }
        ],
        closingItems: [
            { label: 'إجمالي المعادل بالبنك ($)', value: `${formatMoney(sumBankUsd)} $`, icon: 'fa-university', cls: 'bal-positive' },
            { label: 'إجمالي المتبقي على العملاء ($)', value: `${formatMoney(sumRemaining)} $`, icon: 'fa-clock', cls: 'bal-negative' }
        ],
        savePdf: (payload) => window.electronAPI.saveUnderCollectionPdf(payload),
        notify: showMessage
    });
}

async function refreshDocumentNumber() {
    const result = await window.electronAPI.getNextUnderCollectionNumber();
    if (result && result.success) {
        document.getElementById('documentNumber').value = result.documentNumber;
    }
}

function getFilters() {
    return {
        page: state.page,
        pageSize: state.pageSize,
        startDate: document.getElementById('startDate')?.value || '',
        endDate: document.getElementById('endDate')?.value || '',
        invoiceNumber: document.getElementById('invoiceNumberFilter')?.value?.trim() || '',
        statement: document.getElementById('statementFilter')?.value?.trim() || ''
    };
}

async function loadRecords() {
    const result = await window.electronAPI.getUnderCollectionRecords(getFilters());
    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر تحميل تحت التحصيل', 'error');
        return;
    }

    state.rows = Array.isArray(result.rows) ? result.rows : [];
    state.discountedRows = Array.isArray(result.discountedRows) ? result.discountedRows : [];
    state.bankRemainingRows = Array.isArray(result.bankRemainingRows) ? result.bankRemainingRows : [];
    state.remainingRows = Array.isArray(result.remainingRows) ? result.remainingRows : [];
    state.customItemNames = Array.isArray(result.customItemNames) ? result.customItemNames : state.customItemNames;
    state.existingInvoiceEntries = Array.isArray(result.existingInvoiceEntries) ? result.existingInvoiceEntries : state.existingInvoiceEntries;
    state.page = Number(result.page) || state.page;
    state.pageSize = Number(result.pageSize) || state.pageSize;
    state.totalPages = Number(result.totalPages) || 1;
    state.totalBaseAmount = Number(result.totalBaseAmount) || 0;
    state.totalAmount = Number(result.totalAmount) || 0;
    state.totalSurplus = Number(result.totalSurplus) || 0;
    state.totalCollected = Number(result.totalCollected) || 0;
    state.totalRemaining = Number(result.totalRemaining) || 0;
    state.totalDiscount = Number(result.totalDiscount) || 0;
    state.discountedCount = Number(result.discountedCount) || 0;
    state.totalBankRemainingUsd = Number(result.totalBankRemainingUsd) || 0;
    state.totalBankRemainingUsdRaw = Number(result.totalBankRemainingUsdRaw) || 0;
    state.totalBankRemainingEgp = Number(result.totalBankRemainingEgp) || 0;
    state.bankRemainingCount = Number(result.bankRemainingCount) || 0;
    state.remainingCount = Number(result.remainingCount) || 0;
    state.totalCount = Number(result.total) || 0;
    renderRows();
    renderPagination();
    renderSummary();
}

function renderSummary() {
    const totalAmountEl = document.getElementById('underCollectionTotalAmount');
    const totalCollectedEl = document.getElementById('underCollectionTotalCollected');
    const totalRemainingEl = document.getElementById('underCollectionTotalRemaining');
    const totalBankRemainingEl = document.getElementById('underCollectionTotalBankRemaining');
    const bankRemainingNoteEl = document.getElementById('underCollectionBankRemainingNote');
    const totalDiscountEl = document.getElementById('underCollectionTotalDiscount');
    const discountNoteEl = document.getElementById('underCollectionDiscountNote');
    const totalCountEl = document.getElementById('underCollectionTotalCount');
    const totalSurplusNoteEl = document.getElementById('underCollectionTotalSurplusNote');
    const collectedSurplusNoteEl = document.getElementById('underCollectionCollectedSurplusNote');

    if (totalAmountEl) {
        totalAmountEl.textContent = formatMoney(state.totalAmount);
    }

    if (totalCollectedEl) {
        totalCollectedEl.textContent = formatMoney(state.totalCollected);
    }

    if (totalRemainingEl) {
        totalRemainingEl.textContent = formatMoney(state.totalRemaining);
    }

    if (totalBankRemainingEl) {
        totalBankRemainingEl.textContent = formatMoney(state.totalBankRemainingUsd);
    }

    if (bankRemainingNoteEl) {
        const bankCount = Number(state.bankRemainingCount) || getBankRemainingRowsList().length;
        if (bankCount > 0) {
            const egpTitle = state.totalBankRemainingEgp > 0
                ? `${formatMoney(state.totalBankRemainingUsdRaw)} $ + ${formatMoney(state.totalBankRemainingEgp)} ج.م`
                : `${formatMoney(state.totalBankRemainingUsd)} $`;
            bankRemainingNoteEl.innerHTML = `<span class="stat-bank-badge" title="${escapeHtml(egpTitle)}"><i class="fas fa-eye"></i> ${bankCount.toLocaleString('en-US')} فاتورة • تفاصيل</span>`;
            bankRemainingNoteEl.style.display = 'block';
        } else {
            bankRemainingNoteEl.innerHTML = `<span class="stat-bank-badge is-empty"><i class="fas fa-info-circle"></i> لا توجد مبالغ</span>`;
            bankRemainingNoteEl.style.display = 'block';
        }
    }

    if (totalDiscountEl) {
        totalDiscountEl.textContent = formatMoney(state.totalDiscount);
    }

    if (discountNoteEl) {
        const count = Number(state.discountedCount) || getDiscountedRowsList().length;
        if (count > 0) {
            discountNoteEl.innerHTML = `<span class="stat-discount-badge"><i class="fas fa-eye"></i> ${count.toLocaleString('en-US')} فاتورة • تفاصيل</span>`;
            discountNoteEl.style.display = 'block';
        } else {
            discountNoteEl.innerHTML = `<span class="stat-discount-badge is-empty"><i class="fas fa-info-circle"></i> لا توجد فواتير</span>`;
            discountNoteEl.style.display = 'block';
        }
    }

    if (totalCountEl) {
        totalCountEl.textContent = (Number(state.totalCount) || 0).toLocaleString('en-US');
    }

    const remainingNoteEl = document.getElementById('underCollectionRemainingNote');
    if (remainingNoteEl) {
        const remCount = Number(state.remainingCount) || getRemainingRowsList().length;
        if (remCount > 0) {
            remainingNoteEl.innerHTML = `<span class="stat-remaining-badge"><i class="fas fa-eye"></i> ${remCount.toLocaleString('en-US')} فاتورة • تفاصيل</span>`;
            remainingNoteEl.style.display = 'block';
        } else {
            remainingNoteEl.innerHTML = `<span class="stat-remaining-badge is-empty"><i class="fas fa-check-circle"></i> مكتملة</span>`;
            remainingNoteEl.style.display = 'block';
        }
    }

    if (state.totalSurplus > 0) {
        const badgeHtml = `<span class="stat-surplus-badge"><i class="fas fa-plus-circle"></i> +${formatMoney(state.totalSurplus)} $ زيادة</span>`;
        if (totalSurplusNoteEl) {
            totalSurplusNoteEl.innerHTML = badgeHtml;
            totalSurplusNoteEl.style.display = 'block';
        }
        if (collectedSurplusNoteEl) {
            collectedSurplusNoteEl.innerHTML = badgeHtml;
            collectedSurplusNoteEl.style.display = 'block';
        }
    } else {
        if (totalSurplusNoteEl) {
            totalSurplusNoteEl.innerHTML = '';
            totalSurplusNoteEl.style.display = 'none';
        }
        if (collectedSurplusNoteEl) {
            collectedSurplusNoteEl.innerHTML = '';
            collectedSurplusNoteEl.style.display = 'none';
        }
    }
}

function renderRows() {
    const body = document.getElementById('recordsBody');
    if (!state.rows.length) {
        body.innerHTML = `<tr><td colspan="9" class="petty-empty">لا توجد سجلات تحت التحصيل</td></tr>`;
        return;
    }

    const localInvoiceCounts = new Map();
    state.rows.forEach((row) => {
        const invKey = String(row?.invoice_number || '').trim().toLowerCase();
        if (!invKey) return;
        localInvoiceCounts.set(invKey, (localInvoiceCounts.get(invKey) || 0) + 1);
    });

    const duplicateGroupIndexMap = new Map();
    let nextGroupIdx = 0;
    state.rows.forEach((row) => {
        const invKey = String(row?.invoice_number || '').trim().toLowerCase();
        if (!invKey) return;
        const count = Math.max(Number(row?.duplicate_count) || 0, localInvoiceCounts.get(invKey) || 0);
        if (count > 1 && !duplicateGroupIndexMap.has(invKey)) {
            duplicateGroupIndexMap.set(invKey, nextGroupIdx % 8);
            nextGroupIdx += 1;
        }
    });

    const startIndex = (state.page - 1) * state.pageSize;
    body.innerHTML = state.rows.map((row, index) => {
        const hasBankRemaining = (Number(row.bank_remaining_usd) || 0) > 0;
        const isFullyPaid = ((Number(row.is_collected) === 1) || (Number(row.total_paid) || 0) > 0 || hasBankRemaining) && (Number(row.remaining_usd) || 0) <= 0;
        const baseNetUsd = row.net_usd !== undefined && row.net_usd !== null && (Number(row.net_usd) > 0 || Number(row.discount_usd) > 0)
            ? Number(row.net_usd)
            : (Number(row.total_usd) || 0);
        const surplusUsd = Number(row.surplus_usd) || 0;
        const displayTotalUsd = surplusUsd > 0 ? roundMoney(baseNetUsd + surplusUsd) : baseNetUsd;
        const invKey = String(row.invoice_number || '').trim().toLowerCase();
        const dupTotalCount = invKey ? Math.max(Number(row.duplicate_count) || 0, localInvoiceCounts.get(invKey) || 0) : 0;
        const isDuplicateInvoice = dupTotalCount > 1 && duplicateGroupIndexMap.has(invKey);
        const dupGroupIdx = isDuplicateInvoice ? duplicateGroupIndexMap.get(invKey) : 0;
        let bankBadgeHtml = '';
        if (hasBankRemaining) {
            const rawUsd = Number(row.bank_remaining_usd_raw) || 0;
            const rawEgp = Number(row.bank_remaining_egp) || 0;
            const bankLabel = rawEgp > 0 && rawUsd > 0
                ? `في البنك: ${formatMoney(rawUsd)} $ + ${formatMoney(rawEgp)} ج.م`
                : (rawEgp > 0
                    ? `في البنك: ${formatMoney(rawEgp)} ج.م (≈ ${formatMoney(row.bank_remaining_usd)} $)`
                    : `في البنك: ${formatMoney(row.bank_remaining_usd)} $`);
            bankBadgeHtml = `<span class="bank-table-badge"><i class="fas fa-university"></i> ${bankLabel}</span>`;
        }
        return `
        <tr class="${isDuplicateInvoice ? `dup-invoice-row dup-invoice-group-${dupGroupIdx}` : ''}">
            <td>${escapeHtml(row.document_number || startIndex + index + 1)}</td>
            <td>${escapeHtml(row.record_date || '')}</td>
            <td>${escapeHtml(getContainerText(row))}</td>
            <td class="statement-cell">${escapeHtml(row.statement || '')}</td>
            <td>${isFullyPaid ? `<i class="fas fa-check-circle" style="color: #22c55e; margin-inline-end: 6px; font-size: 1rem;" title="مسددة بالكامل (المتبقي = صفر)"></i>` : ''}${formatUnderCollectionInvoicesHtml(row.invoice_number, isDuplicateInvoice, dupTotalCount)}</td>
            <td>${getTonsPriceDisplay(row)}</td>
            <td>
                <div class="invoice-total-cell">
                    <strong>${formatMoney(displayTotalUsd)} $</strong>
                    ${surplusUsd > 0 ? `<span class="surplus-badge"><i class="fas fa-plus-circle"></i> زيادة: +${formatMoney(surplusUsd)} $ (الأصل: ${formatMoney(baseNetUsd)} $)</span>` : ''}
                    ${Number(row.discount_usd) > 0 ? `<span class="discount-badge"><i class="fas fa-tag"></i> خصم: ${formatMoney(row.discount_usd)} $</span>` : ''}
                    ${bankBadgeHtml}
                    ${formatRemainingText(row) ? `<span>${escapeHtml(formatRemainingText(row))}</span>` : ''}
                </div>
            </td>
            <td>
                <button type="button" class="btn btn-outline" data-action="edit-record" data-id="${row.id}">
                    <i class="fas fa-pen"></i> تعديل
                </button>
                <button type="button" class="btn btn-outline" data-action="delete-record" data-id="${row.id}">
                    <i class="fas fa-trash"></i> حذف
                </button>
            </td>
            <td>
                <input type="checkbox" class="collected-checkbox" data-action="toggle-collected" data-id="${row.id}" ${Number(row.is_collected) ? 'checked' : ''}>
            </td>
        </tr>
    `;
    }).join('');

    body.querySelectorAll('[data-action="edit-record"]').forEach((button) => {
        button.addEventListener('click', () => openEditModal(button.dataset.id));
    });

    body.querySelectorAll('[data-action="delete-record"]').forEach((button) => {
        button.addEventListener('click', () => deleteRecord(button.dataset.id));
    });

    body.querySelectorAll('[data-action="toggle-collected"]').forEach((checkbox) => {
        checkbox.addEventListener('change', () => toggleCollected(checkbox.dataset.id, checkbox.checked));
    });
}

function renderPagination() {
    const pagination = document.getElementById('pagination');
    window.financialPagination?.render(pagination, {
        page: state.page,
        pageSize: state.pageSize,
        totalPages: state.totalPages,
        total: state.totalCount
    });
}

async function openEditModal(id) {
    const row = getRowById(id);
    if (!row) {
        showMessage('تعذر العثور على السجل', 'error');
        return;
    }

    closeProductDropdown();
    if (!availableItemsList.length) {
        await loadAvailableItems();
    }

    state.editingId = row.id;
    document.getElementById('documentNumber').value = row.document_number || '';
    document.getElementById('recordDate').value = row.record_date || today();
    document.getElementById('containerCount').value = row.container_count ?? '';
    document.getElementById('container20').checked = Boolean(Number(row.container_20));
    document.getElementById('container40').checked = Boolean(Number(row.container_40));
    document.getElementById('statement').value = row.statement || '';
    modalInvoiceNumbers = parseInvoiceNumbers(row.invoice_number);
    document.getElementById('invoiceNumber').value = '';
    renderInvoiceTags();
    document.getElementById('discountUsd').value = row.discount_usd ? Number(row.discount_usd) : '';
    document.getElementById('remainingType').value = row.remaining_type || 'percent';
    document.getElementById('remainingValue').value = row.remaining_value ?? '';
    const alertEl = document.getElementById('underCollectionLinkedAlert');
    if (alertEl) {
        if (row.operation_expense_id) {
            alertEl.style.display = 'flex';
        } else {
            alertEl.style.display = 'none';
        }
    }

    let items = null;
    if (row.items_json) {
        try {
            items = JSON.parse(row.items_json);
        } catch (_) {}
    }
    if (!Array.isArray(items) || !items.length) {
        items = [{
            name: '',
            item_name: '',
            tons: row.tons_count ?? '',
            price: row.ton_price ?? '',
            total: row.total_usd ?? 0
        }];
    }
    initModalItems(items);
    document.getElementById('addRecordModal').classList.remove('hidden');
}

async function deleteRecord(id) {
    if (!window.showConfirmDialog) {
        showMessage('تعذر فتح نافذة التأكيد', 'error');
        return;
    }

    const row = getRowById(id);
    const confirmMsg = (row && row.operation_expense_id)
        ? 'هل تريد حذف سجل تحت التحصيل؟\n\nتنبيه: هذا السجل مرتبط بمستند تشغيل وحركة في الخزينة، وسيتم حذفهما تلقائياً.'
        : 'هل تريد حذف سجل تحت التحصيل؟';
    const confirmed = await window.showConfirmDialog(confirmMsg);
    if (!confirmed) {
        return;
    }

    const result = await window.electronAPI.deleteUnderCollectionRecord(Number(id));
    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر حذف السجل', 'error');
        return;
    }

    showMessage('تم حذف السجل بنجاح', 'success');
    await loadRecords();
}

async function toggleCollected(id, isCollected) {
    const result = await window.electronAPI.updateUnderCollectionCollected({
        id: Number(id),
        is_collected: isCollected ? 1 : 0
    });

    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر تحديث حالة التحصيل', 'error');
    }
    await loadRecords();
}

async function saveRecord(event) {
    event.preventDefault();
    if (state.isSaving) return;

    closeProductDropdown();
    syncModalItemsFromDOM();

    let totalTons = 0;
    let totalUsd = 0;
    const cleanItems = [];

    modalItems.forEach((item) => {
        const tons = Number(item.tons) || 0;
        const price = Number(item.price) || 0;
        const name = String(item.name || item.item_name || '').trim();
        if (tons > 0 && price > 0) {
            const itemTotal = roundMoney(tons * price);
            totalTons += tons;
            totalUsd += itemTotal;
            cleanItems.push({
                name,
                item_name: name,
                tons,
                price: roundMoney(price),
                total: itemTotal
            });
        }
    });

    if (!cleanItems.length || totalTons <= 0) {
        showMessage('يرجى إدخال عدد أطنان وسعر صحيح للبند', 'error');
        return;
    }

    totalTons = Math.round((totalTons + Number.EPSILON) * 1000) / 1000;
    totalUsd = roundMoney(totalUsd);
    const tonPrice = totalTons > 0 ? roundMoney(totalUsd / totalTons) : (cleanItems[0]?.price || 0);

    commitPendingInvoiceInput();
    const normalizedInvoiceNumbers = getModalInvoiceNumbersString();
    if (!normalizedInvoiceNumbers) {
        showMessage('يرجى إدخال رقم فاتورة واحد على الأقل', 'error');
        document.getElementById('invoiceNumber')?.focus();
        return;
    }

    const { dbConflicts, localDuplicates } = updateInvoiceDuplicateWarningUI();
    if (dbConflicts.length > 0) {
        const details = dbConflicts.map((c) => `${c.number} (${c.document_number})`).join('، ');
        showMessage(`رقم الفاتورة متكرر ومسجل مسبقاً: ${details} — لا يمكن الحفظ`, 'error');
        document.getElementById('invoiceNumber')?.focus();
        return;
    }
    if (localDuplicates.length > 0) {
        showMessage(`رقم الفاتورة (${localDuplicates.join('، ')}) مضاف بالفعل في نفس العملية`, 'warning');
        document.getElementById('invoiceNumber')?.focus();
        return;
    }

    const payload = {
        record_date: document.getElementById('recordDate').value || today(),
        container_count: document.getElementById('containerCount').value,
        container_20: document.getElementById('container20').checked ? 1 : 0,
        container_40: document.getElementById('container40').checked ? 1 : 0,
        statement: document.getElementById('statement').value,
        invoice_number: normalizedInvoiceNumbers,
        tons_count: totalTons,
        ton_price: tonPrice,
        total_usd: totalUsd,
        discount_usd: document.getElementById('discountUsd').value || 0,
        remaining_type: document.getElementById('remainingType').value,
        remaining_value: document.getElementById('remainingValue').value,
        items_json: JSON.stringify(cleanItems)
    };

    state.isSaving = true;
    setSubmitButtonLoading(true);
    try {
        await syncCustomItemsToMasterItems(cleanItems.map((it) => it.name));

        if (state.editingId) {
            payload.id = state.editingId;
            const result = await window.electronAPI.updateUnderCollectionRecord(payload);
            if (!result || !result.success) {
                showMessage((result && result.error) || 'تعذر تعديل السجل', 'error');
                return;
            }

            showMessage('تم تعديل السجل بنجاح', 'success');
            state.editingId = null;
            document.getElementById('addRecordModal').classList.add('hidden');
            document.getElementById('underCollectionForm').reset();
            initModalItems([{ name: '', tons: '', price: '', total: 0 }]);
            await loadRecords();
            await loadAvailableItems();
            return;
        }

        const result = await window.electronAPI.saveUnderCollectionRecord(payload);
        if (!result || !result.success) {
            showMessage((result && result.error) || 'تعذر حفظ السجل', 'error');
            return;
        }

        showMessage('تم حفظ السجل بنجاح', 'success');
        document.getElementById('addRecordModal').classList.add('hidden');
        document.getElementById('underCollectionForm').reset();
        document.getElementById('recordDate').value = today();
        document.getElementById('discountUsd').value = '';
        document.getElementById('remainingType').value = 'percent';
        initModalItems([{ name: '', tons: '', price: '', total: 0 }]);
        updateTotalPreview();
        await refreshDocumentNumber();
        document.getElementById('statement').focus();
        state.page = 1;
        await loadRecords();
        await loadAvailableItems();
    } finally {
        state.isSaving = false;
        setSubmitButtonLoading(false);
    }
}

async function exportPdf() {
    const exporter = window.tablePdfExport;
    if (!exporter?.exportTablePdf) {
        showMessage('تعذر تحميل وحدة تصدير PDF', 'error');
        return;
    }

    const filters = getFilters();
    const exportResult = await window.electronAPI.getUnderCollectionRecords({
        ...filters,
        page: 1,
        pageSize: 100000
    });

    if (!exportResult || !exportResult.success) {
        showMessage((exportResult && exportResult.error) || 'تعذر تحميل البيانات للتصدير', 'error');
        return;
    }

    const rows = Array.isArray(exportResult.rows) ? exportResult.rows : [];
    const totalAmount = Number(exportResult.totalAmount) || 0;
    const totalCollected = Number(exportResult.totalCollected) || 0;
    const totalRemaining = Number(exportResult.totalRemaining) || 0;
    const totalDiscount = Number(exportResult.totalDiscount) || 0;
    const totalBankUsd = Number(exportResult.totalBankRemainingUsd) || 0;
    const totalCount = Number(exportResult.total) || rows.length;

    const metaItems = [
        { label: 'الفترة', value: exporter.buildPeriodText(filters.startDate, filters.endDate) }
    ];
    if (filters.invoiceNumber) metaItems.push({ label: 'رقم الفاتورة', value: filters.invoiceNumber });
    if (filters.statement) metaItems.push({ label: 'البيان', value: filters.statement });

    await exporter.exportTablePdf({
        title: 'كشف تحت التحصيل',
        sectionTitle: 'كشف تحت التحصيل',
        defaultName: `كشف_تحت_التحصيل_${today()}.pdf`,
        landscape: true,
        metaItems,
        cards: [
            { label: 'إجمالي الفواتير ($)', value: `${formatMoney(totalAmount)} $`, icon: 'fa-dollar-sign', tone: 'balance' },
            { label: 'إجمالي المحصل ($)', value: `${formatMoney(totalCollected)} $`, icon: 'fa-check-double', tone: 'sales' },
            { label: 'إجمالي المتبقي ($)', value: `${formatMoney(totalRemaining)} $`, icon: 'fa-clock', tone: 'purchase' },
            { label: 'المتبقي في البنك ($)', value: `${formatMoney(totalBankUsd)} $`, icon: 'fa-university', tone: 'receipt' },
            { label: 'إجمالي الخصم ($)', value: `${formatMoney(totalDiscount)} $`, icon: 'fa-tags', tone: 'payment' }
        ],
        columns: [
            { header: '#', cellClass: 'idx-cell', render: (_row, idx) => String(idx + 1) },
            { header: 'التسلسل', render: (row) => `<span class="doc-pill">${escapeHtml(row.document_number || '—')}</span>` },
            { header: 'التاريخ', cellClass: 'date-cell', render: (row) => escapeHtml(row.record_date || '') },
            { header: 'نوع الحاوية', render: (row) => escapeHtml(getContainerText(row)) },
            { header: 'البيان', cellClass: 'text-cell', render: (row) => escapeHtml(row.statement || '—') },
            {
                header: 'رقم الفاتورة',
                render: (row) => {
                    const nums = parseInvoiceNumbers(row.invoice_number);
                    if (!nums.length) return escapeHtml(row.invoice_number || '—');
                    return nums.map((n) => `<span class="doc-pill">${escapeHtml(n)}</span>`).join(' ');
                }
            },
            {
                header: 'عدد الأطنان × السعر',
                render: (row) => {
                    let items = null;
                    if (row.items_json) {
                        try { items = JSON.parse(row.items_json); } catch (_) {}
                    }
                    if (Array.isArray(items) && items.length > 1) {
                        const names = items.map((it) => (it && (it.name || it.item_name)) || '').filter(Boolean);
                        const sub = names.length ? `<div class="sub-note is-accent">${escapeHtml(names.join(' ، '))}</div>` : '';
                        return `<div><b>${formatQuantity(row.tons_count)} طن</b> (${items.length} أصناف)${sub}</div>`;
                    }
                    const singleName = (Array.isArray(items) && items[0] && (items[0].name || items[0].item_name)) || '';
                    const base = `<b>${formatQuantity(row.tons_count)} طن</b> × ${formatMoney(row.ton_price)} $`;
                    return singleName ? `<div>${base}<div class="sub-note is-accent">${escapeHtml(singleName)}</div></div>` : base;
                }
            },
            {
                header: 'إجمالي الفاتورة ($)',
                cellClass: 'amount',
                render: (row) => {
                    const baseNetUsd = row.net_usd !== undefined && row.net_usd !== null && (Number(row.net_usd) > 0 || Number(row.discount_usd) > 0)
                        ? Number(row.net_usd)
                        : (Number(row.total_usd) || 0);
                    const surplusUsd = Number(row.surplus_usd) || 0;
                    const displayTotalUsd = surplusUsd > 0 ? roundMoney(baseNetUsd + surplusUsd) : baseNetUsd;
                    const notes = [];
                    if (surplusUsd > 0) notes.push(`<div class="sub-note is-positive">زيادة: +${formatMoney(surplusUsd)} $</div>`);
                    if (Number(row.discount_usd) > 0) notes.push(`<div class="sub-note is-warning">خصم: ${formatMoney(row.discount_usd)} $</div>`);
                    if (Number(row.bank_remaining_usd) > 0) notes.push(`<div class="sub-note is-accent">في البنك: ${formatMoney(row.bank_remaining_usd)} $</div>`);
                    const remText = formatRemainingText(row);
                    if (remText) notes.push(`<div class="sub-note">${escapeHtml(remText)}</div>`);
                    return `<div><b>${formatMoney(displayTotalUsd)} $</b>${notes.join('')}</div>`;
                }
            },
            {
                header: 'الحالة',
                render: (row) => {
                    const hasBank = (Number(row.bank_remaining_usd) || 0) > 0;
                    const isFullyPaid = ((Number(row.is_collected) === 1) || (Number(row.total_paid) || 0) > 0 || hasBank) && (Number(row.remaining_usd) || 0) <= 0;
                    if (isFullyPaid) return '<span class="type-pill tone-sales"><i class="fas fa-check-circle"></i> تم التحصيل</span>';
                    if ((Number(row.total_paid) || 0) > 0 || hasBank) return '<span class="type-pill tone-receipt"><i class="fas fa-clock"></i> تحصيل جزئي</span>';
                    return '<span class="type-pill tone-purchase"><i class="fas fa-hourglass-half"></i> تحت التحصيل</span>';
                }
            }
        ],
        rows,
        emptyText: 'لا توجد سجلات تحت التحصيل',
        totalsRow: [
            { text: `الإجماليات (${totalCount.toLocaleString('en-US')} سجل)`, colspan: 7 },
            { text: `${formatMoney(totalAmount)} $`, cls: 'closing' },
            { text: `محصل: ${formatMoney(totalCollected)} $`, cls: 'debit' }
        ],
        closingItems: [
            { label: 'إجمالي الفواتير ($)', value: `${formatMoney(totalAmount)} $`, icon: 'fa-dollar-sign', cls: 'bal-balance' },
            { label: 'إجمالي المحصل ($)', value: `${formatMoney(totalCollected)} $`, icon: 'fa-check-double', cls: 'bal-positive' },
            { label: 'إجمالي المتبقي ($)', value: `${formatMoney(totalRemaining)} $`, icon: 'fa-clock', cls: 'bal-negative' }
        ],
        savePdf: (payload) => window.electronAPI.saveUnderCollectionPdf(payload),
        notify: showMessage
    });
}
