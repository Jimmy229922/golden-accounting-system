const authState = window.authPageState.createInitialState();
const authApi = window.authPageApi;
const authUi = window.authPageUi;
const { t } = window.i18n?.createPageHelpers?.(() => authState.ar) || { t: (k, f = '') => f };

document.addEventListener('DOMContentLoaded', async () => {
    try {
    if (window.i18n && typeof window.i18n.loadArabicDictionary === 'function') {
        authState.ar = await window.i18n.loadArabicDictionary();
    }

    window.authPageState.initializeDomRefs(authState);

    authState.dom.form.addEventListener('submit', handleSubmit);
    if (authState.dom.passwordToggleBtn) {
        authState.dom.passwordToggleBtn.addEventListener('click', togglePasswordVisibility);
    }
    initPreLoginRestoreFlow();
    initRecoveryFlow();

    await initAuthMode();
    } catch (error) {
        console.error('Initialization Error:', error);
        if (window.toast && typeof window.toast.error === 'function') {
            window.toast.error(t('alerts.initError', 'حدث خطأ أثناء تهيئة الصفحة، يرجى إعادة التحميل'));
        }
    }
});

async function initAuthMode() {
    try {
        const authStatus = await authApi.getAuthStatus();
        if (authStatus.requiresSetup) {
            authUi.applyMode(authState, 'setup', t);
            setPasswordVisibility(false);
        } else {
            authUi.applyMode(authState, 'login', t);
            setPasswordVisibility(false);
            if (authStatus.username) {
                authState.dom.usernameInput.value = authStatus.username;
                authState.dom.usernameInput.select();
            }
        }
    } catch (_) {
        authUi.applyMode(authState, 'setup', t);
        authUi.setStatus(authState, t('auth.errors.authCheckFailed', 'تعذر قراءة حالة الحساب. أنشئ حساب جديد للمتابعة.'), 'error');
    }
}

let selectedAuthCloudPath = '';
let canUsePreLoginCloudRestore = false;

function setAuthRestoreModalStatus(message, type = 'info') {
    const el = document.getElementById('authRestoreModalStatus');
    if (!el) {
        authUi.setStatus(authState, message, type);
        return;
    }
    el.textContent = message || '';
    el.className = 'status auth-restore-modal-status';
    if (type === 'error') el.classList.add('error');
    else if (type === 'success') el.classList.add('success');
}

function formatAuthBackupBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function parseAuthBackupDateParts(item) {
    const rawDate = item.createdAt || item.updatedAt;
    if (rawDate) {
        const d = new Date(rawDate);
        if (!Number.isNaN(d.getTime())) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const hours24 = d.getHours();
            const period = hours24 >= 12 ? 'م' : 'ص';
            const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
            const min = String(d.getMinutes()).padStart(2, '0');
            return {
                datePart: `${yyyy}-${mm}-${dd}`,
                timePart: `${hours12}:${min} ${period}`
            };
        }
    }
    return { datePart: item.name || '-', timePart: '' };
}

function openAuthRestoreModal() {
    const modal = document.getElementById('authRestoreModal');
    const authRestoreBtn = document.getElementById('authRestoreBtn');
    const authCloudRestoreWrap = document.getElementById('authCloudRestoreWrap');
    if (authRestoreBtn) {
        authRestoreBtn.hidden = false;
    }
    if (!modal) {
        handlePreLoginRestore();
        return;
    }
    setAuthRestoreModalStatus('', 'info');
    modal.style.display = 'flex';
    if (authCloudRestoreWrap) {
        authCloudRestoreWrap.hidden = !canUsePreLoginCloudRestore;
        if (canUsePreLoginCloudRestore) {
            loadPreLoginCloudBackups();
        }
    }
}

