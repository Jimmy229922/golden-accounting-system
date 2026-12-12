let reportData = null;
let ar = {};
const { t } = window.i18n?.createPageHelpers?.(() => ar) || { t: (k, f = '') => f };

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}


function buildTopNavHTML() {
    if (window.navManager && typeof window.navManager.getTopNavHTML === 'function') {
        return window.navManager.getTopNavHTML(t);
    }
    return '';
}

function showDailyReportToast(message, type = 'info') {
    if (!message) return;
    if (window.toast && typeof window.toast[type] === 'function') {
        window.toast[type](message);
        return;
    }
    if (typeof Toast !== 'undefined' && typeof Toast.show === 'function') {
        Toast.show(message, type);
        return;
    }
    console.log('[daily-report]', message);
}

function formatCurrency(amount) {
    const n = Number(amount) || 0;
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getTodayString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getYesterdayString() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getWeekRange() {
    const d = new Date();
    const day = d.getDay();
    const diff = (day + 1) % 7;
    const start = new Date(d);
    start.setDate(d.getDate() - diff);
    
    const yearS = start.getFullYear();
    const monthS = String(start.getMonth() + 1).padStart(2, '0');
    const dayS = String(start.getDate()).padStart(2, '0');

    const yearE = d.getFullYear();
    const monthE = String(d.getMonth() + 1).padStart(2, '0');
    const dayE = String(d.getDate()).padStart(2, '0');

    return {
        startDate: `${yearS}-${monthS}-${dayS}`,
        endDate: `${yearE}-${monthE}-${dayE}`
    };
}

function getMonthRange() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return {
        startDate: `${year}-${month}-01`,
        endDate: `${year}-${month}-${day}`
    };
}

document.addEventListener('DOMContentLoaded', async () => {
    try {
        if (window.i18n && typeof window.i18n.loadArabicDictionary === 'function') {
            ar = await window.i18n.loadArabicDictionary();
        }
        renderPage();
        setupEventListeners();
        setPreset('today');
    } catch (error) {
        console.error('Initialization Error:', error);
    }
});

