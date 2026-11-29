import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MASTER_KEY_RAW = Deno.env.get("LEGACY_ACTIVATION_KEY") || "AX-2026-MK-7F4B9C3E-PLN7-TS9X-SECURE-8831";
const BACKUP_BUCKET = Deno.env.get("SUPABASE_BACKUP_BUCKET") || "client-backups";

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function logAdminAction(params: {
  adminEmail: string;
  actionType: string;
  targetCompanyId?: string | null;
  targetCompanyName?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    await supabase.from("admin_audit_logs").insert({
      admin_email: params.adminEmail,
      action_type: params.actionType,
      target_company_id: params.targetCompanyId || null,
      target_company_name: params.targetCompanyName || null,
      details: params.details || {}
    });
  } catch (_) { }
}

async function sendTelegramMessage(botToken: string, chatId: string, text: string) {
  const cleanToken = String(botToken || "").trim();
  const cleanChat = String(chatId || "").trim();
  if (!cleanToken || !cleanChat) {
    return { ok: false, error: "يرجى إدخال Bot Token و Chat ID أولاً." };
  }
  const resp = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: cleanChat,
      text,
      parse_mode: "HTML"
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    return { ok: false, error: data?.description || `Telegram HTTP ${resp.status}` };
  }
  return { ok: true };
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

async function hmacSha256(keyString: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyString),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function formatActivationCode(rawHex16: string): string {
  const clean = rawHex16.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
  return clean.match(/.{1,4}/g)?.join("-") || clean;
}

