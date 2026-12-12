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
    totalEgp: 0,
    totalBankUsd: 0,
    totalBankUsdRaw: 0,
    totalBankEgp: 0,
    totalCount: 0,
    currentLinkedInvoice: null,
    selectedUnderCollectionId: null
};

let invoiceLookupTimeout = null;
let modalRateItems = [];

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
    const submitBtn = document.querySelector('#exportRevenuesForm .submit-btn');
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
    if (!Number.isFinite(num)) return '0.00';

    const min = Number.isFinite(options.min) ? options.min : 2;
    const max = Number.isFinite(options.max) ? options.max : 2;

    return num.toLocaleString('en-US', {
        minimumFractionDigits: min,
        maximumFractionDigits: max
    });
}

function formatInputValue(rawValue) {
    const normalized = normalizeNumberString(rawValue);
    if (!normalized) return '';

    const hasTrailingDot = normalized.endsWith('.');
    const decimals = normalized.includes('.') ? normalized.split('.')[1] : '';
    const num = Number(normalized);

    if (!Number.isFinite(num)) return '';

    const fractionLength = Math.min(decimals.length, 2);
    const formatted = num.toLocaleString('en-US', {
        minimumFractionDigits: fractionLength,
        maximumFractionDigits: 2
    });

    return hasTrailingDot ? `${formatted}.` : formatted;
}

function formatWeekday(dateValue) {
    if (!dateValue) return '-';
    const date = new Date(`${dateValue}T00:00:00`);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('ar-EG', { weekday: 'long' });
}

function roundMoney(value) {
    const n = Number(value) || 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

function initModalRateItems(initialItems) {
    if (Array.isArray(initialItems) && initialItems.length) {
        modalRateItems = initialItems.map((item) => {
            const rawAmount = item.amount !== undefined && item.amount !== null && item.amount !== '' ? Number(item.amount) : NaN;
            const rawRate = item.exchange_rate !== undefined && item.exchange_rate !== null && item.exchange_rate !== '' ? Number(item.exchange_rate) : NaN;
            const amountStr = Number.isFinite(rawAmount) && rawAmount > 0 ? formatNumber(rawAmount) : '';
            const rateStr = Number.isFinite(rawRate) && rawRate > 0 ? formatNumber(rawRate) : '';
            const currency = String(item.currency || 'دولار').trim() || 'دولار';
            const egpVal = (Number.isFinite(rawAmount) && Number.isFinite(rawRate)) ? roundMoney(rawAmount * rawRate) : 0;
            return {
                amount: amountStr,
                currency,
                exchange_rate: rateStr,
                amount_egp: egpVal
            };
        });
    } else {
        modalRateItems = [{ amount: '', currency: 'دولار', exchange_rate: '', amount_egp: 0 }];
    }
    renderModalRateItems();
}

function syncRateItemsFromDOM() {
    const container = document.getElementById('rateItemsContainer');
    if (!container) return;
    container.querySelectorAll('.item-row').forEach((rowEl) => {
        const idx = Number(rowEl.dataset.index);
        if (!modalRateItems[idx]) return;
        const amountEl = rowEl.querySelector('.item-amount');
        const currencyEl = rowEl.querySelector('.item-currency');
        const rateEl = rowEl.querySelector('.item-rate');
        if (amountEl) modalRateItems[idx].amount = amountEl.value;
        if (currencyEl) modalRateItems[idx].currency = String(currencyEl.value || 'دولار').trim() || 'دولار';
        if (rateEl) modalRateItems[idx].exchange_rate = rateEl.value;
        const a = parseNumberInput(modalRateItems[idx].amount);
        const r = parseNumberInput(modalRateItems[idx].exchange_rate);
        modalRateItems[idx].amount_egp = (Number.isFinite(a) && Number.isFinite(r) && a > 0 && r > 0) ? roundMoney(a * r) : 0;
    });
}

function attachRowNumberFormatting(input, onUpdate) {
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
        if (typeof onUpdate === 'function') onUpdate();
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

function renderModalRateItems() {
    const container = document.getElementById('rateItemsContainer');
    if (!container) return;

    const canDelete = modalRateItems.length > 1;
    container.innerHTML = modalRateItems.map((item, index) => `
        <div class="item-row" data-index="${index}">
            <div>
                <input type="text" class="form-control number-input item-amount" data-index="${index}" placeholder="0" value="${escapeHtml(item.amount || '')}" required>
            </div>
            <div>
                <input type="text" class="form-control item-currency" data-index="${index}" placeholder="مثال: دولار" value="${escapeHtml(item.currency || 'دولار')}" required>
            </div>
            <div>
                <input type="text" class="form-control number-input item-rate" data-index="${index}" placeholder="0" value="${escapeHtml(item.exchange_rate || '')}" required>
            </div>
            <div>
                <input type="text" class="form-control number-input item-egp uneditable" value="${item.amount_egp > 0 ? formatNumber(item.amount_egp) : '0.00'}" readonly>
            </div>
            <button type="button" class="btn btn-outline remove-item-btn" data-index="${index}" style="${canDelete ? '' : 'visibility: hidden;'}" title="حذف هذا السعر">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `).join('');

    const updateRowCalculation = (idx) => {
        if (!modalRateItems[idx]) return;
        const rowEl = container.querySelector(`.item-row[data-index="${idx}"]`);
        const amountEl = rowEl?.querySelector('.item-amount');
        const rateEl = rowEl?.querySelector('.item-rate');
        const egpEl = rowEl?.querySelector('.item-egp');
        modalRateItems[idx].amount = amountEl ? amountEl.value : '';
        modalRateItems[idx].exchange_rate = rateEl ? rateEl.value : '';
        const amountVal = parseNumberInput(modalRateItems[idx].amount);
        const rateVal = parseNumberInput(modalRateItems[idx].exchange_rate);
        const egpVal = (Number.isFinite(amountVal) && Number.isFinite(rateVal) && amountVal > 0 && rateVal > 0)
            ? roundMoney(amountVal * rateVal)
            : 0;
        modalRateItems[idx].amount_egp = egpVal;
        if (egpEl) {
            egpEl.value = egpVal > 0 ? formatNumber(egpVal) : '0.00';
        }
        updateEgyptianAmount();
    };

    container.querySelectorAll('.item-amount').forEach((input) => {
        const idx = Number(input.dataset.index);
        attachRowNumberFormatting(input, () => updateRowCalculation(idx));
    });

    container.querySelectorAll('.item-rate').forEach((input) => {
        const idx = Number(input.dataset.index);
        attachRowNumberFormatting(input, () => updateRowCalculation(idx));
    });

    container.querySelectorAll('.item-currency').forEach((input) => {
        input.addEventListener('input', (e) => {
            const idx = Number(e.target.dataset.index);
            if (modalRateItems[idx]) {
                modalRateItems[idx].currency = e.target.value;
            }
        });
    });

    container.querySelectorAll('.remove-item-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.index);
            if (modalRateItems.length > 1) {
                syncRateItemsFromDOM();
                modalRateItems.splice(idx, 1);
                renderModalRateItems();
                updateEgyptianAmount();
            }
        });
    });

    updateEgyptianAmount();
}

function updateEgyptianAmount() {
    let totalAmount = 0;
    let totalEgp = 0;

    modalRateItems.forEach((item) => {
        const a = parseNumberInput(item.amount);
        const r = parseNumberInput(item.exchange_rate);
        if (Number.isFinite(a) && a > 0) {
            totalAmount += a;
            if (Number.isFinite(r) && r > 0) {
                totalEgp += roundMoney(a * r);
            }
        }
    });

    totalAmount = roundMoney(totalAmount);
    totalEgp = roundMoney(totalEgp);
    const avgRate = totalAmount > 0 ? roundMoney(totalEgp / totalAmount) : 0;

    const amountInput = document.getElementById('amountInput');
    if (amountInput) {
        amountInput.value = totalAmount > 0 ? formatNumber(totalAmount) : '0.00';
    }

    const rateInput = document.getElementById('exchangeRateInput');
    if (rateInput) {
        rateInput.value = avgRate > 0 ? formatNumber(avgRate) : '0.00';
    }

    const egyptianInput = document.getElementById('amountEgp');
    if (egyptianInput) {
        egyptianInput.value = totalEgp > 0 ? formatNumber(totalEgp) : '0.00';
    }

    updateBankRemainingUI();
}

function getEnteredBankRemainingData() {
    const amountEl = document.getElementById('bankRemainingAmountInput');
    const currencyEl = document.getElementById('bankRemainingCurrencySelect');
    const rateEl = document.getElementById('bankRemainingRateInput');
    const avgRateVal = parseNumberInput(document.getElementById('exchangeRateInput')?.value);

    const amount = amountEl && amountEl.value !== ''
        ? roundMoney(Math.max(0, Number(amountEl.value) || 0))
        : 0;
    const currency = currencyEl?.value === 'جنيه' ? 'جنيه' : 'دولار';
    const explicitRate = rateEl && rateEl.value !== '' ? Number(rateEl.value) : 0;
    const rate = currency === 'جنيه'
        ? roundMoney(Math.max(0, explicitRate > 0 ? explicitRate : (Number.isFinite(avgRateVal) && avgRateVal > 0 ? avgRateVal : 0)))
        : 1;
    const usd = amount > 0
        ? (currency === 'جنيه' ? (rate > 0 ? roundMoney(amount / rate) : 0) : amount)
        : 0;

    return { amount, currency, rate, usd, hasExplicitRate: explicitRate > 0 };
}