function renderPage() {
    const app = document.getElementById('app');
    const today = getTodayString();

    app.innerHTML = `
        ${buildTopNavHTML()}
        <div class="content">
            <div class="print-report-header">
                <h2>التقرير المالي اليومي الشامل</h2>
                <p id="printPeriodText">الفترة: من ${today} إلى ${today}</p>
            </div>

            <div class="dr-hero">
                <div class="hero-shapes">
                    <div class="hero-shape shape-1"></div>
                    <div class="hero-shape shape-2"></div>
                </div>
                <div class="hero-content">
                    <h1>التقرير المالي اليومي الشامل</h1>
                    <p>كشف تفصيلي شامل لكافة المقبوضات والمصروفات وحركة السيولة النقدية</p>
                </div>
            </div>

            <div class="dr-presets">
                <button type="button" class="preset-btn active" data-preset="today">اليوم</button>
                <button type="button" class="preset-btn" data-preset="yesterday">أمس</button>
                <button type="button" class="preset-btn" data-preset="week">هذا الأسبوع</button>
                <button type="button" class="preset-btn" data-preset="month">هذا الشهر</button>
            </div>

            <div class="dr-filters">
                <div class="form-group">
                    <label><i class="fas fa-calendar-alt"></i> من تاريخ</label>
                    <input type="date" id="startDate" class="form-control" value="${today}">
                </div>
                <div class="form-group">
                    <label><i class="fas fa-calendar-alt"></i> إلى تاريخ</label>
                    <input type="date" id="endDate" class="form-control" value="${today}">
                </div>
                <div class="filter-actions">
                    <button type="button" id="btnFilter" class="btn btn-primary">
                        <i class="fas fa-search"></i> عرض التقرير
                    </button>
                    <button type="button" id="btnExportPdf" class="btn btn-action" style="background:#0284c7;color:#fff;">
                        <i class="fas fa-file-pdf"></i> تصدير PDF
                    </button>
                    <button type="button" id="btnPrint" class="btn btn-action" style="background:#475569;color:#fff;">
                        <i class="fas fa-print"></i> طباعة
                    </button>
                </div>
            </div>

            <div class="dr-summary">
                <div class="dr-summary-card card-income">
                    <div class="dr-card-icon"><i class="fas fa-arrow-down"></i></div>
                    <div class="dr-card-info">
                        <div class="dr-card-label">إجمالي المقبوضات (الداخل)</div>
                        <div class="dr-card-value text-green" id="totalIncomeVal">0.00 ج.م</div>
                    </div>
                </div>
                <div class="dr-summary-card card-expense">
                    <div class="dr-card-icon"><i class="fas fa-arrow-up"></i></div>
                    <div class="dr-card-info">
                        <div class="dr-card-label">إجمالي المصروفات (الخارج)</div>
                        <div class="dr-card-value text-red" id="totalExpenseVal">0.00 ج.م</div>
                    </div>
                </div>
                <div class="dr-summary-card card-net">
                    <div class="dr-card-icon"><i class="fas fa-wallet"></i></div>
                    <div class="dr-card-info">
                        <div class="dr-card-label">صافي الحركة النقدية</div>
                        <div class="dr-card-value" id="netFlowVal">0.00 ج.م</div>
                    </div>
                </div>
            </div>

            <div class="dr-sections-grid">
                <div class="finance-column">
                    <div class="finance-box">
                        <div class="finance-box-header income-header">
                            <h3><i class="fas fa-file-invoice-dollar"></i> مبيعات نقدية (مدفوعة)</h3>
                            <span class="finance-box-badge income-badge" id="salesPaidSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم الفاتورة</th>
                                        <th>العميل</th>
                                        <th>المدفوع كاش</th>
                                        <th>إجمالي الفاتورة</th>
                                    </tr>
                                </thead>
                                <tbody id="salesInvoicesBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="finance-box">
                        <div class="finance-box-header income-header">
                            <h3><i class="fas fa-store"></i> مبيعات محلية</h3>
                            <span class="finance-box-badge income-badge" id="localSalesSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم السند</th>
                                        <th>العميل</th>
                                        <th>البيان</th>
                                        <th>المبلغ</th>
                                    </tr>
                                </thead>
                                <tbody id="localSalesBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="finance-box">
                        <div class="finance-box-header income-header">
                            <h3><i class="fas fa-globe-americas"></i> إيرادات التصدير</h3>
                            <span class="finance-box-badge income-badge" id="exportRevenuesSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم السند</th>
                                        <th>البيان</th>
                                        <th>المبلغ بالعملة</th>
                                        <th>المعادل بالمصري</th>
                                    </tr>
                                </thead>
                                <tbody id="exportRevenuesBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="finance-box">
                        <div class="finance-box-header income-header">
                            <h3><i class="fas fa-hand-holding-usd"></i> مقبوضات وسندات قبض الخزينة</h3>
                            <span class="finance-box-badge income-badge" id="treasuryIncomeSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم السند</th>
                                        <th>الطرف</th>
                                        <th>البيان</th>
                                        <th>المبلغ</th>
                                    </tr>
                                </thead>
                                <tbody id="treasuryIncomeBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <div class="finance-column">
                    <div class="finance-box">
                        <div class="finance-box-header expense-header">
                            <h3><i class="fas fa-shopping-cart"></i> مشتريات نقدية (مدفوعة)</h3>
                            <span class="finance-box-badge expense-badge" id="purchasesPaidSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم الفاتورة</th>
                                        <th>المورد</th>
                                        <th>المدفوع كاش</th>
                                        <th>إجمالي الفاتورة</th>
                                    </tr>
                                </thead>
                                <tbody id="purchaseInvoicesBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="finance-box">
                        <div class="finance-box-header expense-header">
                            <h3><i class="fas fa-receipt"></i> نثريات الشركة</h3>
                            <span class="finance-box-badge expense-badge" id="pettyExpensesSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم السند</th>
                                        <th>البند</th>
                                        <th>البيان</th>
                                        <th>المبلغ</th>
                                    </tr>
                                </thead>
                                <tbody id="pettyExpensesBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="finance-box">
                        <div class="finance-box-header expense-header">
                            <h3><i class="fas fa-industry"></i> نثريات المصنع</h3>
                            <span class="finance-box-badge expense-badge" id="factoryPettyExpensesSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم السند</th>
                                        <th>البند</th>
                                        <th>البيان</th>
                                        <th>المبلغ</th>
                                    </tr>
                                </thead>
                                <tbody id="factoryPettyExpensesBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="finance-box">
                        <div class="finance-box-header expense-header">
                            <h3><i class="fas fa-money-bill-wave"></i> مصروفات وسندات صرف الخزينة</h3>
                            <span class="finance-box-badge expense-badge" id="treasuryExpenseSubtotal">0.00 ج.م</span>
                        </div>
                        <div class="dr-table-responsive">
                            <table class="dr-table">
                                <thead>
                                    <tr>
                                        <th>رقم السند</th>
                                        <th>الطرف</th>
                                        <th>البيان</th>
                                        <th>المبلغ</th>
                                    </tr>
                                </thead>
                                <tbody id="treasuryExpenseBody">
                                    <tr class="empty-row"><td colspan="4">لا توجد بيانات</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function setPreset(preset) {
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.preset === preset);
    });

    const startInput = document.getElementById('startDate');
    const endInput = document.getElementById('endDate');

    if (preset === 'today') {
        const today = getTodayString();
        startInput.value = today;
        endInput.value = today;
    } else if (preset === 'yesterday') {
        const yesterday = getYesterdayString();
        startInput.value = yesterday;
        endInput.value = yesterday;
    } else if (preset === 'week') {
        const range = getWeekRange();
        startInput.value = range.startDate;
        endInput.value = range.endDate;
    } else if (preset === 'month') {
        const range = getMonthRange();
        startInput.value = range.startDate;
        endInput.value = range.endDate;
    }

    loadReport();
}

function setupEventListeners() {
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            setPreset(btn.dataset.preset);
        });
    });

    document.getElementById('btnFilter')?.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn').forEach(btn => btn.classList.remove('active'));
        loadReport();
    });

    document.getElementById('btnExportPdf')?.addEventListener('click', exportPdf);
    document.getElementById('btnPrint')?.addEventListener('click', printReport);
}

async function loadReport() {
    const startDate = document.getElementById('startDate')?.value || getTodayString();
    const endDate = document.getElementById('endDate')?.value || startDate;

    const printPeriodEl = document.getElementById('printPeriodText');
    if (printPeriodEl) {
        printPeriodEl.textContent = `الفترة: من ${startDate} إلى ${endDate}`;
    }

    try {
        const electronApi = window.electronAPI || window.api;
        const response = await electronApi.getDailyFinanceReport({ startDate, endDate });
        if (!response || !response.success) {
            showDailyReportToast(response?.error || 'فشل جلب التقرير المالي', 'error');
            return;
        }

        reportData = response;
        renderReportData(response);
    } catch (error) {
        console.error('loadReport error:', error);
        showDailyReportToast('حدث خطأ أثناء تحميل التقرير', 'error');
    }
}

function renderReportData(data) {
    const totals = data.totals || {};
    const income = data.income || {};
    const expense = data.expense || {};

    const totalIncome = totals.totalIncome || 0;
    const totalExpense = totals.totalExpense || 0;
    const netFlow = totals.netFlow || 0;

    document.getElementById('totalIncomeVal').textContent = `${formatCurrency(totalIncome)} ج.م`;
    document.getElementById('totalExpenseVal').textContent = `${formatCurrency(totalExpense)} ج.م`;
    
    const netEl = document.getElementById('netFlowVal');
    netEl.textContent = `${formatCurrency(netFlow)} ج.م`;
    netEl.className = 'dr-card-value ' + (netFlow >= 0 ? 'text-green' : 'text-red');

    document.getElementById('salesPaidSubtotal').textContent = `${formatCurrency(income.subtotals?.salesPaid || 0)} ج.م`;
    document.getElementById('localSalesSubtotal').textContent = `${formatCurrency(income.subtotals?.localSales || 0)} ج.م`;
    document.getElementById('exportRevenuesSubtotal').textContent = `${formatCurrency(income.subtotals?.exportRevenues || 0)} ج.م`;
    document.getElementById('treasuryIncomeSubtotal').textContent = `${formatCurrency(income.subtotals?.treasuryIncome || 0)} ج.م`;

    document.getElementById('purchasesPaidSubtotal').textContent = `${formatCurrency(expense.subtotals?.purchasesPaid || 0)} ج.م`;
    document.getElementById('pettyExpensesSubtotal').textContent = `${formatCurrency(expense.subtotals?.pettyExpenses || 0)} ج.م`;
    document.getElementById('factoryPettyExpensesSubtotal').textContent = `${formatCurrency(expense.subtotals?.factoryPettyExpenses || 0)} ج.م`;
    document.getElementById('treasuryExpenseSubtotal').textContent = `${formatCurrency(expense.subtotals?.treasuryExpense || 0)} ج.م`;

    renderTableBody('salesInvoicesBody', income.salesInvoices, (row) => `
        <tr>
            <td><strong>#${row.invoice_number || row.id}</strong></td>
            <td>${escapeHtml(row.customer_name || 'عميل نقدي')}</td>
            <td class="text-green font-weight-bold">${formatCurrency(row.paid_amount)}</td>
            <td>${formatCurrency(row.total_amount)}</td>
        </tr>
    `, 4);

    renderTableBody('localSalesBody', income.localSales, (row) => `
        <tr>
            <td><strong>#${row.document_number || row.id}</strong></td>
            <td>${escapeHtml(row.customer_name || '—')}</td>
            <td>${escapeHtml(row.statement || '—')}</td>
            <td class="text-green font-weight-bold">${formatCurrency(row.total)}</td>
        </tr>
    `, 4);

    renderTableBody('exportRevenuesBody', income.exportRevenues, (row) => `
        <tr>
            <td><strong>#${row.document_number || row.id}</strong></td>
            <td>${escapeHtml(row.statement || '—')}</td>
            <td>${formatCurrency(row.amount)} ${escapeHtml(row.currency || '')}</td>
            <td class="text-green font-weight-bold">${formatCurrency(row.amount_egp)}</td>
        </tr>
    `, 4);

    renderTableBody('treasuryIncomeBody', income.treasuryIncome, (row) => `
        <tr>
            <td><strong>#${row.voucher_number || row.id}</strong> <span class="ta-slot" data-ta-tx-id="${row.id}" data-ta-voucher="${escapeHtml(row.voucher_number || '')}" style="margin-right:6px;"></span></td>
            <td>${escapeHtml(row.customer_name || '—')}</td>
            <td>${escapeHtml(row.description || '—')}</td>
            <td class="text-green font-weight-bold">${formatCurrency(row.amount)}</td>
        </tr>
    `, 4);

    renderTableBody('purchaseInvoicesBody', expense.purchaseInvoices, (row) => `
        <tr>
            <td><strong>#${row.invoice_number || row.id}</strong></td>
            <td>${escapeHtml(row.supplier_name || 'مورد نقدي')}</td>
            <td class="text-red font-weight-bold">${formatCurrency(row.paid_amount)}</td>
            <td>${formatCurrency(row.total_amount)}</td>
        </tr>
    `, 4);

    renderTableBody('pettyExpensesBody', expense.pettyExpenses, (row) => `
        <tr>
            <td><strong>#${row.document_number || row.id}</strong></td>
            <td>${escapeHtml(row.category || 'عام')}</td>
            <td>${escapeHtml(row.statement || row.notes || '—')}</td>
            <td class="text-red font-weight-bold">${formatCurrency(row.amount)}</td>
        </tr>
    `, 4);

    renderTableBody('factoryPettyExpensesBody', expense.factoryPettyExpenses, (row) => `
        <tr>
            <td><strong>#${row.document_number || row.id}</strong></td>
            <td>${escapeHtml(row.category || 'عام')}</td>
            <td>${escapeHtml(row.statement || row.notes || '—')}</td>
            <td class="text-red font-weight-bold">${formatCurrency(row.amount)}</td>
        </tr>
    `, 4);

    renderTableBody('treasuryExpenseBody', expense.treasuryExpense, (row) => `
        <tr>
            <td><strong>#${row.voucher_number || row.id}</strong> <span class="ta-slot" data-ta-tx-id="${row.id}" data-ta-voucher="${escapeHtml(row.voucher_number || '')}" style="margin-right:6px;"></span></td>
            <td>${escapeHtml(row.party_name || '—')}</td>
            <td>${escapeHtml(row.description || '—')}</td>
            <td class="text-red font-weight-bold">${formatCurrency(row.amount)}</td>
        </tr>
    `, 4);
    window.treasuryAttachmentsViewer?.hydrateSlots?.(document.getElementById('app'));
}

function renderTableBody(containerId, list, rowRenderer, colSpan) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (!Array.isArray(list) || list.length === 0) {
        el.innerHTML = `<tr class="empty-row"><td colspan="${colSpan}">لا توجد عمليات</td></tr>`;
        return;
    }

    el.innerHTML = list.map(rowRenderer).join('');
}

async function buildDailyReportDocConfig() {
    const exporter = window.tablePdfExport;
    if (!exporter) {
        showDailyReportToast('تعذر تحميل وحدة تصدير المستند', 'error');
        return null;
    }

    if (!reportData) {
        await loadReport();
        if (!reportData) return null;
    }

    const startDate = document.getElementById('startDate')?.value || getTodayString();
    const endDate = document.getElementById('endDate')?.value || startDate;
    const totals = reportData.totals || {};
    const income = reportData.income || {};
    const expense = reportData.expense || {};
    const incomeSub = income.subtotals || {};
    const expenseSub = expense.subtotals || {};

    const totalIncome = Number(totals.totalIncome) || 0;
    const totalExpense = Number(totals.totalExpense) || 0;
    const netFlow = Number(totals.netFlow) || 0;

    const electronApi = window.electronAPI || window.api;

    return {
        title: 'التقرير المالي اليومي الشامل',
        defaultName: `التقرير_اليومي_الشامل_${startDate}_إلى_${endDate}.pdf`,
        landscape: false,
        metaItems: [
            { label: 'الفترة', value: exporter.buildPeriodText(startDate, endDate) }
        ],
        cards: [
            { label: 'إجمالي المقبوضات (الداخل)', value: `${formatCurrency(totalIncome)} ج.م`, icon: 'fa-arrow-down', tone: 'sales' },
            { label: 'إجمالي المصروفات (الخارج)', value: `${formatCurrency(totalExpense)} ج.م`, icon: 'fa-arrow-up', tone: 'payment' },
            { label: 'صافي الحركة النقدية', value: `${formatCurrency(netFlow)} ج.م`, icon: 'fa-wallet', tone: netFlow >= 0 ? 'balance' : 'payment' }
        ],
        sections: [
            {
                sectionTitle: 'مبيعات نقدية (مدفوعة)',
                sectionIcon: 'fa-file-invoice-dollar',
                sectionTone: 'sales',
                badge: `${formatCurrency(incomeSub.salesPaid || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم الفاتورة', render: (r) => `<span class="doc-pill">#${escapeHtml(r.invoice_number || r.id)}</span>` },
                    { header: 'العميل', cellClass: 'text-cell', render: (r) => escapeHtml(r.customer_name || 'عميل نقدي') },
                    { header: 'المدفوع كاش', cellClass: 'amount debit', render: (r) => `${formatCurrency(r.paid_amount)} ج.م` },
                    { header: 'إجمالي الفاتورة', cellClass: 'amount', render: (r) => `${formatCurrency(r.total_amount)} ج.م` }
                ],
                rows: income.salesInvoices || [],
                emptyText: 'لا توجد عمليات'
            },
            {
                sectionTitle: 'مبيعات محلية',
                sectionIcon: 'fa-store',
                sectionTone: 'sales',
                badge: `${formatCurrency(incomeSub.localSales || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم السند', render: (r) => `<span class="doc-pill">#${escapeHtml(r.document_number || r.id)}</span>` },
                    { header: 'العميل', cellClass: 'text-cell', render: (r) => escapeHtml(r.customer_name || '—') },
                    { header: 'البيان', cellClass: 'text-cell', render: (r) => escapeHtml(r.statement || '—') },
                    { header: 'المبلغ', cellClass: 'amount debit', render: (r) => `${formatCurrency(r.total)} ج.م` }
                ],
                rows: income.localSales || [],
                emptyText: 'لا توجد عمليات'
            },
            {
                sectionTitle: 'إيرادات التصدير',
                sectionIcon: 'fa-globe-americas',
                sectionTone: 'sales',
                badge: `${formatCurrency(incomeSub.exportRevenues || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم السند', render: (r) => `<span class="doc-pill">#${escapeHtml(r.document_number || r.id)}</span>` },
                    { header: 'البيان', cellClass: 'text-cell', render: (r) => escapeHtml(r.statement || '—') },
                    { header: 'المبلغ بالعملة', cellClass: 'amount', render: (r) => `${formatCurrency(r.amount)} ${escapeHtml(r.currency || '')}`.trim() },
                    { header: 'المعادل بالمصري', cellClass: 'amount debit', render: (r) => `${formatCurrency(r.amount_egp)} ج.م` }
                ],
                rows: income.exportRevenues || [],
                emptyText: 'لا توجد عمليات'
            },
            {
                sectionTitle: 'مقبوضات وسندات قبض الخزينة',
                sectionIcon: 'fa-hand-holding-usd',
                sectionTone: 'sales',
                badge: `${formatCurrency(incomeSub.treasuryIncome || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم السند', render: (r) => `<span class="doc-pill">#${escapeHtml(r.voucher_number || r.id)}</span>` },
                    { header: 'الطرف', cellClass: 'text-cell', render: (r) => escapeHtml(r.customer_name || '—') },
                    { header: 'البيان', cellClass: 'text-cell', render: (r) => escapeHtml(r.description || '—') },
                    { header: 'المبلغ', cellClass: 'amount debit', render: (r) => `${formatCurrency(r.amount)} ج.م` }
                ],
                rows: income.treasuryIncome || [],
                emptyText: 'لا توجد عمليات'
            },
            {
                sectionTitle: 'مشتريات نقدية (مدفوعة)',
                sectionIcon: 'fa-shopping-cart',
                sectionTone: 'payment',
                badge: `${formatCurrency(expenseSub.purchasesPaid || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم الفاتورة', render: (r) => `<span class="doc-pill">#${escapeHtml(r.invoice_number || r.id)}</span>` },
                    { header: 'المورد', cellClass: 'text-cell', render: (r) => escapeHtml(r.supplier_name || 'مورد نقدي') },
                    { header: 'المدفوع كاش', cellClass: 'amount credit', render: (r) => `${formatCurrency(r.paid_amount)} ج.م` },
                    { header: 'إجمالي الفاتورة', cellClass: 'amount', render: (r) => `${formatCurrency(r.total_amount)} ج.م` }
                ],
                rows: expense.purchaseInvoices || [],
                emptyText: 'لا توجد عمليات'
            },
            {
                sectionTitle: 'نثريات الشركة',
                sectionIcon: 'fa-receipt',
                sectionTone: 'payment',
                badge: `${formatCurrency(expenseSub.pettyExpenses || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم السند', render: (r) => `<span class="doc-pill">#${escapeHtml(r.document_number || r.id)}</span>` },
                    { header: 'البند', render: (r) => escapeHtml(r.category || 'عام') },
                    { header: 'البيان', cellClass: 'text-cell', render: (r) => escapeHtml(r.statement || r.notes || '—') },
                    { header: 'المبلغ', cellClass: 'amount credit', render: (r) => `${formatCurrency(r.amount)} ج.م` }
                ],
                rows: expense.pettyExpenses || [],
                emptyText: 'لا توجد عمليات'
            },
            {
                sectionTitle: 'نثريات المصنع',
                sectionIcon: 'fa-industry',
                sectionTone: 'payment',
                badge: `${formatCurrency(expenseSub.factoryPettyExpenses || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم السند', render: (r) => `<span class="doc-pill">#${escapeHtml(r.document_number || r.id)}</span>` },
                    { header: 'البند', render: (r) => escapeHtml(r.category || 'عام') },
                    { header: 'البيان', cellClass: 'text-cell', render: (r) => escapeHtml(r.statement || r.notes || '—') },
                    { header: 'المبلغ', cellClass: 'amount credit', render: (r) => `${formatCurrency(r.amount)} ج.م` }
                ],
                rows: expense.factoryPettyExpenses || [],
                emptyText: 'لا توجد عمليات'
            },
            {
                sectionTitle: 'مصروفات وسندات صرف الخزينة',
                sectionIcon: 'fa-money-bill-wave',
                sectionTone: 'payment',
                badge: `${formatCurrency(expenseSub.treasuryExpense || 0)} ج.م`,
                columns: [
                    { header: '#', cellClass: 'idx-cell', render: (_r, i) => String(i + 1) },
                    { header: 'رقم السند', render: (r) => `<span class="doc-pill">#${escapeHtml(r.voucher_number || r.id)}</span>` },
                    { header: 'الطرف', cellClass: 'text-cell', render: (r) => escapeHtml(r.party_name || '—') },
                    { header: 'البيان', cellClass: 'text-cell', render: (r) => escapeHtml(r.description || '—') },
                    { header: 'المبلغ', cellClass: 'amount credit', render: (r) => `${formatCurrency(r.amount)} ج.م` }
                ],
                rows: expense.treasuryExpense || [],
                emptyText: 'لا توجد عمليات'
            }
        ],
        closingItems: [
            { label: 'إجمالي المقبوضات', value: `${formatCurrency(totalIncome)} ج.م`, icon: 'fa-arrow-down', cls: 'bal-positive' },
            { label: 'إجمالي المصروفات', value: `${formatCurrency(totalExpense)} ج.م`, icon: 'fa-arrow-up', cls: 'bal-negative' },
            { label: 'صافي الحركة النقدية', value: `${formatCurrency(netFlow)} ج.م`, icon: 'fa-wallet', cls: netFlow >= 0 ? 'bal-positive' : 'bal-negative' }
        ],
        savePdf: (payload) => electronApi.saveDailyFinanceReportPdf(payload),
        notify: showDailyReportToast
    };
}

async function exportPdf() {
    const config = await buildDailyReportDocConfig();
    if (!config) return;
    await window.tablePdfExport.exportTablePdf(config);
}

async function printReport() {
    const config = await buildDailyReportDocConfig();
    if (!config) return;
    await window.tablePdfExport.printTableDocument(config);
}
