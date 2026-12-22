package online.pairview.meet;
import android.app.*;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.widget.*;
import android.view.*;

// No contacts, history, video, or pairing links on top of the lock screen.
public final class RingActivity extends Activity {
 private final Handler timer=new Handler(android.os.Looper.getMainLooper());
 private String room;
 private boolean valid(){return room!=null&&!room.isEmpty()&&room.equals(CallListener.ringing)&&!CallListener.active;}
 public void onCreate(Bundle b){
  super.onCreate(b);room=getIntent().getStringExtra("room");
  if(!valid()){finish();return;}
  setShowWhenLocked(true);setTurnScreenOn(true);
  LinearLayout col=new LinearLayout(this);col.setGravity(Gravity.CENTER);col.setOrientation(LinearLayout.VERTICAL);
  TextView title=new TextView(this);title.setText("Incoming Vynora call");title.setTextSize(24);col.addView(title);
  Button yes=new Button(this);yes.setText("Answer with microphone");col.addView(yes);
  Button no=new Button(this);no.setText("Decline");col.addView(no);setContentView(col);
  no.setOnClickListener(v->{if(valid())startService(new Intent(this,CallListener.class).setAction("decline").putExtra("room",room));finish();});
  yes.setOnClickListener(v->{
   if(valid()){
    CallListener.answer=room;
    startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP));
   }
   finish();
  });
  timer.postDelayed(new Runnable(){public void run(){if(!valid())finish();else timer.postDelayed(this,700);}},700);
 }
 protected void onDestroy(){timer.removeCallbacksAndMessages(null);super.onDestroy();}
}