function updateBankRemainingUI() {
    const currencyEl = document.getElementById('bankRemainingCurrencySelect');
    const rateWrap = document.getElementById('bankRemainingRateWrap');
    const rateInput = document.getElementById('bankRemainingRateInput');
    const equivEl = document.getElementById('bankRemainingUsdPreview');
    const currency = currencyEl?.value === 'جنيه' ? 'جنيه' : 'دولار';
    const isEgp = currency === 'جنيه';

    if (rateWrap) {
        rateWrap.style.display = isEgp ? 'block' : 'none';
    }

    if (isEgp && rateInput && (!rateInput.value || rateInput.dataset.autoFilled === '1')) {
        const avgRateVal = parseNumberInput(document.getElementById('exchangeRateInput')?.value);
        if (Number.isFinite(avgRateVal) && avgRateVal > 0) {
            rateInput.value = avgRateVal;
            rateInput.dataset.autoFilled = '1';
        }
    }

    const data = getEnteredBankRemainingData();
    if (equivEl) {
        equivEl.textContent = isEgp
            ? `يعادل على الفاتورة: ${formatNumber(data.usd)} $`
            : `المخصوم من متبقي الفاتورة: ${formatNumber(data.usd)} $`;
    }

    updateUnderCollectionLiveStats();
}

function getBankRemainingCellDisplay(row) {
    const amount = Number(row.bank_remaining_amount) || 0;
    const currency = row.bank_remaining_currency === 'جنيه' ? 'جنيه' : 'دولار';
    const usd = Number(row.bank_remaining_usd) || 0;
    if (amount <= 0) {
        return '<span style="color: var(--text-muted);">—</span>';
    }
    if (currency === 'جنيه') {
        return `
            <div>
                <span class="bank-rem-badge is-egp">${formatNumber(amount)} ج.م</span>
                ${usd > 0 ? `<div class="sub-note" style="font-size:0.76rem;color:var(--text-muted);margin-top:2px;">≈ ${formatNumber(usd)} $</div>` : ''}
            </div>
        `;
    }
    return `<span class="bank-rem-badge is-usd">${formatNumber(amount)} $</span>`;
}

function getRowById(id) {
    return state.rows.find((row) => String(row.id) === String(id));
}

const EXR_SPLITS_CACHE_KEY = 'exr_items_splits_cache_v1';

function cacheExportRevenueItems(id, docNum, items) {
    if (!Array.isArray(items) || !items.length) return;
    try {
        const raw = localStorage.getItem(EXR_SPLITS_CACHE_KEY);
        const map = raw ? JSON.parse(raw) : {};
        const serialized = JSON.stringify(items);
        if (id) map[`id:${id}`] = serialized;
        if (docNum) map[`doc:${docNum}`] = serialized;
        localStorage.setItem(EXR_SPLITS_CACHE_KEY, JSON.stringify(map));
    } catch (_) {}
}

function parseRowItems(row) {
    if (!row) return null;
    let rawJson = row.items_json;
    if (!rawJson) {
        try {
            const rawCache = localStorage.getItem(EXR_SPLITS_CACHE_KEY);
            if (rawCache) {
                const map = JSON.parse(rawCache);
                rawJson = (row.id && map[`id:${row.id}`]) || (row.document_number && map[`doc:${row.document_number}`]) || null;
            }
        } catch (_) {}
    }
    if (!rawJson) return null;
    try {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed) && parsed.length) {
            return parsed;
        }
    } catch (_) {}
    return null;
}

function getAmountCellDisplay(row) {
    const items = parseRowItems(row);
    const surplusUsd = Number(row.invoice_surplus_usd) || 0;
    const surplusBadgeHtml = surplusUsd > 0
        ? `<div style="margin-top: 4px;"><span class="surplus-badge"><i class="fas fa-plus-circle"></i> زيادة: +${formatNumber(surplusUsd)} $</span></div>`
        : '';
    if (Array.isArray(items) && items.length > 1) {
        return `
            <div>
                <div><strong>${formatNumber(row.amount)}</strong> <span class="rate-splits-badge">(${items.length} شرائح)</span></div>
                <div class="rate-splits-sub">${items.map((it) => formatNumber(it.amount)).join(' + ')}</div>
                ${surplusBadgeHtml}
            </div>
        `;
    }
    if (surplusBadgeHtml) {
        return `
            <div>
                <div><strong>${formatNumber(row.amount)}</strong></div>
                ${surplusBadgeHtml}
            </div>
        `;
    }
    return formatNumber(row.amount);
}

function getExchangeRateCellDisplay(row) {
    const items = parseRowItems(row);
    if (Array.isArray(items) && items.length > 1) {
        const details = items
            .map((it) => `${formatNumber(it.amount)} ${escapeHtml(it.currency || 'دولار')} × ${formatNumber(it.exchange_rate)}`)
            .join(' | ');
        return `
            <div>
                <div><strong>${formatNumber(row.exchange_rate)}</strong> <span class="rate-avg-hint">(متوسط)</span></div>
                <div class="rate-splits-sub" dir="rtl">${details}</div>
            </div>
        `;
    }
    return formatNumber(row.exchange_rate);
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
});

