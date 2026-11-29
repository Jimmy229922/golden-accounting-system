const path = require('path');
const Module = require('module');

const GENERATED_COMPAT_MAIN_DIR = path.resolve(__dirname, '../generated');
const GENERATED_HANDLERS_DIR = path.join(GENERATED_COMPAT_MAIN_DIR, 'handlers');

function isGeneratedCompatModule(parent) {
    return Boolean(
        parent &&
        typeof parent.filename === 'string' &&
        parent.filename.startsWith(GENERATED_COMPAT_MAIN_DIR)
    );
}

const backendWindowManagerModule = {
    openAppFlow: () => Promise.resolve(),
    getMainWindow: () => null,
    markMainWindowClosingForUpdate: () => {}
};

const backendLicenseServiceModule = {
    getLicenseStatus: () => Promise.resolve({ valid: true, status: 'lifetime', remainingDays: 99999 }),
    activateLicenseWithCode: () => Promise.resolve({ success: true }),
    getClientFeatures: () => ({}),
    getClientRuntimeMeta: () => ({ readOnlyMode: false, maxDesktopUsers: 0, maxAllowedMachines: 1 }),
    isReadOnlyModeActive: () => false,
    pollClientNotices: () => Promise.resolve({ readOnlyMode: false }),
    markClientNoticesRead: () => Promise.resolve({ success: true }),
    submitSupportTicket: () => Promise.resolve({ success: true }),
    hasFeature: () => true
};

const backendStoragePathsModule = {
    getCustomStoragePaths: () => ({ databaseDir: '', backupDir: '' }),
    saveCustomStoragePaths: () => ({ databaseDir: '', backupDir: '' }),
    getStorageConfigPath: () => ''
};

function loadFrontendHandler(handlerName) {
    const backendDbModule = require('../db');
    const backendInviteConfigModule = require('../inviteConfig');
    const handlerPath = path.join(GENERATED_HANDLERS_DIR, `${handlerName}.js`);

    if (!require('fs').existsSync(handlerPath)) {
        throw new Error(
            `Generated handler not found for "${handlerName}". Run "npm run sync:contract" from repository root.`
        );
    }

    const originalLoad = Module._load;

    Module._load = function patchedLoad(request, parent, isMain) {
        if (request === '../db' && isGeneratedCompatModule(parent)) {
            return backendDbModule;
        }

        if (request === '../inviteConfig' && isGeneratedCompatModule(parent)) {
            return backendInviteConfigModule;
        }

        if ((request === '../windowManager' || request === '../windowManager.js') && isGeneratedCompatModule(parent)) {
            return backendWindowManagerModule;
        }

        if ((request === '../licenseService' || request === '../licenseService.js') && isGeneratedCompatModule(parent)) {
            return backendLicenseServiceModule;
        }

        if ((request === '../storagePaths' || request === '../storagePaths.js') && isGeneratedCompatModule(parent)) {
            return backendStoragePathsModule;
        }

        return originalLoad.call(this, request, parent, isMain);
    };

    try {
        return require(handlerPath);
    } finally {
        Module._load = originalLoad;
    }
}

module.exports = { loadFrontendHandler };
