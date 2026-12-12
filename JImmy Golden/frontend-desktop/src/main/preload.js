const { contextBridge, ipcRenderer } = require('electron');

const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:4000').replace(/\/+$/, '');
const isDev = process.env.NODE_ENV === 'development' || Boolean(process.defaultApp);
const USE_REMOTE_BACKEND = isDev && String(process.env.USE_REMOTE_BACKEND || 'false').toLowerCase() === 'true';
const BACKEND_RPC_TOKEN = process.env.BACKEND_RPC_TOKEN || '';
const ipcRendererInvoke = ipcRenderer.invoke.bind(ipcRenderer);

async function invokeRemoteChannel(channel, args) {
    try {
        const headers = {
            'Content-Type': 'application/json'
        };

        if (BACKEND_RPC_TOKEN) {
            headers['x-api-token'] = BACKEND_RPC_TOKEN;
        }

        const response = await fetch(`${BACKEND_URL}/api/rpc/${encodeURIComponent(channel)}`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ args })
        });

        const payload = await response.json().catch(() => ({
            ok: false,
            error: 'Invalid backend response'
        }));

        if (!response.ok || !payload.ok) {
            return {
                success: false,
                error: payload.error || `Backend request failed (${response.status})`
            };
        }

        return payload.result;
    } catch (error) {
        return {
            success: false,
            error: error.message || 'Backend request failed'
        };
    }
}

function invokeChannel(channel, ...args) {
    if (!USE_REMOTE_BACKEND) {
        return ipcRendererInvoke(channel, ...args);
    }

    return invokeRemoteChannel(channel, args);
}

