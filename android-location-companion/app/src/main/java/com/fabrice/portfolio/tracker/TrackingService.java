package com.fabrice.portfolio.tracker;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class TrackingService extends Service implements LocationListener {
    public static final String ACTION_START="com.fabrice.portfolio.tracker.START";
    public static final String ACTION_STOP="com.fabrice.portfolio.tracker.STOP";
    private static final String CHANNEL_ID="portfolio_location_sharing";
    private static final int NOTIFICATION_ID=4107;
    private final ExecutorService network=Executors.newSingleThreadExecutor();
    private final Handler handler=new Handler(Looper.getMainLooper());
    private LocationManager locationManager;
    private Location latestLocation;
    private boolean serverStarted=false, stopping=false;
    private long lastUploadAt=0L;

    private final Runnable heartbeat=new Runnable() {
        @Override public void run() {
            if(!stopping&&latestLocation!=null) uploadLocation(latestLocation);
            if(!stopping) handler.postDelayed(this,30000L);
        }
    };

    @Override public void onCreate() {
        super.onCreate();
        locationManager=(LocationManager)getSystemService(LOCATION_SERVICE);
        createNotificationChannel();
    }

    @Override public int onStartCommand(Intent intent,int flags,int startId) {
        String action=intent==null?ACTION_START:intent.getAction();
        if(ACTION_STOP.equals(action)) { stopSharing(); return START_NOT_STICKY; }
        if(TrackerStore.getToken(this).isEmpty()) { stopSelf(); return START_NOT_STICKY; }
        try {
            startForeground(NOTIFICATION_ID,buildNotification("Connecting to the portfolio…"));
            // Queue the server-side start before any cached or freshly acquired GPS fix.
            if(!serverStarted) { serverStarted=true; postDeviceAction("start",null); }
            requestLocationUpdates();
            handler.removeCallbacks(heartbeat);
            handler.postDelayed(heartbeat,30000L);
        } catch(SecurityException error) {
            updateNotification("Location permission is missing. Open the companion app to fix it.");
            stopSelf();
        }
        return START_STICKY;
    }

    private void requestLocationUpdates() {
        if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED &&
           checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)!=PackageManager.PERMISSION_GRANTED)
            throw new SecurityException("Location permission is missing.");
        try {
            Location cached=locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            if(cached!=null&&System.currentTimeMillis()-cached.getTime()<120000L) {
                latestLocation=cached;
                uploadLocation(cached);
            }
        } catch(SecurityException ignored) {}
        if(locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER))
            locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER,15000L,0f,this,Looper.getMainLooper());
        if(locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER))
            locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER,20000L,0f,this,Looper.getMainLooper());
        updateNotification("Waiting for a fresh GPS position…");
    }

    @Override public void onLocationChanged(Location location) {
        if(location==null||stopping) return;
        latestLocation=new Location(location);
        uploadLocation(latestLocation);
        updateNotification("Last position sent · "+java.text.DateFormat.getTimeInstance().format(new java.util.Date()));
    }

    private void uploadLocation(Location location) {
        long now=System.currentTimeMillis();
        if(now-lastUploadAt<12000L) return;
        lastUploadAt=now;
        JSONObject body=new JSONObject();
        try {
            body.put("action","update");
            body.put("latitude",location.getLatitude());
            body.put("longitude",location.getLongitude());
            body.put("accuracy",location.hasAccuracy()?location.getAccuracy():JSONObject.NULL);
            body.put("altitude",location.hasAltitude()?location.getAltitude():JSONObject.NULL);
            body.put("speed",location.hasSpeed()?location.getSpeed():JSONObject.NULL);
            body.put("heading",location.hasBearing()?location.getBearing():JSONObject.NULL);
        } catch(Exception ignored) {}
        postDeviceAction("update",body);
    }

    private void postDeviceAction(String action,JSONObject locationPayload) {
        network.execute(()->{
            try {
                JSONObject body=locationPayload==null?new JSONObject():locationPayload;
                body.put("action",action);
                TrackerApi.post(TrackerStore.getBaseUrl(this),"/api/portfolio/location/device",TrackerStore.getToken(this),body);
            } catch(Exception error) {
                if(error instanceof TrackerApi.ApiException) {
                    int code=((TrackerApi.ApiException)error).statusCode;
                    if(code==401||code==409) { handler.post(this::stopForServerRejection); return; }
                }
                updateNotification("Connection interrupted · will retry with the next location update");
            }
        });
    }

    private void stopForServerRejection() {
        stopping=true;
        handler.removeCallbacks(heartbeat);
        try { locationManager.removeUpdates(this); } catch(Exception ignored) {}
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void updateNotification(String message) {
        NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
        manager.notify(NOTIFICATION_ID,buildNotification(message));
    }

    private Notification buildNotification(String message) {
        Intent openIntent=new Intent(this,MainActivity.class);
        PendingIntent openPending=PendingIntent.getActivity(this,1,openIntent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Intent stopIntent=new Intent(this,TrackingService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPending=PendingIntent.getService(this,2,stopIntent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CHANNEL_ID):new Notification.Builder(this);
        builder.setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("Portfolio location sharing is on")
            .setContentText(message)
            .setStyle(new Notification.BigTextStyle().bigText(message))
            .setContentIntent(openPending)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_media_pause,"Stop sharing",stopPending);
        return builder.build();
    }

    private void createNotificationChannel() {
        if(Build.VERSION.SDK_INT>=26) {
            NotificationChannel channel=new NotificationChannel(CHANNEL_ID,"Portfolio location sharing",NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Visible while this device is sharing its location with its portfolio admin.");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }

    private void stopSharing() {
        if(stopping) { stopSelf(); return; }
        stopping=true;
        handler.removeCallbacks(heartbeat);
        try { locationManager.removeUpdates(this); } catch(Exception ignored) {}
        postDeviceAction("stop",null);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        stopping=true;
        handler.removeCallbacks(heartbeat);
        try { if(locationManager!=null) locationManager.removeUpdates(this); } catch(Exception ignored) {}
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public void onProviderEnabled(String provider) {}
    @Override public void onProviderDisabled(String provider) { updateNotification("Device location provider is disabled. Turn on Location to resume."); }
    @Override public void onStatusChanged(String provider,int status,android.os.Bundle extras) {}
}