function renderPage() {
    document.getElementById('app').innerHTML = `
        ${buildTopNavHTML()}
        <main class="petty-page export-revenues-page">
            <section class="petty-hero">
                <div class="hero-shapes">
                    <span class="hero-shape shape-1"></span>
                    <span class="hero-shape shape-2"></span>
                    <span class="hero-shape shape-3"></span>
                </div>
                <div class="hero-content">
                    <h1>إيرادات التصدير</h1>
                    <p>تسجيل ومتابعة عوائد التصدير وتحصيل الفواتير الخارجية بالعملة الأجنبية والمصري</p>
                </div>
                <div class="hero-bottom">
                    <div class="petty-hero-actions">
                        <button type="button" class="btn btn-primary" id="openAddModalBtn" style="padding: 10px 24px; font-weight: bold; border-radius: 8px;">
                            <i class="fas fa-plus"></i>
                            تسجيل إيراد تصدير
                        </button>
                        <button type="button" class="btn btn-outline" id="exportPdfBtn">
                            <i class="fas fa-file-pdf"></i>
                            تصدير PDF
                        </button>
                    </div>
                </div>
            </section>

            <section class="stats-container petty-stats">
                <div class="stat-card stat-amount">
                    <div class="stat-icon"><i class="fas fa-coins"></i></div>
                    <div class="stat-info">
                        <div class="stat-title">إجمالي المبالغ</div>
                        <div class="stat-value" id="exportRevenuesTotalAmount">0.00</div>
                    </div>
                </div>
                <div class="stat-card stat-egp">
                    <div class="stat-icon"><i class="fas fa-sack-dollar"></i></div>
                    <div class="stat-info">
                        <div class="stat-title">إجمالي المصري</div>
                        <div class="stat-value" id="exportRevenuesTotalEgp">0.00</div>
                    </div>
                </div>
                <div class="stat-card stat-bank">
                    <div class="stat-icon"><i class="fas fa-university"></i></div>
                    <div class="stat-info">
                        <div class="stat-title">إجمالي المتبقي في البنك</div>
                        <div class="stat-value" id="exportRevenuesTotalBank">0.00 $</div>
                        <div id="exportRevenuesTotalBankNote" class="stat-bank-note" style="display: none;"></div>
                    </div>
                </div>
            </section>

            <section class="invoice-form-container petty-filters-card">
                <div class="invoice-shell">
                    <div class="form-title-row" style="padding-bottom: 0; border-bottom: none;"></div>
                    <div class="invoice-top-grid filter-grid" style="grid-template-columns: repeat(4, minmax(0, 1fr)) auto; gap: 12px; align-items: flex-end;">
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
                            <button type="button" class="btn btn-primary" id="filterBtn" style="border-radius: 8px;">
                                <i class="fas fa-search" style="margin-inline-end: 5px;"></i> بحث
                            </button>
                            <button type="button" class="btn btn-outline" id="resetFilterBtn" style="border-radius: 8px;">
                                <i class="fas fa-times" style="margin-inline-end: 5px;"></i> مسح
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            <section class="invoice-form-container print-container">
                <div class="invoice-shell" style="padding-bottom: 10px;">
                    <div class="form-title-row" style="border-bottom: none; padding-bottom: 0;">
                        <h2 class="form-title">كشف إيرادات التصدير</h2>
                    </div>

                    <div class="petty-print-title">
                        <h2>كشف إيرادات التصدير</h2>
                        <p id="printRange"></p>
                    </div>

                    <div class="petty-table-wrap">
                        <table class="petty-table">
                            <thead>
                                <tr>
                                    <th>التسلسل</th>
                                    <th>اليوم</th>
                                    <th>التاريخ</th>
                                    <th>رقم الفاتورة</th>
                                    <th>المبلغ</th>
                                    <th>العملة</th>
                                    <th>الصرف</th>
                                    <th>المصري</th>
                                    <th>المتبقي في البنك</th>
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
            <div class="petty-modal-card" style="width: min(96vw, 1140px); max-width: 1140px;" role="dialog" aria-modal="true" aria-labelledby="exportRevenuesModalTitle">
                <div class="petty-modal-header">
                    <div class="petty-modal-title">
                        <i class="fas fa-file-invoice-dollar"></i>
                        <h2 id="exportRevenuesModalTitle">إضافة إيراد تصدير</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeModalBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <form id="exportRevenuesForm">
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
                                <div class="form-group" style="position: relative;">
                                    <label><i class="fas fa-file-invoice text-icon"></i> رقم الفاتورة (تحت التحصيل)</label>
                                    <div class="invoice-dropdown-wrap">
                                        <input type="text" id="invoiceNumberInput" class="form-control" placeholder="اكتب للبحث أو اختر رقم الفاتورة..." autocomplete="off">
                                        <button type="button" id="toggleInvoiceDropdownBtn" class="invoice-dropdown-arrow" aria-label="عرض الفواتير">
                                            <i class="fas fa-chevron-down"></i>
                                        </button>
                                        <div id="invoiceCustomDropdown" class="invoice-custom-dropdown hidden"></div>
                                    </div>
                                </div>
                            </div>

                            <div id="underCollectionInfoCard" class="under-collection-info-card" style="display: none;"></div>

                            <div class="items-breakdown-card" style="grid-column: 1 / -1;">
                                <div class="items-breakdown-header">
                                    <label style="margin: 0; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
                                        <i class="fas fa-coins text-icon"></i> تفاصيل المبالغ وأسعار الصرف <span class="required-asterisk">*</span>
                                    </label>
                                    <button type="button" class="btn btn-outline add-item-btn" id="addRateRowBtn">
                                        <i class="fas fa-plus"></i> إضافة سعر صرف آخر
                                    </button>
                                </div>
                                <div class="item-row-header">
                                    <div>المبلغ</div>
                                    <div>العملة</div>
                                    <div>سعر الصرف</div>
                                    <div>المصري (ج.م)</div>
                                    <div></div>
                                </div>
                                <div id="rateItemsContainer" class="items-table-wrapper"></div>
                            </div>

                            <div class="petty-modal-row four-cols">
                                <div class="form-group">
                                    <label><i class="fas fa-coins text-icon"></i> إجمالي المبلغ</label>
                                    <input type="text" id="amountInput" class="form-control uneditable number-input" value="0.00" readonly>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-exchange-alt text-icon"></i> متوسط الصرف</label>
                                    <input type="text" id="exchangeRateInput" class="form-control uneditable number-input" value="0.00" readonly>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-sack-dollar text-icon"></i> إجمالي المصري</label>
                                    <input type="text" id="amountEgp" class="form-control uneditable number-input" value="0.00" readonly>
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-pen text-icon"></i> البيان</label>
                                    <input type="text" id="statementInput" class="form-control" placeholder="اكتب البيان (اختياري)">
                                </div>
                            </div>

                            <div class="bank-remaining-box">
                                <div class="bank-remaining-box-title">
                                    <span><i class="fas fa-university text-icon"></i> المتبقي في حساب الشركة في البنك (من الفاتورة)</span>
                                    <span class="bank-remaining-hint">يُخصم من متبقي الفاتورة تحت التحصيل ولا يُحسب خصماً ولا يدخل في إجمالي المصري</span>
                                </div>
                                <div class="bank-remaining-fields">
                                    <div class="form-group">
                                        <label><i class="fas fa-wallet text-icon"></i> المبلغ المتبقي بالبنك</label>
                                        <input type="number" id="bankRemainingAmountInput" class="form-control" min="0" step="any" placeholder="0.00">
                                    </div>
                                    <div class="form-group">
                                        <label><i class="fas fa-coins text-icon"></i> العملة</label>
                                        <select id="bankRemainingCurrencySelect" class="form-control">
                                            <option value="دولار">دولار ($)</option>
                                            <option value="جنيه">جنيه (ج.م)</option>
                                        </select>
                                    </div>
                                    <div class="form-group" id="bankRemainingRateWrap" style="display: none;">
                                        <label><i class="fas fa-exchange-alt text-icon"></i> سعر الصرف (لتحويل الجنيه لدولار الفاتورة)</label>
                                        <input type="number" id="bankRemainingRateInput" class="form-control" min="0" step="any" placeholder="سعر الصرف">
                                    </div>
                                    <div class="bank-remaining-equiv" id="bankRemainingUsdPreview">المخصوم من متبقي الفاتورة: 0.00 $</div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="petty-modal-footer">
                        <button type="button" class="btn btn-outline" id="previewInvoiceSyncBtn" style="margin-inline-end: auto; display: inline-flex; align-items: center; gap: 8px; font-weight: 700; color: #0284c7; border-color: rgba(2, 132, 199, 0.4);">
                            <i class="fas fa-eye"></i> معاينة أثر التحصيل (قبل / بعد)
                        </button>
                        <button type="button" class="btn btn-outline" id="cancelModalBtn">إلغاء</button>
                        <button type="submit" class="btn btn-primary submit-btn">
                            <i class="fas fa-check-circle"></i> حفظ واعتماد
                        </button>
                    </div>
                </form>
            </div>
        </div>

        <div id="invoiceSyncPreviewModal" class="petty-modal-overlay hidden" style="z-index: 100001;">
            <div class="petty-modal-card" style="width: min(92vw, 760px); max-width: 760px;" role="dialog" aria-modal="true" aria-labelledby="syncPreviewTitle">
                <div class="petty-modal-header" style="padding: 14px 22px;">
                    <div class="petty-modal-title">
                        <i class="fas fa-exchange-alt" style="color: #0284c7;"></i>
                        <h2 id="syncPreviewTitle">معاينة مقارنة الفاتورة تحت التحصيل (قبل / بعد)</h2>
                    </div>
                    <button type="button" class="petty-modal-close" id="closeSyncPreviewBtn" aria-label="إغلاق">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="petty-modal-body" id="invoiceSyncPreviewContent" style="padding: 18px 22px; max-height: 80vh;"></div>
                <div class="petty-modal-footer" style="padding: 12px 22px; justify-content: flex-end;">
                    <button type="button" class="btn btn-primary" id="confirmSyncPreviewBtn" style="border-radius: 8px; padding: 8px 24px;">
                        إغلاق المعاينة
                    </button>
                </div>
            </div>
        </div>
    `;
}

