let currentVoucherRecord = null;

function openVoucherModalShell() {
    if (!voucherModalEl) return;
    currentVoucherRecord = null;
    voucherModalEl.classList.add('is-open');
    voucherModalEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
}

function closeVoucherModal() {
    if (!voucherModalEl) return;
    voucherModalEl.classList.remove('is-open');
    voucherModalEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
}

function renderVoucherModalLoading() {
    if (!voucherModalBodyEl) return;
    voucherModalBodyEl.innerHTML = `
        <div class="voucher-modal-loading">
            <i class="fas fa-spinner fa-spin"></i>
            <span>${t('reports.loading', 'جارٍ تحميل البيانات...')}</span>
        </div>
    `;
}

function renderVoucherModalError(message) {
    if (!voucherModalBodyEl) return;
    voucherModalBodyEl.innerHTML = `
        <div class="voucher-modal-error">
            <i class="fas fa-triangle-exclamation"></i>
            <span>${escapeHtml(message || t('reports.loadError', 'حدث خطأ أثناء تحميل البيانات'))}</span>
        </div>
    `;
}

function renderVoucherModalContent(reportType, transaction, entity) {
    if (!voucherModalBodyEl) return;

    const isReceipt = reportType === 'receipt';
    const typeLabel = isReceipt
        ? t('reports.receiptType', 'سندات تحصيل')
        : t('reports.paymentType', 'سندات سداد');
    const typeClass = isReceipt ? 'voucher-type-receipt' : 'voucher-type-payment';
    const typeIcon = isReceipt ? 'fa-hand-holding-usd' : 'fa-money-bill-wave';
    const entityLabel = isReceipt
        ? t('reports.modal.customer', 'العميل')
        : t('reports.modal.supplier', 'المورد');
    const entityName = escapeHtml(entity?.name || transaction.customer_name || '-');
    const entityPhone = escapeHtml(entity?.phone || '-');
    const entityAddress = escapeHtml(entity?.address || '-');
    const notesText = escapeHtml(transaction.description || t('reports.modal.noNotes', 'لا توجد ملاحظات'));
    const voucherNumber = escapeHtml(transaction.voucher_number || '-');
    const voucherNumberCell = window.renderDocNumberCell
        ? window.renderDocNumberCell(transaction.voucher_number, { numberTag: 'span' })
        : voucherNumber;
    const dateText = formatDateTimeForUi(transaction.transaction_date);
    const amountText = formatCurrency(transaction.amount);

    voucherModalBodyEl.innerHTML = `
        <div class="voucher-modal-summary ${typeClass}">
            <span class="voucher-type-pill">
                <i class="fas ${typeIcon}"></i>
                ${typeLabel}
            </span>
            <strong>${t('reports.tableHeaders.invoiceNumber', 'رقم الفاتورة')}:</strong>
            ${voucherNumberCell}
        </div>

        <div class="voucher-modal-grid">
            <div class="voucher-metric">
                <span>${t('reports.tableHeaders.amount', 'المبلغ')}</span>
                <strong>${amountText}</strong>
            </div>
            <div class="voucher-metric">
                <span>${t('reports.tableHeaders.date', 'التاريخ')}</span>
                <strong>${dateText}</strong>
            </div>
            <div class="voucher-metric">
                <span>${t('reports.modal.transactionId', 'رقم العملية')}</span>
                <strong>#${escapeHtml(transaction.id)}</strong>
            </div>
        </div>

        <div class="voucher-entity-card">
            <h4><i class="fas fa-user"></i> ${entityLabel}</h4>
            <div class="voucher-entity-row">
                <span>${entityLabel}</span>
                <strong>${entityName}</strong>
            </div>
            <div class="voucher-entity-row">
                <span>${t('reports.modal.phone', 'الهاتف')}</span>
                <strong>${entityPhone}</strong>
            </div>
            <div class="voucher-entity-row">
                <span>${t('reports.modal.address', 'العنوان')}</span>
                <strong>${entityAddress}</strong>
            </div>
        </div>

        <div class="voucher-notes-card">
            <h4><i class="fas fa-sticky-note"></i> ${t('reports.modal.notes', 'البيان')}</h4>
            <p>${notesText}</p>
            <div style="margin-top:10px;"><span class="ta-slot" data-ta-tx-id="${transaction.id}" data-ta-voucher="${voucherNumber}"></span></div>
        </div>
    `;
}

