let ar = {};
const { t } = window.i18n?.createPageHelpers?.(() => ar) || { t: (_k, fallback = '') => fallback };

const state = {
    page: 1,
    pageSize: 50,
    totalPages: 1,
    rows: [],
    editingId: null,
    isSaving: false,
    totalAmount: 0,
    totalQuantity: 0,
    totalCount: 0,
    manualTotalEdited: false,
    calculatedTotal: NaN
};

let customers = [];
let customerAutocomplete = null;
let filterCustomerAutocomplete = null;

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
    const submitBtn = document.querySelector('#localSalesForm .submit-btn');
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

function normalizeNumberString(value) {
    if (value === null || value === undefined) return '';
    let s = String(value).trim();
    if (!s) return '';

    const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
    const easternArabicIndic = '۰۱۲۳۴۵۶۷۸۹';

    s = s.replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)));
    s = s.replace(/[۰-۹]/g, (d) => String(easternArabicIndic.indexOf(d)));
    s = s.replace(/[٬,]/g, '');
    s = s.replace(/[٫]/g, '.');
    s = s.replace(/[^0-9.]/g, '');

    const parts = s.split('.');
    if (parts.length > 2) {
        s = `${parts.shift()}.${parts.join('')}`;
    }

    return s;
}

function parseNumberInput(value) {
    const normalized = normalizeNumberString(value);
    if (!normalized) return NaN;
    const num = Number(normalized);
    return Number.isFinite(num) ? num : NaN;
}

function formatNumber(value, options = {}) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '';

    const min = Number.isFinite(options.min) ? options.min : 0;
    const max = Number.isFinite(options.max) ? options.max : 2;

    return num.toLocaleString('en-US', {
        minimumFractionDigits: min,
        maximumFractionDigits: max
    });
}

function formatDecimalNumber(value) {
    return formatNumber(value, { max: 3 });
}

function roundMoney(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return NaN;
    return Math.round((num + Number.EPSILON) * 100) / 100;
}

function formatSignedAmount(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '';
    return `${num > 0 ? '+' : ''}${formatNumber(num)}`;
}

function renderTotalDifferenceNotice() {
    const notice = document.getElementById('totalDifferenceNotice');
    if (!notice) return;

    const total = parseNumberInput(document.getElementById('totalInput')?.value);
    const difference = roundMoney(total - state.calculatedTotal);

    if (!state.manualTotalEdited || !Number.isFinite(difference) || difference === 0) {
        notice.className = 'local-total-difference hidden';
        notice.textContent = '';
        return;
    }

    notice.className = `local-total-difference ${difference > 0 ? 'positive' : 'negative'}`;
    notice.textContent = `فرق الإجمالي: ${formatSignedAmount(difference)}`;
}

function formatInputValue(rawValue) {
    const normalized = normalizeNumberString(rawValue);
    if (!normalized) return '';

    const hasTrailingDot = normalized.endsWith('.');
    const decimals = normalized.includes('.') ? normalized.split('.')[1] : '';
    const num = Number(normalized);

    if (!Number.isFinite(num)) return '';

    const fractionLength = Math.min(decimals.length, 3);
    const formatted = num.toLocaleString('en-US', {
        minimumFractionDigits: fractionLength,
        maximumFractionDigits: 3
    });

    return hasTrailingDot ? `${formatted}.` : formatted;
}

function formatWeekday(dateValue) {
    if (!dateValue) return '-';
    const date = new Date(`${dateValue}T00:00:00`);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('ar-EG', { weekday: 'long' });
}

function normalizeCustomerName(value) {
    return String(value || '').trim();
}

function resolveCustomerByName(name) {
    const normalized = normalizeCustomerName(name);
    if (!normalized) return null;
    return customers.find((customer) => normalizeCustomerName(customer?.name) === normalized) || null;
}

function buildCustomersList() {
    const select = document.getElementById('customerSelect');
    const filterSelect = document.getElementById('filterCustomerId');

    if (select) {
        const selected = select.value;
        select.innerHTML = [
            '<option value="">اختر العميل</option>',
            ...customers.map((customer) => `<option value="${customer.id}">${escapeHtml(customer.name || '')}</option>`)
        ].join('');

        if (selected && customers.some((customer) => String(customer.id) === String(selected))) {
            select.value = selected;
        } else {
            select.value = '';
        }
    }

    if (filterSelect) {
        const filterSelected = filterSelect.value;
        filterSelect.innerHTML = [
            '<option value="">كل العملاء</option>',
            ...customers.map((customer) => `<option value="${customer.id}">${escapeHtml(customer.name || '')}</option>`)
        ].join('');

        if (filterSelected && customers.some((customer) => String(customer.id) === String(filterSelected))) {
            filterSelect.value = filterSelected;
        } else {
            filterSelect.value = '';
        }
    }

    ensureCustomerAutocomplete();
}

