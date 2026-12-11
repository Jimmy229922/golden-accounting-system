const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { db } = require('../db');
const { sanitizeSuggestedFileName } = require('./utils');

let pdfLibModule = null;
function getPdfLib() {
    if (!pdfLibModule) {
        pdfLibModule = require('pdf-lib');
    }
    return pdfLibModule;
}

async function exportPettyHtmlToPdf(event, payload, { dialogTitle, fallbackName, landscape }) {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) {
        return { success: false, error: 'No active window found' };
    }

    const html = typeof payload?.html === 'string' ? payload.html : '';
    if (!html.trim()) {
        return { success: false, error: 'لا يوجد محتوى للتصدير' };
    }

    const date = new Date().toISOString().split('T')[0];
    const defaultName = sanitizeSuggestedFileName(payload?.defaultName || `${fallbackName}_${date}.pdf`);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: dialogTitle,
        defaultPath: path.join(app.getPath('downloads'), defaultName),
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });

    if (canceled || !filePath) {
        return { success: false, canceled: true };
    }

    const tempHtmlPath = path.join(app.getPath('temp'), `petty_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.html`);
    const printWin = new BrowserWindow({
        show: false,
        width: landscape ? 1123 : 794,
        height: landscape ? 794 : 1123,
        webPreferences: { sandbox: true, javascript: false }
    });

    try {
        fs.writeFileSync(tempHtmlPath, html, 'utf8');
        await printWin.loadFile(tempHtmlPath);

        const pdfBuffer = await printWin.webContents.printToPDF({
            printBackground: true,
            pageSize: 'A4',
            landscape: Boolean(landscape),
            preferCSSPageSize: false,
            margins: { top: 0.3, bottom: 0.4, left: 0.3, right: 0.3 }
        });

        const { PDFDocument, StandardFonts, rgb } = getPdfLib();
        const pdfDoc = await PDFDocument.load(pdfBuffer);
        pdfDoc.setTitle(path.basename(filePath, path.extname(filePath)));
        pdfDoc.setCreator('Accounting System');
        pdfDoc.setProducer('Accounting System');

        const pages = pdfDoc.getPages();
        const totalPages = pages.length;
        if (totalPages > 0) {
            const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
            pages.forEach((page, i) => {
                const { width } = page.getSize();
                const text = `${i + 1} / ${totalPages}`;
                const textWidth = font.widthOfTextAtSize(text, 9);
                page.drawText(text, {
                    x: (width - textWidth) / 2,
                    y: 10,
                    size: 9,
                    font,
                    color: rgb(0.45, 0.45, 0.45)
                });
            });
        }

        fs.writeFileSync(filePath, await pdfDoc.save());
        return { success: true, filePath };
    } finally {
        if (!printWin.isDestroyed()) {
            printWin.destroy();
        }
        try { fs.unlinkSync(tempHtmlPath); } catch (_) {}
    }
}

const DEFAULT_PAGE_SIZE = 50;