function closeAuthRestoreModal() {
    const modal = document.getElementById('authRestoreModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

async function initPreLoginRestoreFlow() {
    const authRestoreBtn = document.getElementById('authRestoreBtn');
    const modal = document.getElementById('authRestoreModal');
    const closeIconBtn = document.getElementById('closeAuthRestoreIconBtn');
    const closeBtn = document.getElementById('closeAuthRestoreBtn');
    const localModalBtn = document.getElementById('authLocalRestoreModalBtn');
    const authCloudRestoreBtn = document.getElementById('authCloudRestoreBtn');
    const authRefreshCloudBtn = document.getElementById('authRefreshCloudBtn');

    if (authRestoreBtn) {
        authRestoreBtn.hidden = true;
        authRestoreBtn.addEventListener('click', openAuthRestoreModal);
    }
    if (closeIconBtn) closeIconBtn.addEventListener('click', closeAuthRestoreModal);
    if (closeBtn) closeBtn.addEventListener('click', closeAuthRestoreModal);
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeAuthRestoreModal();
        });
    }
    if (localModalBtn) localModalBtn.addEventListener('click', handlePreLoginRestore);
    if (authCloudRestoreBtn) authCloudRestoreBtn.addEventListener('click', handlePreLoginCloudRestore);
    if (authRefreshCloudBtn) authRefreshCloudBtn.addEventListener('click', loadPreLoginCloudBackups);

    try {
        if (window.electronAPI && typeof window.electronAPI.getClientRuntimeMeta === 'function') {
            const res = await window.electronAPI.getClientRuntimeMeta();
            const runtimeMeta = res?.meta || res;
            const isMultiDevice = Number(runtimeMeta?.maxAllowedMachines || 1) > 1;
            canUsePreLoginCloudRestore = Boolean(runtimeMeta?.features?.cloud_backup) && isMultiDevice;
        }
    } catch (_) {
        canUsePreLoginCloudRestore = false;
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && modal.style.display === 'flex') {
            closeAuthRestoreModal();
            return;
        }
        if (e.ctrlKey && e.shiftKey && (e.code === 'KeyR' || String(e.key || '').toLowerCase() === 'r')) {
            e.preventDefault();
            openAuthRestoreModal();
        }
    });
}

