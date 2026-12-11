(function () {
    const CUR = 'ج.م';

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
        .cards.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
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
        .doc-pill { display: inline-block; padding: 1px 7px; border-radius: 6px; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-weight: 800; font-size: 10px; white-space: nowrap; }
        .credit { color: #b91c1c; font-weight: 800; }
        .bal-negative { color: #b91c1c; font-weight: 800; }
        .totals-row td { background: #0f172a; color: #ffffff; font-weight: 800; font-size: 11.5px; border-color: #1e293b; }
        .totals-row td.closing { color: #fcd34d; background: #1e293b; }
        .closing-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 8px;
            padding: 8px 14px;
            border-radius: 8px;
            border-top: 2px solid #1e3a8a;
            background: linear-gradient(90deg, #eef2ff, #f8fafc);
            break-inside: avoid;
        }
        .closing-bar .label { font-size: 11.5px; font-weight: 800; color: #1e3a8a; }
        .closing-bar .value { font-size: 13.5px; }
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

    async function loadCompanySettings() {
        try {
            return (await window.electronAPI.getSettings()) || {};
        } catch (_) {
            return {};
        }
    }

    function buildHeader({ title, settings, filters }) {
        const companyInfo = [settings.companyAddress, settings.companyPhone].filter(Boolean).join(' | ');
        const logo = settings.profileImage
            ? `<img src="${escapeHtml(settings.profileImage)}" alt="logo">`
            : '';

        const metaParts = [
            `<span><b>الفترة:</b>${escapeHtml(buildPeriodText(filters.startDate, filters.endDate))}</span>`
        ];
        if (filters.statement) {
            metaParts.push(`<span><b>البيان:</b>${escapeHtml(filters.statement)}</span>`);
        }
        if (filters.amount) {
            metaParts.push(`<span><b>المبلغ:</b>${escapeHtml(filters.amount)}</span>`);
        }
        metaParts.push(`<span><b>تاريخ الطباعة:</b>${escapeHtml(new Date().toLocaleDateString('ar-EG'))}</span>`);

        return `
            <div class="doc-header">
                <div class="doc-logo">${logo}</div>
                <div class="doc-heading">
                    <h1>${escapeHtml(title)}</h1>
                    <div class="doc-company">${escapeHtml(settings.companyName || '')}</div>
                    <div class="doc-company-info">${escapeHtml(companyInfo)}</div>
                    <div class="doc-meta">${metaParts.join('')}</div>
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

    function buildBody({ rows, totalAmount, totalCount, settings, filters }) {
        const cards = `
            <div class="cards cols-2">
                <div class="card tone-payment">
                    <div class="card-icon"><i class="fas fa-money-bill-wave"></i></div>
                    <div>
                        <div class="card-label">إجمالي نثريات الشركة</div>
                        <div class="card-value">${formatCurrency(totalAmount)}</div>
                    </div>
                </div>
                <div class="card tone-balance">
                    <div class="card-icon"><i class="fas fa-file-invoice"></i></div>
                    <div>
                        <div class="card-label">عدد المستندات</div>
                        <div class="card-value">${(Number(totalCount) || 0).toLocaleString('en-US')}</div>
                    </div>
                </div>
            </div>
        `;

        const tableRows = rows.map((row, idx) => `
            <tr class="${idx % 2 === 1 ? 'zebra' : ''}">
                <td class="idx-cell">${idx + 1}</td>
                <td><span class="doc-pill">${escapeHtml(row.document_number || '—')}</span></td>
                <td class="date-cell">${escapeHtml(row.expense_date || '')}</td>
                <td class="text-cell">${escapeHtml(row.statement || '—')}</td>
                <td class="text-cell">${escapeHtml(row.notes || '—')}</td>
                <td class="amount credit">${formatCurrency(row.amount)}</td>
            </tr>
        `).join('');

        const bodyAndFooter = rows.length
            ? `<tbody>${tableRows}</tbody>
               <tfoot>
                   <tr class="totals-row">
                       <td colspan="5">الإجماليات (${(Number(totalCount) || 0).toLocaleString('en-US')} مستند)</td>
                       <td class="closing">${formatCurrency(totalAmount)}</td>
                   </tr>
               </tfoot>`
            : `<tbody><tr><td colspan="6" class="empty-cell">لا توجد نثريات مسجلة</td></tr></tbody>`;

        return `
            ${buildHeader({ title: 'كشف نثريات الشركة', settings, filters })}
            ${cards}
            <div class="section-title"><i class="fas fa-list-alt"></i> كشف نثريات الشركة</div>
            <table class="data-table">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>رقم المستند</th>
                        <th>التاريخ</th>
                        <th>البيان</th>
                        <th>الملاحظة</th>
                        <th>المبلغ</th>
                    </tr>
                </thead>
                ${bodyAndFooter}
            </table>
            <div class="closing-bar">
                <span class="label"><i class="fas fa-money-bill-wave"></i> إجمالي نثريات الشركة</span>
                <span class="value bal-negative">${formatCurrency(totalAmount)}</span>
            </div>
        `;
    }

    async function exportPdf(ctx = {}) {
        const filters = ctx.filters || {};
        const notify = typeof ctx.showMessage === 'function' ? ctx.showMessage : () => {};

        const [exportResult, settings] = await Promise.all([
            window.electronAPI.getPettyExpenses({
                ...filters,
                page: 1,
                pageSize: 100000
            }),
            loadCompanySettings()
        ]);

        if (!exportResult || !exportResult.success) {
            notify((exportResult && exportResult.error) || 'تعذر تحميل النثريات للتصدير', 'error');
            return;
        }

        const rows = Array.isArray(exportResult.rows) ? exportResult.rows : [];
        const totalAmount = Number(exportResult.totalAmount) || rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        const totalCount = Number(exportResult.total) || rows.length;
        const body = buildBody({ rows, totalAmount, totalCount, settings, filters });
        const date = new Date().toISOString().split('T')[0];

        const result = await window.electronAPI.savePettyExpensesPdf({
            defaultName: `كشف_نثريات_الشركة_${date}.pdf`,
            html: buildDocument('كشف نثريات الشركة', body),
            landscape: false
        });

        if (result && result.success) {
            notify('تم حفظ ملف PDF بنجاح', 'success');
        } else if (result && !result.canceled) {
            notify(result.error || 'تعذر حفظ ملف PDF', 'error');
        }
    }

    window.pettyExpensesPdf = {
        exportPdf
    };
})();
