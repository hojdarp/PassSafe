package cz.hojdar.passsafe;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private long posledniZpet = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativPlugin.class);
        super.onCreate(savedInstanceState);
        // V přehledu spuštěných aplikací se neukazuje obsah trezoru (Android 13+). Snímky obrazovky fungují dál.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) setRecentsScreenshotEnabled(false);
        // Barva pruhů za stavovým řádkem a spodní lištou telefonu (obsah aplikace je od nich odsazený).
        View obal = (View) getBridge().getWebView().getParent();
        if (obal != null) obal.setBackgroundColor(Color.parseColor("#141417"));
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#141417"));

        // Systémové Zpět: nejdřív zpět v aplikaci; na začátku ukončit až druhým stiskem do 2 s.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge().getWebView();
                if (wv != null && wv.canGoBack()) { wv.goBack(); return; }
                long ted = SystemClock.elapsedRealtime();
                if (ted - posledniZpet < 2000) { finish(); return; }
                posledniZpet = ted;
                Toast.makeText(MainActivity.this, "Pro ukončení stiskni Zpět ještě jednou", Toast.LENGTH_SHORT).show();
            }
        });
    }
}
