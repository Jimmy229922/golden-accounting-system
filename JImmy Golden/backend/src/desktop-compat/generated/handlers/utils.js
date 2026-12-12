const fs = require('fs');
const path = require('path');
const { db } = require('../db');

function sanitizeSuggestedFileName(name) {
    const safe = String(name || '').trim() || 'report.pdf';
    // Remove characters illegal on Windows filenames.
    return safe
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .replace(/\.+$/g, '.')
        .replace(/\s+/g, ' ')
        .trim();
}

const DEFAULT_WAREHOUSE_NAME_FALLBACK = '\u0627\u0644\u0645\u062e\u0632\u0646 \u0627\u0644\u0627\u0641\u062a\u0631\u0627\u0636\u064a';

let defaultWarehouseNameCache = null;
function getDefaultWarehouseName() {
    if (defaultWarehouseNameCache !== null) {
        return defaultWarehouseNameCache;
    }
    try {
        const arPath = path.join(__dirname, '../../renderer/assets/i18n/ar.json');
        const dictionary = JSON.parse(fs.readFileSync(arPath, 'utf8'));
        const value = dictionary?.openingBalance?.defaultWarehouseName;
        if (typeof value === 'string' && value.trim()) {
            defaultWarehouseNameCache = value.trim();
            return defaultWarehouseNameCache;
        }
    } catch (error) {
        console.warn('[i18n] Failed to load default warehouse name from ar.json:', error.message);
    }

    defaultWarehouseNameCache = DEFAULT_WAREHOUSE_NAME_FALLBACK;
    return defaultWarehouseNameCache;
}

function decodeArabicMojibake(value) {
    if (typeof value !== 'string' || !/[\u00D8\u00D9]/.test(value)) {
        return value;
    }

    try {
        const decoded = Buffer.from(value, 'latin1').toString('utf8');
        if (decoded && !decoded.includes('\uFFFD') && /[\u0600-\u06FF]/.test(decoded)) {
            return decoded;
        }
    } catch (error) {
        // Keep original on decode failure
    }

    return value;
}

function repairWarehouseNamesEncoding() {
    try {
        const rows = db.prepare('SELECT id, name FROM warehouses').all();
        const update = db.prepare('UPDATE warehouses SET name = ? WHERE id = ?');
        for (const row of rows) {
            const decoded = decodeArabicMojibake(row.name);
            if (decoded !== row.name) {
                update.run(decoded, row.id);
            }
        }
    } catch (error) {
        // Table may not exist yet; ignore.
    }
}

let pdfLibModule = null;
function getPdfLib() {
    if (!pdfLibModule) {
        pdfLibModule = require('pdf-lib');
    }
    return pdfLibModule;
}

async function exportHtmlToPdf(event, payload, { dialogTitle, fallbackName, landscape } = {}) {
    const { app, BrowserWindow, dialog } = require('electron');
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) {
        return { success: false, error: 'No active window found' };
    }

    const html = typeof payload?.html === 'string' ? payload.html : '';
    if (!html.trim()) {
        return { success: false, error: 'لا يوجد محتوى للتصدير' };
    }

    const date = new Date().toISOString().split('T')[0];
    const defaultName = sanitizeSuggestedFileName(payload?.defaultName || `${fallbackName || 'Report'}_${date}.pdf`);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: dialogTitle || 'حفظ ملف PDF',
        defaultPath: path.join(app.getPath('downloads'), defaultName),
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });

    if (canceled || !filePath) {
        return { success: false, canceled: true };
    }

    const isLandscape = Boolean(landscape);
    const tempHtmlPath = path.join(app.getPath('temp'), `report_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.html`);
    const printWin = new BrowserWindow({
        show: false,
        width: isLandscape ? 1123 : 794,
        height: isLandscape ? 794 : 1123,
        webPreferences: { sandbox: true, javascript: false }
    });

    try {
        fs.writeFileSync(tempHtmlPath, html, 'utf8');
        await printWin.loadFile(tempHtmlPath);

        const pdfBuffer = await printWin.webContents.printToPDF({
            printBackground: true,
            pageSize: 'A4',
            landscape: isLandscape,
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

module.exports = {
    sanitizeSuggestedFileName,
    decodeArabicMojibake,
    repairWarehouseNamesEncoding,
    exportHtmlToPdf,
    get DEFAULT_WAREHOUSE_NAME() {
        return getDefaultWarehouseName();
    }
};
