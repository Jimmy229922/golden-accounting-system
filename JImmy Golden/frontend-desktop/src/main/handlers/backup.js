const { ipcMain, dialog, app, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const BetterSqlite3 = require('better-sqlite3');
const { db } = require('../db');
const { hasFeature } = require('../licenseService');
const { getMachineId } = require('../inviteConfig');
const { getCustomStoragePaths, saveCustomStoragePaths } = require('../storagePaths');
const { getActiveAuthUser } = require('./auth');

const BACKUP_FOLDER_NAME = 'PIC';
const MANUAL_BACKUP_FILE_PREFIX = 'accounting-manual-backup';
const CLOUD_BACKUP_FILE_PREFIX = 'accounting-cloud-backup';
const LOCAL_BACKUP_FILE_TAG = 'local';
const CLOUD_BACKUP_FILE_TAG = 'cloud';
const DEFAULT_SUPABASE_BUCKET = 'client-backups';
const DEFAULT_CLOUD_PREFIX = 'clients';
const DEFAULT_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const PORTABLE_ROOT_FOLDER = 'APP_JS';
const PORTABLE_MARKER_FILE = 'app_root_path.txt';
const DEFAULT_FALLBACK_SUPABASE_URL = 'https://ryoqhtsdhfbydmejmaby.supabase.co';
const DEFAULT_FALLBACK_SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ5b3FodHNkaGZieWRtZWptYWJ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE3Mjk2MzMsImV4cCI6MjEwNzMwNTYzM30.y0tjIyjZZlII6ge9xkFpzqhF5sZjSngpp4XOoVrrTs4';

function getProgramRootPath() {
    const configured = (process.env.ACCOUNTING_SYSTEM_ROOT || '').trim();
    if (configured) return path.normalize(configured);
    if (app.isPackaged) {
        try {
            const markerPath = path.join(path.dirname(process.execPath), PORTABLE_MARKER_FILE);
            if (fs.existsSync(markerPath)) {
                const markerVal = fs.readFileSync(markerPath, 'utf8').trim();
                if (markerVal) return path.normalize(markerVal);
            }
        } catch (_) {}
        const driveRoot = path.parse(process.execPath).root;
        return path.join(driveRoot, PORTABLE_ROOT_FOLDER);
    }
    return path.resolve(__dirname, '../../../..', PORTABLE_ROOT_FOLDER);
}

function getBackupDeviceIdentity() {
    try {
        const { loadOrCreateDeviceIdentity } = require('../sync/secureKeyStore');
        const dataDir = path.join(getProgramRootPath(), 'DATA');
        return loadOrCreateDeviceIdentity(dataDir, safeStorage);
    } catch (_) {
        return null;
    }
}

function getLocalDeviceDisplayName() {
    return String(process.env.COMPUTERNAME || os.hostname() || 'Windows-PC').trim();
}

function getCurrentUploaderUsername() {
    try {
        const active = typeof getActiveAuthUser === 'function' ? getActiveAuthUser() : null;
        if (active && active.username) {
            return String(active.username).trim();
        }
    } catch (_) {}
    try {
        const row = db.prepare('SELECT username FROM auth_users WHERE is_active = 1 ORDER BY last_login_at DESC, id ASC LIMIT 1').get();
        if (row && row.username) return String(row.username).trim();
    } catch (_) {}
    return '';
}

function isMultiDeviceAccount() {
    try {
        const row = db.prepare("SELECT value FROM settings WHERE key = 'max_allowed_machines' LIMIT 1").get();
        return Number(row?.value || 1) > 1;
    } catch (_) {
        return false;
    }
}

function isAutoCloudBackupOnQuitEnabled() {
    try {
        const row = db.prepare("SELECT value FROM settings WHERE key = 'auto_cloud_backup_on_quit' LIMIT 1").get();
        if (!row || row.value === undefined || row.value === null || String(row.value).trim() === '') {
            return true;
        }
        const val = String(row.value).trim().toLowerCase();
        return val === '1' || val === 'true';
    } catch (_) {
        return true;
    }
}

function getBackupCompanyId() {
    let companyId = process.env.COMPANY_ID;
    if (!companyId) {
        try {
            const row = db.prepare("SELECT value FROM settings WHERE key = 'company_id'").get();
            if (row && row.value) companyId = String(row.value).trim();
        } catch (_) {}
    }
    return companyId || '715526d2-f05a-458f-8cf7-179ee172a7a1';
}

function getSharedBackupRootPath() {
    const customPaths = getCustomStoragePaths();
    const rootPath = customPaths.backupDir || path.join(getProgramRootPath(), BACKUP_FOLDER_NAME);
    fs.mkdirSync(rootPath, { recursive: true });
    return rootPath;
}

function normalizeSupabaseBaseUrl(rawUrl) {
    let url = String(rawUrl || '').trim();
    if (!url) return '';
    url = url.replace(/\/+$/, '');
    url = url.replace(/\/rest\/v1$/i, '');
    return url;
}

function safePathSegment(raw, fallback) {
    const cleaned = String(raw || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');
    return cleaned || fallback;
}

function normalizeCloudPrefix(rawPrefix) {
    const trimmed = String(rawPrefix || '').trim();
    if (!trimmed) return DEFAULT_CLOUD_PREFIX;
    const parts = trimmed.split('/').map((seg) => safePathSegment(seg, '')).filter(Boolean);
    return parts.length ? parts.join('/') : DEFAULT_CLOUD_PREFIX;
}

function encodeStoragePath(objectPath) {
    return String(objectPath || '')
        .split('/')
        .filter(Boolean)
        .map((part) => encodeURIComponent(part))
        .join('/');
}

function formatTimestampForFileName(date) {
    const yyyy = String(date.getFullYear());
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    const ms = String(date.getMilliseconds()).padStart(3, '0');
    return `${yyyy}-${mm}-${dd}_${hh}-${min}-${ss}-${ms}`;
}

function buildBackupFileName(prefix, tag, date = new Date()) {
    return `${prefix}-${formatTimestampForFileName(date)}-${tag}.db`;
}

function normalizeCredentialValue(val) {
    const cleaned = String(val || '').trim().replace(/^["'`]+|["'`]+$/g, '').trim();
    if (!cleaned) return '';
    if (cleaned.includes('[') || cleaned.includes(']')) return '';
    return cleaned;
}

function readSupabaseCredentialsFromMarkdown(markdown) {
    const content = String(markdown || '');
    const pick = (patterns) => {
        for (const regex of patterns) {
            const match = content.match(regex);
            if (match && match[1]) {
                const normalized = normalizeCredentialValue(match[1]);
                if (normalized) return normalized;
            }
        }
        return '';
    };
    return {
        projectUrl: pick([
            /^\s*SUPABASE_URL\s*[:=]\s*(.+)\s*$/im,
            /^\s*SUPABASE_PROJECT_URL\s*[:=]\s*(.+)\s*$/im,
            /^\s*[-*]?\s*Project URL\s*:\s*(.+)\s*$/im
        ]),
        serviceKey: pick([
            /^\s*SUPABASE_SECRET_KEY\s*[:=]\s*(.+)\s*$/im,
            /^\s*SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*(.+)\s*$/im,
            /^\s*[-*]?\s*Secret key\s*:\s*(.+)\s*$/im,
            /^\s*[-*]?\s*Legacy service_role key\s*:\s*(.+)\s*$/im
        ]),
        bucketName: pick([
            /^\s*SUPABASE_BACKUP_BUCKET\s*[:=]\s*(.+)\s*$/im,
            /^\s*[-*]?\s*Bucket\s*:\s*(.+)\s*$/im
        ]),
        cloudPrefix: pick([
            /^\s*SUPABASE_BACKUP_PREFIX\s*[:=]\s*(.+)\s*$/im,
            /^\s*[-*]?\s*Prefix\s*:\s*(.+)\s*$/im
        ]),
        maxUploadBytes: pick([
            /^\s*SUPABASE_MAX_UPLOAD_BYTES\s*[:=]\s*(.+)\s*$/im,
            /^\s*[-*]?\s*Max Upload Bytes\s*:\s*(.+)\s*$/im
        ])
    };
}

function loadSupabaseLocalCredentials() {
    const empty = { projectUrl: '', serviceKey: '', bucketName: '', cloudPrefix: '', maxUploadBytes: '' };
    const candidates = [
        path.join(getProgramRootPath(), 'SUPABASE_LOCAL_CREDENTIALS.md'),
        path.join(app.getPath('userData'), 'SUPABASE_LOCAL_CREDENTIALS.md'),
        path.join(path.resolve(__dirname, '../../..'), 'SUPABASE_LOCAL_CREDENTIALS.md'),
        path.join(path.resolve(__dirname, '../../../..'), 'SUPABASE_LOCAL_CREDENTIALS.md'),
        path.join(path.dirname(process.execPath), 'SUPABASE_LOCAL_CREDENTIALS.md'),
        process.resourcesPath ? path.join(process.resourcesPath, 'SUPABASE_LOCAL_CREDENTIALS.md') : '',
        path.join(process.cwd(), 'SUPABASE_LOCAL_CREDENTIALS.md')
    ].filter(Boolean);

    for (const filePath of candidates) {
        try {
            if (!fs.existsSync(filePath)) continue;
            const raw = fs.readFileSync(filePath, 'utf8');
            const parsed = readSupabaseCredentialsFromMarkdown(raw);
            if (parsed.projectUrl || parsed.serviceKey || parsed.bucketName || parsed.cloudPrefix || parsed.maxUploadBytes) {
                return parsed;
            }
        } catch (_) {}
    }
    return empty;
}

function isCloudBackupAllowedInCurrentRuntime() {
    if (!app.isPackaged) {
        return false;
    }
    const env = String(process.env.NODE_ENV || '').trim().toLowerCase();
    if (env === 'development' || env === 'test') {
        return false;
    }
    try {
        const currentDbPath = path.resolve(db && db.name ? db.name : '');
        const repoRoot = path.resolve(__dirname, '../../../..');
        if (currentDbPath && repoRoot && currentDbPath.toLowerCase().startsWith(repoRoot.toLowerCase())) {
            return false;
        }
    } catch (_) {}
    return true;
}

function getSupabaseConfig() {
    if (!isCloudBackupAllowedInCurrentRuntime()) {
        return {
            enabled: false,
            devBlocked: true,
            projectUrl: '',
            serviceKey: '',
            bucketName: DEFAULT_SUPABASE_BUCKET,
            cloudPrefix: DEFAULT_CLOUD_PREFIX,
            maxUploadBytes: DEFAULT_MAX_UPLOAD_BYTES,
            storageBaseUrl: ''
        };
    }
    const localCreds = loadSupabaseLocalCredentials();
    let rawUrl = process.env.SUPABASE_URL || process.env.SUPABASE_PROJECT_URL || localCreds.projectUrl || '';
    if (!rawUrl || rawUrl.includes('gwmfnlwdsxvtbncfeexu')) {
        rawUrl = DEFAULT_FALLBACK_SUPABASE_URL;
    }
    const projectUrl = normalizeSupabaseBaseUrl(rawUrl);

    let rawKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || localCreds.serviceKey || '';
    if (!rawKey || rawKey.startsWith('sb_secret_Fz39rt')) {
        rawKey = DEFAULT_FALLBACK_SUPABASE_KEY;
    }
    const serviceKey = String(rawKey).trim();
    const bucketName = String(process.env.SUPABASE_BACKUP_BUCKET || localCreds.bucketName || DEFAULT_SUPABASE_BUCKET).trim();
    const cloudPrefix = normalizeCloudPrefix(process.env.SUPABASE_BACKUP_PREFIX || localCreds.cloudPrefix || DEFAULT_CLOUD_PREFIX);
    const parsedMax = Number(process.env.SUPABASE_MAX_UPLOAD_BYTES || localCreds.maxUploadBytes || DEFAULT_MAX_UPLOAD_BYTES);
    const maxUploadBytes = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : DEFAULT_MAX_UPLOAD_BYTES;
    const enabled = Boolean(projectUrl && serviceKey && bucketName) && hasFeature(db, 'cloud_backup');

    return {
        enabled,
        projectUrl,
        serviceKey,
        bucketName,
        cloudPrefix,
        maxUploadBytes,
        storageBaseUrl: projectUrl ? `${projectUrl}/storage/v1` : ''
    };
}

function getCustomerCodeSegment(customCode) {
    const direct = safePathSegment(customCode, '');
    if (direct) return direct;
    try {
        const compIdRow = db.prepare("SELECT value FROM settings WHERE key = 'company_id'").get();
        if (compIdRow && compIdRow.value && String(compIdRow.value).trim()) {
            return safePathSegment(String(compIdRow.value).trim(), '');
        }
        const nameRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('companyName');
        const safeName = safePathSegment(nameRow && nameRow.value ? nameRow.value : '', '');
        if (safeName) return safeName;
    } catch (_) {}
    return 'default-client';
}

function buildCloudObjectPath({ customerCode, prefix, fileName, cloudPrefix }) {
    const now = new Date();
    const yyyy = String(now.getFullYear());
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const resolvedPrefix = normalizeCloudPrefix(prefix || cloudPrefix || DEFAULT_CLOUD_PREFIX);
    const clientSegment = getCustomerCodeSegment(customerCode);
    return `${resolvedPrefix}/${clientSegment}/${yyyy}/${mm}/${dd}/${fileName}`;
}

async function callBackupGateway(actionPayload, timeoutMs = 10000) {
    if (!isCloudBackupAllowedInCurrentRuntime()) return null;
    const cfg = getSupabaseConfig();
    if (!cfg.enabled || typeof fetch !== 'function') return null;
    const { signPayload } = require('../sync/secureKeyStore');
    const identity = getBackupDeviceIdentity();
    if (!identity || !identity.privateKeyBase64) return null;

    const companyId = getBackupCompanyId();
    const bodyStr = JSON.stringify(actionPayload);
    const sig = signPayload(identity.privateKeyBase64, companyId, bodyStr);
    const gatewayUrl = `${cfg.projectUrl}/functions/v1/backup-gateway`;

    const response = await fetch(gatewayUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Device-Id': identity.deviceId,
            'X-Timestamp': sig.timestamp,
            'X-Nonce': sig.nonce,
            'X-Signature': sig.signatureBase64
        },
        body: bodyStr,
        signal: AbortSignal.timeout(timeoutMs)
    });

    if (!response.ok) return null;
    const json = await response.json().catch(() => null);
    return json ? { ...json, _myDeviceId: identity.deviceId } : null;
}

async function uploadFileToSupabase(sourceFilePath, options = {}) {
    const cfg = getSupabaseConfig();
    if (!cfg.enabled) {
        return {
            success: false,
            disabled: true,
            devBlocked: Boolean(cfg.devBlocked),
            error: cfg.devBlocked
                ? 'الاتصال بالسحابة معطل في وضع الاختبار والتطوير.'
                : 'Supabase cloud backup is not configured.'
        };
    }
    if (typeof fetch !== 'function') {
        return { success: false, error: 'Global fetch is not available in this runtime.' };
    }

    try {
        const stats = fs.statSync(sourceFilePath);
        if (stats.size > cfg.maxUploadBytes) {
            return {
                success: false,
                error: `Backup file size exceeds limit (${Math.round(cfg.maxUploadBytes / (1024 * 1024))} MB).`
            };
        }

        const fileName = options.fileName || path.basename(sourceFilePath) || `${CLOUD_BACKUP_FILE_PREFIX}-${formatTimestampForFileName(new Date())}.db`;
        const fallbackObjectPath = options.objectPath || buildCloudObjectPath({
            customerCode: options.customerCode,
            prefix: options.prefix,
            fileName,
            cloudPrefix: cfg.cloudPrefix
        });
        const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 10000;

        let fileBuffer = null;
        try {
            const gatewayData = await callBackupGateway({
                action: 'get_upload_url',
                file_name: fileName,
                device_name: getLocalDeviceDisplayName(),
                machine_id: getMachineId(),
                uploaded_by: options.uploadedBy || getCurrentUploaderUsername(),
                note: String(options.note || '').trim().slice(0, 160),
                trigger: String(options.trigger || 'manual').trim()
            }, timeoutMs);

            if (gatewayData && gatewayData.signed_url) {
                fileBuffer = fs.readFileSync(sourceFilePath);
                const uploadUrl = gatewayData.signed_url.startsWith('http')
                    ? gatewayData.signed_url
                    : `${cfg.projectUrl}/storage/v1${gatewayData.signed_url}`;
                const putRes = await fetch(uploadUrl, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/octet-stream' },
                    body: fileBuffer,
                    signal: AbortSignal.timeout(Math.max(timeoutMs, 20000))
                });
                if (putRes.ok) {
                    const uploadedAt = new Date().toISOString();
                    return {
                        success: true,
                        bucketName: gatewayData.bucket || cfg.bucketName,
                        objectPath: gatewayData.path || fallbackObjectPath,
                        size: stats.size,
                        uploadedAt
                    };
                }
            }
        } catch (_) {}

        if (!fileBuffer) {
            fileBuffer = fs.readFileSync(sourceFilePath);
        }

        const directUrl = `${cfg.storageBaseUrl}/object/${encodeURIComponent(cfg.bucketName)}/${encodeStoragePath(fallbackObjectPath)}`;
        const directRes = await fetch(directUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${cfg.serviceKey}`,
                apikey: cfg.serviceKey,
                'x-upsert': 'true',
                'Content-Type': 'application/octet-stream'
            },
            body: fileBuffer,
            signal: AbortSignal.timeout(Math.max(timeoutMs, 20000))
        });

        const resText = await directRes.text();
        if (!directRes.ok) {
            return {
                success: false,
                error: `Supabase upload failed (${directRes.status}): ${resText || directRes.statusText}`
            };
        }

        let payload = null;
        try {
            payload = resText ? JSON.parse(resText) : null;
        } catch (_) {
            payload = null;
        }

        return {
            success: true,
            bucketName: cfg.bucketName,
            objectPath: fallbackObjectPath,
            size: stats.size,
            uploadedAt: new Date().toISOString(),
            payload
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

async function listCloudBackups(options = {}) {
    const cfg = getSupabaseConfig();
    if (!cfg.enabled) {
        return { success: false, error: 'Supabase cloud backup is not configured.' };
    }
    if (typeof fetch !== 'function') {
        return { success: false, error: 'Global fetch is not available in this runtime.' };
    }

    try {
        try {
            const gatewayRes = await callBackupGateway({
                action: 'list',
                device_name: getLocalDeviceDisplayName()
            }, 10000);

            if (gatewayRes && gatewayRes.success && Array.isArray(gatewayRes.files)) {
                const companyId = getBackupCompanyId();
                const files = gatewayRes.files
                    .map((item) => ({
                        name: String(item?.name || ''),
                        id: null,
                        bucketId: cfg.bucketName,
                        objectPath: String(item?.path || ''),
                        size: Number.isFinite(Number(item?.size)) ? Number(item.size) : null,
                        createdAt: item?.created_at || null,
                        updatedAt: item?.updated_at || item?.created_at || null,
                        lastAccessedAt: null,
                        deviceId: String(item?.device_id || ''),
                        deviceName: String(item?.device_name || ''),
                        machineId: String(item?.machine_id || ''),
                        uploadedBy: String(item?.uploaded_by || ''),
                        note: String(item?.note || ''),
                        trigger: String(item?.trigger || 'manual')
                    }))
                    .filter((item) => item.name && item.objectPath);

                return {
                    success: true,
                    bucketName: cfg.bucketName,
                    prefix: gatewayRes.folder || `clients/${companyId}`,
                    myDeviceId: gatewayRes.my_device_id || gatewayRes._myDeviceId || '',
                    activePeers: Array.isArray(gatewayRes.active_peers) ? gatewayRes.active_peers : [],
                    files
                };
            }
        } catch (_) {}

        const rawLimit = Number(options.limit || 25);
        const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 25;
        const customerCode = getCustomerCodeSegment(options.customerCode);
        const prefix = normalizeCloudPrefix(options.prefix || `${cfg.cloudPrefix}/${customerCode}`);
        const listEndpoint = `${cfg.storageBaseUrl}/object/list/${encodeURIComponent(cfg.bucketName)}`;

        const fetchFolder = async (folderPrefix) => {
            try {
                const res = await fetch(listEndpoint, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${cfg.serviceKey}`,
                        apikey: cfg.serviceKey,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        prefix: folderPrefix,
                        limit,
                        offset: 0,
                        sortBy: { column: 'created_at', order: 'desc' }
                    })
                });
                if (!res.ok) return null;
                const text = await res.text();
                return text ? JSON.parse(text) : [];
            } catch (_) {
                return null;
            }
        };

        const collected = [];
        const walk = async (currentPrefix, depth = 0) => {
            if (depth > 4 || collected.length >= limit) return;
            const entries = await fetchFolder(currentPrefix);
            if (!Array.isArray(entries)) return;
            for (const entry of entries) {
                const name = String(entry && entry.name ? entry.name : '');
                if (!name || name.startsWith('.') || name.startsWith('_')) continue;
                const fullPath = currentPrefix ? `${currentPrefix}/${name}` : name;
                const isFolder = !entry.id && !entry.metadata;
                if (isFolder) {
                    await walk(fullPath, depth + 1);
                } else {
                    const size = entry && entry.metadata && Number.isFinite(Number(entry.metadata.size))
                        ? Number(entry.metadata.size)
                        : null;
                    collected.push({
                        name,
                        id: entry?.id || null,
                        bucketId: entry?.bucket_id || null,
                        objectPath: fullPath,
                        size,
                        createdAt: entry?.created_at || null,
                        updatedAt: entry?.updated_at || null,
                        lastAccessedAt: entry?.last_accessed_at || null,
                        deviceId: '',
                        deviceName: '',
                        machineId: '',
                        uploadedBy: '',
                        note: '',
                        trigger: 'manual'
                    });
                }
            }
        };

        await walk(prefix, 0);
        collected.sort((a, b) => {
            const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return tb - ta;
        });

        return {
            success: true,
            bucketName: cfg.bucketName,
            prefix,
            myDeviceId: getBackupDeviceIdentity()?.deviceId || '',
            activePeers: [],
            files: collected.slice(0, limit)
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

async function getCloudSyncStatus() {
    const cfg = getSupabaseConfig();
    if (!cfg.enabled || !isMultiDeviceAccount()) {
        return { success: true, enabled: false, activePeers: [], latestBackup: null, hasNewerPeerBackup: false };
    }

    try {
        const gatewayRes = await callBackupGateway({
            action: 'sync_status',
            device_name: getLocalDeviceDisplayName()
        }, 8000);

        if (!gatewayRes || !gatewayRes.success) {
            return { success: false, enabled: true, activePeers: [], latestBackup: null, hasNewerPeerBackup: false };
        }

        const myDeviceId = String(gatewayRes.my_device_id || gatewayRes._myDeviceId || '');
        const activePeers = Array.isArray(gatewayRes.active_peers) ? gatewayRes.active_peers : [];
        const rawLatest = gatewayRes.latest_backup;
        const latestBackup = rawLatest && rawLatest.path
            ? {
                name: String(rawLatest.name || ''),
                objectPath: String(rawLatest.path || ''),
                size: Number.isFinite(Number(rawLatest.size)) ? Number(rawLatest.size) : null,
                createdAt: rawLatest.created_at || null,
                deviceId: String(rawLatest.device_id || ''),
                deviceName: String(rawLatest.device_name || ''),
                machineId: String(rawLatest.machine_id || ''),
                uploadedBy: String(rawLatest.uploaded_by || ''),
                note: String(rawLatest.note || ''),
                trigger: String(rawLatest.trigger || 'manual')
            }
            : null;

        const statusSettings = readBackupStatusSettings();
        const lastSyncedPath = String(statusSettings.last_synced_cloud_object_path || '').trim();
        const lastSyncedAtMs = statusSettings.last_synced_cloud_at
            ? new Date(statusSettings.last_synced_cloud_at).getTime()
            : 0;
        const latestCreatedMs = latestBackup?.createdAt ? new Date(latestBackup.createdAt).getTime() : 0;

        let hasNewerPeerBackup = false;
        if (latestBackup && latestBackup.objectPath && latestBackup.objectPath !== lastSyncedPath) {
            const isFromOtherDevice = Boolean(latestBackup.deviceId && myDeviceId && latestBackup.deviceId !== myDeviceId);
            const isNewerTimestamp = !lastSyncedAtMs || (latestCreatedMs > 0 && latestCreatedMs > lastSyncedAtMs + 2000);
            if (isFromOtherDevice && isNewerTimestamp) {
                hasNewerPeerBackup = true;
            }
        }

        return {
            success: true,
            enabled: true,
            myDeviceId,
            activePeers,
            latestBackup,
            hasNewerPeerBackup
        };
    } catch (error) {
        return { success: false, enabled: true, error: error.message, activePeers: [], latestBackup: null, hasNewerPeerBackup: false };
    }
}

async function downloadCloudBackupToTempFile(rawObjectPath) {
    const cfg = getSupabaseConfig();
    if (!cfg.enabled) {
        return { success: false, error: 'Supabase cloud backup is not configured.' };
    }
    if (typeof fetch !== 'function') {
        return { success: false, error: 'Global fetch is not available in this runtime.' };
    }

    const cleanPath = String(rawObjectPath || '').trim().replace(/^\/+/, '');
    if (!cleanPath) {
        return { success: false, error: 'Cloud backup object path is required.' };
    }

    try {
        let downloadUrl = `${cfg.storageBaseUrl}/object/${encodeURIComponent(cfg.bucketName)}/${encodeStoragePath(cleanPath)}`;
        let headers = {
            Authorization: `Bearer ${cfg.serviceKey}`,
            apikey: cfg.serviceKey
        };

        if (cleanPath.startsWith('clients/')) {
            try {
                const gatewayData = await callBackupGateway({
                    action: 'get_download_url',
                    path: cleanPath,
                    device_name: getLocalDeviceDisplayName()
                }, 10000);
                if (gatewayData && gatewayData.signed_url) {
                    downloadUrl = gatewayData.signed_url.startsWith('http')
                        ? gatewayData.signed_url
                        : `${cfg.projectUrl}/storage/v1${gatewayData.signed_url}`;
                    headers = {};
                }
            } catch (_) {}
        }

        const res = await fetch(downloadUrl, { method: 'GET', headers });
        if (!res.ok) {
            const errText = await res.text();
            return {
                success: false,
                error: `Supabase download failed (${res.status}): ${errText || res.statusText}`
            };
        }

        const arrayBuffer = await res.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (buffer.length === 0) {
            return { success: false, error: 'Downloaded cloud backup is empty.' };
        }

        const tempFilePath = path.join(app.getPath('userData'), `${CLOUD_BACKUP_FILE_PREFIX}-restore-${Date.now()}.db`);
        fs.writeFileSync(tempFilePath, buffer);
        return {
            success: true,
            objectPath: cleanPath,
            tempFilePath,
            size: buffer.length
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

function cleanupFileSilently(filePath) {
    try {
        if (filePath && fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    } catch (_) {}
}

function saveBackupStatusSettings(entriesObj = {}) {
    try {
        const entries = Object.entries(entriesObj).filter(([key]) => String(key || '').trim() !== '');
        if (!entries.length) return;
        const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
        const tx = db.transaction((items) => {
            items.forEach(([k, v]) => {
                stmt.run(String(k), v == null ? '' : String(v));
            });
        });
        tx(entries);
    } catch (_) {}
}

function readBackupStatusSettings() {
    try {
        const keys = [
            'last_manual_backup_path',
            'last_manual_backup_at',
            'last_cloud_backup_status',
            'last_cloud_backup_at',
            'last_cloud_backup_error',
            'last_synced_cloud_object_path',
            'last_synced_cloud_at',
            'auto_cloud_backup_on_quit'
        ];
        const placeholders = keys.map(() => '?').join(', ');
        const rows = db.prepare(`SELECT key, value FROM settings WHERE key IN (${placeholders})`).all(...keys);
        const result = {};
        rows.forEach((row) => {
            result[row.key] = row.value;
        });
        return result;
    } catch (_) {
        return {};
    }
}

function verifyRestoreSourceIntegrity(sourcePath) {
    const cleanPath = String(sourcePath || '').trim();
    if (!cleanPath) return { valid: false, error: 'Backup file path is required.' };
    if (!fs.existsSync(cleanPath)) return { valid: false, error: 'Backup file does not exist.' };

    let testDb = null;
    try {
        testDb = new BetterSqlite3(cleanPath, { readonly: true, fileMustExist: true });
        const check = testDb.pragma('integrity_check');
        const status = check && check[0] ? check[0].integrity_check : 'unknown';
        if (status !== 'ok') {
            return { valid: false, error: `Backup integrity check failed: ${status}` };
        }
        return { valid: true };
    } catch (error) {
        return { valid: false, error: `Backup file validation failed: ${error.message}` };
    } finally {
        try {
            if (testDb) testDb.close();
        } catch (_) {}
    }
}

function syncRestoredFileToAutoBackupMirrors(restoredDbPath) {
    try {
        const programRoot = getProgramRootPath();
        const customPaths = getCustomStoragePaths();
        const dataDir = customPaths.databaseDir || path.join(programRoot, 'DATA');
        fs.mkdirSync(dataDir, { recursive: true });

        const autoBackupFile = path.join(dataDir, 'accounting-auto-backup.db');
        cleanupFileSilently(`${autoBackupFile}-shm`);
        cleanupFileSilently(`${autoBackupFile}-wal`);
        fs.copyFileSync(restoredDbPath, autoBackupFile);

        const mirrorDbFile = path.join(dataDir, 'userData', 'accounting.db');
        fs.mkdirSync(path.dirname(mirrorDbFile), { recursive: true });
        cleanupFileSilently(`${mirrorDbFile}-shm`);
        cleanupFileSilently(`${mirrorDbFile}-wal`);
        fs.copyFileSync(restoredDbPath, mirrorDbFile);

        cleanupFileSilently(path.join(dataDir, 'quit-backup-fallback-flag.json'));
    } catch (_) {}
}

function cleanupRestoredEnvironmentState(targetDbPath, previousCompanyId, restoreMeta = {}) {
    const dbDir = path.dirname(targetDbPath);
    const defaultDataDir = path.join(getProgramRootPath(), 'DATA');
    cleanupFileSilently(`${targetDbPath}-wal`);
    cleanupFileSilently(`${targetDbPath}-shm`);

    let restoredCompanyId = '';
    let restoredDb = null;
    try {
        restoredDb = new BetterSqlite3(targetDbPath);
        const row = restoredDb.prepare("SELECT value FROM settings WHERE key = 'company_id' LIMIT 1").get();
        restoredCompanyId = row && row.value ? String(row.value).trim() : '';
        restoredDb.prepare(`
            DELETE FROM settings
            WHERE key IN (
                'bound_machine_id',
                'license_certificate',
                'license_signature',
                'license_last_verified_at',
                'license_clock_marker',
                'last_manual_backup_path'
            )
        `).run();

        if (restoreMeta.syncedCloudPath) {
            const nowIso = new Date().toISOString();
            const upsert = restoredDb.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
            upsert.run('last_synced_cloud_object_path', String(restoreMeta.syncedCloudPath));
            upsert.run('last_synced_cloud_at', nowIso);
        }
    } catch (_) {
    } finally {
        try {
            if (restoredDb) restoredDb.close();
        } catch (_) {}
    }

    const dirs = Array.from(new Set([dbDir, defaultDataDir]));
    for (const dir of dirs) {
        cleanupFileSilently(path.join(dir, 'sync_state.db'));
        cleanupFileSilently(path.join(dir, 'sync_state.db-wal'));
        cleanupFileSilently(path.join(dir, 'sync_state.db-shm'));
        if (previousCompanyId && restoredCompanyId && previousCompanyId !== restoredCompanyId) {
            cleanupFileSilently(path.join(dir, 'device_sync_identity.json'));
        }
        try {
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(path.join(dir, 'pending_sync_rebind.flag'), new Date().toISOString(), 'utf8');
        } catch (_) {}
    }

    syncRestoredFileToAutoBackupMirrors(targetDbPath);
}

async function restoreDatabaseFromPath(sourcePath, targetDbPath, restoreMeta = {}) {
    let safetyBackup = null;
    let dbClosed = false;
    let prevCompanyId = '';

    try {
        const row = db.prepare("SELECT value FROM settings WHERE key = 'company_id' LIMIT 1").get();
        prevCompanyId = row && row.value ? String(row.value).trim() : '';
    } catch (_) {}

    const integrity = verifyRestoreSourceIntegrity(sourcePath);
    if (!integrity.valid) {
        return { success: false, error: integrity.error, safetyBackup: null, needsRestart: false };
    }

    try {
        safetyBackup = path.join(app.getPath('userData'), `pre-restore-${Date.now()}.db`);
        await db.backup(safetyBackup);
        db.close();
        dbClosed = true;
        global.__isRestoringDatabaseQuit = true;

        cleanupFileSilently(`${targetDbPath}-wal`);
        cleanupFileSilently(`${targetDbPath}-shm`);
        fs.copyFileSync(sourcePath, targetDbPath);
        cleanupRestoredEnvironmentState(targetDbPath, prevCompanyId, restoreMeta);

        return { success: true, safetyBackup, needsRestart: true };
    } catch (error) {
        if (dbClosed && safetyBackup) {
            try {
                fs.copyFileSync(safetyBackup, targetDbPath);
            } catch (rollbackErr) {
                console.error('[restore-database] rollback failed:', rollbackErr);
            }
        }
        return {
            success: false,
            error: error.message,
            safetyBackup,
            needsRestart: dbClosed
        };
    }
}

async function uploadQuitBackupToCloud(existingBackupFilePath) {
    if (!isCloudBackupAllowedInCurrentRuntime()) {
        return { success: false, skipped: true };
    }
    if (!existingBackupFilePath || !fs.existsSync(existingBackupFilePath)) {
        return { success: false, skipped: true };
    }
    if (!isMultiDeviceAccount() || !isAutoCloudBackupOnQuitEnabled()) {
        return { success: false, skipped: true };
    }
    const cfg = getSupabaseConfig();
    if (!cfg.enabled) {
        return { success: false, skipped: true };
    }

    try {
        const cloudFileName = buildBackupFileName(CLOUD_BACKUP_FILE_PREFIX, CLOUD_BACKUP_FILE_TAG);
        const uploadRes = await uploadFileToSupabase(existingBackupFilePath, {
            fileName: cloudFileName,
            note: 'رفع تلقائي عند إغلاق البرنامج',
            trigger: 'auto_quit',
            timeoutMs: 8500
        });
        if (uploadRes && uploadRes.success) {
            const nowIso = new Date().toISOString();
            saveBackupStatusSettings({
                last_cloud_backup_status: 'success',
                last_cloud_backup_at: nowIso,
                last_cloud_backup_error: '',
                last_synced_cloud_object_path: uploadRes.objectPath || '',
                last_synced_cloud_at: uploadRes.uploadedAt || nowIso
            });
            return { success: true, cloud: uploadRes };
        }
        return { success: false, error: uploadRes?.error || '' };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

global.__shouldUploadQuitBackupToCloud = () => {
    try {
        return Boolean(
            isCloudBackupAllowedInCurrentRuntime()
            && isMultiDeviceAccount()
            && isAutoCloudBackupOnQuitEnabled()
            && getSupabaseConfig().enabled
        );
    } catch (_) {
        return false;
    }
};

global.__uploadQuitBackupToCloud = uploadQuitBackupToCloud;

let isRestoreAuthHandlersRegistered = false;
function registerRestoreAuthHandlers() {
    if (isRestoreAuthHandlersRegistered) return;
    isRestoreAuthHandlersRegistered = true;

    const targetDbPath = db.name || path.join(app.getPath('userData'), 'accounting.db');

    if (typeof ipcMain.removeHandler === 'function') {
        ipcMain.removeHandler('restore-database');
        ipcMain.removeHandler('restart-app');
        ipcMain.removeHandler('list-cloud-backups');
        ipcMain.removeHandler('restore-database-from-cloud');
    }

    ipcMain.handle('restore-database', async () => {
        try {
            const { canceled, filePaths } = await dialog.showOpenDialog({
                title: 'استعادة نسخة احتياطية',
                filters: [{ name: 'SQLite Database', extensions: ['db'] }],
                properties: ['openFile']
            });
            if (canceled || !filePaths || filePaths.length === 0) {
                return { success: false, canceled: true };
            }
            const chosenPath = filePaths[0];
            const result = await restoreDatabaseFromPath(chosenPath, targetDbPath);
            if (!result.success) return result;
            return {
                success: true,
                restoredFrom: chosenPath,
                safetyBackup: result.safetyBackup,
                needsRestart: true
            };
        } catch (error) {
            console.error('[restore-database] error:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('list-cloud-backups', async (_event, options = {}) => {
        if (!isMultiDeviceAccount()) {
            return { success: false, error: 'هذه الميزة غير مفعلة لهذا الحساب.' };
        }
        return listCloudBackups(options);
    });

    ipcMain.handle('restore-database-from-cloud', async (_event, payload = {}) => {
        if (!isMultiDeviceAccount()) {
            return { success: false, error: 'هذه الميزة غير مفعلة لهذا الحساب.' };
        }
        const objectPath = String(payload.objectPath || '').trim();
        if (!objectPath) {
            return { success: false, error: 'Cloud backup object path is required.' };
        }
        const downloaded = await downloadCloudBackupToTempFile(objectPath);
        if (!downloaded.success) return downloaded;

        const restored = await restoreDatabaseFromPath(downloaded.tempFilePath, targetDbPath, {
            syncedCloudPath: downloaded.objectPath
        });
        cleanupFileSilently(downloaded.tempFilePath);
        if (!restored.success) return restored;

        return {
            success: true,
            restoredFrom: downloaded.objectPath,
            safetyBackup: restored.safetyBackup,
            needsRestart: true
        };
    });

    ipcMain.handle('restart-app', () => {
        try {
            global.__isRestoringDatabaseQuit = true;
            app.relaunch();
            app.quit();
            return { success: true };
        } catch (error) {
            console.error('[restart-app] Error:', error);
            return { success: false, error: error.message };
        }
    });
}

function register() {
    const targetDbPath = db.name || path.join(app.getPath('userData'), 'accounting.db');

    ipcMain.handle('backup-database', async (_event, options = {}) => {
        try {
            const sharedDir = getSharedBackupRootPath();
            const suggestedName = buildBackupFileName(MANUAL_BACKUP_FILE_PREFIX, LOCAL_BACKUP_FILE_TAG);
            const defaultPath = path.join(sharedDir, suggestedName);

            const { canceled, filePath } = await dialog.showSaveDialog({
                title: 'حفظ نسخة احتياطية',
                defaultPath,
                filters: [{ name: 'SQLite Database', extensions: ['db'] }]
            });

            if (canceled || !filePath) {
                return { success: false, canceled: true };
            }

            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            await db.backup(filePath);

            const cloudRes = await uploadFileToSupabase(filePath, {
                customerCode: options.customerCode,
                prefix: options.prefix,
                fileName: buildBackupFileName(CLOUD_BACKUP_FILE_PREFIX, CLOUD_BACKUP_FILE_TAG),
                note: options.note,
                trigger: 'manual'
            });

            const nowIso = new Date().toISOString();
            const cloudDisabledInDev = Boolean(cloudRes && cloudRes.devBlocked);
            const settingsUpdate = {
                last_manual_backup_path: filePath,
                last_manual_backup_at: nowIso
            };
            if (!cloudDisabledInDev) {
                settingsUpdate.last_cloud_backup_status = cloudRes && cloudRes.success
                    ? 'success'
                    : (cloudRes && cloudRes.disabled ? 'disabled' : 'error');
                settingsUpdate.last_cloud_backup_at = cloudRes && cloudRes.success ? nowIso : '';
                settingsUpdate.last_cloud_backup_error = cloudRes && cloudRes.success ? '' : (cloudRes?.error || '');
            }

            if (cloudRes && cloudRes.success && cloudRes.objectPath) {
                settingsUpdate.last_synced_cloud_object_path = cloudRes.objectPath;
                settingsUpdate.last_synced_cloud_at = cloudRes.uploadedAt || nowIso;
            }
            saveBackupStatusSettings(settingsUpdate);

            if (options.requireCloud && !cloudRes.success) {
                return { success: false, error: cloudRes.error, path: filePath, cloud: cloudRes };
            }

            return { success: true, path: filePath, cloud: cloudRes };
        } catch (error) {
            console.error('[backup-database] error:', error);
            return { success: false, error: error.message };
        }
    });

    const triggerCloudBackupNow = async (options = {}) => {
        let tempPath = null;
        try {
            tempPath = path.join(app.getPath('userData'), `${CLOUD_BACKUP_FILE_PREFIX}-${Date.now()}.db`);
            await db.backup(tempPath);

            const cloudFileName = buildBackupFileName(CLOUD_BACKUP_FILE_PREFIX, CLOUD_BACKUP_FILE_TAG);
            const cloudRes = await uploadFileToSupabase(tempPath, {
                customerCode: options.customerCode,
                prefix: options.prefix,
                fileName: cloudFileName,
                note: options.note,
                trigger: options.trigger || 'quick'
            });

            if (!cloudRes.success) {
                saveBackupStatusSettings({
                    last_cloud_backup_status: cloudRes.disabled ? 'disabled' : 'error',
                    last_cloud_backup_at: '',
                    last_cloud_backup_error: cloudRes.error || ''
                });
                return { success: false, error: cloudRes.error, cloud: cloudRes };
            }

            const nowIso = new Date().toISOString();
            saveBackupStatusSettings({
                last_cloud_backup_status: 'success',
                last_cloud_backup_at: nowIso,
                last_cloud_backup_error: '',
                last_synced_cloud_object_path: cloudRes.objectPath || '',
                last_synced_cloud_at: cloudRes.uploadedAt || nowIso
            });

            return { success: true, cloud: cloudRes };
        } catch (error) {
            saveBackupStatusSettings({
                last_cloud_backup_status: 'error',
                last_cloud_backup_at: '',
                last_cloud_backup_error: error.message || ''
            });
            return { success: false, error: error.message };
        } finally {
            cleanupFileSilently(tempPath);
        }
    };

    global.__triggerCloudBackupNow = triggerCloudBackupNow;

    ipcMain.handle('backup-database-to-cloud', async (_event, options = {}) => {
        return triggerCloudBackupNow(options);
    });

    ipcMain.handle('get-backup-status-summary', async () => {
        const cfg = getSupabaseConfig();
        const statusSettings = readBackupStatusSettings();
        return {
            success: true,
            databasePath: targetDbPath,
            backupRootPath: getSharedBackupRootPath(),
            cloudConfigured: Boolean(cfg.enabled),
            multiDeviceEnabled: isMultiDeviceAccount(),
            autoCloudBackupOnQuit: isAutoCloudBackupOnQuitEnabled(),
            myDeviceId: getBackupDeviceIdentity()?.deviceId || '',
            cloudBucketName: cfg.bucketName || '',
            cloudPrefix: cfg.cloudPrefix || '',
            lastManualBackupPath: statusSettings.last_manual_backup_path || '',
            lastManualBackupAt: statusSettings.last_manual_backup_at || '',
            lastCloudBackupStatus: statusSettings.last_cloud_backup_status || 'never',
            lastCloudBackupAt: statusSettings.last_cloud_backup_at || '',
            lastCloudBackupError: statusSettings.last_cloud_backup_error || '',
            lastSyncedCloudPath: statusSettings.last_synced_cloud_object_path || '',
            lastSyncedCloudAt: statusSettings.last_synced_cloud_at || ''
        };
    });

    ipcMain.handle('set-auto-cloud-backup-on-quit', async (_event, payload = {}) => {
        const enabled = Boolean(payload && payload.enabled);
        saveBackupStatusSettings({
            auto_cloud_backup_on_quit: enabled ? '1' : '0'
        });
        return { success: true, enabled };
    });

    ipcMain.handle('get-cloud-sync-status', async () => {
        return getCloudSyncStatus();
    });

    ipcMain.handle('choose-backup-folder', async () => {
        try {
            const { canceled, filePaths } = await dialog.showOpenDialog({
                title: 'اختر مجلد النسخ الاحتياطية',
                defaultPath: getSharedBackupRootPath(),
                properties: ['openDirectory', 'createDirectory']
            });
            if (canceled || !filePaths || filePaths.length === 0) {
                return { success: false, canceled: true };
            }
            const chosenDir = path.normalize(filePaths[0]);
            fs.mkdirSync(chosenDir, { recursive: true });
            saveCustomStoragePaths({ backupDir: chosenDir });
            return { success: true, backupRootPath: chosenDir };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('choose-database-folder', async () => {
        try {
            const currentDir = path.dirname(targetDbPath);
            const { canceled, filePaths } = await dialog.showOpenDialog({
                title: 'اختر مجلد قاعدة البيانات',
                defaultPath: currentDir,
                properties: ['openDirectory', 'createDirectory']
            });
            if (canceled || !filePaths || filePaths.length === 0) {
                return { success: false, canceled: true };
            }
            const chosenDir = path.normalize(filePaths[0]);
            if (path.resolve(chosenDir).toLowerCase() === path.resolve(currentDir).toLowerCase()) {
                return { success: true, unchanged: true, databasePath: targetDbPath };
            }
            fs.mkdirSync(chosenDir, { recursive: true });
            const nextDbPath = path.join(chosenDir, 'accounting.db');
            if (!fs.existsSync(nextDbPath)) {
                await db.backup(nextDbPath);
            }
            const oldIdentityPath = path.join(currentDir, 'device_sync_identity.json');
            const newIdentityPath = path.join(chosenDir, 'device_sync_identity.json');
            if (fs.existsSync(oldIdentityPath) && !fs.existsSync(newIdentityPath)) {
                fs.copyFileSync(oldIdentityPath, newIdentityPath);
            }
            saveCustomStoragePaths({ databaseDir: chosenDir });
            setTimeout(() => {
                app.relaunch();
                app.exit(0);
            }, 400);
            return { success: true, databasePath: nextDbPath, relaunching: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    registerRestoreAuthHandlers();
}

module.exports = {
    register,
    registerRestoreAuthHandlers
};