async function verifySuperAdmin(req: Request) {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { ok: false, status: 401, error: "يرجى تسجيل الدخول أولاً." };
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    return { ok: false, status: 401, error: "انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى." };
  }

  const role = String(data.user.app_metadata?.role || "").trim().toLowerCase();
  if (role !== "super_admin") {
    return { ok: false, status: 403, error: "غير مصرح لك بالدخول إلى لوحة التحكم الإدارية." };
  }

  return { ok: true, user: data.user };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method not allowed" }, 405);
  }

  const authCheck = await verifySuperAdmin(req);
  if (!authCheck.ok) {
    return jsonResponse({ success: false, error: authCheck.error }, authCheck.status);
  }

  try {
    const body = await req.json();
    const action = String(body.action || "").trim();

    if (action === "dashboard_overview") {
      const [licRes, devRes, usersRes, cfgRes] = await Promise.all([
        supabase
          .from("client_licenses")
          .select("*")
          .order("last_heartbeat_at", { ascending: false, nullsFirst: false }),
        supabase
          .from("mobile_devices")
          .select("id, company_id, device_name, is_active, last_heartbeat_at"),
        supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }),
        supabase
          .from("app_global_config")
          .select("*")
          .eq("id", 1)
          .maybeSingle()
      ]);

      if (licRes.error) {
        return jsonResponse({ success: false, error: licRes.error.message }, 500);
      }

      const licenses = licRes.data || [];
      const devices = devRes.data || [];
      const authUsers = usersRes.data?.users || [];

      const devicesByCompany: Record<string, any[]> = {};
      for (const dev of devices) {
        const cid = String(dev.company_id || "");
        if (!devicesByCompany[cid]) devicesByCompany[cid] = [];
        devicesByCompany[cid].push(dev);
      }

      const androidUsersByCompany: Record<string, any[]> = {};
      for (const u of authUsers) {
        const uRole = String(u.app_metadata?.role || "");
        const cid = String(u.app_metadata?.company_id || "");
        if (!cid || uRole === "super_admin") continue;
        if (!androidUsersByCompany[cid]) androidUsersByCompany[cid] = [];
        androidUsersByCompany[cid].push({
          id: u.id,
          email: u.email,
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at,
          role: uRole || "mobile_reader"
        });
      }

      const nowMs = Date.now();
      const oneDayAgoMs = nowMs - 24 * 60 * 60 * 1000;
      const stats = {
        total: licenses.length,
        active: 0,
        trial: 0,
        lifetime: 0,
        suspended: 0,
        expired: 0,
        onlineToday: 0
      };

      const clients = licenses.map((lic: any) => {
        const status = String(lic.license_status || "trial");
        const expMs = lic.expires_at ? new Date(lic.expires_at).getTime() : 0;
        const isLifetime = status === "lifetime";
        const isSuspended = status === "suspended";
        const isReadOnly = status === "read_only";
        const roMs = lic.read_only_until ? new Date(lic.read_only_until).getTime() : 0;
        const isReadOnlyActive = isReadOnly && roMs > nowMs;
        const isExpired = !isLifetime && !isSuspended && !isReadOnlyActive && (isReadOnly ? true : (expMs > 0 && expMs <= nowMs));
        const remainingDays = isLifetime
          ? 99999
          : isReadOnlyActive
            ? Math.max(1, Math.ceil((roMs - nowMs) / 86400000))
            : expMs > 0
              ? Math.max(0, Math.ceil((expMs - nowMs) / 86400000))
              : 0;

        if (isLifetime) stats.lifetime++;
        else if (isSuspended) stats.suspended++;
        else if (isReadOnlyActive) stats.suspended++;
        else if (isExpired) stats.expired++;
        else if (status === "trial") stats.trial++;
        else stats.active++;

        const hbMs = lic.last_heartbeat_at ? new Date(lic.last_heartbeat_at).getTime() : 0;
        if (hbMs >= oneDayAgoMs) stats.onlineToday++;

        const cid = String(lic.company_id || "");
        return {
          ...lic,
          computed_status: isSuspended ? "suspended" : isReadOnlyActive ? "read_only" : isLifetime ? "lifetime" : isExpired ? "expired" : status,
          remaining_days: remainingDays,
          max_desktop_users: Number(lic.max_desktop_users || 0),
          max_android_users: Number(lic.max_android_users || 0),
          max_allowed_machines: Math.max(1, Number(lic.max_allowed_machines || 1)),
          allowed_machine_ids: Array.isArray(lic.allowed_machine_ids) ? lic.allowed_machine_ids : (lic.bound_machine_id ? [lic.bound_machine_id] : []),
          force_update_target: Boolean(lic.force_update_target),
          read_only_until: lic.read_only_until || null,
          features: (lic.features && typeof lic.features === "object" && !Array.isArray(lic.features)) ? lic.features : {},
          devices: devicesByCompany[cid] || [],
          android_users: androidUsersByCompany[cid] || []
        };
      });

      let openTicketsCount = 0;
      try {
        const { count } = await supabase
          .from("support_tickets")
          .select("id", { count: "exact", head: true })
          .eq("status", "open");
        openTicketsCount = Number(count || 0);
      } catch (_) {}

      return jsonResponse({
        success: true,
        admin_email: authCheck.user.email,
        open_tickets_count: openTicketsCount,
        global_config: cfgRes?.data || {
          min_supported_version: "10.0.0",
          support_whatsapp: "",
          force_update_message: "يرجى تحديث البرنامج إلى أحدث إصدار للمتابعة وضمان استقرار بياناتك."
        },
        stats,
        clients
      });
    }

    if (action === "update_company_name") {
      const licenseId = String(body.license_id || "").trim();
      const companyId = String(body.company_id || "").trim();
      const companyName = String(body.company_name || "").trim();
      if (!licenseId || companyName.length < 2) {
        return jsonResponse({ success: false, error: "يرجى إدخال اسم شركة صالح (حرفين على الأقل)." }, 400);
      }

      const { error: licErr } = await supabase
        .from("client_licenses")
        .update({ company_name: companyName, updated_at: new Date().toISOString() })
        .eq("id", licenseId);

      if (licErr) return jsonResponse({ success: false, error: licErr.message }, 500);

      if (companyId) {
        await supabase
          .from("mobile_companies")
          .update({ name: companyName, updated_at: new Date().toISOString() })
          .eq("id", companyId);
      }

      await logAdminAction({
        adminEmail: authCheck.user.email || "super_admin",
        actionType: "update_company_name",
        targetCompanyId: companyId || licenseId,
        targetCompanyName: companyName,
        details: { license_id: licenseId, new_name: companyName }
      });

      return jsonResponse({ success: true });
    }

    if (action === "update_features") {
      const licenseId = String(body.license_id || "").trim();
      const features = body.features;
      if (!licenseId || !features || typeof features !== "object" || Array.isArray(features)) {
        return jsonResponse({ success: false, error: "بيانات الميزات غير صالحة." }, 400);
      }

      const { data: licInfo } = await supabase
        .from("client_licenses")
        .select("company_id, company_name")
        .eq("id", licenseId)
        .maybeSingle();

      const { error } = await supabase
        .from("client_licenses")
        .update({ features, updated_at: new Date().toISOString() })
        .eq("id", licenseId);

      if (error) return jsonResponse({ success: false, error: error.message }, 500);
      const enabledKeys = Object.entries(features as Record<string, unknown>)
        .filter(([, v]) => Boolean(v))
        .map(([k]) => k);
      await logAdminAction({
        adminEmail: authCheck.user.email || "super_admin",
        actionType: "update_features",
        targetCompanyId: licInfo?.company_id || licenseId,
        targetCompanyName: licInfo?.company_name || null,
        details: { enabled_count: enabledKeys.length, enabled_keys: enabledKeys }
      });
      return jsonResponse({ success: true });
    }

    if (action === "update_license") {
      const licenseId = String(body.license_id || "").trim();
      const mode = String(body.mode || "").trim();
      if (!licenseId || !mode) {
        return jsonResponse({ success: false, error: "بيانات التحديث ناقصة." }, 400);
      }

      const { data: current, error: fetchErr } = await supabase
        .from("client_licenses")
        .select("*")
        .eq("id", licenseId)
        .single();

      if (fetchErr || !current) {
        return jsonResponse({ success: false, error: "العميل غير موجود." }, 404);
      }

      const now = new Date();
      const updates: Record<string, unknown> = { updated_at: now.toISOString() };

      if (mode === "extend_days") {
        const days = Math.max(1, Math.min(3650, Number(body.days) || 30));
        const currentExp = current.expires_at ? new Date(current.expires_at) : now;
        const baseDate = currentExp.getTime() > now.getTime() && current.license_status !== "lifetime" ? currentExp : now;
        const newExpiry = new Date(baseDate.getTime() + days * 86400000);
        updates.license_status = "active";
        updates.expires_at = newExpiry.toISOString();
        updates.renew_count = Number(current.renew_count || 0) + 1;
      } else if (mode === "set_expiry") {
        const expDate = new Date(String(body.expires_at || ""));
        if (Number.isNaN(expDate.getTime())) {
          return jsonResponse({ success: false, error: "تاريخ الانتهاء غير صالح." }, 400);
        }
        updates.license_status = "active";
        updates.expires_at = expDate.toISOString();
      } else if (mode === "lifetime") {
        updates.license_status = "lifetime";
        updates.expires_at = "2099-12-31T23:59:59.000Z";
        updates.read_only_until = null;
      } else if (mode === "read_only") {
        const roDays = Math.max(1, Math.min(30, Number(body.days || 3)));
        updates.license_status = "read_only";
        updates.read_only_until = new Date(now.getTime() + roDays * 86400000).toISOString();
      } else if (mode === "update_quotas") {
        updates.max_desktop_users = Math.max(0, Number(body.max_desktop_users || 0));
        updates.max_android_users = Math.max(0, Number(body.max_android_users || 0));
        if (body.max_allowed_machines !== undefined) {
          updates.max_allowed_machines = Math.max(1, Math.min(20, Number(body.max_allowed_machines) || 1));
        }
      } else if (mode === "suspend") {
        updates.license_status = "suspended";
        updates.read_only_until = null;
      } else if (mode === "resume") {
        const expMs = current.expires_at ? new Date(current.expires_at).getTime() : 0;
        updates.license_status = expMs > now.getTime() ? "active" : "trial";
        updates.read_only_until = null;
        if (expMs <= now.getTime()) {
          updates.expires_at = new Date(now.getTime() + 15 * 86400000).toISOString();
        }
      } else if (mode === "reset_machine") {
        const specificMachineId = String(body.machine_id || "").trim();
        if (specificMachineId) {
          const prevList = Array.isArray(current.allowed_machine_ids)
            ? current.allowed_machine_ids.map((x: unknown) => String(x || "").trim()).filter(Boolean)
            : (current.bound_machine_id ? [String(current.bound_machine_id).trim()] : []);
          const nextList = prevList.filter((m: string) => m !== specificMachineId);
          updates.allowed_machine_ids = nextList;
          updates.bound_machine_id = nextList[0] || null;
        } else {
          updates.bound_machine_id = null;
          updates.allowed_machine_ids = [];
        }
      } else if (mode === "bind_machine") {
        const targetMachineId = String(body.machine_id || current.last_seen_machine_id || current.machine_id || "").trim();
        if (!targetMachineId) {
          return jsonResponse({ success: false, error: "لا يوجد رقم جهاز سابق لإعادة الربط به." }, 400);
        }
        const prevList = Array.isArray(current.allowed_machine_ids)
          ? current.allowed_machine_ids.map((x: unknown) => String(x || "").trim()).filter(Boolean)
          : [];
        if (!prevList.includes(targetMachineId)) {
          prevList.push(targetMachineId);
        }
        updates.bound_machine_id = current.bound_machine_id || targetMachineId;
        updates.allowed_machine_ids = prevList;
      } else if (mode === "update_notes") {
        updates.notes = String(body.notes || "").trim();
      } else {
        return jsonResponse({ success: false, error: "وضع التحديث غير معروف." }, 400);
      }

      const { error: updErr } = await supabase
        .from("client_licenses")
        .update(updates)
        .eq("id", licenseId);

      if (updErr) return jsonResponse({ success: false, error: updErr.message }, 500);
      await logAdminAction({
        adminEmail: authCheck.user.email || "super_admin",
        actionType: `license_${mode}`,
        targetCompanyId: current.company_id || licenseId,
        targetCompanyName: current.company_name || null,
        details: { mode, days: body.days || null, machine_id: updates.bound_machine_id ?? null }
      });
      return jsonResponse({ success: true });
    }

    if (action === "create_android_user") {
      const companyId = String(body.company_id || "").trim();
      const companyName = String(body.company_name || "مؤسسة").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (!companyId || !email || !email.includes("@")) {
        return jsonResponse({ success: false, error: "يرجى إدخال بريد إلكتروني صحيح ومعرّف شركة." }, 400);
      }
      if (password.length < 6) {
        return jsonResponse({ success: false, error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل." }, 400);
      }

      const { data: licQuota } = await supabase
        .from("client_licenses")
        .select("max_android_users")
        .eq("company_id", companyId)
        .maybeSingle();
      const maxAndroid = Number(licQuota?.max_android_users || 0);
      if (maxAndroid > 0) {
        const { data: allUsers } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const currentCount = (allUsers?.users || []).filter(
          (u: any) => String(u?.app_metadata?.company_id || "") === companyId && String(u?.app_metadata?.role || "") !== "super_admin"
        ).length;
        if (currentCount >= maxAndroid) {
          return jsonResponse({
            success: false,
            error: `تم الوصول للحد الأقصى لحسابات الأندرويد المسموح بها لهذا العميل (${maxAndroid} حساب). ارفع الحد من إعدادات الباقة أولاً.`
          }, 403);
        }
      }

      const code = companyId.replace(/-/g, "").slice(0, 8);
      await supabase
        .from("mobile_companies")
        .upsert(
          { id: companyId, code, name: companyName, currency_code: "EGP", is_active: true },
          { onConflict: "id" }
        );

      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: {
          company_id: companyId,
          role: "mobile_reader"
        },
        user_metadata: {
          display_name: companyName
        }
      });

      if (createErr || !created?.user) {
        return jsonResponse({ success: false, error: createErr?.message || "تعذر إنشاء حساب الأندرويد." }, 400);
      }

      return jsonResponse({
        success: true,
        user: {
          id: created.user.id,
          email: created.user.email,
          company_id: companyId
        }
      });
    }

    if (action === "reset_android_password") {
      const userId = String(body.user_id || "").trim();
      const password = String(body.password || "");
      if (!userId || password.length < 6) {
        return jsonResponse({ success: false, error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل." }, 400);
      }

      const { data: targetRes } = await supabase.auth.admin.getUserById(userId);
      if (targetRes?.user?.app_metadata?.role === "super_admin") {
        return jsonResponse({ success: false, error: "لا يمكن تعديل حساب السوبر أدمن من هنا." }, 403);
      }

      const { error } = await supabase.auth.admin.updateUserById(userId, { password });
      if (error) return jsonResponse({ success: false, error: error.message }, 400);
      return jsonResponse({ success: true });
    }

    if (action === "delete_android_user") {
      const userId = String(body.user_id || "").trim();
      if (!userId) return jsonResponse({ success: false, error: "معرّف المستخدم مطلوب." }, 400);

      const { data: targetRes } = await supabase.auth.admin.getUserById(userId);
      if (targetRes?.user?.app_metadata?.role === "super_admin") {
        return jsonResponse({ success: false, error: "لا يمكن حذف حساب السوبر أدمن." }, 403);
      }

      const { error } = await supabase.auth.admin.deleteUser(userId);
      if (error) return jsonResponse({ success: false, error: error.message }, 400);
      return jsonResponse({ success: true });
    }

    if (action === "generate_activation_code") {
      const machineId = String(body.machine_id || "").trim();
      if (!machineId) {
        return jsonResponse({ success: false, error: "رقم الجهاز (Machine ID) مطلوب." }, 400);
      }
      const hmac = await hmacSha256(MASTER_KEY_RAW, machineId);
      const code = formatActivationCode(hmac.substring(0, 16));
      return jsonResponse({ success: true, machine_id: machineId, activation_code: code });
    }

    if (action === "update_global_config") {
      const minVersion = String(body.min_supported_version || "10.0.0").trim() || "10.0.0";
      const supportWhatsapp = String(body.support_whatsapp || "").trim().replace(/[^0-9+]/g, "");
      const forceMsg = String(body.force_update_message || "يرجى تحديث البرنامج إلى أحدث إصدار للمتابعة وضمان استقرار بياناتك.").trim();
      const upsertRow: Record<string, unknown> = {
        id: 1,
        min_supported_version: minVersion,
        support_whatsapp: supportWhatsapp,
        force_update_message: forceMsg,
        updated_at: new Date().toISOString()
      };
      if (typeof body.telegram_bot_token === "string") {
        upsertRow.telegram_bot_token = body.telegram_bot_token.trim();
      }
      if (typeof body.telegram_chat_id === "string") {
        upsertRow.telegram_chat_id = body.telegram_chat_id.trim();
      }
      if (typeof body.telegram_alerts_enabled === "boolean") {
        upsertRow.telegram_alerts_enabled = body.telegram_alerts_enabled;
      }
      if (typeof body.announcement_message === "string") {
        upsertRow.announcement_message = body.announcement_message.trim();
      }
      if (typeof body.announcement_active === "boolean") {
        upsertRow.announcement_active = body.announcement_active;
      }

      const { error } = await supabase
        .from("app_global_config")
        .upsert(upsertRow, { onConflict: "id" });

      if (error) return jsonResponse({ success: false, error: error.message }, 500);
      await logAdminAction({
        adminEmail: authCheck.user.email || "super_admin",
        actionType: "update_global_config",
        details: {
          min_supported_version: minVersion,
          support_whatsapp: supportWhatsapp,
          telegram_alerts_enabled: upsertRow.telegram_alerts_enabled ?? null
        }
      });
      return jsonResponse({ success: true });
    }

    if (action === "change_my_password") {
      const newPassword = String(body.new_password || "");
      if (newPassword.length < 6) {
        return jsonResponse({ success: false, error: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل." }, 400);
      }

      const { error } = await supabase.auth.admin.updateUserById(authCheck.user.id, { password: newPassword });
      if (error) return jsonResponse({ success: false, error: error.message }, 400);
      return jsonResponse({ success: true });
    }

    if (action === "get_error_logs") {
      const page = Math.max(1, Number(body.page) || 1);
      const perPage = Math.max(5, Math.min(50, Number(body.per_page) || 15));
      const from = (page - 1) * perPage;
      const to = from + perPage - 1;

      const { data, count, error } = await supabase
        .from("client_error_logs")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);

      if (error) return jsonResponse({ success: false, error: error.message }, 500);
      const total = Number(count || 0);
      const totalPages = Math.max(1, Math.ceil(total / perPage));
      return jsonResponse({ success: true, logs: data || [], page, per_page: perPage, total, total_pages: totalPages });
    }

    if (action === "get_audit_logs") {
      const page = Math.max(1, Number(body.page) || 1);
      const perPage = Math.max(5, Math.min(50, Number(body.per_page) || 15));
      const from = (page - 1) * perPage;
      const to = from + perPage - 1;

      const { data, count, error } = await supabase
        .from("admin_audit_logs")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);

      if (error) return jsonResponse({ success: false, error: error.message }, 500);
      const total = Number(count || 0);
      const totalPages = Math.max(1, Math.ceil(total / perPage));
      return jsonResponse({ success: true, logs: data || [], page, per_page: perPage, total, total_pages: totalPages });
    }

    if (action === "list_client_backups") {
      const companyId = String(body.company_id || "").trim();
      if (!companyId) {
        return jsonResponse({ success: false, error: "معرّف الشركة مطلوب." }, 400);
      }
      const rootFolder = `clients/${companyId}`;
      const collected: Array<{ name: string; path: string; size: number; created_at: string | null }> = [];

      const scanFolder = async (prefix: string, depth: number) => {
        if (depth > 4 || collected.length >= 100) return;
        const { data, error } = await supabase.storage
          .from(BACKUP_BUCKET)
          .list(prefix, {
            limit: 100,
            sortBy: { column: "created_at", order: "desc" }
          });
        if (error || !Array.isArray(data)) return;

        for (const item of data) {
          if (!item || !item.name || item.name.startsWith(".")) continue;
          const itemPath = `${prefix}/${item.name}`;
          const isFolder = !item.id && !item.metadata;
          if (isFolder) {
            await scanFolder(itemPath, depth + 1);
          } else {
            collected.push({
              name: item.name,
              path: itemPath,
              size: Number(item.metadata?.size || 0),
              created_at: item.created_at || item.updated_at || null
            });
          }
        }
      };

      await scanFolder(rootFolder, 0);
      collected.sort((a, b) => {
        const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
        return tb - ta;
      });

      return jsonResponse({ success: true, files: collected, folder: rootFolder });
    }

    if (action === "download_client_backup") {
      const companyId = String(body.company_id || "").trim();
      const companyName = String(body.company_name || "").trim();
      const targetPath = String(body.path || "").trim();
      const allowedPrefix = `clients/${companyId}/`;
      if (!companyId || !targetPath || !targetPath.startsWith(allowedPrefix) || targetPath.includes("..")) {
        return jsonResponse({ success: false, error: "مسار النسخة الاحتياطية غير صالح." }, 403);
      }
      const { data, error } = await supabase.storage
        .from(BACKUP_BUCKET)
        .createSignedUrl(targetPath, 300);

      if (error || !data?.signedUrl) {
        return jsonResponse({ success: false, error: error?.message || "تعذر إنشاء رابط التحميل." }, 500);
      }
      await logAdminAction({
        adminEmail: authCheck.user.email || "super_admin",
        actionType: "download_client_backup",
        targetCompanyId: companyId,
        targetCompanyName: companyName || null,
        details: { path: targetPath }
      });
      return jsonResponse({ success: true, signed_url: data.signedUrl });
    }

    if (action === "detect_telegram_chat_id") {
      let token = String(body.telegram_bot_token || "").trim();
      if (!token) {
        const { data: cfg } = await supabase.from("app_global_config").select("telegram_bot_token").eq("id", 1).maybeSingle();
        token = String(cfg?.telegram_bot_token || "").trim();
      }
      if (!token) {
        return jsonResponse({ success: false, error: "أدخل Telegram Bot Token أولاً." }, 400);
      }
      const resp = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return jsonResponse({ success: false, error: data?.description || "فشل الاتصال ببوت تليجرام." }, 400);
      }
      const results = Array.isArray(data.result) ? data.result : [];
      const lastChat = [...results].reverse().find((u: any) => u?.message?.chat?.id)?.message?.chat;
      if (!lastChat?.id) {
        return jsonResponse({
          success: false,
          error: "لم يتم العثور على رسالة. افتح البوت على تليجرام واضغط Start (/start) ثم أعد المحاولة."
        }, 404);
      }
      return jsonResponse({
        success: true,
        chat_id: String(lastChat.id),
        username: lastChat.username || lastChat.first_name || ""
      });
    }

    if (action === "test_telegram_alert") {
      const { data: cfg } = await supabase.from("app_global_config").select("telegram_bot_token, telegram_chat_id").eq("id", 1).maybeSingle();
      const token = String(body.telegram_bot_token || cfg?.telegram_bot_token || "").trim();
      const chatId = String(body.telegram_chat_id || cfg?.telegram_chat_id || "").trim();
      const sendRes = await sendTelegramMessage(
        token,
        chatId,
        "<b>✅ اختبار تنبيهات نظام Golden Accounting</b>\nتم ربط لوحة التحكم ببوت تليجرام بنجاح!\nستصلك من هنا تنبيهات العملاء الجدد والأخطاء الحرجة والاشتراكات."
      );
      if (!sendRes.ok) {
        return jsonResponse({ success: false, error: sendRes.error }, 400);
      }
      return jsonResponse({ success: true });
    }

    if (action === "send_expiring_summary") {
      const { data: cfg } = await supabase.from("app_global_config").select("telegram_bot_token, telegram_chat_id").eq("id", 1).maybeSingle();
      const token = String(cfg?.telegram_bot_token || "").trim();
      const chatId = String(cfg?.telegram_chat_id || "").trim();
      const { data: licenses } = await supabase.from("client_licenses").select("company_id, company_name, license_status, expires_at");
      const nowMs = Date.now();
      const expiring = (licenses || []).filter((l: any) => {
        if (l.license_status === "lifetime" || l.license_status === "suspended") return false;
        const expMs = l.expires_at ? new Date(l.expires_at).getTime() : 0;
        const days = Math.ceil((expMs - nowMs) / 86400000);
        return days >= 0 && days <= 7;
      });
      const sevenDaysAgoMs = nowMs - 7 * 86400000;
      const staleBackups: string[] = [];
      for (const l of (licenses || [])) {
        if (l.license_status === "suspended" || !l.company_id) continue;
        try {
          const { data: rootItems } = await supabase.storage.from("backups").list(`clients/${l.company_id}`, { limit: 100 });
          let latestMs = 0;
          for (const it of (rootItems || [])) {
            const ts = it?.updated_at || it?.created_at;
            if (ts) latestMs = Math.max(latestMs, new Date(ts).getTime());
            if (!it.id && it.name) {
              const { data: sub } = await supabase.storage.from("backups").list(`clients/${l.company_id}/${it.name}`, { limit: 50 });
              for (const s of (sub || [])) {
                const sts = s?.updated_at || s?.created_at;
                if (sts) latestMs = Math.max(latestMs, new Date(sts).getTime());
              }
            }
          }
          if (latestMs === 0 || latestMs < sevenDaysAgoMs) {
            staleBackups.push(String(l.company_name || l.company_id));
          }
        } catch (_) {}
      }
      const sections: string[] = [];
      sections.push(
        expiring.length
          ? `<b>⏰ الاشتراكات القريبة من الانتهاء (خلال 7 أيام):</b>\n` +
            expiring.map((l: any) => {
              const days = Math.max(0, Math.ceil((new Date(l.expires_at).getTime() - nowMs) / 86400000));
              return `• <b>${l.company_name || "عميل"}</b> — متبقي ${days} يوم`;
            }).join("\n")
          : `<b>✅ الاشتراكات:</b> لا توجد اشتراكات قريبة من الانتهاء خلال 7 أيام.`
      );
      if (staleBackups.length) {
        sections.push(
          `<b>☁️ تنبيه النسخ الاحتياطي (+7 أيام بدون نسخة سحابية):</b>\n` +
          staleBackups.map((name) => `• ${name}`).join("\n")
        );
      }
      const text = sections.join("\n\n");
      const sendRes = await sendTelegramMessage(token, chatId, text);
      if (!sendRes.ok) {
        return jsonResponse({ success: false, error: sendRes.error }, 400);
      }
      return jsonResponse({ success: true, count: expiring.length });
    }

    if (action === "send_client_command") {
      const licenseId = String(body.license_id || "").trim();
      const commandType = String(body.command_type || "").trim();
      if (!licenseId || !commandType) {
        return jsonResponse({ success: false, error: "بيانات الأمر ناقصة." }, 400);
      }

      const { data: current } = await supabase
        .from("client_licenses")
        .select("company_id, company_name, custom_notice")
        .eq("id", licenseId)
        .maybeSingle();

      const parseNoticeList = (raw: unknown): Array<Record<string, unknown>> => {
        const str = String(raw || "").trim();
        if (!str) return [];
        if (str.startsWith("[")) {
          try {
            const arr = JSON.parse(str);
            if (Array.isArray(arr)) return arr.filter((x) => x && typeof x === "object" && String(x.text || "").trim());
          } catch (_) {}
        }
        return [{ id: `legacy_${str.length}`, text: str, created_at: null, read_at: null }];
      };

      const nowIso = new Date().toISOString();
      const updates: Record<string, unknown> = { updated_at: nowIso };
      if (commandType === "add_notice") {
        const text = String(body.custom_notice || "").trim();
        if (!text) return jsonResponse({ success: false, error: "نص الإشعار مطلوب." }, 400);
        const list = parseNoticeList(current?.custom_notice);
        const newNotice = {
          id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          text,
          created_at: nowIso,
          read_at: null
        };
        list.unshift(newNotice);
        updates.custom_notice = JSON.stringify(list);
      } else if (commandType === "delete_notice") {
        const noticeId = String(body.notice_id || "").trim();
        const list = parseNoticeList(current?.custom_notice).filter((item) => String(item.id || "") !== noticeId);
        updates.custom_notice = list.length ? JSON.stringify(list) : "";
      } else if (commandType === "set_notice") {
        const text = String(body.custom_notice || "").trim();
        if (!text) {
          updates.custom_notice = "";
        } else {
          const list = parseNoticeList(current?.custom_notice);
          list.unshift({
            id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            text,
            created_at: nowIso,
            read_at: null
          });
          updates.custom_notice = JSON.stringify(list);
        }
      } else if (commandType === "clear_notice") {
        updates.custom_notice = "";
      } else if (commandType === "force_backup") {
        updates.remote_command = "force_backup";
        updates.remote_command_at = nowIso;
      } else if (commandType === "force_update") {
        updates.force_update_target = true;
      } else if (commandType === "clear_force_update") {
        updates.force_update_target = false;
      } else if (commandType === "force_logout") {
        updates.remote_command = "force_logout";
        updates.remote_command_at = nowIso;
      } else if (commandType === "reset_desktop_password") {
        const newDesktopPass = String(body.new_password || "").trim();
        if (newDesktopPass.length < 4) {
          return jsonResponse({ success: false, error: "كلمة المرور يجب أن تكون 4 أحرف على الأقل." }, 400);
        }
        updates.remote_command = `reset_password:${newDesktopPass}`;
        updates.remote_command_at = nowIso;
      } else {
        return jsonResponse({ success: false, error: "نوع الأمر غير معروف." }, 400);
      }

      const { error } = await supabase
        .from("client_licenses")
        .update(updates)
        .eq("id", licenseId);

      if (error) return jsonResponse({ success: false, error: error.message }, 500);
      await logAdminAction({
        adminEmail: authCheck.user.email || "super_admin",
        actionType: `remote_${commandType}`,
        targetCompanyId: current?.company_id || licenseId,
        targetCompanyName: current?.company_name || null,
        details: {
          command_type: commandType,
          custom_notice: body.custom_notice ? String(body.custom_notice).trim() : null,
          notice_id: body.notice_id ? String(body.notice_id).trim() : null
        }
      });
      return jsonResponse({ success: true, custom_notice: updates.custom_notice ?? current?.custom_notice ?? "" });
    }

    if (action === "get_support_tickets") {
      const page = Math.max(1, Number(body.page || 1));
      const perPage = Math.max(5, Math.min(50, Number(body.per_page || 15)));
      const statusFilter = String(body.status || "all").trim().toLowerCase();
      const from = (page - 1) * perPage;
      const to = from + perPage - 1;

      let query = supabase
        .from("support_tickets")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);

      if (statusFilter && statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      const { data: tickets, count, error } = await query;
      if (error) return jsonResponse({ success: false, error: error.message }, 500);
      const total = Number(count || 0);
      return jsonResponse({
        success: true,
        tickets: tickets || [],
        page,
        per_page: perPage,
        total,
        total_pages: Math.max(1, Math.ceil(total / perPage))
      });
    }

    if (action === "reply_support_ticket") {
      const ticketId = String(body.ticket_id || "").trim();
      const replyText = String(body.reply || "").trim();
      const nextStatus = String(body.status || "replied").trim();
      if (!ticketId) {
        return jsonResponse({ success: false, error: "معرف التذكرة مطلوب." }, 400);
      }

      const { data: ticket } = await supabase
        .from("support_tickets")
        .select("*")
        .eq("id", ticketId)
        .maybeSingle();
      if (!ticket) return jsonResponse({ success: false, error: "التذكرة غير موجودة." }, 404);

      const nowIso = new Date().toISOString();
      const updates: Record<string, unknown> = {
        status: nextStatus,
        updated_at: nowIso
      };
      if (replyText) {
        updates.admin_reply = replyText;
        updates.replied_by = authCheck.user.email || "super_admin";
        updates.replied_at = nowIso;
      }

      const { error: updErr } = await supabase
        .from("support_tickets")
        .update(updates)
        .eq("id", ticketId);
      if (updErr) return jsonResponse({ success: false, error: updErr.message }, 500);

      if (replyText && ticket.company_id) {
        const { data: lic } = await supabase
          .from("client_licenses")
          .select("id, custom_notice")
          .eq("company_id", ticket.company_id)
          .maybeSingle();
        if (lic) {
          let list: Array<Record<string, unknown>> = [];
          const raw = String(lic.custom_notice || "").trim();
          if (raw.startsWith("[")) {
            try {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) list = parsed;
            } catch (_) {}
          } else if (raw) {
            list = [{ id: `legacy_${raw.length}`, text: raw, created_at: null, read_at: null }];
          }
          list.unshift({
            id: `ticket_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            text: `رد الدعم الفني (${ticket.subject}): ${replyText}`,
            created_at: nowIso,
            read_at: null
          });
          await supabase
            .from("client_licenses")
            .update({ custom_notice: JSON.stringify(list), updated_at: nowIso })
            .eq("id", lic.id);
        }
      }

      await logAdminAction({
        adminEmail: authCheck.user.email || "super_admin",
        actionType: "reply_support_ticket",
        targetCompanyId: ticket.company_id,
        targetCompanyName: ticket.company_name || null,
        details: { ticket_id: ticketId, status: nextStatus, subject: ticket.subject }
      });

      return jsonResponse({ success: true });
    }

    return jsonResponse({ success: false, error: "إجراء غير معروف." }, 400);
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || "خطأ داخلي في الخادم." }, 500);
  }
});
