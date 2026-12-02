import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const MAX_TIME_DRIFT_MS = 300000;
const PEER_ACTIVE_WINDOW_MS = 75000;
const MAX_CLOUD_BACKUPS = 25;
const MANIFEST_FILE_NAME = "_manifest.json";
const BUCKET_NAME = Deno.env.get("SUPABASE_BACKUP_BUCKET") || "client-backups";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-device-id, x-timestamp, x-nonce, x-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

interface ManifestEntry {
  path: string;
  file_name: string;
  device_id: string;
  device_name: string;
  machine_id: string;
  uploaded_by: string;
  note: string;
  trigger: string;
  created_at: string;
}

interface CompanyManifest {
  entries: ManifestEntry[];
}

interface StorageBackupItem {
  name: string;
  path: string;
  size: number;
  created_at: string | null;
  updated_at: string | null;
}

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sanitizeFileName(name: string): string {
  return String(name || "backup.db").replace(/[^a-zA-Z0-9._-]/g, "_");
}

function sanitizeText(value: unknown, maxLen: number): string {
  return String(value || "").trim().slice(0, maxLen);
}

async function readCompanyManifest(companyId: string): Promise<CompanyManifest> {
  try {
    const manifestPath = `clients/${companyId}/${MANIFEST_FILE_NAME}`;
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .download(manifestPath);
    if (error || !data) return { entries: [] };
    const text = await data.text();
    const parsed = JSON.parse(text || "{}");
    if (Array.isArray(parsed?.entries)) {
      return { entries: parsed.entries };
    }
    return { entries: [] };
  } catch (_) {
    return { entries: [] };
  }
}

async function writeCompanyManifest(companyId: string, manifest: CompanyManifest): Promise<void> {
  try {
    const manifestPath = `clients/${companyId}/${MANIFEST_FILE_NAME}`;
    const body = new TextEncoder().encode(JSON.stringify({
      entries: (manifest.entries || []).slice(0, 50)
    }));
    await supabase.storage
      .from(BUCKET_NAME)
      .upload(manifestPath, body, {
        upsert: true,
        contentType: "application/json"
      });
  } catch (_) {}
}

async function collectCompanyBackupFiles(companyId: string): Promise<StorageBackupItem[]> {
  const companyFolder = `clients/${companyId}`;
  const collected: StorageBackupItem[] = [];

  const scanFolder = async (prefix: string, depth: number) => {
    if (depth > 4 || collected.length >= 120) return;
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .list(prefix, {
        limit: 100,
        sortBy: { column: "created_at", order: "desc" }
      });
    if (error || !Array.isArray(data)) return;

    for (const item of data) {
      if (!item || !item.name || item.name.startsWith(".") || item.name.startsWith("_")) continue;
      const itemPath = `${prefix}/${item.name}`;
      const isFolder = !item.id && !item.metadata;
      if (isFolder) {
        await scanFolder(itemPath, depth + 1);
      } else if (item.name.toLowerCase().endsWith(".db")) {
        collected.push({
          name: item.name,
          path: itemPath,
          size: Number(item.metadata?.size || 0),
          created_at: item.created_at || item.updated_at || null,
          updated_at: item.updated_at || item.created_at || null
        });
      }
    }
  };

  await scanFolder(companyFolder, 0);
  collected.sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
    return tb - ta;
  });

  return collected;
}

async function pruneOldBackupsIfNeeded(
  companyId: string,
  sortedFiles: StorageBackupItem[],
  manifest: CompanyManifest
): Promise<{ remaining: StorageBackupItem[]; pruned: boolean }> {
  if (sortedFiles.length <= MAX_CLOUD_BACKUPS) {
    return { remaining: sortedFiles, pruned: false };
  }
  const keep = sortedFiles.slice(0, MAX_CLOUD_BACKUPS);
  const overflow = sortedFiles.slice(MAX_CLOUD_BACKUPS);
  const removePaths = overflow.map((item) => item.path).filter(Boolean);
  if (removePaths.length > 0) {
    try {
      await supabase.storage.from(BUCKET_NAME).remove(removePaths);
      const removedSet = new Set(removePaths);
      manifest.entries = (manifest.entries || []).filter((e) => !removedSet.has(e.path));
      await writeCompanyManifest(companyId, manifest);
    } catch (_) {}
  }
  return { remaining: keep, pruned: removePaths.length > 0 };
}

