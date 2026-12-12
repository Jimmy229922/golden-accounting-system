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
        .cards.cols-1 { grid-template-columns: minmax(0, 1fr); }
        .cards.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .cards.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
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
        .card-note { font-size: 9px; font-weight: 700; color: #0284c7; margin-top: 2px; }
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
        .section-title.tone-sales-solid { background: #059669; }
        .section-title.tone-payment-solid { background: #dc2626; }
        .section-group { margin-top: 10px; break-inside: avoid; page-break-inside: avoid; }
        .section-group.tone-sales-group .data-table,
        .section-group.tone-sales-group .data-table th { border-color: #059669; }
        .section-group.tone-sales-group .data-table th { background: #059669; }
        .section-group.tone-payment-group .data-table,
        .section-group.tone-payment-group .data-table th { border-color: #dc2626; }
        .section-group.tone-payment-group .data-table th { background: #dc2626; }
        .section-title-badge {
            margin-inline-start: auto;
            padding: 1px 8px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.22);
            font-size: 10.5px;
            font-weight: 800;
            color: #ffffff;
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
        .data-table.is-dense th { font-size: 10px; padding: 6px 5px; }
        .data-table.is-dense td { font-size: 10px; padding: 5px; }
        .data-table tbody tr.zebra td { background: #f8fafc; }
        .data-table td.text-cell { text-align: right; word-break: break-word; }
        .data-table td.idx-cell { color: #64748b; font-weight: 700; }
        .data-table td.date-cell { white-space: nowrap; }
        .data-table td.amount { white-space: nowrap; font-weight: 700; }
        .doc-pill { display: inline-block; padding: 1px 7px; border-radius: 6px; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-weight: 800; font-size: 10px; white-space: nowrap; }
        .type-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 9.5px; font-weight: 800; white-space: nowrap; }
        .type-pill.tone-sales { background: #d1fae5; color: #047857; }
        .type-pill.tone-purchase { background: #fef3c7; color: #b45309; }
        .type-pill.tone-receipt { background: #dbeafe; color: #1d4ed8; }
        .type-pill.tone-payment { background: #fee2e2; color: #b91c1c; }
        .sub-note { font-size: 9px; color: #475569; margin-top: 2px; font-weight: 600; }
        .sub-note.is-accent { color: #0284c7; font-weight: 700; }
        .sub-note.is-positive { color: #047857; font-weight: 700; }
        .sub-note.is-warning { color: #b45309; font-weight: 700; }
        .debit { color: #047857; font-weight: 800; }
        .credit { color: #b91c1c; font-weight: 800; }
        .bal-positive { color: #047857; font-weight: 800; }
        .bal-negative { color: #b91c1c; font-weight: 800; }
        .bal-balance { color: #1e3a8a; font-weight: 800; }
        .totals-row td { background: #0f172a; color: #ffffff; font-weight: 800; font-size: 11px; border-color: #1e293b; }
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
        .closing-bar .value { font-size: 13px; font-weight: 800; }
        .info-grid {
            display: grid;
            gap: 7px 10px;
            padding: 9px 10px;
            border: 1px solid #cbd5e1;
            border-top: 0;
            background: #ffffff;
        }
        .info-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .info-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .info-item {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 10px;
            padding: 6px 9px;
            border-radius: 7px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
        }
        .info-item.is-highlight { background: #eef2ff; border-color: #c7d2fe; }
        .info-item.is-span-2 { grid-column: span 2; }
        .info-label { font-size: 10px; font-weight: 700; color: #475569; }
        .info-value { font-size: 11px; font-weight: 800; color: #0f172a; text-align: left; word-break: break-word; }
        .note-box {
            padding: 9px 12px;
            border: 1px solid #cbd5e1;
            border-top: 0;
            background: #f8fafc;
            font-size: 11px;
            font-weight: 600;
            color: #1e293b;
            white-space: pre-wrap;
            word-break: break-word;
        }
        .empty-cell { padding: 12px !important; color: #64748b; font-weight: 700; }
    `;

    function resolveAssetUrl(relativePath) {
        try {
            return new URL(relativePath, window.location.href).href;
        } catch (_) {
            return relativePath;
        }
    }

    function resolveFontAwesomeUrl() {
        const existing = document.querySelector('link[href*="fontawesome"]');
        if (existing && existing.href) return existing.href;
        return resolveAssetUrl('../../assets/vendor/fontawesome/css/all.min.css');
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatMoney(value, decimals = 2) {
        const n = Number(value) || 0;
        return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }

    function formatCurrency(value, currency = CUR) {
        return `${formatMoney(value)} ${currency}`;
    }

    function formatQuantity(value) {
        return (Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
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

    function buildHeader({ title, settings, metaItems }) {
        const companyInfo = [settings.companyAddress, settings.companyPhone].filter(Boolean).join(' | ');
        const logo = settings.profileImage
            ? `<img src="${escapeHtml(settings.profileImage)}" alt="logo">`
            : '';

        const items = Array.isArray(metaItems) ? metaItems.slice() : [];
        items.push({ label: 'تاريخ الطباعة', value: new Date().toLocaleDateString('ar-EG') });

        const metaHtml = items
            .filter((item) => item && item.label && item.value !== undefined && item.value !== null && String(item.value).trim() !== '')
            .map((item) => `<span><b>${escapeHtml(item.label)}:</b>${escapeHtml(item.value)}</span>`)
            .join('');

        return `
            <div class="doc-header">
                <div class="doc-logo">${logo}</div>
                <div class="doc-heading">
                    <h1>${escapeHtml(title)}</h1>
                    <div class="doc-company">${escapeHtml(settings.companyName || '')}</div>
                    <div class="doc-company-info">${escapeHtml(companyInfo)}</div>
                    <div class="doc-meta">${metaHtml}</div>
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
<link rel="stylesheet" href="${resolveFontAwesomeUrl()}">
<style>${DOCUMENT_STYLES}</style>
</head>
<body>${bodyHtml}</body>
</html>`;
    }

    function buildCardsHtml(cards) {
        if (!Array.isArray(cards) || !cards.length) return '';
        const colsCount = Math.min(Math.max(cards.length, 1), 5);
        const cardsHtml = cards.map((card) => {
            const tone = card.tone ? `tone-${card.tone}` : 'tone-balance';
            const icon = card.icon || 'fa-file-invoice';
            const noteHtml = card.note ? `<div class="card-note">${escapeHtml(card.note)}</div>` : '';
            return `
                <div class="card ${tone}">
                    <div class="card-icon"><i class="fas ${escapeHtml(icon)}"></i></div>
                    <div>
                        <div class="card-label">${escapeHtml(card.label || '')}</div>
                        <div class="card-value">${escapeHtml(card.value ?? '')}</div>
                        ${noteHtml}
                    </div>
                </div>
            `;
        }).join('');
        return `<div class="cards cols-${colsCount}">${cardsHtml}</div>`;
    }

    function buildSectionHtml(section) {
        const rows = Array.isArray(section.rows) ? section.rows : [];
        const columns = Array.isArray(section.columns) ? section.columns : [];
        const items = Array.isArray(section.items) ? section.items : [];
        const noteText = section.note !== undefined && section.note !== null ? String(section.note).trim() : '';

        let infoGridHtml = '';
        if (items.length) {
            const colsCount = section.infoCols === 3 ? 3 : 2;
            const itemsHtml = items.map((item) => {
                const spanCls = item.span === 2 ? ' is-span-2' : '';
                const highlightCls = item.highlight ? ' is-highlight' : '';
                const valCls = item.cls ? ` ${escapeHtml(item.cls)}` : '';
                return `
                    <div class="info-item${spanCls}${highlightCls}">
                        <span class="info-label">${escapeHtml(item.label || '')}</span>
                        <span class="info-value${valCls}">${escapeHtml(item.value ?? '—')}</span>
                    </div>
                `;
            }).join('');
            infoGridHtml = `<div class="info-grid cols-${colsCount}">${itemsHtml}</div>`;
        }

        let tableHtml = '';
        if (columns.length) {
            const colCount = Math.max(columns.length, 1);
            const headersHtml = columns
                .map((col) => `<th>${escapeHtml(col.header || '')}</th>`)
                .join('');

            const helpers = {
                escapeHtml,
                formatMoney,
                formatCurrency,
                formatQuantity
            };

            const rowsHtml = rows.map((row, idx) => {
                const cellsHtml = columns.map((col) => {
                    const clsAttr = col.cellClass ? ` class="${escapeHtml(col.cellClass)}"` : '';
                    const content = typeof col.render === 'function'
                        ? col.render(row, idx, helpers)
                        : escapeHtml(row?.[col.key] ?? '—');
                    return `<td${clsAttr}>${content}</td>`;
                }).join('');
                return `<tr class="${idx % 2 === 1 ? 'zebra' : ''}">${cellsHtml}</tr>`;
            }).join('');

            let tfootHtml = '';
            if (rows.length && Array.isArray(section.totalsRow) && section.totalsRow.length) {
                const cells = section.totalsRow.map((cell) => {
                    const colspanAttr = cell.colspan > 1 ? ` colspan="${Number(cell.colspan)}"` : '';
                    const clsAttr = cell.cls ? ` class="${escapeHtml(cell.cls)}"` : '';
                    return `<td${colspanAttr}${clsAttr}>${escapeHtml(cell.text ?? '')}</td>`;
                }).join('');
                tfootHtml = `<tfoot><tr class="totals-row">${cells}</tr></tfoot>`;
            }

            const bodyHtml = rows.length
                ? `<tbody>${rowsHtml}</tbody>${tfootHtml}`
                : `<tbody><tr><td colspan="${colCount}" class="empty-cell">${escapeHtml(section.emptyText || 'لا توجد بيانات مسجلة')}</td></tr></tbody>`;

            const denseClass = colCount >= 8 ? ' is-dense' : '';
            tableHtml = `
                <table class="data-table${denseClass}">
                    <thead><tr>${headersHtml}</tr></thead>
                    ${bodyHtml}
                </table>
            `;
        }

        const noteHtml = noteText ? `<div class="note-box">${escapeHtml(noteText)}</div>` : '';

        const toneTitleClass = section.sectionTone ? ` tone-${section.sectionTone}-solid` : '';
        const toneGroupClass = section.sectionTone ? ` tone-${section.sectionTone}-group` : '';
        const badgeHtml = section.badge ? `<span class="section-title-badge">${escapeHtml(section.badge)}</span>` : '';

        return `
            <div class="section-group${toneGroupClass}">
                <div class="section-title${toneTitleClass}"><i class="fas ${escapeHtml(section.sectionIcon || 'fa-list-alt')}"></i> ${escapeHtml(section.sectionTitle || '')}${badgeHtml}</div>
                ${infoGridHtml}
                ${tableHtml}
                ${noteHtml}
            </div>
        `;
    }

    function buildBody(config, settings) {
        const sectionsHtml = Array.isArray(config.sections) && config.sections.length
            ? config.sections.map((section) => buildSectionHtml(section)).join('')
            : buildSectionHtml({
                sectionTitle: config.sectionTitle || config.title || '',
                sectionIcon: config.sectionIcon || 'fa-list-alt',
                sectionTone: config.sectionTone || '',
                items: config.items,
                infoCols: config.infoCols,
                note: config.note,
                columns: config.columns,
                rows: config.rows,
                totalsRow: config.totalsRow,
                emptyText: config.emptyText
            });

        let closingBarHtml = '';
        if (Array.isArray(config.closingItems) && config.closingItems.length) {
            const itemsHtml = config.closingItems.map((item) => {
                const icon = item.icon ? `<i class="fas ${escapeHtml(item.icon)}"></i> ` : '';
                const valCls = item.cls ? ` ${escapeHtml(item.cls)}` : ' bal-balance';
                return `<span><span class="label">${icon}${escapeHtml(item.label || '')}: </span><span class="value${valCls}">${escapeHtml(item.value ?? '')}</span></span>`;
            }).join('');
            closingBarHtml = `<div class="closing-bar">${itemsHtml}</div>`;
        }

        return `
            ${buildHeader({ title: config.title || '', settings, metaItems: config.metaItems })}
            ${buildCardsHtml(config.cards)}
            ${sectionsHtml}
            ${closingBarHtml}
        `;
    }

    const previewControllers = new Map();

    async function prepareDocument(config = {}) {
        const settings = await loadCompanySettings();
        const title = config.title || 'تقرير';
        const body = buildBody(config, settings);
        const date = new Date().toISOString().split('T')[0];

        return {
            title,
            defaultName: config.defaultName || `Report_${date}.pdf`,
            html: buildDocument(title, body),
            landscape: Boolean(config.landscape)
        };
    }

    async function exportTablePdf(config = {}) {
        const notify = typeof config.notify === 'function' ? config.notify : () => {};
        if (typeof config.savePdf !== 'function') {
            notify('تعذر العثور على قناة حفظ PDF', 'error');
            return;
        }

        const doc = await prepareDocument(config);
        const result = await config.savePdf({
            defaultName: doc.defaultName,
            html: doc.html,
            landscape: doc.landscape
        });

        if (result && result.success) {
            notify('تم حفظ ملف PDF بنجاح', 'success');
        } else if (result && !result.canceled) {
            notify(result.error || 'تعذر حفظ ملف PDF', 'error');
        }
    }

    async function printTableDocument(config = {}) {
        const notify = typeof config.notify === 'function' ? config.notify : () => {};
        if (!window.invoicePrintDocument || typeof window.invoicePrintDocument.createPreviewController !== 'function') {
            notify('تعذر تحميل نافذة معاينة الطباعة', 'error');
            return;
        }

        const doc = await prepareDocument(config);
        const storageKey = config.printerStorageKey || 'golden_report_printer_v1';
        let controller = previewControllers.get(storageKey);
        if (!controller) {
            controller = window.invoicePrintDocument.createPreviewController({ storageKey });
            previewControllers.set(storageKey, controller);
        }

        await controller.open(doc.html, {
            title: config.previewTitle || doc.title,
            landscape: doc.landscape,
            successMessage: config.printSuccessMessage || 'تم إرسال المستند للطابعة',
            errorMessage: config.printErrorMessage || 'تعذر طباعة المستند'
        });
    }

    async function exportPettyCategoryPdf(options = {}) {
        const notify = typeof options.notify === 'function' ? options.notify : () => {};
        const filters = options.filters || {};

        if (typeof options.fetchRows !== 'function') {
            notify('تعذر تحميل البيانات للتصدير', 'error');
            return;
        }

        const exportResult = await options.fetchRows({
            ...filters,
            page: 1,
            pageSize: 100000
        });

        if (!exportResult || !exportResult.success) {
            notify((exportResult && exportResult.error) || 'تعذر تحميل البيانات للتصدير', 'error');
            return;
        }

        const rows = Array.isArray(exportResult.rows) ? exportResult.rows : [];
        const totalAmount = Number(exportResult.totalAmount) || rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        const totalCount = Number(exportResult.total) || rows.length;

        const metaItems = [
            { label: 'الفترة', value: buildPeriodText(filters.startDate, filters.endDate) }
        ];
        if (filters.statement) {
            metaItems.push({ label: 'البيان', value: filters.statement });
        }
        if (filters.amount) {
            metaItems.push({ label: 'المبلغ', value: filters.amount });
        }

        const columns = [
            { header: '#', cellClass: 'idx-cell', render: (_row, idx) => String(idx + 1) },
            { header: 'رقم المستند', render: (row) => `<span class="doc-pill">${escapeHtml(row.document_number || '—')}</span>` },
            { header: 'التاريخ', cellClass: 'date-cell', render: (row) => escapeHtml(row.expense_date || '') }
        ];

        if (options.includeInvoiceNumber) {
            columns.push({
                header: 'رقم الفاتورة',
                render: (row) => escapeHtml(String(row.invoice_number || '').trim() || '—')
            });
        }

        columns.push(
            { header: 'البيان', cellClass: 'text-cell', render: (row) => escapeHtml(row.statement || '—') },
            { header: 'الملاحظة', cellClass: 'text-cell', render: (row) => escapeHtml(row.notes || '—') },
            { header: 'المبلغ', cellClass: 'amount credit', render: (row) => escapeHtml(formatCurrency(row.amount)) }
        );

        const date = new Date().toISOString().split('T')[0];
        const prefix = options.filePrefix || 'كشف';

        await exportTablePdf({
            title: options.title || 'كشف',
            sectionTitle: options.title || 'كشف',
            defaultName: `${prefix}_${date}.pdf`,
            landscape: false,
            metaItems,
            cards: [
                {
                    label: options.totalLabel || 'الإجمالي',
                    value: formatCurrency(totalAmount),
                    icon: 'fa-money-bill-wave',
                    tone: 'payment'
                },
                {
                    label: 'عدد المستندات',
                    value: (Number(totalCount) || 0).toLocaleString('en-US'),
                    icon: 'fa-file-invoice',
                    tone: 'balance'
                }
            ],
            columns,
            rows,
            emptyText: options.emptyText || 'لا توجد سجلات مسجلة',
            totalsRow: [
                { text: `الإجماليات (${(Number(totalCount) || 0).toLocaleString('en-US')} مستند)`, colspan: columns.length - 1 },
                { text: formatCurrency(totalAmount), cls: 'closing' }
            ],
            closingItems: [
                {
                    label: options.totalLabel || 'الإجمالي',
                    value: formatCurrency(totalAmount),
                    icon: 'fa-money-bill-wave',
                    cls: 'bal-negative'
                }
            ],
            savePdf: options.savePdf,
            notify
        });
    }

    window.tablePdfExport = {
        escapeHtml,
        formatMoney,
        formatCurrency,
        formatQuantity,
        buildPeriodText,
        buildDocument,
        prepareDocument,
        exportTablePdf,
        printTableDocument,
        exportPettyCategoryPdf
    };
})();