function ensureCustomerAutocomplete() {
    const select = document.getElementById('customerSelect');
    const filterSelect = document.getElementById('filterCustomerId');

    if (select && typeof Autocomplete !== 'undefined') {
        select.classList.add('item-select', 'autocomplete-show-all-on-click');
        if (customerAutocomplete) {
            customerAutocomplete.refresh();
        } else {
            customerAutocomplete = new Autocomplete(select);
        }
    }

    if (filterSelect && typeof Autocomplete !== 'undefined') {
        filterSelect.classList.add('item-select', 'autocomplete-show-all-on-click');
        if (filterCustomerAutocomplete) {
            filterCustomerAutocomplete.refresh();
        } else {
            filterCustomerAutocomplete = new Autocomplete(filterSelect);
        }
    }
}

function setCustomerSelection(value) {
    const select = document.getElementById('customerSelect');
    if (!select) return;
    select.value = value ? String(value) : '';
    ensureCustomerAutocomplete();
}

async function loadCustomers() {
    const result = await window.electronAPI.getCustomers();
    if (Array.isArray(result)) {
        customers = result;
        buildCustomersList();
        return;
    }

    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر تحميل العملاء', 'error');
        return;
    }

    customers = Array.isArray(result.customers) ? result.customers : [];
    buildCustomersList();
}

function updateTotal() {
    const quantity = parseNumberInput(document.getElementById('quantityInput').value);
    const price = parseNumberInput(document.getElementById('priceInput').value);
    const totalInput = document.getElementById('totalInput');

    if (!Number.isFinite(quantity) || !Number.isFinite(price)) {
        state.calculatedTotal = NaN;
        totalInput.value = '';
        renderTotalDifferenceNotice();
        return;
    }

    state.calculatedTotal = roundMoney(quantity * price);
    if (!state.manualTotalEdited) {
        totalInput.value = formatNumber(state.calculatedTotal);
    }
    renderTotalDifferenceNotice();
}

function attachNumberFormatting(input, shouldUpdateTotal = true) {
    input.addEventListener('input', () => {
        const val = input.value || '';
        const oldCursor = input.selectionStart ?? val.length;
        let digitCount = 0;
        for (let i = 0; i < oldCursor && i < val.length; i++) {
            if (/[0-9.]/.test(val[i])) digitCount++;
        }
        const formatted = formatInputValue(val);
        input.value = formatted;
        let newCursor = formatted.length;
        let currentDigits = 0;
        for (let i = 0; i < formatted.length; i++) {
            if (/[0-9.]/.test(formatted[i])) currentDigits++;
            if (currentDigits === digitCount) {
                newCursor = i + 1;
                break;
            }
        }
        try { input.setSelectionRange(newCursor, newCursor); } catch (_) {}
        if (shouldUpdateTotal) {
            updateTotal();
        }
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace') {
            const start = input.selectionStart;
            const end = input.selectionEnd;
            if (start === end && start > 0 && input.value[start - 1] === ',') {
                e.preventDefault();
                const val = input.value;
                input.value = val.slice(0, start - 2) + val.slice(start);
                input.setSelectionRange(start - 2, start - 2);
                input.dispatchEvent(new Event('input'));
            }
        }
    });
}

function getRowById(id) {
    return state.rows.find((row) => String(row.id) === String(id));
}

document.addEventListener('DOMContentLoaded', async () => {
    if (window.i18n && typeof window.i18n.loadArabicDictionary === 'function') {
        ar = await window.i18n.loadArabicDictionary();
    }

    renderPage();
    bindEvents();
    document.getElementById('recordDate').value = today();
    await loadCustomers();
    await refreshDocumentNumber();
    await loadRecords();
});