async function openVoucherModal(reportId, reportType) {
    if (reportType !== 'receipt' && reportType !== 'payment') return;

    openVoucherModalShell();
    renderVoucherModalLoading();

    if (voucherModalTitleEl) {
        voucherModalTitleEl.textContent = reportType === 'receipt'
            ? t('reports.modal.receiptPreviewTitle', 'معاينة سند التحصيل')
            : t('reports.modal.paymentPreviewTitle', 'معاينة سند السداد');
    }

    if (voucherModalSubtitleEl) {
        voucherModalSubtitleEl.textContent = `${t('reports.modal.transactionId', 'رقم العملية')}: #${reportId}`;
    }

    try {
        const transactions = await window.electronAPI.getTreasuryTransactions();
        const expectedType = reportType === 'receipt' ? 'income' : 'expense';
        const transaction = Array.isArray(transactions)
            ? transactions.find((item) => Number(item.id) === Number(reportId) && item.type === expectedType)
            : null;

        if (!transaction) {
            renderVoucherModalError(t('reports.modal.notFound', 'تعذر العثور على السند المطلوب.'));
            return;
        }

        const entity = allCustomers.find((customer) => Number(customer.id) === Number(transaction.customer_id));
        if (voucherModalSubtitleEl) {
            voucherModalSubtitleEl.textContent = `${t('reports.tableHeaders.invoiceNumber', 'رقم الفاتورة')}: ${transaction.voucher_number || '-'}`;
        }
        currentVoucherRecord = { reportType, transaction, entity };
        renderVoucherModalContent(reportType, transaction, entity);
        window.treasuryAttachmentsViewer?.hydrateSlots?.(voucherModalBodyEl);
    } catch (error) {
        console.error(error);
        renderVoucherModalError(t('reports.modal.loadError', 'تعذر تحميل بيانات السند.'));
    }
}

function showVoucherNotify(message, type = 'info') {
    if (window.toast && typeof window.toast[type] === 'function') {
        window.toast[type](message);
    } else if (typeof window.showToast === 'function') {
        window.showToast(message, type);
    }
    if (typeof setStatus === 'function') {
        setStatus(message, type);
    }
}

function buildVoucherDocConfig() {
    const exporter = window.tablePdfExport;
    if (!exporter || !currentVoucherRecord) {
        showVoucherNotify(t('reports.modal.loadError', 'تعذر تحميل بيانات السند.'), 'error');
        return null;
    }

    const { reportType, transaction, entity } = currentVoucherRecord;
    const isReceipt = reportType === 'receipt';
    const typeLabel = isReceipt
        ? t('reports.receiptType', 'سندات تحصيل')
        : t('reports.paymentType', 'سندات سداد');
    const entityLabel = isReceipt
        ? t('reports.modal.customer', 'العميل')
        : t('reports.modal.supplier', 'المورد');
    const entityName = entity?.name || transaction.customer_name || '-';
    const entityPhone = entity?.phone || '-';
    const entityAddress = entity?.address || '-';
    const notesText = transaction.description || t('reports.modal.noNotes', 'لا توجد ملاحظات');
    const voucherNumber = String(transaction.voucher_number || transaction.id || '-');
    const dateText = formatDateTimeForUi(transaction.transaction_date);
    const title = isReceipt
        ? t('reports.receiptVoucherTitle', 'سند تحصيل')
        : t('reports.paymentVoucherTitle', 'سند سداد');

    return {
        title,
        defaultName: `سند_${isReceipt ? 'تحصيل' : 'سداد'}_${voucherNumber}.pdf`,
        landscape: false,
        metaItems: [
            { label: t('reports.tableHeaders.invoiceNumber', 'رقم الفاتورة'), value: voucherNumber },
            { label: t('reports.tableHeaders.date', 'التاريخ'), value: dateText },
            { label: t('reports.modal.transactionId', 'رقم العملية'), value: `#${transaction.id}` }
        ],
        cards: [
            {
                label: t('reports.tableHeaders.amount', 'المبلغ'),
                value: formatCurrency(transaction.amount),
                icon: isReceipt ? 'fa-hand-holding-usd' : 'fa-money-bill-wave',
                tone: isReceipt ? 'receipt' : 'payment'
            },
            {
                label: t('reports.invoiceType', 'نوع السند'),
                value: typeLabel,
                icon: isReceipt ? 'fa-arrow-down' : 'fa-arrow-up',
                tone: isReceipt ? 'sales' : 'purchase'
            },
            {
                label: entityLabel,
                value: entityName,
                icon: 'fa-user',
                tone: 'balance'
            }
        ],
        sections: [
            {
                sectionTitle: entityLabel,
                sectionIcon: 'fa-user',
                sectionTone: isReceipt ? 'sales' : 'payment',
                items: [
                    { label: entityLabel, value: entityName, highlight: true },
                    { label: t('reports.modal.phone', 'الهاتف'), value: entityPhone },
                    { label: t('reports.modal.address', 'العنوان'), value: entityAddress, span: 2 }
                ]
            },
            {
                sectionTitle: t('reports.modal.notes', 'البيان'),
                sectionIcon: 'fa-sticky-note',
                note: notesText
            }
        ],
        closingItems: [
            {
                label: t('reports.tableHeaders.amount', 'المبلغ'),
                value: formatCurrency(transaction.amount),
                icon: 'fa-money-bill-wave',
                cls: isReceipt ? 'bal-positive' : 'bal-negative'
            }
        ],
        savePdf: (payload) => window.electronAPI.saveGeneralReportsPdf(payload),
        notify: showVoucherNotify
    };
}

async function printVoucherFromModal() {
    const config = buildVoucherDocConfig();
    if (!config) return;
    await window.tablePdfExport.printTableDocument(config);
}

async function exportVoucherPdfFromModal() {
    const config = buildVoucherDocConfig();
    if (!config) return;
    await window.tablePdfExport.exportTablePdf(config);
}
