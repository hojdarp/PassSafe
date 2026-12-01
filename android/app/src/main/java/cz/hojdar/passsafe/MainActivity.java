package cz.hojdar.passsafe;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativPlugin.class);
        super.onCreate(savedInstanceState);
        // Barva pruhů za stavovým řádkem a spodní lištou telefonu (obsah aplikace je od nich odsazený).
        View obal = (View) getBridge().getWebView().getParent();
        if (obal != null) obal.setBackgroundColor(Color.parseColor("#141417"));
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#141417"));
    }
}
