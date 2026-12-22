package online.pairview.meet;

import android.app.*;
import android.content.Intent;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.util.*;
import java.io.ByteArrayOutputStream;
import java.util.concurrent.atomic.AtomicReference;

// Every capture requires a new Android system dialog. Keep just one in-memory frame.
public final class ProjectionService extends Service {
 private MediaProjection projection;
 private VirtualDisplay display;
 private ImageReader reader;
 private HandlerThread worker;
 private long last;
 static volatile boolean running;
 static final AtomicReference<String> latest=new AtomicReference<>();
 public IBinder onBind(Intent i){return null;}
 public int onStartCommand(Intent intent,int flags,int startId){
  if(intent==null||"stop".equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
  if(projection!=null)return START_NOT_STICKY;
  try{
   NotificationManager manager=getSystemService(NotificationManager.class);
   manager.createNotificationChannel(new NotificationChannel("cast","Screen sharing",NotificationManager.IMPORTANCE_LOW));
   PendingIntent stop=PendingIntent.getService(this,99,new Intent(this,ProjectionService.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
   Notification notice=new Notification.Builder(this,"cast").setSmallIcon(android.R.drawable.ic_menu_view)
    .setContentTitle("Vynora is sharing your screen").setContentText("Tap to stop sharing").setOngoing(true)
    .setContentIntent(stop).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,"Stop sharing",stop).build()).build();
   startForeground(45,notice);
   Intent permission=intent.getParcelableExtra("permission");
   projection=getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,permission);
   projection.registerCallback(new MediaProjection.Callback(){public void onStop(){stopSelf();}},new Handler(Looper.getMainLooper()));
   DisplayMetrics m=getResources().getDisplayMetrics();
   double ratio=Math.min(1.0,960.0/Math.max(m.widthPixels,m.heightPixels));
   int width=(int)(m.widthPixels*ratio)/2*2,height=(int)(m.heightPixels*ratio)/2*2;
   worker=new HandlerThread("VynoraFrame");worker.start();
   reader=ImageReader.newInstance(width,height,PixelFormat.RGBA_8888,2);
   reader.setOnImageAvailableListener(r->{
    try(Image img=r.acquireLatestImage()){
     long now=SystemClock.elapsedRealtime();
     if(img==null||now-last<110||!running)return;
     last=now;
     Image.Plane plane=img.getPlanes()[0];
     Bitmap padded=Bitmap.createBitmap(plane.getRowStride()/plane.getPixelStride(),height,Bitmap.Config.ARGB_8888);
     padded.copyPixelsFromBuffer(plane.getBuffer());
     Bitmap crop=Bitmap.createBitmap(padded,0,0,width,height);
     ByteArrayOutputStream out=new ByteArrayOutputStream();
     crop.compress(Bitmap.CompressFormat.JPEG,74,out);
     if(running)latest.set(Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP));
     if(padded!=crop)crop.recycle();padded.recycle();
    }catch(RuntimeException e){stopSelf();}
   },new Handler(worker.getLooper()));
   display=projection.createVirtualDisplay("Vynora",width,height,m.densityDpi,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,null);
  }catch(Exception e){stopSelf();}
  return START_NOT_STICKY;
 }
 public void onDestroy(){
  running=false;latest.set(null);
  if(display!=null)display.release();
  if(reader!=null)reader.close();
  if(worker!=null)worker.quitSafely();
  if(projection!=null)projection.stop();
  stopForeground(true);super.onDestroy();
 }
}
