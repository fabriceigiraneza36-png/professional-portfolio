package com.fabrice.portfolio.tracker;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.graphics.Color;
import android.graphics.Typeface;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final int REQUEST_LOCATION = 21;
    private static final int REQUEST_NOTIFICATIONS = 22;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private EditText baseUrlInput, pairingCodeInput;
    private TextView statusText, pairStateText;
    private Button startButton;

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(8, 10, 12));
        getWindow().setNavigationBarColor(Color.rgb(8, 10, 12));
        setContentView(buildScreen());
        refreshPairState();
    }

    private View buildScreen() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(24), dp(28), dp(24), dp(28));
        root.setBackgroundColor(Color.rgb(8, 10, 12));
        scroll.addView(root);

        root.addView(text("PRIVATE LOCATION SERVICE  ·  FABRICE'S PORTFOLIO", 10, 0xFFD9B987, true), margin(0,0,0,13));
        TextView title = text("Location Companion", 29, Color.WHITE, true);
        title.setTypeface(Typeface.SERIF, Typeface.NORMAL);
        root.addView(title, margin(0,0,0,8));
        TextView intro = text("Pair this device with the portfolio admin panel. When you start sharing, Android keeps the location service running even after the portfolio tab is closed.", 14, 0xFFB5B7BA, false);
        intro.setLineSpacing(dp(4),1f);
        root.addView(intro, margin(0,0,0,24));

        root.addView(text("PORTFOLIO ADDRESS",10,0xFF9A9DA2,true),margin(0,0,0,7));
        baseUrlInput=field(TrackerStore.getBaseUrl(this),"https://your-portfolio-domain");
        root.addView(baseUrlInput,margin(0,0,0,16));

        root.addView(text("ONE-TIME PAIRING CODE",10,0xFF9A9DA2,true),margin(0,0,0,7));
        pairingCodeInput=field("","8-digit code from the admin panel");
        pairingCodeInput.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        root.addView(pairingCodeInput,margin(0,0,0,9));

        Button pairButton=button("PAIR THIS DEVICE");
        root.addView(pairButton,margin(0,0,0,10));
        pairButton.setOnClickListener(view->pairDevice());
        pairStateText=text("",12,0xFF9BE8AC,false);
        root.addView(pairStateText,margin(0,0,0,17));

        startButton=button("START BACKGROUND LOCATION");
        root.addView(startButton,margin(0,0,0,10));
        startButton.setOnClickListener(view->startLocationService());

        Button stopButton=button("STOP LOCATION SHARING");
        stopButton.setTextColor(Color.WHITE);
        stopButton.setBackgroundColor(0xFF24282C);
        root.addView(stopButton,margin(0,0,0,10));
        stopButton.setOnClickListener(view->{
            Intent intent=new Intent(this,TrackingService.class);
            intent.setAction(TrackingService.ACTION_STOP);
            startService(intent);
            setStatus("Location sharing stop requested.");
        });

        Button permissionsButton=button("OPEN LOCATION PERMISSIONS");
        permissionsButton.setTextColor(0xFFD9B987);
        permissionsButton.setBackgroundColor(0xFF171B1F);
        root.addView(permissionsButton,margin(0,0,0,14));
        permissionsButton.setOnClickListener(view->openAppSettings());

        statusText=text("Pair this device before starting location sharing.",12,0xFFB5B7BA,false);
        statusText.setLineSpacing(dp(3),1f);
        root.addView(statusText,margin(0,0,0,20));
        TextView privacy=text("PRIVACY & CONTROL\n\n• Sharing is off until you press Start.\n• Android displays an ongoing notification while sharing.\n• The notification and this app both provide a Stop action.\n• Only the authenticated portfolio admin can view the stored location.\n• The app sends the latest position and basic GPS accuracy; it does not publish it on the public portfolio.",12,0xFF858A90,false);
        privacy.setLineSpacing(dp(4),1f);
        root.addView(privacy);
        return scroll;
    }

    private EditText field(String value,String hint) {
        EditText input=new EditText(this);
        input.setSingleLine(true); input.setText(value); input.setHint(hint);
        input.setTextColor(Color.WHITE); input.setHintTextColor(0xFF777D83);
        input.setTextSize(14); input.setPadding(dp(13),dp(10),dp(13),dp(10));
        input.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xFF666B70));
        return input;
    }
    private TextView text(String value,int size,int color,boolean bold) {
        TextView view=new TextView(this); view.setText(value); view.setTextSize(size); view.setTextColor(color);
        if(bold)view.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        return view;
    }
    private Button button(String label) {
        Button button=new Button(this); button.setText(label); button.setTextSize(11);
        button.setTypeface(Typeface.DEFAULT,Typeface.BOLD); button.setTextColor(0xFF101214);
        button.setAllCaps(false); button.setMinHeight(dp(48)); button.setBackgroundColor(0xFFD9B987);
        return button;
    }
    private LinearLayout.LayoutParams margin(int left,int top,int right,int bottom) {
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT);
        params.setMargins(dp(left),dp(top),dp(right),dp(bottom)); return params;
    }
    private int dp(int value) { return Math.round(value*getResources().getDisplayMetrics().density); }

    private void pairDevice() {
        String baseUrl;
        try { baseUrl=TrackerStore.normalizeBaseUrl(baseUrlInput.getText().toString()); }
        catch(Exception error) { setStatus(error.getMessage()); return; }
        String code=pairingCodeInput.getText().toString().trim();
        if(!code.matches("\\d{8}")) { setStatus("Enter the eight-digit code shown in the portfolio admin panel."); return; }
        setStatus("Pairing this Android device securely…");
        final String selectedBaseUrl=baseUrl;
        executor.execute(()->{
            try {
                JSONObject body=new JSONObject();
                body.put("code",code);
                body.put("deviceLabel",Build.MANUFACTURER+" "+Build.MODEL);
                JSONObject result=TrackerApi.post(selectedBaseUrl,"/api/portfolio/location/claim","",body);
                TrackerStore.setBaseUrl(this,selectedBaseUrl);
                TrackerStore.saveToken(this,result.getString("token"));
                runOnUiThread(()->{
                    pairingCodeInput.setText("");
                    refreshPairState();
                    setStatus("This device is paired. Grant background location permission, then start sharing.");
                });
            } catch(Exception error) {
                runOnUiThread(()->setStatus(error.getMessage()==null?"Pairing failed. Check the code and connection.":error.getMessage()));
            }
        });
    }

    private void refreshPairState() {
        boolean paired=!TrackerStore.getToken(this).isEmpty();
        if(pairStateText!=null) pairStateText.setText(paired
            ?"DEVICE PAIRED · "+Build.MANUFACTURER+" "+Build.MODEL
            :"NOT PAIRED · Generate a code in your portfolio admin panel.");
        if(startButton!=null) startButton.setEnabled(paired);
    }

    private void startLocationService() {
        if(TrackerStore.getToken(this).isEmpty()) { setStatus("Pair this device from the portfolio admin panel first."); return; }
        if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED &&
           checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)!=PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},REQUEST_LOCATION);
            return;
        }
        if(Build.VERSION.SDK_INT>=29 &&
           checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION)!=PackageManager.PERMISSION_GRANTED) {
            new AlertDialog.Builder(this).setTitle("Allow location all the time")
                .setMessage("To keep updating while the portfolio tab is closed and the phone screen is off, open App location permission and choose Allow all the time. The service will remain visible through its ongoing notification.")
                .setNegativeButton("Not now",(dialog,which)->{})
                .setPositiveButton("OPEN SETTINGS",(dialog,which)->openAppSettings()).show();
            return;
        }
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},REQUEST_NOTIFICATIONS);
            return;
        }
        Intent intent=new Intent(this,TrackingService.class);
        intent.setAction(TrackingService.ACTION_START);
        if(Build.VERSION.SDK_INT>=26) startForegroundService(intent); else startService(intent);
        setStatus("Starting the location foreground service. Keep its notification visible while sharing is on.");
    }

    private void openAppSettings() {
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));
    }
    private void setStatus(String message) { if(statusText!=null) statusText.setText(message==null?"":message); }
    @Override protected void onResume() { super.onResume(); refreshPairState(); }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults) {
        super.onRequestPermissionsResult(requestCode,permissions,grantResults);
        if(requestCode==REQUEST_LOCATION||requestCode==REQUEST_NOTIFICATIONS)
            setStatus("Permission response received. Check Location access and Allow all the time in App settings, then press Start again.");
    }
    @Override protected void onDestroy() { super.onDestroy(); executor.shutdown(); }
}