function renderPage() {
    document.getElementById('app').innerHTML = `
        ${buildTopNavHTML()}
        <main class="petty-page local-sales-page">
            <section class="petty-hero">
                <div class="hero-shapes">
                    <span class="hero-shape shape-1"></span>
                    <span class="hero-shape shape-2"></span>
                    <span class="hero-shape shape-3"></span>
                </div>
                <div class="hero-content">
                    <h1>المبيعات المحلية</h1>
                    <p>تسجيل ومتابعة المبيعات المحلية اليومية</p>
                </div>
                <div class="hero-bottom">
                    <div class="petty-hero-actions">
                        <button type="button" class="btn btn-primary" id="openAddModalBtn" style="padding: 10px 24px; font-weight: bold; border-radius: 8px;">
                            <i class="fas fa-plus"></i>
                            تسجيل مبيعات محلية
                        </button>
                        <button type="button" class="btn btn-outline" id="exportPdfBtn">
                            <i class="fas fa-file-pdf"></i>
                            تصدير PDF
                        </button>
                    </div>
                </div>
            </section>

            <section class="stats-container petty-stats">
                <div class="stat-card stat-qty">
                    <div class="stat-icon"><i class="fas fa-scale-balanced"></i></div>
                    <div class="stat-info">
                        <div class="stat-title">إجمالي الكمية</div>
                        <div class="stat-value" id="localSalesTotalQty">0</div>
                    </div>
                </div>
                <div class="stat-card stat-total">
                    <div class="stat-icon"><i class="fas fa-cash-register"></i></div>
                    <div class="stat-info">
                        <div class="stat-title">إجمالي الإجمالي</div>
                        <div class="stat-value" id="localSalesTotalAmount">0</div>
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
                            <label>العميل</label>
                            <select id="filterCustomerId" class="form-control"></select>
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
                        <h2 class="form-title">كشف المبيعات المحلية</h2>
                    </div>

                    <div class="petty-print-title">
                        <h2>كشف المبيعات المحلية</h2>
                        <p id="printRange"></p>
                    </div>

                    <div class="petty-table-wrap">
                        <table class="petty-table">
                            <thead>
                                <tr>
                                    <th>التسلسل</th>
                                    <th>العميل</th>
                                    <th>اليوم</th>
                                    <th>التاريخ</th>
                                    <th>الكمية</th>
                                    <th>السعر</th>
                                    <th>الإجمالي</th>
                                    <th>البيان</th>
                                    <th>إجراءات</th>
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
            <div class="petty-modal-card" role="dialog" aria-modal="true" aria-labelledby="localSalesModalTitle">
                <div class="petty-modal-header">
                    <div class="petty-modal-title">
                        <i class="fas fa-file-invoice-dollar"></i>
                        <h2 id="localSalesModalTitle">إضافة مبيعات محلية</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeModalBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <form id="localSalesForm">
                    <div class="petty-modal-body">
                        <div class="petty-modal-grid">
                            <div class="petty-modal-row three-cols">
                                <div class="form-group">
                                    <label><i class="fas fa-hashtag text-icon"></i> رقم المسلسل</label>
                                    <input type="text" id="documentNumber" class="form-control uneditable" readonly>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-calendar-alt text-icon"></i> التاريخ</label>
                                    <input type="date" id="recordDate" class="form-control" required>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-user text-icon"></i> العميل <span class="required-asterisk">*</span></label>
                                    <select id="customerSelect" class="form-control" required></select>
                                </div>
                            </div>

                            <div class="petty-modal-row three-cols">
                                <div class="form-group">
                                    <label><i class="fas fa-sort-numeric-up text-icon"></i> الكمية <span class="required-asterisk">*</span></label>
                                    <input type="text" id="quantityInput" class="form-control number-input" placeholder="0" required>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-tag text-icon"></i> السعر <span class="required-asterisk">*</span></label>
                                    <input type="text" id="priceInput" class="form-control number-input" placeholder="0" required>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-calculator text-icon"></i> الإجمالي</label>
                                    <input type="text" id="totalInput" class="form-control number-input" placeholder="0" required>
                                </div>
                            </div>
                            <div id="totalDifferenceNotice" class="local-total-difference hidden"></div>

                            <div class="form-group">
                                <label><i class="fas fa-pen text-icon"></i> البيان</label>
                                <input type="text" id="statementInput" class="form-control" placeholder="اكتب البيان (اختياري)">
                            </div>
                        </div>
                    </div>
                    <div class="petty-modal-footer">
                        <button type="button" class="btn btn-outline" id="cancelModalBtn">إلغاء</button>
                        <button type="submit" class="btn btn-primary submit-btn">
                            <i class="fas fa-check-circle"></i> حفظ واعتماد
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function bindEvents() {
    document.getElementById('localSalesForm').addEventListener('submit', saveRecord);
    document.getElementById('filterBtn').addEventListener('click', () => {
        state.page = 1;
        loadRecords();
    });
    document.getElementById('resetFilterBtn').addEventListener('click', () => {
        document.getElementById('startDate').value = '';
        document.getElementById('endDate').value = '';
        const filterSelect = document.getElementById('filterCustomerId');
        if (filterSelect) {
            filterSelect.value = '';
            if (filterCustomerAutocomplete) {
                filterCustomerAutocomplete.refresh();
            }
        }
        state.page = 1;
        loadRecords();
    });
    document.getElementById('exportPdfBtn').addEventListener('click', exportPdf);

    const modal = document.getElementById('addRecordModal');
    document.getElementById('openAddModalBtn').addEventListener('click', async () => {
        state.editingId = null;
        document.getElementById('localSalesForm').reset();
        document.getElementById('recordDate').value = today();
        document.getElementById('totalInput').value = '';
        state.manualTotalEdited = false;
        state.calculatedTotal = NaN;
        renderTotalDifferenceNotice();
        setCustomerSelection('');
        await refreshDocumentNumber();
        modal.classList.remove('hidden');
    });

    const closeModal = () => {
        state.editingId = null;
        modal.classList.add('hidden');
    };
    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    attachNumberFormatting(document.getElementById('quantityInput'));
    attachNumberFormatting(document.getElementById('priceInput'));
    attachNumberFormatting(document.getElementById('totalInput'), false);
    document.getElementById('totalInput').addEventListener('input', () => {
        state.manualTotalEdited = true;
        renderTotalDifferenceNotice();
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

async function refreshDocumentNumber() {
    const result = await window.electronAPI.getNextLocalSaleNumber();
    if (result && result.success) {
        document.getElementById('documentNumber').value = result.documentNumber;
    }
}

function getFilters() {
    return {
        page: state.page,
        pageSize: state.pageSize,
        startDate: document.getElementById('startDate').value,
        endDate: document.getElementById('endDate').value,
        customerId: document.getElementById('filterCustomerId') ? document.getElementById('filterCustomerId').value : ''
    };
}

async function loadRecords() {
    const result = await window.electronAPI.getLocalSales(getFilters());
    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر تحميل المبيعات المحلية', 'error');
        return;
    }

    state.rows = Array.isArray(result.rows) ? result.rows : [];
    state.page = Number(result.page) || state.page;
    state.pageSize = Number(result.pageSize) || state.pageSize;
    state.totalPages = Number(result.totalPages) || 1;
    state.totalAmount = Number(result.totalAmount) || 0;
    state.totalQuantity = Number(result.totalQuantity) || 0;
    state.totalCount = Number(result.total) || 0;
    renderRows();
    renderPagination();
    renderSummary();
}

function renderSummary() {
    const totalQtyEl = document.getElementById('localSalesTotalQty');
    const totalAmountEl = document.getElementById('localSalesTotalAmount');

    if (totalQtyEl) {
        totalQtyEl.textContent = formatDecimalNumber(state.totalQuantity);
    }

    if (totalAmountEl) {
        totalAmountEl.textContent = formatNumber(state.totalAmount);
    }
}

function renderRows() {
    const body = document.getElementById('recordsBody');
    if (!state.rows.length) {
        body.innerHTML = `<tr><td colspan="9" class="petty-empty">لا توجد مبيعات محلية مسجلة</td></tr>`;
        return;
    }

    const startIndex = (state.page - 1) * state.pageSize;
    body.innerHTML = state.rows.map((row, index) => `
        <tr>
            <td>${escapeHtml(row.document_number || startIndex + index + 1)}</td>
            <td class="customer-cell">${escapeHtml(row.customer_name || '')}</td>
            <td class="day-cell">${escapeHtml(formatWeekday(row.record_date))}</td>
            <td>${escapeHtml(row.record_date || '')}</td>
            <td class="qty-cell">${formatDecimalNumber(row.quantity)}</td>
            <td class="price-cell">${formatDecimalNumber(row.price)}</td>
            <td class="total-cell">${formatNumber(row.total)}</td>
            <td class="statement-cell">${escapeHtml(row.statement || '')}</td>
            <td>
                <button type="button" class="btn btn-outline" data-action="edit-record" data-id="${row.id}">
                    <i class="fas fa-pen"></i> تعديل
                </button>
                <button type="button" class="btn btn-outline" data-action="delete-record" data-id="${row.id}">
                    <i class="fas fa-trash"></i> حذف
                </button>
            </td>
        </tr>
    `).join('');

    body.querySelectorAll('[data-action="edit-record"]').forEach((button) => {
        button.addEventListener('click', () => openEditModal(button.dataset.id));
    });

    body.querySelectorAll('[data-action="delete-record"]').forEach((button) => {
        button.addEventListener('click', () => deleteRecord(button.dataset.id));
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

    state.editingId = row.id;
    document.getElementById('documentNumber').value = row.document_number || '';
    document.getElementById('recordDate').value = row.record_date || today();
    setCustomerSelection(row.customer_id);
    document.getElementById('quantityInput').value = formatDecimalNumber(row.quantity);
    document.getElementById('priceInput').value = formatDecimalNumber(row.price);
    document.getElementById('totalInput').value = formatNumber(row.total);
    document.getElementById('statementInput').value = row.statement || '';
    state.manualTotalEdited = false;
    state.calculatedTotal = roundMoney(parseNumberInput(row.quantity) * parseNumberInput(row.price));
    renderTotalDifferenceNotice();
    document.getElementById('addRecordModal').classList.remove('hidden');
}

async function deleteRecord(id) {
    if (!window.showConfirmDialog) {
        showMessage('تعذر فتح نافذة التأكيد', 'error');
        return;
    }

    const confirmed = await window.showConfirmDialog('هل تريد حذف سجل المبيعات المحلية؟');
    if (!confirmed) {
        return;
    }

    const result = await window.electronAPI.deleteLocalSale(Number(id));
    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر حذف السجل', 'error');
        return;
    }

    showMessage('تم حذف السجل بنجاح', 'success');
    await loadRecords();
}

async function saveRecord(event) {
    event.preventDefault();
    if (state.isSaving) return;
    const customerSelect = document.getElementById('customerSelect');
    const customerId = Number(customerSelect?.value || 0);

    if (!customerId) {
        showMessage('اسم العميل غير موجود', 'error');
        return;
    }

    const payload = {
        record_date: document.getElementById('recordDate').value || today(),
        customer_id: customerId,
        quantity: parseNumberInput(document.getElementById('quantityInput').value),
        price: parseNumberInput(document.getElementById('priceInput').value),
        total: parseNumberInput(document.getElementById('totalInput').value),
        is_total_manual: state.manualTotalEdited ? 1 : 0,
        statement: document.getElementById('statementInput').value
    };

    const calculatedTotal = roundMoney(payload.quantity * payload.price);
    const approvedTotal = roundMoney(payload.total);
    const totalDifference = roundMoney(approvedTotal - calculatedTotal);
    if (state.manualTotalEdited && Number.isFinite(totalDifference) && totalDifference !== 0) {
        if (typeof window.showConfirmDialog !== 'function') {
            showMessage('تعذر فتح نافذة تأكيد تعديل الإجمالي', 'error');
            return;
        }

        const confirmed = await window.showConfirmDialog(
            `تم تعديل الإجمالي يدويًا.\n\nالإجمالي الصحيح: ${formatNumber(calculatedTotal)}\nالإجمالي المعتمد: ${formatNumber(approvedTotal)}\nالفرق: ${formatSignedAmount(totalDifference)}\n\nهل تريد حفظ واعتماد هذا الإجمالي؟`,
            {
                title: 'تأكيد تعديل الإجمالي',
                confirmText: 'تأكيد',
                cancelText: 'إلغاء'
            }
        );

        if (!confirmed) {
            return;
        }
    }

    state.isSaving = true;
    setSubmitButtonLoading(true);
    try {
        if (state.editingId) {
            payload.id = state.editingId;
            const result = await window.electronAPI.updateLocalSale(payload);
            if (!result || !result.success) {
                showMessage((result && result.error) || 'تعذر تعديل السجل', 'error');
                return;
            }

            showMessage('تم تعديل السجل بنجاح', 'success');
            state.editingId = null;
            state.manualTotalEdited = false;
            state.calculatedTotal = NaN;
            renderTotalDifferenceNotice();
            document.getElementById('addRecordModal').classList.add('hidden');
            document.getElementById('localSalesForm').reset();
            await loadRecords();
            return;
        }

        const result = await window.electronAPI.saveLocalSale(payload);
        if (!result || !result.success) {
            showMessage((result && result.error) || 'تعذر حفظ السجل', 'error');
            return;
        }

        showMessage('تم حفظ السجل بنجاح', 'success');
        document.getElementById('localSalesForm').reset();
        document.getElementById('recordDate').value = today();
        document.getElementById('totalInput').value = '';
        state.manualTotalEdited = false;
        state.calculatedTotal = NaN;
        renderTotalDifferenceNotice();
        setCustomerSelection('');
        await refreshDocumentNumber();
        state.page = 1;
        await loadRecords();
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
    const exportResult = await window.electronAPI.getLocalSales({
        ...filters,
        page: 1,
        pageSize: 100000
    });

    if (!exportResult || !exportResult.success) {
        showMessage((exportResult && exportResult.error) || 'تعذر تحميل البيانات للتصدير', 'error');
        return;
    }

    const rows = Array.isArray(exportResult.rows) ? exportResult.rows : [];
    const totalAmount = Number(exportResult.totalAmount) || rows.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
    const totalQuantity = Number(exportResult.totalQuantity) || rows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
    const totalCount = Number(exportResult.total) || rows.length;

    const filterCustomerSelect = document.getElementById('filterCustomerId');
    const selectedCustomerName = filterCustomerSelect && filterCustomerSelect.selectedIndex > 0
        ? (filterCustomerSelect.options[filterCustomerSelect.selectedIndex]?.textContent || '').trim()
        : '';

    const metaItems = [
        { label: 'الفترة', value: exporter.buildPeriodText(filters.startDate, filters.endDate) }
    ];
    if (selectedCustomerName) metaItems.push({ label: 'العميل', value: selectedCustomerName });

    await exporter.exportTablePdf({
        title: 'كشف المبيعات المحلية',
        sectionTitle: 'كشف المبيعات المحلية',
        defaultName: `كشف_المبيعات_المحلية_${today()}.pdf`,
        landscape: true,
        metaItems,
        cards: [
            { label: 'إجمالي الكمية', value: formatDecimalNumber(totalQuantity), icon: 'fa-scale-balanced', tone: 'receipt' },
            { label: 'إجمالي المبيعات', value: `${formatNumber(totalAmount)} ج.م`, icon: 'fa-cash-register', tone: 'sales' },
            { label: 'عدد السجلات', value: totalCount.toLocaleString('en-US'), icon: 'fa-file-invoice', tone: 'balance' }
        ],
        columns: [
            { header: '#', cellClass: 'idx-cell', render: (_row, idx) => String(idx + 1) },
            { header: 'التسلسل', render: (row) => `<span class="doc-pill">${escapeHtml(row.document_number || '—')}</span>` },
            { header: 'العميل', cellClass: 'text-cell', render: (row) => escapeHtml(row.customer_name || '—') },
            { header: 'اليوم', render: (row) => escapeHtml(formatWeekday(row.record_date)) },
            { header: 'التاريخ', cellClass: 'date-cell', render: (row) => escapeHtml(row.record_date || '') },
            { header: 'الكمية', cellClass: 'amount', render: (row) => formatDecimalNumber(row.quantity) },
            { header: 'السعر', cellClass: 'amount', render: (row) => formatDecimalNumber(row.price) },
            { header: 'الإجمالي', cellClass: 'amount debit', render: (row) => `${formatNumber(row.total)} ج.م` },
            { header: 'البيان', cellClass: 'text-cell', render: (row) => escapeHtml(row.statement || '—') }
        ],
        rows,
        emptyText: 'لا توجد مبيعات محلية مسجلة',
        totalsRow: [
            { text: `الإجماليات (${totalCount.toLocaleString('en-US')} سجل)`, colspan: 5 },
            { text: formatDecimalNumber(totalQuantity), cls: 'debit' },
            { text: '' },
            { text: `${formatNumber(totalAmount)} ج.م`, cls: 'closing' },
            { text: '' }
        ],
        closingItems: [
            { label: 'إجمالي الكمية', value: formatDecimalNumber(totalQuantity), icon: 'fa-scale-balanced', cls: 'bal-balance' },
            { label: 'إجمالي المبيعات', value: `${formatNumber(totalAmount)} ج.م`, icon: 'fa-cash-register', cls: 'bal-positive' }
        ],
        savePdf: (payload) => window.electronAPI.saveLocalSalesPdf(payload),
        notify: showMessage
    });
}