async function getActivePeersAndDeviceMap(companyId: string, requestingDeviceId: string) {
  const deviceNameMap = new Map<string, string>();
  const activePeers: Array<{ device_id: string; device_name: string; last_heartbeat_at: string }> = [];
  try {
    const { data: devs } = await supabase
      .from("mobile_devices")
      .select("id, device_name, last_heartbeat_at, is_active")
      .eq("company_id", companyId)
      .eq("is_active", true);

    const cutoffMs = Date.now() - PEER_ACTIVE_WINDOW_MS;
    if (Array.isArray(devs)) {
      for (const d of devs) {
        const id = String(d?.id || "");
        const name = String(d?.device_name || "").trim();
        if (id && name) {
          deviceNameMap.set(id, name);
        }
        if (id && id !== requestingDeviceId && d?.last_heartbeat_at) {
          const hbMs = new Date(d.last_heartbeat_at).getTime();
          if (Number.isFinite(hbMs) && hbMs >= cutoffMs) {
            activePeers.push({
              device_id: id,
              device_name: name || "جهاز آخر",
              last_heartbeat_at: d.last_heartbeat_at
            });
          }
        }
      }
    }
  } catch (_) {}
  return { deviceNameMap, activePeers };
}

function enrichBackupItems(
  files: StorageBackupItem[],
  manifest: CompanyManifest,
  deviceNameMap: Map<string, string>
) {
  const manifestByPath = new Map<string, ManifestEntry>();
  for (const entry of manifest.entries || []) {
    if (entry && entry.path) {
      manifestByPath.set(entry.path, entry);
    }
  }

  return files.map((file) => {
    const meta = manifestByPath.get(file.path);
    const devId = meta?.device_id || "";
    const devName = meta?.device_name || (devId ? deviceNameMap.get(devId) || "" : "");
    return {
      name: file.name,
      path: file.path,
      size: file.size,
      created_at: file.created_at || meta?.created_at || null,
      updated_at: file.updated_at || file.created_at || meta?.created_at || null,
      device_id: devId,
      device_name: devName,
      machine_id: meta?.machine_id || "",
      uploaded_by: meta?.uploaded_by || "",
      note: meta?.note || "",
      trigger: meta?.trigger || "manual"
    };
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }

  try {
    const deviceId = req.headers.get("x-device-id");
    const timestampStr = req.headers.get("x-timestamp");
    const nonce = req.headers.get("x-nonce");
    const signatureBase64 = req.headers.get("x-signature");

    if (!deviceId || !timestampStr || !nonce || !signatureBase64) {
      return new Response(JSON.stringify({ error: "Missing authentication headers" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const requestTime = new Date(timestampStr).getTime();
    const now = Date.now();
    if (isNaN(requestTime) || Math.abs(now - requestTime) > MAX_TIME_DRIFT_MS) {
      return new Response(JSON.stringify({ error: "Timestamp expired or clock out of sync", server_time: new Date().toISOString() }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { data: device, error: devError } = await supabase
      .from("mobile_devices")
      .select("company_id, device_name, public_key, is_active")
      .eq("id", deviceId)
      .single();

    if (devError || !device || !device.is_active) {
      return new Response(JSON.stringify({ error: "Device revoked or unauthorized", server_time: new Date().toISOString() }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const verifiedCompanyId = device.company_id;

    const { data: company, error: compError } = await supabase
      .from("mobile_companies")
      .select("is_active, name")
      .eq("id", verifiedCompanyId)
      .single();

    if (compError || !company || !company.is_active) {
      return new Response(JSON.stringify({ error: "Company suspended or inactive", server_time: new Date().toISOString() }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const rawBody = await req.text();

    const rawPublicKey = decodeBase64(device.public_key);
    const rawSignature = decodeBase64(signatureBase64);
    const canonicalMessage = new TextEncoder().encode(`${timestampStr}.${nonce}.${verifiedCompanyId}.${rawBody}`);

    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      rawPublicKey as any,
      { name: "Ed25519" },
      false,
      ["verify"]
    );

    const isValid = await crypto.subtle.verify("Ed25519", cryptoKey, rawSignature as any, canonicalMessage);
    if (!isValid) {
      return new Response(JSON.stringify({ error: "Invalid cryptographic signature" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const { error: nonceError } = await supabase
      .from("mobile_sync_nonces")
      .insert({ nonce, device_id: deviceId });

    if (nonceError) {
      return new Response(JSON.stringify({ error: "Replay attack detected: Nonce already used" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const payload = JSON.parse(rawBody || "{}");
    const action = String(payload.action || "").trim();
    const nowIso = new Date().toISOString();
    const incomingDeviceName = sanitizeText(payload.device_name, 64) || String(device.device_name || "").trim();

    try {
      const hbUpdate: Record<string, unknown> = { last_heartbeat_at: nowIso };
      if (incomingDeviceName && incomingDeviceName !== device.device_name) {
        hbUpdate.device_name = incomingDeviceName;
      }
      await supabase.from("mobile_devices").update(hbUpdate).eq("id", deviceId);
    } catch (_) {}

    if (action === "get_upload_url") {
      const fileName = sanitizeFileName(payload.file_name || "backup.db");
      const dateObj = new Date();
      const y = dateObj.getFullYear();
      const m = String(dateObj.getMonth() + 1).padStart(2, "0");
      const d = String(dateObj.getDate()).padStart(2, "0");
      const objectPath = `clients/${verifiedCompanyId}/${y}/${m}/${d}/${fileName}`;

      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUploadUrl(objectPath);

      if (error) {
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      try {
        const manifest = await readCompanyManifest(verifiedCompanyId);
        const newEntry: ManifestEntry = {
          path: data.path || objectPath,
          file_name: fileName,
          device_id: deviceId,
          device_name: incomingDeviceName || "Windows-PC",
          machine_id: sanitizeText(payload.machine_id, 32),
          uploaded_by: sanitizeText(payload.uploaded_by, 64),
          note: sanitizeText(payload.note, 160),
          trigger: sanitizeText(payload.trigger, 24) || "manual",
          created_at: nowIso
        };
        manifest.entries = [
          newEntry,
          ...(manifest.entries || []).filter((e) => e && e.path !== newEntry.path)
        ].slice(0, 50);
        await writeCompanyManifest(verifiedCompanyId, manifest);

        const currentFiles = await collectCompanyBackupFiles(verifiedCompanyId);
        if (currentFiles.length >= MAX_CLOUD_BACKUPS) {
          await pruneOldBackupsIfNeeded(verifiedCompanyId, currentFiles, manifest);
        }
      } catch (_) {}

      return new Response(JSON.stringify({
        success: true,
        signed_url: data.signedUrl,
        token: data.token,
        path: data.path,
        bucket: BUCKET_NAME,
        server_time: nowIso
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "list") {
      const companyFolder = `clients/${verifiedCompanyId}`;
      const manifest = await readCompanyManifest(verifiedCompanyId);
      const allFiles = await collectCompanyBackupFiles(verifiedCompanyId);
      const { remaining } = await pruneOldBackupsIfNeeded(verifiedCompanyId, allFiles, manifest);
      const { deviceNameMap, activePeers } = await getActivePeersAndDeviceMap(verifiedCompanyId, deviceId);
      const enriched = enrichBackupItems(remaining, manifest, deviceNameMap);

      return new Response(JSON.stringify({
        success: true,
        files: enriched,
        active_peers: activePeers,
        my_device_id: deviceId,
        folder: companyFolder,
        server_time: nowIso
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "sync_status") {
      const manifest = await readCompanyManifest(verifiedCompanyId);
      const allFiles = await collectCompanyBackupFiles(verifiedCompanyId);
      const { deviceNameMap, activePeers } = await getActivePeersAndDeviceMap(verifiedCompanyId, deviceId);
      const enriched = enrichBackupItems(allFiles.slice(0, 1), manifest, deviceNameMap);

      return new Response(JSON.stringify({
        success: true,
        my_device_id: deviceId,
        active_peers: activePeers,
        latest_backup: enriched[0] || null,
        server_time: nowIso
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    if (action === "get_download_url") {
      const targetPath = String(payload.path || "").trim();
      const allowedPrefix = `clients/${verifiedCompanyId}/`;

      if (!targetPath.startsWith(allowedPrefix)) {
        return new Response(JSON.stringify({ error: "Access denied to requested object path" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(targetPath, 300);

      if (error) {
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }

      return new Response(JSON.stringify({
        success: true,
        signed_url: data.signedUrl,
        server_time: nowIso
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ error: "Unknown backup action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Internal Server Error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
