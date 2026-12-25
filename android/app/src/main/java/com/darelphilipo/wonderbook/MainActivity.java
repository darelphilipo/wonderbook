package com.darelphilipo.wonderbook;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int TABLET_WIDTH_DP = 600;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // A phone on its side has no room for the two bars and a story, so
        // phones stay upright. Tablets still turn freely.
        if (getResources().getConfiguration().smallestScreenWidthDp < TABLET_WIDTH_DP) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        }
        super.onCreate(savedInstanceState);
    }
}