function bindEvents() {
    document.getElementById('exportRevenuesForm').addEventListener('submit', saveRecord);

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
        document.getElementById('invoiceNumberFilter').value = '';
        document.getElementById('statementFilter').value = '';
        state.page = 1;
        loadRecords();
    });
    document.getElementById('exportPdfBtn').addEventListener('click', exportPdf);

    document.getElementById('addRateRowBtn')?.addEventListener('click', () => {
        syncRateItemsFromDOM();
        const defaultCurrency = modalRateItems[modalRateItems.length - 1]?.currency || 'دولار';
        modalRateItems.push({ amount: '', currency: defaultCurrency, exchange_rate: '', amount_egp: 0 });
        renderModalRateItems();
    });

    const modal = document.getElementById('addRecordModal');
    document.getElementById('openAddModalBtn').addEventListener('click', async () => {
        state.editingId = null;
        state.currentLinkedInvoice = null;
        state.selectedUnderCollectionId = null;
        document.getElementById('exportRevenuesForm').reset();
        document.getElementById('recordDate').value = today();
        document.getElementById('invoiceNumberInput').value = '';
        const bankAmountEl = document.getElementById('bankRemainingAmountInput');
        const bankCurrencyEl = document.getElementById('bankRemainingCurrencySelect');
        const bankRateEl = document.getElementById('bankRemainingRateInput');
        if (bankAmountEl) bankAmountEl.value = '';
        if (bankCurrencyEl) bankCurrencyEl.value = 'دولار';
        if (bankRateEl) {
            bankRateEl.value = '';
            delete bankRateEl.dataset.autoFilled;
        }
        renderUnderCollectionInfoCard(null);
        closeInvoiceDropdown();
        initModalRateItems([{ amount: '', currency: 'دولار', exchange_rate: '', amount_egp: 0 }]);
        await refreshDocumentNumber();
        await loadUnderCollectionInvoices();
        modal.classList.remove('hidden');
    });

    const closeModal = () => {
        state.editingId = null;
        state.currentLinkedInvoice = null;
        state.selectedUnderCollectionId = null;
        closeInvoiceDropdown();
        modal.classList.add('hidden');
    };
    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    const invoiceInput = document.getElementById('invoiceNumberInput');
    invoiceInput?.addEventListener('input', () => {
        clearTimeout(invoiceLookupTimeout);
        state.selectedUnderCollectionId = null;
        state.currentLinkedInvoice = null;
        renderUnderCollectionInfoCard(null);
        renderInvoiceDropdown(invoiceInput.value);
    });
    invoiceInput?.addEventListener('focus', () => {
        renderInvoiceDropdown(invoiceInput.value);
    });

    document.getElementById('toggleInvoiceDropdownBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const dd = document.getElementById('invoiceCustomDropdown');
        if (dd && dd.classList.contains('hidden')) {
            renderInvoiceDropdown(invoiceInput?.value || '');
        } else {
            closeInvoiceDropdown();
        }
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.invoice-dropdown-wrap')) {
            closeInvoiceDropdown();
        }
    });

    document.getElementById('previewInvoiceSyncBtn')?.addEventListener('click', openInvoiceSyncPreview);
    document.getElementById('bankRemainingAmountInput')?.addEventListener('input', updateBankRemainingUI);
    document.getElementById('bankRemainingCurrencySelect')?.addEventListener('change', () => {
        const rateEl = document.getElementById('bankRemainingRateInput');
        if (rateEl && !rateEl.value) rateEl.dataset.autoFilled = '1';
        updateBankRemainingUI();
    });
    document.getElementById('bankRemainingRateInput')?.addEventListener('input', (e) => {
        if (e.target.value) delete e.target.dataset.autoFilled;
        else e.target.dataset.autoFilled = '1';
        updateBankRemainingUI();
    });
    document.getElementById('closeSyncPreviewBtn')?.addEventListener('click', closeInvoiceSyncPreview);
    document.getElementById('confirmSyncPreviewBtn')?.addEventListener('click', closeInvoiceSyncPreview);
    const syncModal = document.getElementById('invoiceSyncPreviewModal');
    syncModal?.addEventListener('click', (e) => {
        if (e.target === syncModal) closeInvoiceSyncPreview();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const previewModal = document.getElementById('invoiceSyncPreviewModal');
            if (previewModal && !previewModal.classList.contains('hidden')) {
                closeInvoiceSyncPreview();
                e.stopPropagation();
            } else {
                closeInvoiceDropdown();
            }
        }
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

let cachedUnderCollectionInvoices = [];

async function loadUnderCollectionInvoices() {
    try {
        const res = await window.electronAPI.getUnderCollectionInvoicesForExport();
        if (res && res.success && Array.isArray(res.rows)) {
            cachedUnderCollectionInvoices = res.rows;
        } else {
            cachedUnderCollectionInvoices = [];
        }
    } catch (_) {
        cachedUnderCollectionInvoices = [];
    }
}

function renderInvoiceDropdown(filterText = '') {
    const dropdown = document.getElementById('invoiceCustomDropdown');
    if (!dropdown) return;

    const term = String(filterText || '').trim().toLowerCase();
    const filtered = cachedUnderCollectionInvoices.filter((r) => {
        if (!term) return true;
        const invNum = String(r.invoice_number || '').toLowerCase();
        const docNum = String(r.document_number || '').toLowerCase();
        const stmt = String(r.statement || '').toLowerCase();
        return invNum.includes(term) || docNum.includes(term) || stmt.includes(term);
    });

    if (!filtered.length) {
        dropdown.innerHTML = `<div class="invoice-drop-empty"><i class="fas fa-search text-icon"></i> لا توجد فواتير مطابقة</div>`;
        dropdown.classList.remove('hidden');
        return;
    }

    dropdown.innerHTML = filtered.map((r) => {
        const remaining = Number(r.remaining_usd) || 0;
        const net = Number(r.net_usd) || 0;
        const totalPaid = Number(r.total_paid) || 0;
        const surplus = Number(r.surplus_usd) > 0 ? Number(r.surplus_usd) : Math.max(0, roundMoney(totalPaid - net));
        const isFullyCollected = remaining <= 0 && net > 0;
        const isPartialCollected = !isFullyCollected && (totalPaid > 0 || (Number(r.is_collected) === 1 && remaining < net));

        let badgeText = 'تحت التحصيل';
        let badgeClass = 'badge-pending';
        if (isFullyCollected) {
            badgeText = 'مكتملة التحصيل';
            badgeClass = 'badge-collected';
        } else if (isPartialCollected) {
            badgeText = 'تحصيل جزئي';
            badgeClass = 'badge-partial';
        }

        const isSelectedRecord = Number(r.id) === Number(state.selectedUnderCollectionId);

        return `
            <div class="invoice-drop-item ${isSelectedRecord ? 'selected' : ''}" data-invoice="${escapeHtml(r.invoice_number)}" data-uc-id="${r.id}">
                <div class="invoice-drop-header">
                    <span class="invoice-drop-num">
                        <i class="fas fa-file-invoice text-icon"></i>
                        فاتورة: ${escapeHtml(r.invoice_number)} (${escapeHtml(r.document_number)})
                    </span>
                    <span class="uc-header-badges">
                        ${surplus > 0 ? `<span class="invoice-drop-badge badge-surplus"><i class="fas fa-plus-circle"></i> زيادة: +${formatNumber(surplus)} $</span>` : ''}
                        <span class="invoice-drop-badge ${badgeClass}">
                            ${badgeText}
                        </span>
                    </span>
                </div>
                <div class="invoice-drop-details">
                    <span class="invoice-drop-desc" title="${escapeHtml(r.statement || '')}">
                        ${escapeHtml(r.statement || 'بدون بيان')}
                    </span>
                    <span class="invoice-drop-rem">
                        ${surplus > 0 ? `المحصل: ${formatNumber(totalPaid)} $ (شامل +${formatNumber(surplus)} $)` : `المتبقي: ${formatNumber(remaining)} $`}
                    </span>
                </div>
            </div>
        `;
    }).join('');

    dropdown.querySelectorAll('.invoice-drop-item').forEach((item) => {
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            selectInvoiceFromDropdown(item.dataset.invoice, Number(item.dataset.ucId) || null);
        });
    });

    dropdown.classList.remove('hidden');
}

function selectInvoiceFromDropdown(invoiceNumber, underCollectionId = null) {
    const input = document.getElementById('invoiceNumberInput');
    if (input) {
        input.value = invoiceNumber;
    }
    state.selectedUnderCollectionId = Number(underCollectionId) || null;
    closeInvoiceDropdown();
    onInvoiceNumberInput(true, state.selectedUnderCollectionId);
}

function closeInvoiceDropdown() {
    document.getElementById('invoiceCustomDropdown')?.classList.add('hidden');
}

async function onInvoiceNumberInput(immediate = false, explicitUcId = null) {
    clearTimeout(invoiceLookupTimeout);
    const runLookup = async () => {
        const invNum = document.getElementById('invoiceNumberInput')?.value?.trim();
        const targetUcId = Number(explicitUcId) || Number(state.selectedUnderCollectionId) || null;
        if (!invNum && !targetUcId) {
            state.currentLinkedInvoice = null;
            state.selectedUnderCollectionId = null;
            renderUnderCollectionInfoCard(null);
            return;
        }

        const res = await window.electronAPI.getUnderCollectionInvoiceDetails({
            invoiceNumber: invNum,
            underCollectionId: targetUcId,
            exportRevenueId: state.editingId
        });

        if (res && res.success && res.found) {
            state.currentLinkedInvoice = res.invoice;
            state.selectedUnderCollectionId = Number(res.invoice.id) || null;
            renderUnderCollectionInfoCard(res.invoice);
        } else {
            state.currentLinkedInvoice = null;
            state.selectedUnderCollectionId = null;
            renderUnderCollectionInfoCard({ notFound: true, invoiceNumber: invNum });
        }
    };

    if (immediate) {
        await runLookup();
    } else {
        invoiceLookupTimeout = setTimeout(runLookup, 200);
    }
}