async function handlePreLoginRestore() {
    if (!window.electronAPI || typeof window.electronAPI.restoreDatabase !== 'function') {
        return;
    }
    const btn = document.getElementById('authLocalRestoreModalBtn') || document.getElementById('authRestoreBtn');
    if (btn) btn.disabled = true;
    try {
        const result = await window.electronAPI.restoreDatabase();
        if (result && result.success) {
            setAuthRestoreModalStatus(t('settings.status.restoreSuccessRestart', 'تم الاستعادة بنجاح. سيتم إعادة تشغيل النظام الآن لعرض البيانات.'), 'success');
            if (typeof window.electronAPI.restartApp === 'function') {
                await window.electronAPI.restartApp();
            }
        } else if (result && !result.canceled) {
            setAuthRestoreModalStatus(result.error || 'تعذر استعادة النسخة الاحتياطية.', 'error');
        }
    } catch (_) {
        setAuthRestoreModalStatus('حدث خطأ أثناء استعادة النسخة الاحتياطية.', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function loadPreLoginCloudBackups() {
    const listEl = document.getElementById('authCloudBackupList');
    const btn = document.getElementById('authCloudRestoreBtn');
    if (!listEl || !window.electronAPI || typeof window.electronAPI.listCloudBackups !== 'function') {
        return;
    }
    selectedAuthCloudPath = '';
    listEl.innerHTML = `<div class="auth-cloud-empty">${t('auth.cloudRestoreLoading', 'جاري جلب النسخ السحابية...')}</div>`;
    if (btn) btn.disabled = true;
    try {
        const res = await window.electronAPI.listCloudBackups({ limit: 25 });
        const files = (res && res.success && Array.isArray(res.files)) ? res.files : [];
        if (!files.length) {
            listEl.innerHTML = `<div class="auth-cloud-empty">${t('auth.cloudRestoreEmpty', 'لا توجد نسخ سحابية متاحة')}</div>`;
            return;
        }
        listEl.innerHTML = '';
        files.forEach((f, idx) => {
            const objectPath = String(f.objectPath || '');
            const itemBtn = document.createElement('button');
            itemBtn.type = 'button';
            itemBtn.className = 'auth-cloud-item' + (idx === 0 ? ' is-selected' : '');
            itemBtn.dataset.path = objectPath;

            const { datePart, timePart } = parseAuthBackupDateParts(f);
            const sizeLabel = formatAuthBackupBytes(f.size);

            const topRow = document.createElement('div');
            topRow.className = 'auth-cloud-item-top';

            const dtWrap = document.createElement('span');
            dtWrap.className = 'auth-cloud-item-datetime';
            const dateSpan = document.createElement('span');
            dateSpan.className = 'auth-cloud-item-date';
            dateSpan.textContent = datePart;
            dtWrap.appendChild(dateSpan);
            if (timePart) {
                const sepSpan = document.createElement('span');
                sepSpan.textContent = `• ${timePart}`;
                dtWrap.appendChild(sepSpan);
            }
            topRow.appendChild(dtWrap);

            const badgesWrap = document.createElement('span');
            badgesWrap.className = 'auth-cloud-item-badges';
            if (f.trigger === 'auto_quit') {
                const autoBadge = document.createElement('span');
                autoBadge.className = 'auth-cloud-badge is-auto';
                autoBadge.textContent = 'تلقائي';
                badgesWrap.appendChild(autoBadge);
            }
            if (sizeLabel) {
                const szBadge = document.createElement('span');
                szBadge.className = 'auth-cloud-badge';
                szBadge.textContent = sizeLabel;
                badgesWrap.appendChild(szBadge);
            }
            topRow.appendChild(badgesWrap);
            itemBtn.appendChild(topRow);

            const subParts = [];
            if (f.deviceName) subParts.push(`الجهاز: ${f.deviceName}`);
            if (f.uploadedBy) subParts.push(`المستخدم: ${f.uploadedBy}`);
            if (f.note && f.trigger !== 'auto_quit') subParts.push(f.note);
            if (subParts.length > 0) {
                const subRow = document.createElement('div');
                subRow.className = 'auth-cloud-item-sub';
                subRow.textContent = subParts.join(' • ');
                itemBtn.appendChild(subRow);
            }

            itemBtn.addEventListener('click', () => {
                selectedAuthCloudPath = objectPath;
                listEl.querySelectorAll('.auth-cloud-item').forEach((el) => el.classList.remove('is-selected'));
                itemBtn.classList.add('is-selected');
                if (btn) btn.disabled = !selectedAuthCloudPath;
            });

            if (idx === 0) {
                selectedAuthCloudPath = objectPath;
            }
            listEl.appendChild(itemBtn);
        });
        if (btn) btn.disabled = !selectedAuthCloudPath;
    } catch (_) {
        listEl.innerHTML = `<div class="auth-cloud-empty">${t('auth.cloudRestoreEmpty', 'لا توجد نسخ سحابية متاحة')}</div>`;
    }
}

async function handlePreLoginCloudRestore() {
    const btn = document.getElementById('authCloudRestoreBtn');
    const objectPath = String(selectedAuthCloudPath || '').trim();
    if (!objectPath || !window.electronAPI || typeof window.electronAPI.restoreDatabaseFromCloud !== 'function') {
        return;
    }
    if (!window.confirm(t('settings.alerts.cloudRestoreConfirm', 'سيتم تحميل واستعادة هذه النسخة السحابية واستبدال البيانات الحالية ثم إعادة تشغيل النظام. هل تريد المتابعة؟'))) {
        return;
    }
    if (btn) btn.disabled = true;
    setAuthRestoreModalStatus(t('settings.status.restoring', 'جاري استعادة البيانات من النسخة المختارة...'), 'info');
    try {
        const result = await window.electronAPI.restoreDatabaseFromCloud({ objectPath });
        if (result && result.success) {
            setAuthRestoreModalStatus(t('settings.status.restoreSuccessRestart', 'تم الاستعادة بنجاح. سيتم إعادة تشغيل النظام الآن لعرض البيانات.'), 'success');
            if (typeof window.electronAPI.restartApp === 'function') {
                await window.electronAPI.restartApp();
            }
            return;
        }
        setAuthRestoreModalStatus(result?.error || 'تعذر استعادة النسخة السحابية.', 'error');
    } catch (err) {
        setAuthRestoreModalStatus(err?.message || 'حدث خطأ أثناء استعادة النسخة السحابية.', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

function setPasswordVisibility(isVisible) {
    const shouldShow = Boolean(isVisible);
    authState.dom.passwordInput.type = shouldShow ? 'text' : 'password';

    if (!authState.dom.passwordToggleBtn) {
        return;
    }

    const label = shouldShow ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور';
    const icon = shouldShow ? '🙈' : '🐵';
    const iconEl = authState.dom.passwordToggleBtn.querySelector('.password-toggle-icon');

    authState.dom.passwordToggleBtn.setAttribute('aria-label', label);
    authState.dom.passwordToggleBtn.setAttribute('title', label);
    authState.dom.passwordToggleBtn.setAttribute('aria-pressed', shouldShow ? 'true' : 'false');
    if (iconEl) {
        iconEl.textContent = icon;
    }
}

function togglePasswordVisibility() {
    setPasswordVisibility(authState.dom.passwordInput.type === 'password');
}

async function handleSubmit(event) {
    event.preventDefault();
    authUi.setStatus(authState, '', 'info');

    const username = authState.dom.usernameInput.value.trim();
    const password = authState.dom.passwordInput.value;
    const confirmPassword = authState.dom.confirmPasswordInput.value;

    if (!username || !password) {
        authUi.setStatus(authState, t('auth.errors.usernamePasswordRequired', 'يرجى إدخال اسم المستخدم وكلمة المرور.'), 'error');
        return;
    }

    if (authState.mode === 'setup' && password !== confirmPassword) {
        authUi.setStatus(authState, t('auth.errors.passwordMismatch', 'كلمة المرور وتأكيدها غير متطابقين.'), 'error');
        return;
    }

    authState.dom.submitBtn.disabled = true;

    try {
        if (authState.mode === 'setup') {
            await submitSetup({ username, password });
        } else {
            await submitLogin({ username, password });
        }
    } catch (_) {
        authUi.setStatus(authState, t('auth.errors.loginError', 'حدث خطأ أثناء التحقق من بيانات الدخول.'), 'error');
    } finally {
        authState.dom.submitBtn.disabled = false;
        authState.dom.passwordInput.value = '';
        setPasswordVisibility(false);
        authState.dom.confirmPasswordInput.value = '';
    }
}

async function submitSetup({ username, password }) {
    const setupResult = await authApi.setupAuthAccount({ username, password });

    if (!setupResult.success) {
        authUi.setStatus(authState, setupResult.error || t('auth.errors.setupFailed', 'فشل تفعيل الحساب.'), 'error');
        return;
    }

    authApi.storeSessionToken(authState.authSessionKey, setupResult.sessionToken);
    try {
        sessionStorage.removeItem('user_permissions_cache');
    } catch (_) {
    }

    authUi.setStatus(authState, t('auth.success.setupDone', 'تم تفعيل الحساب بنجاح. جاري الدخول...'), 'success');
    authUi.showLoadingOverlay(t);
    authApi.notifyAuthUnlockedWithDelay(600);
}

async function submitLogin({ username, password }) {
    const loginResult = await authApi.loginAuthAccount({ username, password });

    if (!loginResult.success) {
        authUi.setStatus(authState, loginResult.error || t('auth.errors.loginFailed', 'بيانات الدخول غير صحيحة.'), 'error');
        return;
    }

    if (loginResult.requiresPasswordChange) {
        authUi.applyMode(authState, 'setup', t);
        authState.dom.titleText.textContent = 'تعيين كلمة مرور المدير';
        authState.dom.subtitleText.textContent = 'أول تسجيل دخول: يرجى كتابة كلمة مرور جديدة خاصة بك وتأكيدها.';
        authState.dom.submitBtn.textContent = 'حفظ وتأمين الحساب';
        authState.dom.usernameInput.value = loginResult.username;
        authState.dom.usernameInput.disabled = true;
        authUi.setStatus(authState, 'يرجى إدخال كلمة المرور الجديدة وتأكيدها لحساب المدير.', 'info');
        return;
    }

    authApi.storeSessionToken(authState.authSessionKey, loginResult.sessionToken);
    try {
        sessionStorage.removeItem('user_permissions_cache');
    } catch (_) {
    }

    authUi.setStatus(authState, t('auth.success.loginDone', 'تم تسجيل الدخول بنجاح.'), 'success');
    authUi.showLoadingOverlay(t);
    authApi.notifyAuthUnlockedWithDelay(600);
    setTimeout(() => {
        if (window.location.href.includes('/auth/')) {
            window.location.href = '../shell/index.html';
        }
    }, 950);
}

function initRecoveryFlow() {
    const forgotBtn = document.getElementById('forgotPasswordBtn');
    const recoveryModal = document.getElementById('recoveryModal');
    const closeRecoveryBtn = document.getElementById('closeRecoveryBtn');
    const closeRecoveryIconBtn = document.getElementById('closeRecoveryIconBtn');
    const copyChallengeBtn = document.getElementById('copyChallengeBtn');
    const verifyRecoveryCodeBtn = document.getElementById('verifyRecoveryCodeBtn');
    const recoveryPasswordGroup = document.getElementById('recoveryPasswordGroup');
    const submitRecoveryBtn = document.getElementById('submitRecoveryBtn');
    const challengeText = document.getElementById('recoveryChallengeText');
    const recoveryCodeInput = document.getElementById('recoveryCodeInput');
    const newPasswordInput = document.getElementById('recoveryNewPasswordInput');
    const recoveryStatus = document.getElementById('recoveryStatus');

    if (!forgotBtn || !recoveryModal) return;

    let isCodeVerified = false;

    const resetFlow = () => {
        isCodeVerified = false;
        recoveryStatus.textContent = '';
        recoveryCodeInput.value = '';
        recoveryCodeInput.disabled = false;
        newPasswordInput.value = '';
        newPasswordInput.disabled = true;
        newPasswordInput.placeholder = 'يجب التحقق من كود فك القفل أولاً';
        if (recoveryPasswordGroup) {
            recoveryPasswordGroup.classList.remove('unlocked');
            recoveryPasswordGroup.classList.add('locked');
        }
        if (verifyRecoveryCodeBtn) {
            verifyRecoveryCodeBtn.disabled = false;
            verifyRecoveryCodeBtn.textContent = 'تحقق';
            verifyRecoveryCodeBtn.classList.remove('verified');
        }
        if (submitRecoveryBtn) {
            submitRecoveryBtn.disabled = true;
        }
    };

    const closeModal = () => {
        recoveryModal.style.display = 'none';
        resetFlow();
    };

    forgotBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        resetFlow();
        challengeText.textContent = 'جاري استخراج الرمز...';
        recoveryModal.style.display = 'flex';

        try {
            const res = await authApi.getRecoveryChallenge();
            if (res && res.success) {
                challengeText.textContent = res.challenge;
            } else {
                challengeText.textContent = 'تعذر استخراج رمز الاسترداد';
            }
        } catch (_) {
            challengeText.textContent = 'خطأ في الاتصال';
        }
    });

    if (closeRecoveryBtn) {
        closeRecoveryBtn.addEventListener('click', closeModal);
    }
    if (closeRecoveryIconBtn) {
        closeRecoveryIconBtn.addEventListener('click', closeModal);
    }
    recoveryModal.addEventListener('click', (e) => {
        if (e.target === recoveryModal) {
            closeModal();
        }
    });

    if (copyChallengeBtn) {
        copyChallengeBtn.addEventListener('click', async () => {
            const text = challengeText.textContent.trim();
            if (!text || text.includes('...')) return;
            try {
                await navigator.clipboard.writeText(text);
                const prev = copyChallengeBtn.textContent;
                copyChallengeBtn.textContent = '✓ تم النسخ';
                setTimeout(() => {
                    copyChallengeBtn.textContent = prev;
                }, 1500);
            } catch (_) {}
        });
    }

    const verifyCodeAction = async () => {
        const code = recoveryCodeInput.value.trim().toUpperCase();
        if (!code) {
            recoveryStatus.textContent = 'يرجى إدخال كود فك القفل أولاً.';
            recoveryStatus.style.color = '#ef4444';
            return;
        }

        verifyRecoveryCodeBtn.disabled = true;
        recoveryStatus.textContent = 'جاري التحقق من الكود...';
        recoveryStatus.style.color = '#94a3b8';

        try {
            const res = await authApi.verifyRecoveryCode({ code });
            if (res && res.success) {
                isCodeVerified = true;
                recoveryCodeInput.disabled = true;
                verifyRecoveryCodeBtn.textContent = '✓ تم التحقق';
                verifyRecoveryCodeBtn.classList.add('verified');
                verifyRecoveryCodeBtn.disabled = true;

                if (recoveryPasswordGroup) {
                    recoveryPasswordGroup.classList.remove('locked');
                    recoveryPasswordGroup.classList.add('unlocked');
                }
                newPasswordInput.disabled = false;
                newPasswordInput.placeholder = 'أدخل كلمة المرور الجديدة (6 أحرف أو أكثر)';
                newPasswordInput.focus();

                submitRecoveryBtn.disabled = false;
                recoveryStatus.textContent = 'الكود صحيح. يرجى إدخال كلمة المرور الجديدة.';
                recoveryStatus.style.color = '#34d399';
            } else {
                recoveryStatus.textContent = res.error || 'كود الاسترداد غير صحيح.';
                recoveryStatus.style.color = '#ef4444';
                verifyRecoveryCodeBtn.disabled = false;
            }
        } catch (_) {
            recoveryStatus.textContent = 'حدث خطأ أثناء فحص الكود.';
            recoveryStatus.style.color = '#ef4444';
            verifyRecoveryCodeBtn.disabled = false;
        }
    };

    if (verifyRecoveryCodeBtn) {
        verifyRecoveryCodeBtn.addEventListener('click', verifyCodeAction);
    }

    recoveryCodeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (!isCodeVerified) {
                verifyCodeAction();
            }
        }
    });

    if (submitRecoveryBtn) {
        submitRecoveryBtn.addEventListener('click', async () => {
            if (!isCodeVerified) {
                recoveryStatus.textContent = 'يرجى التحقق من كود فك القفل أولاً.';
                recoveryStatus.style.color = '#ef4444';
                return;
            }

            const code = recoveryCodeInput.value.trim().toUpperCase();
            const newPassword = newPasswordInput.value;

            if (!newPassword) {
                recoveryStatus.textContent = 'يرجى إدخال كلمة المرور الجديدة.';
                recoveryStatus.style.color = '#ef4444';
                return;
            }
            if (newPassword.length < 6) {
                recoveryStatus.textContent = 'كلمة المرور يجب ألا تقل عن 6 أحرف/أرقام.';
                recoveryStatus.style.color = '#ef4444';
                return;
            }

            submitRecoveryBtn.disabled = true;
            recoveryStatus.textContent = 'جاري حفظ كلمة المرور...';
            recoveryStatus.style.color = '#94a3b8';

            try {
                const res = await authApi.verifyRecoveryCode({ code, newPassword });
                if (res && res.success) {
                    recoveryStatus.textContent = res.message || 'تم تعيين كلمة المرور بنجاح!';
                    recoveryStatus.style.color = '#34d399';
                    setTimeout(() => {
                        closeModal();
                        if (authState.dom.usernameInput && res.username) {
                            authState.dom.usernameInput.value = res.username;
                        }
                        if (authState.dom.passwordInput) {
                            authState.dom.passwordInput.value = newPassword;
                        }
                        authUi.setStatus(authState, 'تم تعيين كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.', 'success');
                    }, 1200);
                } else {
                    recoveryStatus.textContent = res.error || 'كود الاسترداد غير صحيح.';
                    recoveryStatus.style.color = '#ef4444';
                    submitRecoveryBtn.disabled = false;
                }
            } catch (_) {
                recoveryStatus.textContent = 'حدث خطأ أثناء معالجة الطلب.';
                recoveryStatus.style.color = '#ef4444';
                submitRecoveryBtn.disabled = false;
            }
        });
    }
}
