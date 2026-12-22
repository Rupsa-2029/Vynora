package online.pairview.meet;
import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import java.io.*;
public final class MainActivity extends Activity {
 static final String BASE=BuildOrigin.URL;
 private WebView view;
 private PermissionRequest pending;
 private ValueCallback<android.net.Uri[]> picker;
 private byte[] saving;
 private String pendingListen;
 private File movie;
 private FileOutputStream movieOut;
 private long expectedBytes;
 private boolean answering,choosingVideo;
 private android.widget.FrameLayout root;
 private android.widget.Button lockCover;
 private void listenNow(String addresses){
  getSharedPreferences(CallListener.STORE,0).edit().putString(CallListener.INBOX,addresses).apply();
  Intent i=new Intent(this,CallListener.class);
  if("[]".equals(addresses))stopService(i);
  else try{startForegroundService(i);}catch(Exception e){view.evaluateJavascript("androidAlertState(false)",null);}
 }
 private void takeAnswer(){
  String room=CallListener.answer;
  if(room.isEmpty())return;
  CallListener.answer="";
  if(CallListener.active)return;
  // The web client re-reads its own inbox and matches the exact live room before accepting.
  // The service may already have cleared the notification when this activity resumed.
  answering=true;
  if(getSystemService(android.app.KeyguardManager.class).isKeyguardLocked()){
   lockCover.setVisibility(View.VISIBLE);
   view.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
   view.setEnabled(false);setShowWhenLocked(true);setTurnScreenOn(true);
  }
  view.evaluateJavascript("if(typeof closed!=='undefined'&&closed){location.reload()}else{window.answerAndroidCall?.("+org.json.JSONObject.quote(room)+")}",null);
  view.postDelayed(()->{if(answering&&!CallListener.active)endLocked();},30000);
 }
 private void endLocked(){
  answering=false;
  if(lockCover.getVisibility()==View.VISIBLE){
   setShowWhenLocked(false);setTurnScreenOn(false);
   if(getSystemService(android.app.KeyguardManager.class).isKeyguardLocked()){finish();return;}
   lockCover.setVisibility(View.GONE);view.setEnabled(true);
   view.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
  }
 }
 protected void onNewIntent(Intent i){
  super.onNewIntent(i);
  if(!CallListener.answer.isEmpty())view.evaluateJavascript("typeof closed!=='undefined'&&closed",result->{
   if("true".equals(result))view.reload();else takeAnswer();
  });
 }
 protected void onResume(){super.onResume();CallListener.visible=true;}
 protected void onPause(){CallListener.visible=false;super.onPause();}
 private void clearMovie(){
  try{if(movieOut!=null)movieOut.close();}catch(Exception ignored){}
  if(movie!=null)movie.delete();movie=null;movieOut=null;
 }