function updateUnderCollectionLiveStats() {
    const inv = state.currentLinkedInvoice;
    if (!inv || inv.notFound) return;

    let currentEnteredAmount = 0;
    modalRateItems.forEach((item) => {
        const a = parseNumberInput(item.amount);
        if (Number.isFinite(a) && a > 0) {
            currentEnteredAmount += a;
        }
    });
    currentEnteredAmount = roundMoney(currentEnteredAmount);

    const discountEl = document.getElementById('invoiceDiscountInput');
    const enteredDiscount = discountEl && discountEl.value !== ''
        ? Math.max(0, Number(discountEl.value) || 0)
        : 0;
    const bankData = getEnteredBankRemainingData();
    const bankBefore = roundMoney(Number(inv.bankBefore) || 0);
    const liveBankUsd = roundMoney(bankBefore + bankData.usd);
    const discountBefore = roundMoney(Number(inv.discountBefore) || 0);
    const liveDiscount = roundMoney(discountBefore + enteredDiscount);
    const totalUsd = Number(inv.total_usd) || 0;
    const liveNet = Math.max(0, roundMoney(totalUsd - liveDiscount));
    const paidBefore = roundMoney(Number(inv.paidBefore) || 0);
    const liveTotalPaid = roundMoney(paidBefore + currentEnteredAmount);
    const liveTotalCovered = roundMoney(liveTotalPaid + liveBankUsd);
    const liveRemaining = Math.max(0, roundMoney(liveNet - liveTotalCovered));
    const liveSurplus = Math.max(0, roundMoney(liveTotalCovered - liveNet));
    const livePercent = liveNet > 0 ? roundMoney((liveRemaining / liveNet) * 100) : 0;
    const isFullyCollected = liveRemaining <= 0 && liveNet > 0;

    const prevDiscBadgeEl = document.getElementById('ucPrevDiscountBadge');
    const prevDiscTextEl = document.getElementById('ucPrevDiscountText');
    if (prevDiscBadgeEl && prevDiscTextEl) {
        if (discountBefore > 0) {
            prevDiscBadgeEl.style.display = 'inline-flex';
            prevDiscTextEl.textContent = enteredDiscount > 0
                ? `خصم سابق من الفواتير المرتبطة: ${formatNumber(discountBefore)} $ (إجمالي الخصم: ${formatNumber(liveDiscount)} $)`
                : `خصم سابق من الفواتير المرتبطة: ${formatNumber(discountBefore)} $`;
        } else {
            prevDiscBadgeEl.style.display = 'none';
        }
    }

    const prevBankBadgeEl = document.getElementById('ucPrevBankBadge');
    const prevBankTextEl = document.getElementById('ucPrevBankText');
    if (prevBankBadgeEl && prevBankTextEl) {
        if (liveBankUsd > 0) {
            prevBankBadgeEl.style.display = 'inline-flex';
            prevBankTextEl.textContent = bankBefore > 0 && bankData.usd > 0
                ? `متبقي بالبنك سابقاً: ${formatNumber(bankBefore)} $ (الإجمالي بالبنك: ${formatNumber(liveBankUsd)} $)`
                : `في حساب الشركة بالبنك: ${formatNumber(liveBankUsd)} $`;
        } else {
            prevBankBadgeEl.style.display = 'none';
        }
    }

    const statusEl = document.getElementById('ucLiveStatusBadge');
    if (statusEl) {
        statusEl.className = `uc-status ${isFullyCollected ? 'collected' : 'pending'}`;
        statusEl.textContent = isFullyCollected ? 'مكتملة التحصيل' : 'تحت التحصيل';
    }

    const surplusBadgeEl = document.getElementById('ucLiveSurplusBadge');
    if (surplusBadgeEl) {
        if (liveSurplus > 0) {
            surplusBadgeEl.innerHTML = `<i class="fas fa-plus-circle"></i> زيادة تحصيل: +${formatNumber(liveSurplus)} $`;
            surplusBadgeEl.style.display = 'inline-flex';
        } else {
            surplusBadgeEl.innerHTML = '';
            surplusBadgeEl.style.display = 'none';
        }
    }

    const totalEl = document.getElementById('ucLiveTotalVal');
    if (totalEl) {
        if (liveSurplus > 0) {
            totalEl.innerHTML = `${formatNumber(roundMoney(totalUsd + liveSurplus))} $ <span class="surplus-badge" style="font-size: 0.72rem; padding: 1px 7px; margin-inline-start: 4px;">الأصل: ${formatNumber(totalUsd)} $</span>`;
        } else {
            totalEl.textContent = `${formatNumber(totalUsd)} $`;
        }
    }

    const netEl = document.getElementById('ucLiveNetVal');
    if (netEl) {
        if (liveSurplus > 0) {
            netEl.innerHTML = `${formatNumber(roundMoney(liveNet + liveSurplus))} $ <span class="surplus-badge" style="font-size: 0.72rem; padding: 1px 7px; margin-inline-start: 4px;">+${formatNumber(liveSurplus)} $ زيادة</span>`;
        } else {
            netEl.textContent = `${formatNumber(liveNet)} $`;
        }
    }

    const paidLabelEl = document.getElementById('ucLivePaidLabel');
    const paidEl = document.getElementById('ucLivePaidVal');
    if (paidEl) {
        if (currentEnteredAmount > 0) {
            if (paidLabelEl) paidLabelEl.textContent = 'المسدد (شامل الدفعة):';
            paidEl.textContent = `${formatNumber(liveTotalPaid)} $`;
        } else {
            if (paidLabelEl) paidLabelEl.textContent = 'المسدد سابقاً:';
            paidEl.textContent = `${formatNumber(paidBefore)} $`;
        }
    }

    const remEl = document.getElementById('ucLiveRemainingVal');
    if (remEl) {
        remEl.textContent = `${formatNumber(liveRemaining)} $ (${livePercent}%)`;
        remEl.style.color = isFullyCollected ? '#10b981' : '#f59e0b';
    }
}

function renderUnderCollectionInfoCard(inv) {
    const card = document.getElementById('underCollectionInfoCard');
    if (!card) return;

    if (!inv) {
        card.style.display = 'none';
        card.innerHTML = '';
        return;
    }

    if (inv.notFound) {
        card.style.display = 'block';
        card.innerHTML = `
            <div class="uc-linked-notice">
                <i class="fas fa-info-circle text-icon"></i>
                <span>لم يتم العثور على فاتورة تحت التحصيل برقم (<strong>${escapeHtml(inv.invoiceNumber)}</strong>). سيتم تسجيل الإيراد بشكل منفصل.</span>
            </div>
        `;
        return;
    }

    const siblingsHtml = Array.isArray(inv.siblings) && inv.siblings.length > 1
        ? `
            <div class="uc-siblings-switcher" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; padding: 8px 10px; border-radius: 8px; background: rgba(2, 132, 199, 0.06); border: 1px dashed rgba(2, 132, 199, 0.3);">
                <span style="font-size: 0.82rem; font-weight: 800; color: #0284c7;"><i class="fas fa-layer-group"></i> اختر السجل المقصود لنفس رقم الفاتورة:</span>
                ${inv.siblings.map((sib) => {
                    const isCurrent = Number(sib.id) === Number(inv.id);
                    return `<button type="button" class="btn ${isCurrent ? 'btn-primary' : 'btn-outline'} uc-sibling-btn" data-uc-id="${sib.id}" style="padding: 3px 10px; font-size: 0.78rem; border-radius: 999px; font-weight: 800;">
                        ${escapeHtml(sib.document_number)} - ${escapeHtml(sib.statement || 'بدون بيان')} (${formatNumber(sib.net_usd)} $)
                    </button>`;
                }).join('')}
            </div>
        `
        : '';

    card.style.display = 'block';
    card.innerHTML = `
        <div class="uc-linked-box">
            <div class="uc-linked-header">
                <span class="uc-badge"><i class="fas fa-link"></i> مرتبطة بفاتورة تحت التحصيل (${escapeHtml(inv.document_number)})${inv.statement ? ` - <span style="font-weight: 700; color: var(--text-muted); font-size: 0.84rem;">${escapeHtml(inv.statement)}</span>` : ''}</span>
                <span class="uc-header-badges">
                    <span id="ucLiveSurplusBadge" class="uc-surplus-badge" style="display: none;"></span>
                    <span id="ucLiveStatusBadge" class="uc-status ${inv.is_collected ? 'collected' : 'pending'}">${inv.is_collected ? 'مكتملة التحصيل' : 'تحت التحصيل'}</span>
                </span>
            </div>
            ${siblingsHtml}
            <div class="uc-linked-grid">
                <div class="uc-linked-item">
                    <span class="uc-item-label">إجمالي الفاتورة:</span>
                    <span id="ucLiveTotalVal" class="uc-item-val">${formatNumber(inv.total_usd)} $</span>
                </div>
                <div class="uc-linked-item">
                    <span class="uc-item-label">الصافي الحالي:</span>
                    <span id="ucLiveNetVal" class="uc-item-val">${formatNumber(inv.net_usd)} $</span>
                </div>
                <div class="uc-linked-item">
                    <span id="ucLivePaidLabel" class="uc-item-label">المسدد سابقاً:</span>
                    <span id="ucLivePaidVal" class="uc-item-val" style="color: #10b981;">${formatNumber(inv.paidBefore)} $</span>
                </div>
                <div class="uc-linked-item">
                    <span class="uc-item-label">المتبقي الحالي:</span>
                    <span id="ucLiveRemainingVal" class="uc-item-val" style="color: #f59e0b;">${formatNumber(inv.remainingBefore)} $ (${inv.remainingPercentBefore}%)</span>
                </div>
            </div>
            <div class="uc-linked-discount" style="flex-wrap: wrap;">
                <label><i class="fas fa-tag text-icon"></i> تعديل خصم الفاتورة ($):</label>
                <input type="number" id="invoiceDiscountInput" class="form-control" min="0" step="any" value="${Number(inv.currentRecordDiscount) > 0 ? inv.currentRecordDiscount : ''}" placeholder="0.00">
                <span id="ucPrevDiscountBadge" style="display: ${(Number(inv.discountBefore) || 0) > 0 ? 'inline-flex' : 'none'}; align-items: center; gap: 6px; font-size: 0.82rem; font-weight: 800; color: #f59e0b; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.3); padding: 4px 12px; border-radius: 999px;">
                    <i class="fas fa-tag"></i>
                    <span id="ucPrevDiscountText">خصم سابق من الفواتير المرتبطة: ${formatNumber(inv.discountBefore || 0)} $</span>
                </span>
                <span id="ucPrevBankBadge" style="display: ${(Number(inv.bankBefore) || 0) > 0 ? 'inline-flex' : 'none'}; align-items: center; gap: 6px; font-size: 0.82rem; font-weight: 800; color: #7c3aed; background: rgba(124, 58, 237, 0.12); border: 1px solid rgba(124, 58, 237, 0.3); padding: 4px 12px; border-radius: 999px;">
                    <i class="fas fa-university"></i>
                    <span id="ucPrevBankText">في حساب الشركة بالبنك: ${formatNumber(inv.bankBefore || 0)} $</span>
                </span>
            </div>
        </div>
    `;

    const discountInput = document.getElementById('invoiceDiscountInput');
    discountInput?.addEventListener('input', () => {
        updateUnderCollectionLiveStats();
    });
    card.querySelectorAll('.uc-sibling-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const sibId = Number(btn.dataset.ucId) || null;
            if (sibId) {
                state.selectedUnderCollectionId = sibId;
                onInvoiceNumberInput(true, sibId);
            }
        });
    });
    updateUnderCollectionLiveStats();
}

