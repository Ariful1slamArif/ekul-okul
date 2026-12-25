package io.github.ariful1slamarif.ekulokul;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        limitTextSize();
    }

    /** Everything has to fit on one screen beside the board, so larger system text would cut off the lessons. */
    private void limitTextSize() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebSettings settings = getBridge().getWebView().getSettings();
        if (settings.getTextZoom() > 100) settings.setTextZoom(100);
    }
}
