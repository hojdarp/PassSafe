package cz.hojdar.passsafe;

import android.accounts.Account;
import android.app.Activity;
import android.content.Intent;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Collections;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Nativní část mobilní aplikace PassSAFE:
 *  - otisk prstu: hlavní heslo se šifruje klíčem v Android Keystore, který jde použít jen po ověření otiskem
 *    (klíč se zneplatní, když se v telefonu změní otisky),
 *  - Google Disk: přístupový token s oprávněním drive.file přes Google Identity (bez okna prohlížeče),
 *  - uložení souboru (záloha, příloha, export) přes systémové okno „Uložit jako“,
 *  - (zákaz snímků obrazovky je v testovací verzi vypnutý).
 */
@CapacitorPlugin(name = "PassSafeNativ")
public class NativPlugin extends Plugin {
    private static final String KLIC = "passsafe-otisk";
    private static final String DISK = "https://www.googleapis.com/auth/drive.file";
    private ActivityResultLauncher<IntentSenderRequest> souhlas;
    private PluginCall cekajici;
    private ActivityResultLauncher<Intent> ulozeni;
    private PluginCall cekaUlozeni;
    private byte[] dataUlozeni;

    @Override
    public void load() {
        souhlas = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::poSouhlasu);
        ulozeni = getActivity().registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::poVyberuSouboru);
        // Snímky obrazovky jsou v testovací verzi povolené (kvůli hlášení chyb). Zákaz: FLAG_SECURE.
    }

    // ------------------------------------------------------------ Google Disk
    @PluginMethod
    public void googleToken(PluginCall call) {
        AuthorizationRequest.Builder b = AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(new Scope(DISK)));
        String ucet = call.getString("ucet");
        if (ucet != null && !ucet.isEmpty()) b.setAccount(new Account(ucet, "com.google"));
        Activity a = getActivity();
        Identity.getAuthorizationClient(a).authorize(b.build())
            .addOnSuccessListener(r -> {
                if (r.hasResolution() && r.getPendingIntent() != null) {
                    cekajici = call;
                    souhlas.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                } else vratToken(call, r);
            })
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage()), "GOOGLE_CHYBA"));
    }

    private void poSouhlasu(ActivityResult res) {
        PluginCall call = cekajici;
        cekajici = null;
        if (call == null) return;
        if (res.getResultCode() != Activity.RESULT_OK || res.getData() == null) { call.reject("Přihlášení zrušeno", "ZAMITNUTO"); return; }
        try {
            vratToken(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(res.getData()));
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "GOOGLE_CHYBA");
        }
    }

    private void vratToken(PluginCall call, AuthorizationResult r) {
        if (r.getAccessToken() == null) { call.reject("Google nevrátil token", "GOOGLE_CHYBA"); return; }
        if (!r.getGrantedScopes().contains(DISK)) { call.reject("Chybí oprávnění k Disku", "CHYBI_OPRAVNENI"); return; }
        JSObject o = new JSObject();
        o.put("token", r.getAccessToken());
        call.resolve(o);
    }

    // ------------------------------------------------------------ uložení souboru
    /** Uloží data (base64) do souboru, který uživatel vybere v systémovém okně. */
    @PluginMethod
    public void ulozSoubor(PluginCall call) {
        String jmeno = call.getString("jmeno"), data = call.getString("data");
        if (jmeno == null || data == null) { call.reject("Chybí data souboru", "ULOZENI_CHYBA"); return; }
        if (cekaUlozeni != null) { call.reject("Ukládání už probíhá", "ULOZENI_CHYBA"); return; }
        try {
            dataUlozeni = Base64.decode(data, Base64.DEFAULT);
            cekaUlozeni = call;
            ulozeni.launch(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, jmeno));
        } catch (Exception e) {
            dataUlozeni = null;
            cekaUlozeni = null;
            call.reject(String.valueOf(e.getMessage()), "ULOZENI_CHYBA");
        }
    }

    private void poVyberuSouboru(ActivityResult res) {
        PluginCall call = cekaUlozeni;
        byte[] data = dataUlozeni;
        cekaUlozeni = null;
        dataUlozeni = null;
        if (call == null) return;
        if (res.getResultCode() != Activity.RESULT_OK || res.getData() == null || res.getData().getData() == null) { call.reject("Zrušeno", "ZRUSENO"); return; }
        try (OutputStream o = getContext().getContentResolver().openOutputStream(res.getData().getData(), "wt")) {
            if (o == null) throw new java.io.IOException("Soubor nejde otevřít");
            o.write(data);
            o.flush();
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "ULOZENI_CHYBA");
            return;
        }
        call.resolve();
    }

    // ------------------------------------------------------------ otisk prstu
    @PluginMethod
    public void otiskDostupny(PluginCall call) {
        int s = BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        JSObject o = new JSObject();
        o.put("dostupny", s == BiometricManager.BIOMETRIC_SUCCESS);
        call.resolve(o);
    }

    private KeyStore ks() throws Exception { KeyStore k = KeyStore.getInstance("AndroidKeyStore"); k.load(null); return k; }

    private SecretKey novyKlic() throws Exception {
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(KLIC, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true)
            .build());
        return g.generateKey();
    }

    /** Zašifruje heslo klíčem, který odemkne jen otisk. Vrátí {iv, ct} v base64. */
    @PluginMethod
    public void otiskUloz(PluginCall call) {
        String heslo = call.getString("heslo");
        if (heslo == null) { call.reject("Chybí heslo"); return; }
        try {
            ks().deleteEntry(KLIC);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, novyKlic());
            over(call, c, "Zapnout otisk prstu", (ok) -> {
                byte[] ct = ok.doFinal(heslo.getBytes(StandardCharsets.UTF_8));
                JSObject o = new JSObject();
                o.put("iv", Base64.encodeToString(ok.getIV(), Base64.NO_WRAP));
                o.put("ct", Base64.encodeToString(ct, Base64.NO_WRAP));
                return o;
            });
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "OTISK_CHYBA");
        }
    }

    /** Po přiložení prstu vrátí heslo. */
    @PluginMethod
    public void otiskNacti(PluginCall call) {
        try {
            SecretKey k = (SecretKey) ks().getKey(KLIC, null);
            if (k == null) { call.reject("Otisk není nastavený", "NENI_ZAPNUTO"); return; }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, Base64.decode(call.getString("iv"), Base64.NO_WRAP)));
            byte[] ct = Base64.decode(call.getString("ct"), Base64.NO_WRAP);
            over(call, c, "Odemknout PassSAFE", (ok) -> {
                JSObject o = new JSObject();
                o.put("heslo", new String(ok.doFinal(ct), StandardCharsets.UTF_8));
                return o;
            });
        } catch (KeyPermanentlyInvalidatedException e) {
            call.reject("Otisky v telefonu se změnily", "OTISK_ZNEPLATNEN");
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "OTISK_CHYBA");
        }
    }

    @PluginMethod
    public void otiskSmaz(PluginCall call) {
        try { ks().deleteEntry(KLIC); } catch (Exception e) { /* nic */ }
        call.resolve();
    }

    private interface Krok { JSObject proved(Cipher c) throws Exception; }

    private void over(PluginCall call, Cipher c, String titulek, Krok krok) {
        getActivity().runOnUiThread(() -> {
            BiometricPrompt p = new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                    try { call.resolve(krok.proved(r.getCryptoObject().getCipher())); }
                    catch (Exception e) { call.reject(String.valueOf(e.getMessage()), "OTISK_CHYBA"); }
                }
                @Override
                public void onAuthenticationError(int kod, CharSequence zprava) {
                    call.reject(String.valueOf(zprava), kod == BiometricPrompt.ERROR_USER_CANCELED || kod == BiometricPrompt.ERROR_NEGATIVE_BUTTON || kod == BiometricPrompt.ERROR_CANCELED ? "ZRUSENO" : "OTISK_CHYBA");
                }
            });
            p.authenticate(new BiometricPrompt.PromptInfo.Builder()
                .setTitle(titulek)
                .setNegativeButtonText("Zrušit")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .build(), new BiometricPrompt.CryptoObject(c));
        });
    }
}