function openInvoiceSyncPreview() {
    const invNum = document.getElementById('invoiceNumberInput')?.value?.trim();
    const modal = document.getElementById('invoiceSyncPreviewModal');
    const content = document.getElementById('invoiceSyncPreviewContent');
    if (!modal || !content) return;

    if (!invNum || !state.currentLinkedInvoice) {
        content.innerHTML = `
            <div style="text-align: center; padding: 30px 20px;">
                <i class="fas fa-exclamation-triangle" style="font-size: 2.5rem; color: #f59e0b; margin-bottom: 12px; display: block;"></i>
                <h3 style="margin-bottom: 8px; font-weight: 800;">لم يتم تحديد فاتورة تحت التحصيل بعد</h3>
                <p style="color: var(--text-muted); font-size: 0.95rem;">يرجى كتابة أو اختيار رقم فاتورة مسجلة في شاشة (تحت التحصيل) لمعاينة المقارنة وأثر التحصيل.</p>
            </div>
        `;
        modal.classList.remove('hidden');
        return;
    }

    syncRateItemsFromDOM();
    const inv = state.currentLinkedInvoice;

    let currentAmount = 0;
    let currentAmountEgp = 0;
    const activeSplits = [];

    modalRateItems.forEach((item) => {
        const a = parseNumberInput(item.amount);
        const r = parseNumberInput(item.exchange_rate);
        const curr = String(item.currency || 'دولار').trim() || 'دولار';
        if (Number.isFinite(a) && a > 0) {
            currentAmount += a;
            const egp = (Number.isFinite(r) && r > 0) ? roundMoney(a * r) : 0;
            currentAmountEgp += egp;
            activeSplits.push({
                amount: roundMoney(a),
                currency: curr,
                exchange_rate: Number.isFinite(r) && r > 0 ? roundMoney(r) : 0,
                amount_egp: egp
            });
        }
    });

    currentAmount = roundMoney(currentAmount);
    currentAmountEgp = roundMoney(currentAmountEgp);
    const currentRate = currentAmount > 0 ? roundMoney(currentAmountEgp / currentAmount) : 0;

    const discountEl = document.getElementById('invoiceDiscountInput');
    const enteredDiscount = discountEl && discountEl.value !== '' ? Math.max(0, Number(discountEl.value) || 0) : 0;
    const bankData = getEnteredBankRemainingData();
    const bankBefore = roundMoney(Number(inv.bankBefore) || 0);
    const newBankUsd = roundMoney(bankBefore + bankData.usd);
    const discountBefore = roundMoney(Number(inv.discountBefore) || 0);
    const newDiscount = roundMoney(discountBefore + enteredDiscount);
    const netBefore = Math.max(0, roundMoney((Number(inv.total_usd) || 0) - discountBefore));
    const newNet = Math.max(0, roundMoney(inv.total_usd - newDiscount));

    const coveredBefore = roundMoney((Number(inv.paidBefore) || 0) + bankBefore);
    const newTotalPaid = roundMoney(inv.paidBefore + currentAmount);
    const newTotalCovered = roundMoney(newTotalPaid + newBankUsd);
    const newRemaining = Math.max(0, roundMoney(newNet - newTotalCovered));
    const surplusBefore = Math.max(0, roundMoney(coveredBefore - netBefore));
    const newSurplus = Math.max(0, roundMoney(newTotalCovered - newNet));
    const newPercent = newNet > 0 ? roundMoney((newRemaining / newNet) * 100) : 0;
    const newIsCollected = (newRemaining <= 0 && newNet > 0);

    const splitsSummaryHtml = activeSplits.length > 1
        ? `<div style="margin-top: 6px; font-size: 0.82rem; color: var(--text-muted);">${activeSplits.map((s) => `${formatNumber(s.amount)} ${escapeHtml(s.currency)} × ${formatNumber(s.exchange_rate)} = ${formatNumber(s.amount_egp)} ج.م`).join(' | ')}</div>`
        : '';

    content.innerHTML = `
        <div class="sync-preview-header-card">
            <div>
                <span class="sync-preview-title"><i class="fas fa-file-invoice text-icon"></i> فاتورة رقم: <strong>${escapeHtml(inv.invoice_number)}</strong> (${escapeHtml(inv.document_number)})</span>
                <div class="sync-preview-subtitle">${escapeHtml(inv.statement || '')}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                ${newSurplus > 0 ? `<span class="surplus-badge"><i class="fas fa-plus-circle"></i> زيادة تحصيل: +${formatNumber(newSurplus)} $</span>` : ''}
                <span class="discount-badge" style="background: rgba(2, 132, 199, 0.12); color: #0284c7; padding: 6px 14px; border-radius: 8px; font-weight: 800; font-size: 0.95rem;">
                    دفعة جديدة: ${formatNumber(currentAmount)} $
                </span>
            </div>
        </div>

        <div class="sync-preview-table-wrap">
            <table class="sync-preview-table">
                <thead>
                    <tr>
                        <th>بند المقارنة</th>
                        <th>قبل التحصيل (الحالي)</th>
                        <th>بعد التحصيل (الجديد)</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>إجمالي الفاتورة بالدولار</td>
                        <td>${formatNumber(roundMoney((Number(inv.total_usd) || 0) + surplusBefore))} $</td>
                        <td><strong>${formatNumber(roundMoney((Number(inv.total_usd) || 0) + newSurplus))} $</strong> ${newSurplus > 0 ? `<span class="surplus-badge" style="margin-inline-start: 6px;">شامل +${formatNumber(newSurplus)} $ زيادة</span>` : ''}</td>
                    </tr>
                    <tr>
                        <td>خصم الفاتورة</td>
                        <td>${formatNumber(discountBefore)} $</td>
                        <td><strong style="color: #ef4444;">${formatNumber(newDiscount)} $</strong></td>
                    </tr>
                    <tr>
                        <td>الصافي المطلوب سداده</td>
                        <td>${formatNumber(netBefore)} $</td>
                        <td><strong>${formatNumber(roundMoney(newNet + newSurplus))} $</strong> ${newSurplus > 0 ? `<span class="surplus-badge" style="margin-inline-start: 6px;">الأصل: ${formatNumber(newNet)} $</span>` : ''}</td>
                    </tr>
                    <tr>
                        <td>إجمالي المسدد والمحصل (المسحوب)</td>
                        <td>${formatNumber(inv.paidBefore)} $</td>
                        <td><strong style="color: #10b981;">${formatNumber(newTotalPaid)} $</strong></td>
                    </tr>
                    <tr>
                        <td>المتبقي في حساب الشركة بالبنك</td>
                        <td>${formatNumber(bankBefore)} $</td>
                        <td><strong style="color: #7c3aed;">${formatNumber(newBankUsd)} $</strong>${bankData.amount > 0 && bankData.currency === 'جنيه' ? ` <span class="sub-note">(${formatNumber(bankData.amount)} ج.م ÷ ${formatNumber(bankData.rate)})</span>` : ''}</td>
                    </tr>
                    ${(surplusBefore > 0 || newSurplus > 0) ? `
                    <tr>
                        <td>زيادة التحصيل على الفاتورة</td>
                        <td>${surplusBefore > 0 ? `<span class="surplus-badge">+${formatNumber(surplusBefore)} $</span>` : '0.00 $'}</td>
                        <td>${newSurplus > 0 ? `<span class="surplus-badge"><i class="fas fa-plus-circle"></i> +${formatNumber(newSurplus)} $ زيادة</span>` : '0.00 $'}</td>
                    </tr>
                    ` : ''}
                    <tr>
                        <td>المتبقي بالدولار</td>
                        <td>${formatNumber(inv.remainingBefore)} $</td>
                        <td><strong style="color: #f59e0b; font-size: 1.1rem;">${formatNumber(newRemaining)} $</strong></td>
                    </tr>
                    <tr>
                        <td>نسبة المتبقي (%)</td>
                        <td>${inv.remainingPercentBefore}%</td>
                        <td><strong>${newPercent}%</strong></td>
                    </tr>
                    <tr>
                        <td>حالة الفاتورة تحت التحصيل</td>
                        <td>
                            <span class="status-pill ${inv.is_collected ? 'pill-success' : 'pill-warning'}">
                                ${inv.is_collected ? 'مكتملة التحصيل' : 'تحت التحصيل'}
                            </span>
                        </td>
                        <td>
                            <span class="status-pill ${newIsCollected ? 'pill-success' : 'pill-warning'}">
                                ${newIsCollected ? 'مكتملة التحصيل' : 'متبقي جزئي'}
                            </span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div class="sync-preview-footer-note" style="flex-direction: column; align-items: flex-start;">
            <div style="display: flex; align-items: center; gap: 8px;">
                <i class="fas fa-calculator text-icon"></i>
                <span>قيد إيراد التصدير الجديد: تسجيل إجمالي <strong>${formatNumber(currentAmount)} $</strong> بمتوسط صرف <strong>${formatNumber(currentRate)}</strong> = <strong>${formatNumber(currentAmountEgp)} ج.م</strong> مصري.</span>
            </div>
            ${splitsSummaryHtml}
        </div>
    `;

    modal.classList.remove('hidden');
}

