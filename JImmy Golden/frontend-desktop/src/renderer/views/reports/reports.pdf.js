(function () {
    const CUR = 'ج.م';

    const TYPE_META = {
        sales: { key: 'reports.salesType', fallback: 'مبيعات', icon: 'fa-arrow-up', tone: 'sales' },
        purchase: { key: 'reports.purchaseType', fallback: 'مشتريات', icon: 'fa-arrow-down', tone: 'purchase' },
        receipt: { key: 'reports.receiptType', fallback: 'سندات تحصيل', icon: 'fa-hand-holding-usd', tone: 'receipt' },
        payment: { key: 'reports.paymentType', fallback: 'سندات سداد', icon: 'fa-money-bill-wave', tone: 'payment' }
    };

    const TYPE_TITLES = {
        all: 'التقارير العامة - الكل',
        sales: 'التقارير العامة - فواتير المبيعات',
        purchase: 'التقارير العامة - فواتير المشتريات',
        receipt: 'التقارير العامة - سندات التحصيل',
        payment: 'التقارير العامة - سندات السداد'
    };

    const DOCUMENT_STYLES = `
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; background: #ffffff; }
        body {
            direction: rtl;
            color: #0f172a;
            font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif;
            font-size: 11px;
            line-height: 1.45;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }
        .doc-header {
            display: flex;
            align-items: center;
            gap: 14px;
            padding: 12px 16px;
            margin-bottom: 10px;
            border-radius: 10px;
            background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 65%, #0284c7 100%);
            color: #ffffff;
        }
        .doc-logo { width: 58px; height: 58px; flex-shrink: 0; }
        .doc-logo img { width: 58px; height: 58px; object-fit: cover; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.75); }
        .doc-heading { flex: 1; text-align: center; }
        .doc-heading h1 { margin: 0 0 3px; font-size: 18px; font-weight: 800; color: #ffffff; }
        .doc-company { font-size: 13px; font-weight: 800; color: #e0f2fe; }
        .doc-company-info { font-size: 10px; color: #cbd5e1; margin-top: 2px; }
        .doc-meta {
            display: flex;
            justify-content: center;
            flex-wrap: wrap;
            gap: 20px;
            margin-top: 8px;
            padding: 6px 12px;
            border-radius: 8px;
            background: rgba(15, 23, 42, 0.35);
            border: 1px solid rgba(255, 255, 255, 0.18);
            font-size: 10.5px;
            color: #ffffff;
        }
        .doc-meta b { color: #93c5fd; font-weight: 700; margin-inline-end: 4px; }
        .cards { display: grid; gap: 8px; margin-bottom: 10px; }
        .cards.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .cards.cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
        .card {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 10px;
            border: 1px solid #cbd5e1;
            border-top-width: 3px;
            border-radius: 9px;
            background: #f8fafc;
        }
        .card-icon { width: 26px; height: 26px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 11px; flex-shrink: 0; }
        .card-label { font-size: 9.5px; font-weight: 700; color: #475569; }
        .card-value { font-size: 12px; font-weight: 800; }
        .tone-sales { background: #f0fdf4; border-color: #bbf7d0; border-top-color: #059669; }
        .tone-sales .card-icon { background: #d1fae5; color: #047857; }
        .tone-sales .card-value { color: #047857; }
        .tone-purchase { background: #fffbeb; border-color: #fde68a; border-top-color: #d97706; }
        .tone-purchase .card-icon { background: #fef3c7; color: #b45309; }
        .tone-purchase .card-value { color: #b45309; }
        .tone-receipt { background: #eff6ff; border-color: #bfdbfe; border-top-color: #2563eb; }
        .tone-receipt .card-icon { background: #dbeafe; color: #1d4ed8; }
        .tone-receipt .card-value { color: #1d4ed8; }
        .tone-payment { background: #fef2f2; border-color: #fecaca; border-top-color: #dc2626; }
        .tone-payment .card-icon { background: #fee2e2; color: #b91c1c; }
        .tone-payment .card-value { color: #b91c1c; }
        .tone-balance { background: #eef2ff; border-color: #c7d2fe; border-top-color: #1e3a8a; }
        .tone-balance .card-icon { background: #e0e7ff; color: #3730a3; }
        .tone-balance .card-value { color: #1e3a8a; }
        .section-title {
            display: flex;
            align-items: center;
            gap: 7px;
            margin: 0;
            padding: 7px 12px;
            border-radius: 8px 8px 0 0;
            font-size: 12px;
            font-weight: 800;
            color: #ffffff;
            background: #1e3a8a;
            break-after: avoid;
            page-break-after: avoid;
        }
        table { width: 100%; border-collapse: collapse; }
        thead { display: table-header-group; }
        tfoot { display: table-row-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
        .data-table { border: 1px solid #1e40af; }
        .data-table th {
            padding: 7px 6px;
            background: #1e3a8a;
            color: #ffffff;
            font-weight: 800;
            font-size: 10.5px;
            border: 1px solid #1e40af;
            text-align: center;
        }
        .data-table td {
            padding: 6px;
            border: 1px solid #dbeafe;
            text-align: center;
            vertical-align: middle;
            font-weight: 600;
        }
        .data-table tbody tr.zebra td { background: #f8fafc; }
        .data-table td.text-cell { text-align: right; word-break: break-word; }
        .data-table td.idx-cell { color: #64748b; font-weight: 700; }
        .data-table td.date-cell { white-space: nowrap; }
        .data-table td.amount { white-space: nowrap; font-weight: 700; }
        .type-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 800; white-space: nowrap; }
        .type-pill.tone-sales { background: #d1fae5; color: #047857; }
        .type-pill.tone-purchase { background: #fef3c7; color: #b45309; }
        .type-pill.tone-receipt { background: #dbeafe; color: #1d4ed8; }
        .type-pill.tone-payment { background: #fee2e2; color: #b91c1c; }
        .doc-pill { display: inline-block; padding: 1px 7px; border-radius: 6px; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-weight: 800; font-size: 10px; white-space: nowrap; }
        .opening-row td { background: linear-gradient(135deg, #dbeafe, #ede9fe); font-weight: 800; color: #1e1b4b; border-color: #c7d2fe; }
        .totals-row td { background: #0f172a; color: #ffffff; font-weight: 800; font-size: 11.5px; border-color: #1e293b; }
        .totals-row td.debit { color: #6ee7b7; }
        .totals-row td.credit { color: #fca5a5; }
        .totals-row td.closing { color: #fcd34d; background: #1e293b; }
        .closing-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 12px;
            margin-top: 8px;
            padding: 8px 14px;
            border-radius: 8px;
            border-top: 2px solid #1e3a8a;
            background: linear-gradient(90deg, #eef2ff, #f8fafc);
            break-inside: avoid;
        }
        .closing-bar .label { font-size: 11.5px; font-weight: 800; color: #1e3a8a; }
        .closing-bar .value { font-size: 13.5px; font-weight: 800; color: #1e3a8a; }
        .empty-cell { padding: 12px !important; color: #64748b; font-weight: 700; }
    `;

    function resolveAssetUrl(relativePath) {
        try {
            return new URL(relativePath, window.location.href).href;
        } catch (_) {
            return relativePath;
        }
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatCurrency(value) {
        const n = Number(value) || 0;
        return `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${CUR}`;
    }

    function buildPeriodText(startDate, endDate) {
        if (startDate && endDate) return `${startDate}  إلى  ${endDate}`;
        if (startDate) return `من ${startDate}`;
        if (endDate) return `حتى ${endDate}`;
        return 'كل الفترات';
    }

    function getTypeLabel(type, t) {
        if (type === 'all') return t('reports.allTypes', 'الكل');
        const meta = TYPE_META[type];
        if (!meta) return type || '—';
        return t(meta.key, meta.fallback);
    }

    function typePillHtml(type, t) {
        const meta = TYPE_META[type];
        if (!meta) return escapeHtml(type || '—');
        return `<span class="type-pill tone-${meta.tone}"><i class="fas ${meta.icon}"></i> ${escapeHtml(t(meta.key, meta.fallback))}</span>`;
    }

    async function loadCompanySettings() {
        try {
            return (await window.electronAPI.getSettings()) || {};
        } catch (_) {
            return {};
        }
    }

    function buildHeader({ title, settings, filters, t }) {
        const companyInfo = [settings.companyAddress, settings.companyPhone].filter(Boolean).join(' | ');
        const logo = settings.profileImage
            ? `<img src="${escapeHtml(settings.profileImage)}" alt="logo">`
            : '';

        const typeLabel = getTypeLabel(filters.type || 'all', t);
        const customerLabel = filters.customerName || t('reports.allCustomers', 'الكل');

        return `
            <div class="doc-header">
                <div class="doc-logo">${logo}</div>
                <div class="doc-heading">
                    <h1>${escapeHtml(title)}</h1>
                    <div class="doc-company">${escapeHtml(settings.companyName || '')}</div>
                    <div class="doc-company-info">${escapeHtml(companyInfo)}</div>
                    <div class="doc-meta">
                        <span><b>${escapeHtml(t('reports.invoiceType', 'نوع الفاتورة'))}:</b>${escapeHtml(typeLabel)}</span>
                        <span><b>${escapeHtml(t('reports.customerSupplier', 'العميل / المورد'))}:</b>${escapeHtml(customerLabel)}</span>
                        <span><b>الفترة:</b>${escapeHtml(buildPeriodText(filters.startDate, filters.endDate))}</span>
                        <span><b>تاريخ الطباعة:</b>${escapeHtml(new Date().toLocaleDateString('ar-EG'))}</span>
                    </div>
                </div>
                <div class="doc-logo"></div>
            </div>
        `;
    }

    function buildDocument(title, bodyHtml) {
        return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${resolveAssetUrl('../../assets/vendor/fontawesome/css/all.min.css')}">
<style>${DOCUMENT_STYLES}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
    }

    function buildBody({ rows, settings, filters, purchaseOpeningBalance, purchaseOpeningItemsCount, t }) {
        const safeRows = Array.isArray(rows) ? rows : [];
        const hasOpeningBalance = Number(purchaseOpeningBalance) > 0;
        const openingAmount = hasOpeningBalance ? Number(purchaseOpeningBalance) : 0;

        const rowsTotalAmount = safeRows.reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0);
        const totalPaid = safeRows.reduce((sum, r) => sum + (Number(r.paid_amount) || 0), 0);
        const totalRemaining = safeRows.reduce((sum, r) => {
            if (r.type === 'receipt' || r.type === 'payment') return sum;
            return sum + (Number(r.remaining_amount) || 0);
        }, 0);

        const grandTotalAmount = rowsTotalAmount + openingAmount;
        const purchaseInvoicesAmount = safeRows
            .filter((r) => r.type === 'purchase')
            .reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0);
        const purchaseTotalWithOpening = purchaseInvoicesAmount + openingAmount;

        const colsClass = hasOpeningBalance ? 'cols-5' : 'cols-4';
        const openingCardHtml = hasOpeningBalance
            ? `
                <div class="card tone-purchase">
                    <div class="card-icon"><i class="fas fa-hourglass-start"></i></div>
                    <div>
                        <div class="card-label">بداية مدة المشتريات</div>
                        <div class="card-value">${formatCurrency(openingAmount)}</div>
                    </div>
                </div>
            `
            : '';

        const totalTone = filters.type === 'purchase'
            ? 'tone-purchase'
            : (filters.type === 'sales' ? 'tone-sales' : (filters.type === 'payment' ? 'tone-payment' : 'tone-receipt'));

        const cards = `
            <div class="cards ${colsClass}">
                <div class="card tone-balance">
                    <div class="card-icon"><i class="fas fa-file-invoice"></i></div>
                    <div>
                        <div class="card-label">${escapeHtml(t('reports.summary.totalInvoices', 'إجمالي الفواتير'))}</div>
                        <div class="card-value">${safeRows.length.toLocaleString('en-US')}</div>
                    </div>
                </div>
                ${openingCardHtml}
                <div class="card ${totalTone}">
                    <div class="card-icon"><i class="fas fa-coins"></i></div>
                    <div>
                        <div class="card-label">${hasOpeningBalance ? 'إجمالي المبالغ (شامل بداية المدة)' : escapeHtml(t('reports.summary.totalAmount', 'إجمالي المبالغ'))}</div>
                        <div class="card-value">${formatCurrency(grandTotalAmount)}</div>
                    </div>
                </div>
                <div class="card tone-sales">
                    <div class="card-icon"><i class="fas fa-check-circle"></i></div>
                    <div>
                        <div class="card-label">إجمالي المدفوع</div>
                        <div class="card-value">${formatCurrency(totalPaid)}</div>
                    </div>
                </div>
                <div class="card tone-payment">
                    <div class="card-icon"><i class="fas fa-clock"></i></div>
                    <div>
                        <div class="card-label">إجمالي المتبقي</div>
                        <div class="card-value">${formatCurrency(totalRemaining)}</div>
                    </div>
                </div>
            </div>
        `;

        const openingDescription = purchaseOpeningItemsCount > 0
            ? `رصيد بداية مدة المشتريات (${purchaseOpeningItemsCount} بنود)`
            : 'رصيد بداية مدة المشتريات';

        const openingRowHtml = hasOpeningBalance
            ? `
                <tr class="opening-row">
                    <td class="idx-cell">—</td>
                    <td class="date-cell">${escapeHtml(filters.startDate || '—')}</td>
                    <td><span class="doc-pill">بداية المدة</span></td>
                    <td><span class="type-pill tone-purchase"><i class="fas fa-hourglass-start"></i> بداية مدة المشتريات</span></td>
                    <td class="text-cell">${escapeHtml(openingDescription)}</td>
                    <td class="amount">${formatCurrency(openingAmount)}</td>
                    <td class="amount">—</td>
                    <td class="amount">—</td>
                </tr>
            `
            : '';

        const tableRowsHtml = safeRows.map((report, idx) => {
            const invoiceNumberValue = (report.type === 'receipt' || report.type === 'payment')
                ? (report.invoice_number || '—')
                : (report.invoice_number || report.id || '—');
            const paidVal = formatCurrency(report.paid_amount || 0);
            const remainingVal = (report.type === 'receipt' || report.type === 'payment')
                ? '—'
                : formatCurrency(report.remaining_amount || 0);

            return `
                <tr class="${idx % 2 === 1 ? 'zebra' : ''}">
                    <td class="idx-cell">${idx + 1}</td>
                    <td class="date-cell">${escapeHtml(report.invoice_date || '')}</td>
                    <td><span class="doc-pill">${escapeHtml(invoiceNumberValue)}</span></td>
                    <td>${typePillHtml(report.type, t)}</td>
                    <td class="text-cell">${escapeHtml(report.customer_name || '—')}</td>
                    <td class="amount">${formatCurrency(report.total_amount)}</td>
                    <td class="amount">${paidVal}</td>
                    <td class="amount">${remainingVal}</td>
                </tr>
            `;
        }).join('');

        const hasAnyRows = safeRows.length > 0 || hasOpeningBalance;
        const countLabel = hasOpeningBalance
            ? `${safeRows.length.toLocaleString('en-US')} سجل + بداية المدة`
            : `${safeRows.length.toLocaleString('en-US')} سجل`;

        const bodyAndFooter = hasAnyRows
            ? `<tbody>${openingRowHtml}${tableRowsHtml}</tbody>
               <tfoot>
                   <tr class="totals-row">
                       <td colspan="5">الإجماليات (${countLabel})</td>
                       <td class="closing">${formatCurrency(grandTotalAmount)}</td>
                       <td class="debit">${formatCurrency(totalPaid)}</td>
                       <td class="credit">${formatCurrency(totalRemaining)}</td>
                   </tr>
               </tfoot>`
            : `<tbody><tr><td colspan="8" class="empty-cell">${escapeHtml(t('reports.noDataTitle', 'لا توجد فواتير'))}</td></tr></tbody>`;

        const reportTitle = TYPE_TITLES[filters.type] || TYPE_TITLES.all;
        const closingLabel = (filters.type === 'purchase' && hasOpeningBalance)
            ? 'إجمالي المشتريات شامل بداية المدة'
            : (hasOpeningBalance ? 'إجمالي المبالغ (شامل بداية المدة)' : escapeHtml(t('reports.summary.totalAmount', 'إجمالي المبالغ')));
        const closingExtra = (filters.type === 'all' && hasOpeningBalance)
            ? `<span><span class="label"><i class="fas fa-arrow-down"></i> إجمالي المشتريات شامل بداية المدة: </span><span class="value">${formatCurrency(purchaseTotalWithOpening)}</span></span>`
            : '';

        return `
            ${buildHeader({ title: reportTitle, settings, filters, t })}
            ${cards}
            <div class="section-title"><i class="fas fa-list-alt"></i> ${escapeHtml(t('reports.tableTitle', 'سجل الفواتير'))}</div>
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>${escapeHtml(t('reports.tableHeaders.date', 'التاريخ'))}</th>
                        <th>${escapeHtml(t('reports.tableHeaders.invoiceNumber', 'رقم الفاتورة'))}</th>
                        <th>${escapeHtml(t('reports.tableHeaders.type', 'النوع'))}</th>
                        <th>${escapeHtml(t('reports.tableHeaders.customerSupplier', 'العميل / المورد'))}</th>
                        <th>${escapeHtml(t('reports.tableHeaders.amount', 'المبلغ'))}</th>
                        <th>${escapeHtml(t('reports.tableHeaders.paid', 'المدفوع'))}</th>
                        <th>${escapeHtml(t('reports.tableHeaders.remaining', 'المتبقي'))}</th>
                    </tr>
                </thead>
                ${bodyAndFooter}
            </table>
            <div class="closing-bar">
                <span><span class="label"><i class="fas fa-coins"></i> ${closingLabel}: </span><span class="value">${formatCurrency(grandTotalAmount)}</span></span>
                ${closingExtra}
            </div>
        `;
    }

    async function exportPdf(ctx = {}) {
        const t = typeof ctx.t === 'function' ? ctx.t : (_k, f = '') => f;
        const notify = typeof ctx.notify === 'function' ? ctx.notify : () => {};
        const filters = ctx.filters || {};
        const rows = Array.isArray(ctx.rows) ? ctx.rows : [];
        const purchaseOpeningBalance = Number(ctx.purchaseOpeningBalance) || 0;
        const purchaseOpeningItemsCount = Number(ctx.purchaseOpeningItemsCount) || 0;

        if (!rows.length && purchaseOpeningBalance <= 0) {
            notify(t('reports.pdfNoData', 'لا توجد نتائج مطابقة لتصديرها'), 'warning');
            return;
        }

        const settings = await loadCompanySettings();
        const reportTitle = TYPE_TITLES[filters.type] || TYPE_TITLES.all;
        const body = buildBody({
            rows,
            settings,
            filters,
            purchaseOpeningBalance,
            purchaseOpeningItemsCount,
            t
        });

        const date = new Date().toISOString().split('T')[0];
        const typeSuffix = getTypeLabel(filters.type || 'all', t).replace(/\s+/g, '_');
        const result = await window.electronAPI.saveGeneralReportsPdf({
            defaultName: `التقارير_العامة_${typeSuffix}_${date}.pdf`,
            html: buildDocument(reportTitle, body),
            landscape: true
        });

        if (result && result.success) {
            notify(t('reports.pdfSaved', 'تم حفظ ملف PDF بنجاح'), 'success');
        } else if (result && !result.canceled) {
            notify(result.error || t('reports.pdfError', 'تعذر حفظ ملف PDF'), 'error');
        }
    }

    window.generalReportsPdf = {
        exportPdf
    };
})();