 public void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  view=new WebView(this);view.setBackgroundColor(0xff10131d);
  view.setOnApplyWindowInsetsListener((v,insets)->{
   v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;
  });
  root=new android.widget.FrameLayout(this);root.addView(view);
  lockCover=new android.widget.Button(this);lockCover.setText("Vynora audio call · Tap to hang up");lockCover.setBackgroundColor(0xff10131d);
  lockCover.setVisibility(View.GONE);lockCover.setOnClickListener(v->{view.evaluateJavascript("if(auth&&!closed)end('Call ended',true)",null);endLocked();});
  root.addView(lockCover,new android.widget.FrameLayout.LayoutParams(-1,-1));setContentView(root);
  WebSettings s=view.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMediaPlaybackRequiresUserGesture(false);
  view.addJavascriptInterface(new Object(){
   @JavascriptInterface public void listen(String addresses){
    try{
     org.json.JSONArray list=new org.json.JSONArray(addresses);
     if(list.length()>40)return;
     for(int i=0;i<list.length();i++)if(!list.getString(i).matches("[a-f0-9-]{36}"))return;
    }catch(Exception e){return;}
    runOnUiThread(()->{
     if(!"[]".equals(addresses)&&android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
      pendingListen=addresses;requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},91);
     }else listenNow(addresses);
    });
   }
   @JavascriptInterface public boolean listening(){return !"[]".equals(getSharedPreferences(CallListener.STORE,0).getString(CallListener.INBOX,"[]"));}
   @JavascriptInterface public void callActive(boolean on){
    CallListener.active=on;runOnUiThread(()->{if(!on){endLocked();if(android.os.Build.VERSION.SDK_INT>=31)getSystemService(android.media.AudioManager.class).clearCommunicationDevice();}});
   }
   @JavascriptInterface public void pip(){
    runOnUiThread(()->{if(CallListener.active&&lockCover.getVisibility()!=View.VISIBLE)try{enterPictureInPictureMode(new android.app.PictureInPictureParams.Builder().build());}catch(Exception e){toast("Picture in picture unavailable");}});
   }
   @JavascriptInterface public void bluetooth(){
    runOnUiThread(()->{
     if(android.os.Build.VERSION.SDK_INT<31){toast("Use system audio output settings");return;}
     android.media.AudioManager manager=getSystemService(android.media.AudioManager.class);
     java.util.List<android.media.AudioDeviceInfo> devices=manager.getAvailableCommunicationDevices();
     String[] names=new String[devices.size()];
     for(int i=0;i<names.length;i++)names[i]=devices.get(i).getProductName()+" · "+devices.get(i).getType();
     new android.app.AlertDialog.Builder(MainActivity.this).setTitle("Call audio").setItems(names,(d,i)->{
      try{if(!manager.setCommunicationDevice(devices.get(i)))toast("Device unavailable");}catch(Exception e){toast("Use system settings");}
     }).show();
    });
   }
   @JavascriptInterface public boolean beginVideo(String name,long size){
    if(movie!=null||size<=0||size>250000000||!name.matches("Vynora-[0-9]+[.](mp4|webm)"))return false;
    try{movie=File.createTempFile("vynora-",name.endsWith(".mp4")?".mp4":".webm",getCacheDir());movieOut=new FileOutputStream(movie);expectedBytes=size;return true;}
    catch(Exception e){clearMovie();return false;}
   }
   @JavascriptInterface public boolean videoChunk(String data){
    if(movieOut==null||data==null||data.length()>180000)return false;
    try{byte[] part=android.util.Base64.decode(data,android.util.Base64.DEFAULT);if(part.length>expectedBytes)return false;movieOut.write(part);expectedBytes-=part.length;return true;}
    catch(Exception e){clearMovie();return false;}
   }
   @JavascriptInterface public void finishVideo(boolean complete){
    if(movieOut==null)return;
    if(!complete||expectedBytes!=0){clearMovie();return;}
    try{movieOut.close();movieOut=null;}catch(Exception e){clearMovie();return;}
    runOnUiThread(()->{
     try{
      boolean mp4=movie.getName().endsWith(".mp4");
      Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mp4?"video/mp4":"video/webm");
      i.putExtra(Intent.EXTRA_TITLE,"Vynora-"+System.currentTimeMillis()+(mp4?".mp4":".webm"));choosingVideo=true;startActivityForResult(i,92);
     }catch(Exception e){choosingVideo=false;clearMovie();toast("Cannot open storage picker");}
    });
   }
   @JavascriptInterface public void project(){
    runOnUiThread(()->{
     if(ProjectionService.running)return;
     try{startActivityForResult(getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(),84);}
     catch(Exception e){toast("Screen sharing unavailable");}
    });
   }
   @JavascriptInterface public String frame(){
    if(!ProjectionService.running)return "stop";
    String data=ProjectionService.latest.getAndSet(null);return data==null?"":data;
   }
   @JavascriptInterface public void stopProjection(){stopCast();}
   @JavascriptInterface public void pickContact(){
    runOnUiThread(()->{try{
     startActivityForResult(new Intent(Intent.ACTION_PICK,android.provider.ContactsContract.Contacts.CONTENT_URI),83);
    }catch(Exception e){toast("Enter a name manually");}});
   }
   @JavascriptInterface public void sharePair(String link){
    if(link==null||!link.startsWith(BASE+"/#contact=")||link.length()>256)return;
    runOnUiThread(()->{
     Intent i=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,link);
     startActivity(Intent.createChooser(i,"Share private Vynora contact"));
    });
   }
   @JavascriptInterface public void calendar(String url){
    if(url==null||!url.startsWith("https://calendar.google.com/calendar/render?")||url.length()>4096)return;
    runOnUiThread(()->{try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,android.net.Uri.parse(url)));}catch(Exception e){toast("Calendar unavailable");}});
   }
   @JavascriptInterface public void printNotes(){
    runOnUiThread(()->{
     android.print.PrintManager pm=(android.print.PrintManager)getSystemService(PRINT_SERVICE);
     if(pm!=null)pm.print("Vynora",view.createPrintDocumentAdapter("Vynora"),null);
    });
   }
   @JavascriptInterface public void save(String name,String data){
    if(name==null||data==null||name.length()>120||data.length()>1600000)return;
    runOnUiThread(()->{
     if(saving!=null)return;
     try{
      saving=android.util.Base64.decode(data,android.util.Base64.DEFAULT);
      android.content.Intent i=new android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT);
      i.addCategory(android.content.Intent.CATEGORY_OPENABLE);i.setType("application/octet-stream");
      i.putExtra(android.content.Intent.EXTRA_TITLE,new File(name).getName());startActivityForResult(i,82);
     }catch(Exception e){saving=null;toast("Save unavailable");}
    });
   }
   @JavascriptInterface public void share(String target,String room){
    if(room==null||!room.matches("[a-f0-9-]{36}"))return;
    String link=BASE+"/#join="+room;
    String text="Join my Vynora meeting "+link;
    runOnUiThread(()->{
     android.content.Intent share=new android.content.Intent(android.content.Intent.ACTION_SEND);
     share.setType("text/plain");share.putExtra(android.content.Intent.EXTRA_TEXT,text);
     if("wa".equals(target))share.setPackage("com.whatsapp");
     else if("tg".equals(target))share.setPackage("org.telegram.messenger");
     try{startActivity(share.getPackage()==null?android.content.Intent.createChooser(share,"Invite to Vynora"):share);}
     catch(android.content.ActivityNotFoundException e){share.setPackage(null);startActivity(android.content.Intent.createChooser(share,"Invite to Vynora"));}
    });
   }
  },"VynoraAndroid");
  view.setWebViewClient(new WebViewClient(){
   public void onPageFinished(WebView w,String url){if(url.equals(BASE+"/app"))takeAnswer();}
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
   public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
    String url=req.getUrl().toString();
    if(!req.isForMainFrame()&&req.getMethod().equals("GET")&&url.startsWith("https://raw.githubusercontent.com/")&&url.length()<=520)return null;
    if(url.startsWith(BASE+"/static/")&&url.substring(BASE.length()+8).matches("[a-zA-Z0-9_.-]+"))try{
  return new WebResourceResponse(url.endsWith(".js")?"application/javascript":url.endsWith(".wasm")?"application/wasm":"application/octet-stream",null,getAssets().open(url.substring(BASE.length()+1)));
 }catch(IOException ignored){}
 if((url.equals(BASE+"/api/meet")||url.equals(BASE+"/api/session"))&&req.getMethod().equals("POST"))return null;
    if(url.equals(BASE+"/app")&&req.isForMainFrame())try{
      return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
    }catch(IOException ignored){}
    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
   }
  });
  view.setWebChromeClient(new WebChromeClient(){
   public boolean onShowFileChooser(WebView v,ValueCallback<android.net.Uri[]> callback,FileChooserParams params){
    if(picker!=null)return false;
    picker=callback;
    try{
     android.content.Intent i=new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
     i.addCategory(android.content.Intent.CATEGORY_OPENABLE);i.setType("*/*");startActivityForResult(i,81);return true;
    }catch(Exception e){picker=null;return false;}
   }
   public boolean onJsConfirm(WebView w,String origin,String msg,JsResult result){
    new android.app.AlertDialog.Builder(MainActivity.this).setTitle("Vynora").setMessage(msg).setPositiveButton("Allow",(d,i)->result.confirm()).setNegativeButton("Decline",(d,i)->result.cancel()).setOnCancelListener(d->result.cancel()).show();return true;
   }
   public void onPermissionRequest(PermissionRequest request){
    String[] r=request.getResources();
    if(!request.getOrigin().toString().replaceAll("/$","").equals(BASE)||pending!=null||r.length!=1){request.deny();return;}
    String perm;
    if(r[0].equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE))perm=android.Manifest.permission.CAMERA;
    else if(r[0].equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE))perm=android.Manifest.permission.RECORD_AUDIO;
    else {request.deny();return;}
    if(checkSelfPermission(perm)==PackageManager.PERMISSION_GRANTED)request.grant(r);
    else{pending=request;requestPermissions(new String[]{perm},9);}
   }
   public void onPermissionRequestCanceled(PermissionRequest request){if(pending==request)pending=null;}
  });
  view.loadUrl(BASE+"/app");
 }
 private void toast(String msg){android.widget.Toast.makeText(this,msg,android.widget.Toast.LENGTH_SHORT).show();}
 protected void onActivityResult(int request,int result,android.content.Intent data){
  super.onActivityResult(request,result,data);
  android.net.Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
  if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
  if(request==92&&movie!=null){
   choosingVideo=false;
   if(uri==null){clearMovie();return;}
   final android.net.Uri dest=uri;
   final File src=movie;movie=null;
   new Thread(()->{
    try(InputStream in=new FileInputStream(src);OutputStream out=getContentResolver().openOutputStream(dest)){
     byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);
     out.flush();runOnUiThread(()->toast("Video saved"));
    }catch(Exception e){runOnUiThread(()->toast("Save failed. Choose another location."));}
    finally{src.delete();}
   }).start();return;
  }
  if(request==84){
   if(result==RESULT_OK&&data!=null){
    try{
     ProjectionService.latest.set(null);ProjectionService.running=true;
     startForegroundService(new Intent(this,ProjectionService.class).putExtra("permission",data));
     view.evaluateJavascript("window.androidProjection(true)",null);
    }catch(Exception ex){stopCast();toast("Screen sharing unavailable");}
   }
   return;
  }
  if(request==83&&uri!=null){
   String key=android.provider.ContactsContract.Contacts.DISPLAY_NAME;
   try(android.database.Cursor cursor=getContentResolver().query(uri,new String[]{key},null,null,null)){
    if(cursor!=null&&cursor.moveToFirst()){
     String name=cursor.getString(0);
     view.evaluateJavascript("document.getElementById('alias').value="+org.json.JSONObject.quote(name)+".slice(0,28)",null);
    }
   }catch(Exception ex){toast("Enter a name manually");}
   return;
  }
  if(request==81&&picker!=null){picker.onReceiveValue(uri==null?null:new android.net.Uri[]{uri});picker=null;}
  if(request==82&&saving!=null){
   byte[] bytes=saving;saving=null;
   if(uri==null)return;
   final android.net.Uri dest=uri;
   new Thread(()->{try(OutputStream stream=getContentResolver().openOutputStream(dest)){
    stream.write(bytes);
   }catch(Exception ex){runOnUiThread(()->toast("Save failed"));}}).start();
  }
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] grants){
  super.onRequestPermissionsResult(code,p,grants);
  if(code==91&&pendingListen!=null){
   if(grants.length==1&&grants[0]==PackageManager.PERMISSION_GRANTED)listenNow(pendingListen);
   else view.evaluateJavascript("androidAlertState(false)",null);
   pendingListen=null;
  }
  if(code==9&&pending!=null){PermissionRequest r=pending;pending=null;if(grants.length==1&&grants[0]==PackageManager.PERMISSION_GRANTED)r.grant(r.getResources());else r.deny();}
 }
 public void onBackPressed(){
  if(lockCover.getVisibility()==View.VISIBLE){lockCover.performClick();return;}
  view.evaluateJavascript("if(typeof ring!=='undefined'&&ring)rejectIncoming();else if(document.getElementById('panel').open)document.getElementById('panel').close();else if(auth&&!closed)document.getElementById('leave').click();else window.close();",null);
 view.evaluateJavascript("typeof auth==='undefined'||!auth||closed",v->{if("true".equals(v))finish();});}
 protected void onStop(){if(!isInPictureInPictureMode()&&!choosingVideo)view.evaluateJavascript("if(typeof media==='function'){if(camera)media('cam');if(audio)media('mic')}",null);super.onStop();}
 private void stopCast(){
  ProjectionService.running=false;ProjectionService.latest.set(null);stopService(new Intent(this,ProjectionService.class));
 }
 protected void onDestroy(){CallListener.active=false;clearMovie();stopCast();view.destroy();super.onDestroy();}
}