function closeInvoiceSyncPreview() {
    document.getElementById('invoiceSyncPreviewModal')?.classList.add('hidden');
}

async function refreshDocumentNumber() {
    const result = await window.electronAPI.getNextExportRevenueNumber();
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
    const result = await window.electronAPI.getExportRevenues(getFilters());
    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر تحميل إيرادات التصدير', 'error');
        return;
    }

    state.rows = Array.isArray(result.rows) ? result.rows : [];
    state.page = Number(result.page) || state.page;
    state.pageSize = Number(result.pageSize) || state.pageSize;
    state.totalPages = Number(result.totalPages) || 1;
    state.totalAmount = Number(result.totalAmount) || 0;
    state.totalEgp = Number(result.totalEgp) || 0;
    state.totalBankUsd = Number(result.totalBankUsd) || 0;
    state.totalBankUsdRaw = Number(result.totalBankUsdRaw) || 0;
    state.totalBankEgp = Number(result.totalBankEgp) || 0;
    state.totalCount = Number(result.total) || 0;
    renderRows();
    renderPagination();
    renderSummary();
}

function renderSummary() {
    const totalAmountEl = document.getElementById('exportRevenuesTotalAmount');
    const totalEgpEl = document.getElementById('exportRevenuesTotalEgp');
    const totalBankEl = document.getElementById('exportRevenuesTotalBank');
    const totalBankNoteEl = document.getElementById('exportRevenuesTotalBankNote');

    if (totalAmountEl) {
        totalAmountEl.textContent = formatNumber(state.totalAmount);
    }

    if (totalEgpEl) {
        totalEgpEl.textContent = formatNumber(state.totalEgp);
    }

    if (totalBankEl) {
        totalBankEl.textContent = `${formatNumber(state.totalBankUsd)} $`;
    }

    if (totalBankNoteEl) {
        if (state.totalBankEgp > 0) {
            totalBankNoteEl.textContent = `شامل: ${formatNumber(state.totalBankUsdRaw)} $ + ${formatNumber(state.totalBankEgp)} ج.م`;
            totalBankNoteEl.style.display = 'block';
        } else {
            totalBankNoteEl.textContent = '';
            totalBankNoteEl.style.display = 'none';
        }
    }
}