function roundMoney(value) {
    const clean = typeof value === 'string' ? value.replace(/,/g, '') : value;
    const n = Number(clean) || 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

function getCurrentTreasuryBalance() {
    const income = Number(db.prepare(`
        SELECT COALESCE(SUM(amount), 0) as total 
        FROM treasury_transactions 
        WHERE type = 'income'
          AND COALESCE(related_type, '') NOT IN ('customer_collection_pending', 'customer_collection_shift_close')
    `).get().total || 0);
    const expense = Number(db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM treasury_transactions WHERE type = 'expense'").get().total || 0);
    return roundMoney(income - expense);
}

function getNextDocumentNumber() {
    const row = db.prepare(`
        SELECT document_number
        FROM petty_expenses
        WHERE document_number GLOB 'NTH-[0-9]*'
        ORDER BY CAST(SUBSTR(document_number, 5) AS INTEGER) DESC
        LIMIT 1
    `).get();

    const lastNumber = row ? Number(String(row.document_number).slice(4)) : 0;
    return `NTH-${String((Number.isFinite(lastNumber) ? lastNumber : 0) + 1).padStart(4, '0')}`;
}

function normalizeDate(value) {
    const text = String(value || '').trim();
    return text || new Date().toISOString().slice(0, 10);
}

const CATEGORIES = [
    { id: 'general', prefix: 'petty', title: 'نثريات' },
    { id: 'bags', prefix: 'bags', title: 'شكاير' },
    { id: 'inspection', prefix: 'inspection', title: 'فحص' },
    { id: 'shipping_clearance', prefix: 'shipping-clearance', title: 'تخليص شحن' },
    { id: 'operation', prefix: 'operation', title: 'تشغيل' }
];

function register() {
    CATEGORIES.forEach(({ id: categoryId, prefix, title }) => {
        
        ipcMain.handle(`get-next-${prefix}-expense-number`, () => {
            try {
                return { success: true, documentNumber: getNextDocumentNumber() };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        ipcMain.handle(`get-${prefix}-expenses`, (event, params = {}) => {
            try {
                const pageSize = Math.max(1, Number(params.pageSize) || DEFAULT_PAGE_SIZE);
                const page = Math.max(1, Number(params.page) || 1);
                const offset = (page - 1) * pageSize;
                const where = ['category = @category'];
                const args = { category: categoryId };

                if (params.startDate) {
                    where.push('expense_date >= @startDate');
                    args.startDate = params.startDate;
                }

                if (params.endDate) {
                    where.push('expense_date <= @endDate');
                    args.endDate = params.endDate;
                }

                if (params.statement && String(params.statement).trim()) {
                    where.push('(statement LIKE @statement OR notes LIKE @statement OR document_number LIKE @statement OR invoice_number LIKE @statement)');
                    args.statement = `%${String(params.statement).trim()}%`;
                }

                if (params.amount !== undefined && params.amount !== null && String(params.amount).trim() !== '') {
                    const cleanAmount = typeof params.amount === 'string' ? params.amount.replace(/,/g, '') : params.amount;
                    const parsedAmount = Number(cleanAmount);
                    if (!Number.isNaN(parsedAmount)) {
                        where.push('amount = @amount');
                        args.amount = parsedAmount;
                    }
                }

                const whereSql = `WHERE ${where.join(' AND ')}`;
                const total = db.prepare(`SELECT COUNT(*) as count FROM petty_expenses ${whereSql}`).get(args).count || 0;
                const totalAmount = db.prepare(`SELECT COALESCE(SUM(amount), 0) as totalAmount FROM petty_expenses ${whereSql}`).get(args).totalAmount || 0;
                const rows = db.prepare(`
                    SELECT id, document_number, expense_date, amount, statement, notes, invoice_number, under_collection_id, created_at
                    FROM petty_expenses
                    ${whereSql}
                    ORDER BY expense_date DESC, id DESC
                    LIMIT @limit OFFSET @offset
                `).all({ ...args, limit: pageSize, offset });

                return {
                    success: true,
                    rows,
                    total,
                    totalAmount: roundMoney(totalAmount),
                    page,
                    pageSize,
                    totalPages: Math.max(1, Math.ceil(total / pageSize))
                };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        ipcMain.handle(`save-${prefix}-expense`, (event, data = {}) => {
            try {
                const amount = roundMoney(data.amount);
                const statement = String(data.statement || '').trim();
                const notes = String(data.notes || '').trim();
                const expenseDate = normalizeDate(data.expense_date);

                if (amount <= 0) {
                    return { success: false, error: 'قيمة المصروف غير صحيحة' };
                }

                if (!statement) {
                    return { success: false, error: 'البيان مطلوب' };
                }

                const currentBalance = getCurrentTreasuryBalance();
                if (amount > currentBalance) {
                    return { success: false, error: 'قيمة المصروف أكبر من رصيد الخزينة المتاح' };
                }

                const tx = db.transaction(() => {
                    const documentNumber = getNextDocumentNumber();
                    const invoiceNumber = String(data.invoice_number || '').trim();
                    const expenseInfo = db.prepare(`
                        INSERT INTO petty_expenses (category, document_number, expense_date, amount, statement, notes, invoice_number, under_collection_id)
                        VALUES (@category, @document_number, @expense_date, @amount, @statement, @notes, @invoice_number, @under_collection_id)
                    `).run({
                        category: categoryId,
                        document_number: documentNumber,
                        expense_date: expenseDate,
                        amount,
                        statement,
                        notes,
                        invoice_number: invoiceNumber || null,
                        under_collection_id: data.under_collection_id ? Number(data.under_collection_id) : null
                    });

                    const expenseId = expenseInfo.lastInsertRowid;
                    const treasuryInfo = db.prepare(`
                        INSERT INTO treasury_transactions (type, amount, transaction_date, description, related_invoice_id, related_type)
                        VALUES ('expense', @amount, @transaction_date, @description, @related_invoice_id, NULL)
                    `).run({
                        amount,
                        transaction_date: expenseDate,
                        description: `مصروفات ${title} ${documentNumber} - ${statement}`,
                        related_invoice_id: expenseId
                    });

                    db.prepare('UPDATE petty_expenses SET treasury_transaction_id = ? WHERE id = ?').run(treasuryInfo.lastInsertRowid, expenseId);
                    return { id: expenseId, documentNumber };
                });

                const result = tx();
                return { success: true, ...result };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        ipcMain.handle(`update-${prefix}-expense`, (event, data = {}) => {
            try {
                const expenseId = Number(data.id);
                if (!expenseId) {
                    return { success: false, error: 'معرف المصروف غير صحيح' };
                }

                const amount = roundMoney(data.amount);
                const statement = String(data.statement || '').trim();
                const notes = String(data.notes || '').trim();
                const expenseDate = normalizeDate(data.expense_date);

                if (amount <= 0) {
                    return { success: false, error: 'قيمة المصروف غير صحيحة' };
                }

                if (!statement) {
                    return { success: false, error: 'البيان مطلوب' };
                }

                const existing = db.prepare(`
                    SELECT id, document_number, amount, treasury_transaction_id
                    FROM petty_expenses
                    WHERE id = ? AND category = ?
                `).get(expenseId, categoryId);

                if (!existing) {
                    return { success: false, error: 'لم يتم العثور على مستند المصروف' };
                }

                const currentBalance = getCurrentTreasuryBalance();
                const availableBalance = roundMoney(currentBalance + (Number(existing.amount) || 0));
                if (amount > availableBalance) {
                    return { success: false, error: 'قيمة المصروف أكبر من رصيد الخزينة المتاح' };
                }

                const tx = db.transaction(() => {
                    const invoiceNumber = String(data.invoice_number || '').trim();
                    db.prepare(`
                        UPDATE petty_expenses
                        SET expense_date = @expense_date,
                            amount = @amount,
                            statement = @statement,
                            notes = @notes,
                            invoice_number = @invoice_number
                        WHERE id = @id AND category = @category
                    `).run({
                        id: expenseId,
                        category: categoryId,
                        expense_date: expenseDate,
                        amount,
                        statement,
                        notes,
                        invoice_number: invoiceNumber || null
                    });

                    const description = `مصروفات ${title} ${existing.document_number} - ${statement}`;
                    if (existing.treasury_transaction_id) {
                        db.prepare(`
                            UPDATE treasury_transactions
                            SET amount = @amount,
                                transaction_date = @transaction_date,
                                description = @description
                            WHERE id = @id
                        `).run({
                            id: existing.treasury_transaction_id,
                            amount,
                            transaction_date: expenseDate,
                            description
                        });
                    } else {
                        const treasuryInfo = db.prepare(`
                            INSERT INTO treasury_transactions (type, amount, transaction_date, description, related_invoice_id, related_type)
                            VALUES ('expense', @amount, @transaction_date, @description, @related_invoice_id, NULL)
                        `).run({
                            amount,
                            transaction_date: expenseDate,
                            description,
                            related_invoice_id: expenseId
                        });

                        db.prepare('UPDATE petty_expenses SET treasury_transaction_id = ? WHERE id = ?').run(treasuryInfo.lastInsertRowid, expenseId);
                    }

                    return { id: expenseId, documentNumber: existing.document_number };
                });

                const result = tx();
                return { success: true, ...result };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        ipcMain.handle(`delete-${prefix}-expense`, (event, expenseId) => {
            try {
                const id = Number(expenseId);
                if (!id) {
                    return { success: false, error: 'معرف المصروف غير صحيح' };
                }

                const existing = db.prepare(`
                    SELECT id, treasury_transaction_id, under_collection_id
                    FROM petty_expenses
                    WHERE id = ? AND category = ?
                `).get(id, categoryId);

                if (!existing) {
                    return { success: false, error: 'لم يتم العثور على مستند المصروف' };
                }

                const tx = db.transaction(() => {
                    db.prepare('DELETE FROM petty_expenses WHERE id = ?').run(id);
                    if (existing.treasury_transaction_id) {
                        db.prepare('DELETE FROM treasury_transactions WHERE id = ?').run(existing.treasury_transaction_id);
                    }
                    if (existing.under_collection_id) {
                        db.prepare('UPDATE under_collection_records SET operation_expense_id = NULL WHERE id = ?').run(existing.under_collection_id);
                    }
                    return { id };
                });

                const result = tx();
                return { success: true, ...result };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        ipcMain.handle(`save-${prefix}-expenses-pdf`, async (event, payload = {}) => {
            try {
                if (typeof payload?.html === 'string' && payload.html.trim()) {
                    return await exportPettyHtmlToPdf(event, payload, {
                        dialogTitle: `حفظ ملف مصروفات ${title} PDF`,
                        fallbackName: `${prefix}_Expenses`,
                        landscape: Boolean(payload.landscape)
                    });
                }

                const win = BrowserWindow.fromWebContents(event.sender);
                if (!win) {
                    return { success: false, error: 'No active window found' };
                }

                const date = new Date().toISOString().slice(0, 10);
                const defaultName = String(payload.defaultName || `${prefix}_Expenses_${date}.pdf`).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
                const defaultPath = path.join(app.getPath('documents'), defaultName);
                const { canceled, filePath } = await dialog.showSaveDialog(win, {
                    title: `حفظ ملف مصروفات ${title} PDF`,
                    defaultPath,
                    filters: [{ name: 'PDF', extensions: ['pdf'] }]
                });

                if (canceled || !filePath) {
                    return { success: false, canceled: true };
                }

                const pdfBuffer = await event.sender.printToPDF({
                    printBackground: true,
                    pageSize: 'A4',
                    landscape: true,
                    marginsType: 0,
                    preferCSSPageSize: true
                });

                fs.writeFileSync(filePath, pdfBuffer);
                return { success: true, filePath };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });
    });
}

module.exports = { register };