contextBridge.exposeInMainWorld('electronAPI', {
    // Backend integration
    checkBackendHealth: () => invokeChannel('backend-health-check'),

    // Units API
    getUnits: () => invokeChannel('get-units'),
    addUnit: (name) => invokeChannel('add-unit', name),
    updateUnit: (unit) => invokeChannel('update-unit', unit),
    deleteUnit: (id) => invokeChannel('delete-unit', id),

    // Items API
    getItems: () => invokeChannel('get-items'),
    getItemStockDetails: (id) => invokeChannel('get-item-stock-details', id),
    getItemMovements: (id) => invokeChannel('get-item-movements', id),
    addItem: (item) => invokeChannel('add-item', item),
    updateItem: (item) => invokeChannel('update-item', item),
    deleteItem: (id) => invokeChannel('delete-item', id),

    // Warehouses & Opening Balance
    getWarehouses: () => invokeChannel('get-warehouses'),
    getOpeningBalances: () => invokeChannel('get-opening-balances'),
    saveOpeningBalances: (entries) => invokeChannel('save-opening-balances', { entries }),
    addOpeningBalance: (entry) => invokeChannel('add-opening-balance', entry),
    updateOpeningBalance: (entry) => invokeChannel('update-opening-balance', entry),
    deleteOpeningBalance: (id) => invokeChannel('delete-opening-balance', id),

    // Customers API
    getCustomers: () => invokeChannel('get-customers'),
    getDebtorCreditorReport: (filters) => invokeChannel('get-debtor-creditor-report', filters),
    addCustomer: (customer) => invokeChannel('add-customer', customer),
    updateCustomer: (customer) => invokeChannel('update-customer', customer),
    deleteCustomer: (id) => invokeChannel('delete-customer', id),

    // Purchase Invoices API
    getPurchaseInvoices: () => invokeChannel('get-purchase-invoices'),
    savePurchaseInvoice: (data) => invokeChannel('save-purchase-invoice', data),

    // Sales Invoices API
    getSalesInvoices: () => invokeChannel('get-sales-invoices'),
    saveSalesInvoice: (data) => invokeChannel('save-sales-invoice', data),
    getSalesShiftClosePreview: () => invokeChannel('get-sales-shift-close-preview'),
    createSalesShiftClosing: (data) => invokeChannel('create-sales-shift-closing', data),
    getSalesShiftClosings: (params = {}) => invokeChannel('get-sales-shift-closings', params),
    updateSalesShiftClosing: (data) => invokeChannel('update-sales-shift-closing', data),
    deleteSalesShiftClosing: (id) => invokeChannel('delete-sales-shift-closing', id),

    // Treasury API
    getTreasuryBalance: () => invokeChannel('get-treasury-balance'),
    getTreasuryTransactions: (params) => invokeChannel('get-treasury-transactions', params),
    getNextTreasuryVoucherNumber: (type) => invokeChannel('get-next-treasury-voucher-number', type),
    addTreasuryTransaction: (data) => invokeChannel('add-treasury-transaction', data),
    updateTreasuryTransaction: (data) => invokeChannel('update-treasury-transaction', data),
    deleteTreasuryTransaction: (id) => invokeChannel('delete-treasury-transaction', id),
    searchTreasuryByVoucher: (voucherNumber) => invokeChannel('search-treasury-by-voucher', voucherNumber),
    getTreasuryAttachments: (transactionId) => invokeChannel('get-treasury-attachments', transactionId),
    getTreasuryAttachmentCounts: (transactionIds) => invokeChannel('get-treasury-attachment-counts', transactionIds),
    saveTreasuryAttachments: (payload) => invokeChannel('save-treasury-attachments', payload),
    readTreasuryAttachment: (attachmentId) => invokeChannel('read-treasury-attachment', attachmentId),
    openTreasuryAttachmentExternal: (attachmentId) => invokeChannel('open-treasury-attachment-external', attachmentId),
    deleteTreasuryAttachment: (attachmentId) => invokeChannel('delete-treasury-attachment', attachmentId),

    // Petty Expenses API
    getNextPettyExpenseNumber: () => invokeChannel('get-next-petty-expense-number'),
    getPettyExpenses: (params = {}) => invokeChannel('get-petty-expenses', params),
    savePettyExpense: (data) => invokeChannel('save-petty-expense', data),
    updatePettyExpense: (data) => invokeChannel('update-petty-expense', data),
    deletePettyExpense: (id) => invokeChannel('delete-petty-expense', id),
    savePettyExpensesPdf: (options) => invokeChannel('save-petty-expenses-pdf', options),
    getNextFactoryPettyExpenseNumber: () => invokeChannel('get-next-factory-petty-expense-number'),
    getFactoryPettyExpenses: (params = {}) => invokeChannel('get-factory-petty-expenses', params),
    saveFactoryPettyExpense: (data) => invokeChannel('save-factory-petty-expense', data),
    updateFactoryPettyExpense: (data) => invokeChannel('update-factory-petty-expense', data),
    deleteFactoryPettyExpense: (id) => invokeChannel('delete-factory-petty-expense', id),
    saveFactoryPettyExpensesPdf: (options) => invokeChannel('save-factory-petty-expenses-pdf', options),
    getNextExternalWorkShipmentNumber: () => invokeChannel('get-next-external-work-shipment-number'),
    getExternalWorkShipments: (params = {}) => invokeChannel('get-external-work-shipments', params),
    getExternalWorkShipmentById: (id) => invokeChannel('get-external-work-shipment-by-id', id),
    saveExternalWorkShipment: (data) => invokeChannel('save-external-work-shipment', data),
    updateExternalWorkShipment: (data) => invokeChannel('update-external-work-shipment', data),
    deleteExternalWorkShipment: (id) => invokeChannel('delete-external-work-shipment', id),
    getExternalWorkShipmentProfitability: (id) => invokeChannel('get-external-work-shipment-profitability', id),
    saveExternalWorkShipmentsPdf: (options) => invokeChannel('save-external-work-shipments-pdf', options),
    getNextExternalWorkSaleNumber: () => invokeChannel('get-next-external-work-sale-number'),
    getExternalWorkAvailableShipments: (params = {}) => invokeChannel('get-external-work-available-shipments', params),
    getExternalWorkSales: (params = {}) => invokeChannel('get-external-work-sales', params),
    getExternalWorkSaleById: (id) => invokeChannel('get-external-work-sale-by-id', id),
    saveExternalWorkSale: (data) => invokeChannel('save-external-work-sale', data),
    updateExternalWorkSale: (data) => invokeChannel('update-external-work-sale', data),
    deleteExternalWorkSale: (id) => invokeChannel('delete-external-work-sale', id),
    saveExternalWorkSalesPdf: (options) => invokeChannel('save-external-work-sales-pdf', options),
    getNextBagsExpenseNumber: () => invokeChannel('get-next-bags-expense-number'),
    getBagsExpenses: (params = {}) => invokeChannel('get-bags-expenses', params),
    saveBagsExpense: (data) => invokeChannel('save-bags-expense', data),
    updateBagsExpense: (data) => invokeChannel('update-bags-expense', data),
    deleteBagsExpense: (id) => invokeChannel('delete-bags-expense', id),
    saveBagsExpensesPdf: (options) => invokeChannel('save-bags-expenses-pdf', options),
    getNextInspectionExpenseNumber: () => invokeChannel('get-next-inspection-expense-number'),
    getInspectionExpenses: (params = {}) => invokeChannel('get-inspection-expenses', params),
    saveInspectionExpense: (data) => invokeChannel('save-inspection-expense', data),
    updateInspectionExpense: (data) => invokeChannel('update-inspection-expense', data),
    deleteInspectionExpense: (id) => invokeChannel('delete-inspection-expense', id),
    saveInspectionExpensesPdf: (options) => invokeChannel('save-inspection-expenses-pdf', options),
    getNextShippingClearanceExpenseNumber: () => invokeChannel('get-next-shipping-clearance-expense-number'),
    getShippingClearanceExpenses: (params = {}) => invokeChannel('get-shipping-clearance-expenses', params),
    saveShippingClearanceExpense: (data) => invokeChannel('save-shipping-clearance-expense', data),
    updateShippingClearanceExpense: (data) => invokeChannel('update-shipping-clearance-expense', data),
    deleteShippingClearanceExpense: (id) => invokeChannel('delete-shipping-clearance-expense', id),
    saveShippingClearanceExpensesPdf: (options) => invokeChannel('save-shipping-clearance-expenses-pdf', options),
    getNextOperationExpenseNumber: () => invokeChannel('get-next-operation-expense-number'),
    getOperationExpenses: (params = {}) => invokeChannel('get-operation-expenses', params),
    saveOperationExpense: (data) => invokeChannel('save-operation-expense', data),
    updateOperationExpense: (data) => invokeChannel('update-operation-expense', data),
    deleteOperationExpense: (id) => invokeChannel('delete-operation-expense', id),
    saveOperationExpensesPdf: (options) => invokeChannel('save-operation-expenses-pdf', options),
    getNextUnderCollectionNumber: () => invokeChannel('get-next-under-collection-number'),
    getUnderCollectionRecords: (params = {}) => invokeChannel('get-under-collection-records', params),
    saveUnderCollectionRecord: (data) => invokeChannel('save-under-collection-record', data),
    updateUnderCollectionRecord: (data) => invokeChannel('update-under-collection-record', data),
    updateUnderCollectionCollected: (data) => invokeChannel('update-under-collection-collected', data),
    deleteUnderCollectionRecord: (id) => invokeChannel('delete-under-collection-record', id),
    saveUnderCollectionPdf: (options) => invokeChannel('save-under-collection-pdf', options),
    getNextRemainingUnderCollectionNumber: () => invokeChannel('get-next-remaining-under-collection-number'),
    getRemainingUnderCollectionRecords: (params = {}) => invokeChannel('get-remaining-under-collection-records', params),
    saveRemainingUnderCollectionRecord: (data) => invokeChannel('save-remaining-under-collection-record', data),
    updateRemainingUnderCollectionRecord: (data) => invokeChannel('update-remaining-under-collection-record', data),
    updateRemainingUnderCollectionCollected: (data) => invokeChannel('update-remaining-under-collection-collected', data),
    deleteRemainingUnderCollectionRecord: (id) => invokeChannel('delete-remaining-under-collection-record', id),
    saveRemainingUnderCollectionPdf: (options) => invokeChannel('save-remaining-under-collection-pdf', options),
    getNextExportRevenueNumber: () => invokeChannel('get-next-export-revenue-number'),
    getExportRevenues: (params = {}) => invokeChannel('get-export-revenues', params),
    saveExportRevenue: (data) => invokeChannel('save-export-revenue', data),
    updateExportRevenue: (data) => invokeChannel('update-export-revenue', data),
    deleteExportRevenue: (id) => invokeChannel('delete-export-revenue', id),
    saveExportRevenuesPdf: (options) => invokeChannel('save-export-revenues-pdf', options),
    getUnderCollectionInvoiceDetails: (params = {}) => invokeChannel('get-under-collection-invoice-details', params),
    getUnderCollectionInvoicesForExport: () => invokeChannel('get-under-collection-invoices-for-export'),
    getNextLocalSaleNumber: () => invokeChannel('get-next-local-sale-number'),
    getLocalSales: (params = {}) => invokeChannel('get-local-sales', params),
    saveLocalSale: (data) => invokeChannel('save-local-sale', data),
    updateLocalSale: (data) => invokeChannel('update-local-sale', data),
    deleteLocalSale: (id) => invokeChannel('delete-local-sale', id),
    saveLocalSalesPdf: (options) => invokeChannel('save-local-sales-pdf', options),

    // Workers Management API
    getWorkersManagementWeek: (params = {}) => invokeChannel('get-workers-management-week', params),
    getWorkersManagementWeeks: () => invokeChannel('get-workers-management-weeks'),
    saveWorker: (data) => invokeChannel('save-worker', data),
    updateWorker: (data) => invokeChannel('update-worker', data),
    archiveWorker: (id) => invokeChannel('archive-worker', id),
    restoreWorker: (id) => invokeChannel('restore-worker', id),
    saveWorkersWeekAttendance: (data) => invokeChannel('save-workers-week-attendance', data),
    getWorkersWeekTransferSummary: (data) => invokeChannel('get-workers-week-transfer-summary', data),
    moveWorkersWeekData: (data) => invokeChannel('move-workers-week-data', data),
    saveWorkersPdf: (options) => invokeChannel('save-workers-pdf', options),
    saveWorkerAdvance: (data) => invokeChannel('save-worker-advance', data),
    updateWorkerAdvance: (data) => invokeChannel('update-worker-advance', data),
    deleteWorkerAdvance: (id) => invokeChannel('delete-worker-advance', id),
    saveWorkerAdvanceDeduction: (data) => invokeChannel('save-worker-advance-deduction', data),

    // Inventory API
    getItemTransactions: (itemId, startDate = null, endDate = null) => invokeChannel('get-item-transactions', { itemId, startDate, endDate }),
    getItemLedger: (itemId, startDate = null, endDate = null) => invokeChannel('get-item-ledger', { itemId, startDate, endDate }),
    getDamagedStockEntries: (filters = {}) => invokeChannel('get-damaged-stock-entries', filters),
    addDamagedStockEntry: (data) => invokeChannel('add-damaged-stock-entry', data),
    updateDamagedStockEntry: (data) => invokeChannel('update-damaged-stock-entry', data),
    deleteDamagedStockEntry: (id) => invokeChannel('delete-damaged-stock-entry', id),

    // Dashboard API
    getDashboardStats: (filters = {}) => invokeChannel('get-dashboard-stats', filters),
    triggerManualSync: (options) => ipcRenderer.invoke('trigger-manual-sync', options),
    sendSyncDiagnosticReport: () => ipcRenderer.invoke('send-sync-diagnostic-report'),
    onCloudSyncStatus: (callback) => {
        if (typeof callback !== 'function') return () => {};
        const listener = (_event, payload) => callback(payload || {});
        ipcRenderer.on('cloud-sync-status', listener);
        return () => ipcRenderer.removeListener('cloud-sync-status', listener);
    },

    // Helper API
    getNextInvoiceNumber: (type) => invokeChannel('get-next-invoice-number', type),

    // Reports API
    getAllReports: (filters) => invokeChannel('get-all-reports', filters),
    getDailyFinanceReport: (filters) => invokeChannel('get-daily-finance-report', filters),
    saveDailyFinanceReportPdf: (options) => invokeChannel('save-daily-report-pdf', options),
    getCustomerFullReport: (customerId) => invokeChannel('get-customer-full-report', customerId),
    getCustomerDetailedStatement: (params) => invokeChannel('get-customer-detailed-statement', params),
    getStatementItemDetails: (params) => invokeChannel('get-statement-item-details', params),
    deleteInvoice: (id, type) => invokeChannel('delete-invoice', { id, type }),
    getInvoiceWithDetails: (id, type) => invokeChannel('get-invoice-with-details', { id, type }),
    updateSalesInvoice: (data) => invokeChannel('update-sales-invoice', data),
    updatePurchaseInvoice: (data) => invokeChannel('update-purchase-invoice', data),

    // Settings API
    getSettings: () => invokeChannel('get-settings'),
    saveSettings: (settings) => invokeChannel('save-settings', settings),
    checkInitialOnboarding: () => invokeChannel('check-initial-onboarding'),
    completeInitialOnboarding: (data) => invokeChannel('complete-initial-onboarding', data),
    getAppVersion: () => invokeChannel('get-app-version'),
    getAppUpdateProgressState: () => invokeChannel('get-app-update-progress-state'),
    checkAppUpdate: () => invokeChannel('check-app-update'),
    downloadAppUpdate: () => invokeChannel('download-app-update'),
    onAppUpdateProgress: (callback) => {
        if (USE_REMOTE_BACKEND || typeof callback !== 'function') {
            return () => {};
        }

        const listener = (_event, payload) => callback(payload || {});
        ipcRenderer.on('app-update-download-progress', listener);
        return () => ipcRenderer.removeListener('app-update-download-progress', listener);
    },
    quitAndInstallAppUpdate: (installerPath) => invokeChannel('quit-and-install-app-update', installerPath),
    openAppReleasePage: () => invokeChannel('open-app-release-page'),

    onSplashStatus: (callback) => {
        if (typeof callback !== 'function') return () => {};
        const listener = (_event, payload) => callback(payload || {});
        ipcRenderer.on('splash-status', listener);
        return () => ipcRenderer.removeListener('splash-status', listener);
    },
    onSplashFinish: (callback) => {
        if (typeof callback !== 'function') return () => {};
        const listener = (_event) => callback();
        ipcRenderer.on('splash-finish', listener);
        return () => ipcRenderer.removeListener('splash-finish', listener);
    },

    // Invite Code API
    getMachineId: () => invokeChannel('get-machine-id'),
    checkInviteStatus: () => invokeChannel('get-invite-status'),
    submitInviteCode: (code) => invokeChannel('submit-invite-code', code),
    notifyInviteUnlocked: () => ipcRenderer.send('invite-unlocked'),

    // Auth API
    getAuthStatus: () => invokeChannel('get-auth-status'),
    setupAuthAccount: (payload) => invokeChannel('setup-auth-account', payload),
    loginAuthAccount: (payload) => invokeChannel('login-auth-account', payload),
    getActiveAuthUser: (payload = {}) => invokeChannel('get-active-auth-user', payload),
    getAuthUsers: (payload = {}) => invokeChannel('get-auth-users', payload),
    createAuthUser: (payload) => invokeChannel('create-auth-user', payload),
    setAuthUserActive: (payload) => invokeChannel('set-auth-user-active', payload),
    resetAuthUserPassword: (payload) => invokeChannel('reset-auth-user-password', payload),
    getUserPermissions: (payload) => invokeChannel('get-user-permissions', payload),
    updateUserPermissions: (payload) => invokeChannel('update-user-permissions', payload),
    getMyPermissions: (payload) => invokeChannel('get-my-permissions', payload),
    setAuthSessionToken: (token) => ipcRenderer.send('auth-session-token', token),
    getAuthSessionToken: () => ipcRenderer.invoke('get-auth-session-token'),
    notifyAuthUnlocked: () => ipcRenderer.send('auth-unlocked'),
    getRecoveryChallenge: () => invokeChannel('get-recovery-challenge'),
    verifyRecoveryCode: (payload) => invokeChannel('verify-recovery-code', payload),

    // Backup & Restore API
    backupDatabase: (payload = {}) => invokeChannel('backup-database', payload),
    backupDatabaseToCloud: (payload = {}) => invokeChannel('backup-database-to-cloud', payload),
    getBackupStatusSummary: () => invokeChannel('get-backup-status-summary'),
    setAutoCloudBackupOnQuit: (enabled) => invokeChannel('set-auto-cloud-backup-on-quit', { enabled: Boolean(enabled) }),
    getCloudSyncStatus: () => invokeChannel('get-cloud-sync-status'),
    listCloudBackups: (payload = {}) => invokeChannel('list-cloud-backups', payload),
    restoreDatabaseFromCloud: (payload) => invokeChannel('restore-database-from-cloud', payload),
    restoreDatabase: () => invokeChannel('restore-database'),
    restartApp: () => invokeChannel('restart-app'),
    
    // PDF Export
    saveDebtorCreditorPdf: (options) => invokeChannel('save-debtor-creditor-pdf', options),
    saveCustomerReportPdf: (options) => invokeChannel('save-customer-report-pdf', options),
    saveCustomerSummaryPdf: (options) => invokeChannel('save-customer-summary-pdf', options),
    saveGeneralReportsPdf: (options) => invokeChannel('save-general-reports-pdf', options),
    getPrinters: () => ipcRenderer.invoke('get-printers'),
    printCurrentWindow: (options) => ipcRenderer.invoke('print-current-window', options),
    printInvoiceDocument: (options) => ipcRenderer.invoke('print-invoice-document', options),

    // Summary Statement
    getCustomerSummaryStatement: (params) => invokeChannel('get-customer-summary-statement', params),

    // Invoice Details API (for Global Search)
    getSalesInvoiceDetails: (invoiceId) => invokeChannel('get-sales-invoice-details', invoiceId),
    getPurchaseInvoiceDetails: (invoiceId) => invokeChannel('get-purchase-invoice-details', invoiceId),

    // Client Feature Flags & Runtime Meta
    getClientFeatures: () => invokeChannel('get-client-features'),
    getClientRuntimeMeta: () => invokeChannel('get-client-runtime-meta'),
    pollClientNotices: () => invokeChannel('poll-client-notices'),
    markClientNoticesRead: (noticeIds) => invokeChannel('mark-client-notices-read', noticeIds),
    submitSupportTicket: (payload) => invokeChannel('submit-support-ticket', payload),
    getSmartAlerts: () => invokeChannel('get-smart-alerts'),
    openExternalUrl: (url) => invokeChannel('open-external-url', url),
    chooseBackupFolder: () => invokeChannel('choose-backup-folder'),
    chooseDatabaseFolder: () => invokeChannel('choose-database-folder')
});