function renderRows() {
    const body = document.getElementById('recordsBody');
    if (!state.rows.length) {
        body.innerHTML = `<tr><td colspan="11" class="petty-empty">لا توجد إيرادات تصدير مسجلة</td></tr>`;
        return;
    }

    const startIndex = (state.page - 1) * state.pageSize;
    body.innerHTML = state.rows.map((row, index) => `
        <tr>
            <td>${escapeHtml(row.document_number || startIndex + index + 1)}</td>
            <td>${escapeHtml(formatWeekday(row.record_date))}</td>
            <td>${escapeHtml(row.record_date || '')}</td>
            <td><strong>${escapeHtml(row.invoice_number || '-')}</strong>${row.uc_document_number ? ` <span style="font-size: 0.76rem; color: var(--text-muted); font-weight: 700;">(${escapeHtml(row.uc_document_number)})</span>` : ''}</td>
            <td class="amount-cell">${getAmountCellDisplay(row)}</td>
            <td class="currency-cell">${escapeHtml(row.currency || '')}</td>
            <td class="rate-cell">${getExchangeRateCellDisplay(row)}</td>
            <td class="egp-cell">${formatNumber(row.amount_egp)}</td>
            <td>${getBankRemainingCellDisplay(row)}</td>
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
    state.selectedUnderCollectionId = Number(row.under_collection_id) || null;
    document.getElementById('documentNumber').value = row.document_number || '';
    document.getElementById('recordDate').value = row.record_date || today();
    document.getElementById('statementInput').value = row.statement || '';
    document.getElementById('invoiceNumberInput').value = row.invoice_number || '';

    const bankAmountEl = document.getElementById('bankRemainingAmountInput');
    const bankCurrencyEl = document.getElementById('bankRemainingCurrencySelect');
    const bankRateEl = document.getElementById('bankRemainingRateInput');
    if (bankAmountEl) {
        bankAmountEl.value = Number(row.bank_remaining_amount) > 0 ? Number(row.bank_remaining_amount) : '';
    }
    if (bankCurrencyEl) {
        bankCurrencyEl.value = row.bank_remaining_currency === 'جنيه' ? 'جنيه' : 'دولار';
    }
    if (bankRateEl) {
        if (Number(row.bank_remaining_rate) > 0 && row.bank_remaining_currency === 'جنيه') {
            bankRateEl.value = Number(row.bank_remaining_rate);
            delete bankRateEl.dataset.autoFilled;
        } else {
            bankRateEl.value = '';
            bankRateEl.dataset.autoFilled = '1';
        }
    }

    let items = parseRowItems(row);
    if (!Array.isArray(items) || !items.length) {
        items = [{
            amount: row.amount,
            currency: row.currency || 'دولار',
            exchange_rate: row.exchange_rate,
            amount_egp: row.amount_egp
        }];
    }
    initModalRateItems(items);

    closeInvoiceDropdown();
    await loadUnderCollectionInvoices();

    if (row.invoice_number || state.selectedUnderCollectionId) {
        await onInvoiceNumberInput(true, state.selectedUnderCollectionId);
    } else {
        renderUnderCollectionInfoCard(null);
    }

    document.getElementById('addRecordModal').classList.remove('hidden');
}

async function deleteRecord(id) {
    if (!window.showConfirmDialog) {
        showMessage('تعذر فتح نافذة التأكيد', 'error');
        return;
    }

    const confirmed = await window.showConfirmDialog('هل تريد حذف سجل إيرادات التصدير؟ سيتم تحديث حالة الفاتورة المرتبطة إن وجدت.');
    if (!confirmed) {
        return;
    }

    const result = await window.electronAPI.deleteExportRevenue(Number(id));
    if (!result || !result.success) {
        showMessage((result && result.error) || 'تعذر حذف السجل', 'error');
        return;
    }

    showMessage('تم حذف السجل بنجاح وتحديث الرصيد', 'success');
    await loadRecords();
}

async function saveRecord(event) {
    event.preventDefault();
    if (state.isSaving) return;

    syncRateItemsFromDOM();

    const cleanItems = [];
    let totalAmount = 0;
    let totalEgp = 0;

    modalRateItems.forEach((item) => {
        const amountVal = parseNumberInput(item.amount);
        const rateVal = parseNumberInput(item.exchange_rate);
        const currencyVal = String(item.currency || 'دولار').trim() || 'دولار';
        if (Number.isFinite(amountVal) && amountVal > 0 && Number.isFinite(rateVal) && rateVal > 0) {
            const roundedAmount = roundMoney(amountVal);
            const roundedRate = roundMoney(rateVal);
            const roundedEgp = roundMoney(roundedAmount * roundedRate);
            totalAmount += roundedAmount;
            totalEgp += roundedEgp;
            cleanItems.push({
                amount: roundedAmount,
                currency: currencyVal,
                exchange_rate: roundedRate,
                amount_egp: roundedEgp
            });
        }
    });

    if (!cleanItems.length || totalAmount <= 0) {
        showMessage('يرجى إدخال المبلغ وسعر الصرف بشكل صحيح', 'error');
        return;
    }

    totalAmount = roundMoney(totalAmount);
    totalEgp = roundMoney(totalEgp);
    const avgRate = roundMoney(totalEgp / totalAmount);
    const uniqueCurrencies = Array.from(new Set(cleanItems.map((it) => it.currency).filter(Boolean)));
    const mergedCurrency = uniqueCurrencies.length ? uniqueCurrencies.join(' / ') : 'دولار';

    const discountEl = document.getElementById('invoiceDiscountInput');
    const bankData = getEnteredBankRemainingData();
    if (bankData.amount > 0 && bankData.currency === 'جنيه' && bankData.rate <= 0) {
        showMessage('يرجى إدخال سعر صرف صالح للمتبقي في البنك بالجنيه', 'error');
        return;
    }

    const payload = {
        record_date: document.getElementById('recordDate').value || today(),
        amount: totalAmount,
        currency: mergedCurrency,
        exchange_rate: avgRate,
        statement: document.getElementById('statementInput').value,
        invoice_number: document.getElementById('invoiceNumberInput')?.value?.trim() || '',
        under_collection_id: state.currentLinkedInvoice?.id || state.selectedUnderCollectionId || null,
        discount_usd: discountEl ? (discountEl.value !== '' ? Number(discountEl.value) : 0) : undefined,
        bank_remaining_amount: bankData.amount,
        bank_remaining_currency: bankData.currency,
        bank_remaining_rate: bankData.rate,
        items_json: JSON.stringify(cleanItems)
    };

    state.isSaving = true;
    setSubmitButtonLoading(true);
    try {
        if (state.editingId) {
            payload.id = state.editingId;
            const result = await window.electronAPI.updateExportRevenue(payload);
            if (!result || !result.success) {
                showMessage((result && result.error) || 'تعذر تعديل السجل', 'error');
                return;
            }

            cacheExportRevenueItems(state.editingId, document.getElementById('documentNumber')?.value, cleanItems);
            showMessage('تم تعديل السجل وتحديث الفاتورة المرتبطة بنجاح', 'success');
            state.editingId = null;
            state.currentLinkedInvoice = null;
            state.selectedUnderCollectionId = null;
            document.getElementById('addRecordModal').classList.add('hidden');
            document.getElementById('exportRevenuesForm').reset();
            initModalRateItems([{ amount: '', currency: 'دولار', exchange_rate: '', amount_egp: 0 }]);
            await loadRecords();
            return;
        }

        const result = await window.electronAPI.saveExportRevenue(payload);
        if (!result || !result.success) {
            showMessage((result && result.error) || 'تعذر حفظ السجل', 'error');
            return;
        }

        cacheExportRevenueItems(result.id, result.documentNumber || document.getElementById('documentNumber')?.value, cleanItems);
        showMessage('تم حفظ السجل وتحديث حالة الفاتورة تحت التحصيل بنجاح', 'success');
        document.getElementById('addRecordModal').classList.add('hidden');
        document.getElementById('exportRevenuesForm').reset();
        document.getElementById('recordDate').value = today();
        initModalRateItems([{ amount: '', currency: 'دولار', exchange_rate: '', amount_egp: 0 }]);
        state.currentLinkedInvoice = null;
        state.selectedUnderCollectionId = null;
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
    const exportResult = await window.electronAPI.getExportRevenues({
        ...filters,
        page: 1,
        pageSize: 100000
    });

    if (!exportResult || !exportResult.success) {
        showMessage((exportResult && exportResult.error) || 'تعذر تحميل البيانات للتصدير', 'error');
        return;
    }

    const rows = Array.isArray(exportResult.rows) ? exportResult.rows : [];
    const totalAmount = Number(exportResult.totalAmount) || rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const totalEgp = Number(exportResult.totalEgp) || rows.reduce((sum, r) => sum + (Number(r.amount_egp) || 0), 0);
    const totalBankUsd = Number(exportResult.totalBankUsd) || rows.reduce((sum, r) => sum + (Number(r.bank_remaining_usd) || 0), 0);
    const totalBankEgp = Number(exportResult.totalBankEgp) || 0;
    const totalBankUsdRaw = Number(exportResult.totalBankUsdRaw) || 0;
    const totalCount = Number(exportResult.total) || rows.length;

    const metaItems = [
        { label: 'الفترة', value: exporter.buildPeriodText(filters.startDate, filters.endDate) }
    ];
    if (filters.invoiceNumber) metaItems.push({ label: 'رقم الفاتورة', value: filters.invoiceNumber });
    if (filters.statement) metaItems.push({ label: 'البيان', value: filters.statement });

    await exporter.exportTablePdf({
        title: 'كشف إيرادات التصدير',
        sectionTitle: 'كشف إيرادات التصدير',
        defaultName: `كشف_إيرادات_التصدير_${today()}.pdf`,
        landscape: true,
        metaItems,
        cards: [
            { label: 'إجمالي المبالغ', value: formatNumber(totalAmount), icon: 'fa-coins', tone: 'receipt' },
            { label: 'إجمالي المصري', value: `${formatNumber(totalEgp)} ج.م`, icon: 'fa-sack-dollar', tone: 'sales' },
            {
                label: 'المتبقي في البنك ($)',
                value: `${formatNumber(totalBankUsd)} $`,
                note: totalBankEgp > 0 ? `${formatNumber(totalBankUsdRaw)} $ + ${formatNumber(totalBankEgp)} ج.م` : '',
                icon: 'fa-university',
                tone: 'purchase'
            },
            { label: 'عدد السجلات', value: totalCount.toLocaleString('en-US'), icon: 'fa-file-invoice', tone: 'balance' }
        ],
        columns: [
            { header: '#', cellClass: 'idx-cell', render: (_row, idx) => String(idx + 1) },
            { header: 'التسلسل', render: (row) => `<span class="doc-pill">${escapeHtml(row.document_number || '—')}</span>` },
            { header: 'اليوم', render: (row) => escapeHtml(formatWeekday(row.record_date)) },
            { header: 'التاريخ', cellClass: 'date-cell', render: (row) => escapeHtml(row.record_date || '') },
            {
                header: 'رقم الفاتورة',
                render: (row) => {
                    const inv = `<b>${escapeHtml(row.invoice_number || '—')}</b>`;
                    const uc = row.uc_document_number ? `<div class="sub-note">${escapeHtml(row.uc_document_number)}</div>` : '';
                    return `<div>${inv}${uc}</div>`;
                }
            },
            {
                header: 'المبلغ',
                cellClass: 'amount',
                render: (row) => {
                    const items = parseRowItems(row);
                    const surplusUsd = Number(row.invoice_surplus_usd) || 0;
                    const parts = [`<div><b>${formatNumber(row.amount)}</b></div>`];
                    if (Array.isArray(items) && items.length > 1) {
                        parts.push(`<div class="sub-note">${items.map((it) => formatNumber(it.amount)).join(' + ')}</div>`);
                    }
                    if (surplusUsd > 0) {
                        parts.push(`<div class="sub-note is-positive">زيادة: +${formatNumber(surplusUsd)} $</div>`);
                    }
                    return `<div>${parts.join('')}</div>`;
                }
            },
            { header: 'العملة', render: (row) => escapeHtml(row.currency || '—') },
            {
                header: 'الصرف',
                cellClass: 'amount',
                render: (row) => {
                    const items = parseRowItems(row);
                    if (Array.isArray(items) && items.length > 1) {
                        const details = items.map((it) => `${formatNumber(it.amount)} × ${formatNumber(it.exchange_rate)}`).join(' | ');
                        return `<div><b>${formatNumber(row.exchange_rate)}</b><div class="sub-note">${escapeHtml(details)}</div></div>`;
                    }
                    return formatNumber(row.exchange_rate);
                }
            },
            { header: 'المصري', cellClass: 'amount debit', render: (row) => `${formatNumber(row.amount_egp)} ج.م` },
            {
                header: 'المتبقي في البنك',
                cellClass: 'amount',
                render: (row) => {
                    const bankAmt = Number(row.bank_remaining_amount) || 0;
                    if (bankAmt <= 0) return '—';
                    if (row.bank_remaining_currency === 'جنيه') {
                        return `<div><b>${formatNumber(bankAmt)} ج.م</b><div class="sub-note">≈ ${formatNumber(row.bank_remaining_usd)} $</div></div>`;
                    }
                    return `${formatNumber(bankAmt)} $`;
                }
            },
            { header: 'البيان', cellClass: 'text-cell', render: (row) => escapeHtml(row.statement || '—') }
        ],
        rows,
        emptyText: 'لا توجد إيرادات تصدير مسجلة',
        totalsRow: [
            { text: `الإجماليات (${totalCount.toLocaleString('en-US')} سجل)`, colspan: 5 },
            { text: formatNumber(totalAmount), cls: 'closing' },
            { text: '', colspan: 2 },
            { text: `${formatNumber(totalEgp)} ج.م`, cls: 'debit' },
            { text: `${formatNumber(totalBankUsd)} $`, cls: 'credit' },
            { text: '' }
        ],
        closingItems: [
            { label: 'إجمالي المبالغ', value: formatNumber(totalAmount), icon: 'fa-coins', cls: 'bal-balance' },
            { label: 'إجمالي المصري', value: `${formatNumber(totalEgp)} ج.م`, icon: 'fa-sack-dollar', cls: 'bal-positive' },
            { label: 'المتبقي في البنك ($)', value: `${formatNumber(totalBankUsd)} $`, icon: 'fa-university', cls: 'bal-balance' }
        ],
        savePdf: (payload) => window.electronAPI.saveExportRevenuesPdf(payload),
        notify: showMessage
    });
}
