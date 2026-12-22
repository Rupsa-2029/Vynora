package online.pairview.meet;
import android.app.*;
import android.content.*;
import android.os.*;
import android.media.*;
import org.json.*;
import java.net.*;
import java.io.*;
import java.util.concurrent.*;

// Explicit opt-in. Poll only while the persistent notification is enabled.
public final class CallListener extends Service {
 static final String STORE="call-listener",INBOX="addresses";
 static volatile boolean active,visible;
 static volatile String ringing="",answer="";
 private static final int LISTENING=51,INCOMING=52;
 private final ScheduledExecutorService worker=Executors.newSingleThreadScheduledExecutor();
 private NotificationManager nm;
 private volatile boolean stopped;
 private String address;
 private SharedPreferences prefs;
 public IBinder onBind(Intent i){return null;}
 public void onCreate(){
  super.onCreate();
  prefs=getSharedPreferences(STORE,0);nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("listener","Incoming call listener",NotificationManager.IMPORTANCE_LOW));
  NotificationChannel calls=new NotificationChannel("calls","Incoming calls",NotificationManager.IMPORTANCE_HIGH);
  calls.setSound(android.provider.Settings.System.DEFAULT_RINGTONE_URI,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
  calls.enableVibration(true);nm.createNotificationChannel(calls);
  Intent off=new Intent(this,CallListener.class).setAction("stop");
  PendingIntent stop=PendingIntent.getService(this,1,off,PendingIntent.FLAG_IMMUTABLE);
  startForeground(LISTENING,new Notification.Builder(this,"listener").setSmallIcon(getApplicationInfo().icon)
   .setContentTitle("Vynora call alerts on").setContentText("Listening for paired calls · Uses battery and data")
   .setOngoing(true).addAction(new Notification.Action.Builder(null,"Stop alerts",stop).build()).build());
  worker.scheduleWithFixedDelay(this::poll,1,5,TimeUnit.SECONDS);
 }
 public int onStartCommand(Intent intent,int flags,int start){
  if("[]".equals(prefs.getString(INBOX,"[]"))||intent!=null&&"stop".equals(intent.getAction())){
   prefs.edit().putString(INBOX,"[]").apply();stopSelf();return START_NOT_STICKY;
  }
  if(intent!=null&&"decline".equals(intent.getAction()))decline(intent.getStringExtra("room"));
  return START_STICKY;
 }
 private JSONObject post(JSONObject data)throws Exception{
  HttpURLConnection h=(HttpURLConnection)new URL(MainActivity.BASE+"/api/meet").openConnection();
  try{
   h.setConnectTimeout(6000);h.setReadTimeout(6500);h.setInstanceFollowRedirects(false);
   h.setRequestMethod("POST");h.setRequestProperty("Content-Type","application/json");h.setDoOutput(true);
   try(OutputStream out=h.getOutputStream()){out.write(data.toString().getBytes("UTF-8"));}
   try(BufferedReader r=new BufferedReader(new InputStreamReader(h.getInputStream(),"UTF-8"))){return new JSONObject(r.readLine());}
  }finally{h.disconnect();}
 }
 private void clear(){nm.cancel(INCOMING);ringing="";}
 private void decline(String room){
  worker.execute(()->{if(room==null||!room.equals(ringing))return;clear();
   try{post(new JSONObject().put("op","decline").put("room",room).put("direct",address));}catch(Exception ignored){}
  });
 }
 private void poll(){
  if(stopped)return;
  if(active||visible){clear();return;}
  try{
   String entries=prefs.getString(INBOX,"[]");
   if("[]".equals(entries)){clear();return;}
   JSONObject call=post(new JSONObject().put("op","listen").put("addresses",new JSONArray(entries)));
   String room=call.optString("room","");
   if(stopped||active||visible||!entries.equals(prefs.getString(INBOX,"[]"))||!room.matches("[a-f0-9-]{36}")){clear();return;}
   if(room.equals(ringing))return;
   address=call.getString("address");
   Intent launch=new Intent(this,RingActivity.class).putExtra("room",room);
   Intent decline=new Intent(this,CallListener.class).setAction("decline").putExtra("room",room);
   int options=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
   PendingIntent open=PendingIntent.getActivity(this,room.hashCode(),launch,options);
   PendingIntent reject=PendingIntent.getService(this,room.hashCode(),decline,options);
   Notification.Builder n=new Notification.Builder(this,"calls").setCategory(Notification.CATEGORY_CALL)
    .setSmallIcon(getApplicationInfo().icon).setContentTitle("Incoming Vynora call").setContentText("Tap to review or answer")
    .setContentIntent(open).setOngoing(true).setTimeoutAfter(Math.max(1000,call.getLong("remaining")))
    .setVisibility(Notification.VISIBILITY_PUBLIC);
   if(Build.VERSION.SDK_INT>=31)n.setStyle(Notification.CallStyle.forIncomingCall(new Person.Builder().setName("Vynora contact").build(),reject,open));
   else n.addAction(new Notification.Action.Builder(null,"Decline",reject).build()).addAction(new Notification.Action.Builder(null,"View call",open).build());
   if(Build.VERSION.SDK_INT<34||nm.canUseFullScreenIntent())n.setFullScreenIntent(open,true);
   ringing=room;nm.notify(INCOMING,n.build());
  }catch(Exception ignored){/* Do not log private inboxes. Retry on next tick. */}
 }
 public void onDestroy(){stopped=true;worker.shutdownNow();clear();super.onDestroy();}
}
