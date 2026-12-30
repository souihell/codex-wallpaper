using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.IO;
using System.Diagnostics;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Dict=System.Collections.Generic.Dictionary<string,object>;

public partial class AstraStudio {
 static Entry entryView;
 public static void EnableEntry(string exe){
  entryView=new Entry(exe);
  entryView.Begin();
 }
 public static void ReloadEntry(){if(entryView!=null)entryView.LoadOptions();}
 public static void StopEntry(){if(entryView!=null)entryView.Finish();}
 public static void AfterSwitch(){pending=false;SetTime();if(web!=null)Refresh();}
 static void ActionFromEntry(string act){
  if(act=="open"){Open();return;}
  if(act=="none")return;
  if(act=="menu"){entryView.Popup();return;}
  Run(new Dict{{"cmd","quick"},{"action",act}});
 }
 sealed class Entry:Form {
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
  [DllImport("user32.dll")]static extern bool GetClientRect(IntPtr h,out RECT rect);
  [DllImport("user32.dll")]static extern bool ClientToScreen(IntPtr h,ref Point point);
  [DllImport("user32.dll")]static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")]static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
  [StructLayout(LayoutKind.Sequential)]struct RECT{public int l,t,r,b;}
  readonly string exe;
  readonly string path=Path.Combine(home,"entry.json");
  readonly string position=Path.Combine(home,"entry-position.json");
  readonly Timer clock=new Timer(),single=new Timer();
  readonly NotifyIcon tray=new NotifyIcon();
  readonly ToolTip tooltip=new ToolTip();
  readonly ContextMenuStrip menu=new ContextMenuStrip();
  Dict opt=new Dict();Dict actions=new Dict();
  bool hover,held,moved,night,hasPosition,overMenu;
  double xRatio,yRatio;
  Point start,original;
  IntPtr lastWindow;bool match;
  Rectangle area;
  int size=16;
  DateTime nextCheck=DateTime.MinValue,lastWrite,lastWheel=DateTime.MinValue;
  string status="";
  protected override bool ShowWithoutActivation {get{return true;}}
  protected override CreateParams CreateParams{get{var c=base.CreateParams;c.ExStyle|=0x08000080;return c;}}
  string Str(string key,string def){object x;return opt.TryGetValue(key,out x)?Convert.ToString(x):def;}
  bool Flag(string key,bool def){object x;return opt.TryGetValue(key,out x)&&x is bool?(bool)x:def;}
  int Val(string key,int def,int lo,int hi){int x;if(!int.TryParse(Str(key,""),out x))x=def;return Math.Max(lo,Math.Min(x,hi));}
  string Act(string key){object x;if(actions.TryGetValue(key,out x))return Convert.ToString(x);switch(key){case "left":return "open";case "right":return "menu";case "middle":return "freeze";case "double":return "next";case "up":return "prev";default:return "next";}}
  static Dict Read(string file){try{return json.Deserialize<Dict>(File.ReadAllText(file))??new Dict();}catch{return new Dict();}}
  public Entry(string app){
   exe=app;
   FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;ShowInTaskbar=false;
   AutoScaleMode=AutoScaleMode.None;TopMost=true;DoubleBuffered=true;Text="群星龙王 · 悬浮入口";
   BackColor=Color.Magenta;TransparencyKey=Color.Magenta;
   clock.Interval=120;clock.Tick+=delegate{try{Follow();}catch{if(Visible)Hide();}};
   single.Interval=SystemInformation.DoubleClickTime;
   single.Tick+=delegate{single.Stop();ActionFromEntry(Act("left"));};
   menu.Opening+=delegate{overMenu=true;};menu.Closed+=delegate{overMenu=false;};
   Add("打开壁纸工作台","open");menu.Items.Add(new ToolStripSeparator());
   Add("上一张","prev");Add("下一张","next");Add("随机壁纸","random");Add("随机收藏","favorite");
   Add("收藏 / 取消收藏","star");menu.Items.Add(new ToolStripSeparator());
   Add("暂停 / 继续播放","freeze");Add("显示 / 隐藏壁纸","toggle");Add("切换昼夜","theme");Add("切换玻璃预设","preset");
   tray.Text="群星龙王 · 壁纸工作台";tray.ContextMenuStrip=menu;
   tray.MouseClick+=delegate(object sender,MouseEventArgs ev){if(ev.Button==MouseButtons.Left)Open();};
   using(var img=new Bitmap(32,32)){using(var g=Graphics.FromImage(img)){g.SmoothingMode=SmoothingMode.AntiAlias;g.FillEllipse(Brushes.SlateBlue,0,0,32,32);Symbol(g,16,16,21,Color.White,"prism");}tray.Icon=Icon.FromHandle(img.GetHicon());}
  }
  void Add(string label,string act){menu.Items.Add(label,null,delegate{ActionFromEntry(act);});}
  public void Popup(){menu.Show(Cursor.Position);}
  public static bool CodexAlive(){var ps=Process.GetProcessesByName("ChatGPT");foreach(var p in ps)p.Dispose();return ps.Length>0;}
  public void Hint(string msg){if(Visible)tooltip.Show(msg,this,0,-28,3200);}
  public void UpdateTheme(string value){night=value=="night";Invalidate();}
  DateTime checkRules=DateTime.MinValue;
  public void RulesTick(){
   if(DateTime.UtcNow<checkRules)return;
   checkRules=DateTime.UtcNow.AddSeconds(12);
   try{
    var c=Read(Path.Combine(home,"config.json"));object obj;
    if(!c.TryGetValue("rules",out obj)||!(obj is Dict)||!CodexAlive())return;
    var r=(Dict)obj;bool batt=SystemInformation.PowerStatus.PowerLineStatus==PowerLineStatus.Offline;
    bool pause=r.ContainsKey("battery")&&Convert.ToBoolean(r["battery"])&&batt;
    string mode=c["theme"].ToString();
    if(r.ContainsKey("schedule")&&Convert.ToBoolean(r["schedule"])){
      int t=DateTime.Now.Hour*60+DateTime.Now.Minute;
      int day=(int)TimeSpan.Parse((string)r["day"]).TotalMinutes;
      int nightAt=(int)TimeSpan.Parse((string)r["night"]).TotalMinutes;
      mode=(day<nightAt?t>=day&&t<nightAt:t>=day||t<nightAt)?"day":"night";
    }
    if(mode!=c["theme"].ToString()||pause!=(c.ContainsKey("batteryFreeze")&&Convert.ToBoolean(c["batteryFreeze"])))
      Run(new Dict{{"cmd","condition"},{"mode",mode},{"pause",pause}});
   }catch{}
  }

  public void Begin(){LoadOptions();clock.Start();try{Follow();}catch{Mark("waiting");}}
  public void Finish(){clock.Stop();single.Stop();tray.Visible=false;tray.Dispose();tooltip.Dispose();menu.Dispose();Close();Dispose();}
  public void LoadOptions(){
   opt=Read(path);object x;actions=opt.TryGetValue("actions",out x)?(x as Dict??new Dict()):new Dict();
   if(!actions.ContainsValue("open"))actions["left"]="open";
   var pos=Read(position);hasPosition=pos.ContainsKey("x")&&pos.ContainsKey("y");
   if(hasPosition){xRatio=Convert.ToDouble(pos["x"]);yRatio=Convert.ToDouble(pos["y"]);}
   var current=Read(Path.Combine(home,"config.json"));night=current.ContainsKey("theme")&&Convert.ToString(current["theme"])=="night";
   tray.Visible=Flag("tray",false)||!Flag("enabled",true);
   tooltip.SetToolTip(this,Flag("drag",false)?"群星龙王 · 已解锁，可拖动":"群星龙王 · 壁纸工作台");
   single.Stop();status="";OpacityForPointer();Invalidate();
  }
  void OpacityForPointer(){
   double normal=Val("opacity",78,5,100)*.01;
   if(Flag("autoHide",false))normal=.03;
   Opacity=(hover||held)?Val("hover",100,10,100)*.01:normal;
  }
  void Mark(string text){
   if(status==text)return;status=text;
   try{File.WriteAllText(Path.Combine(home,"entry-status.txt"),DateTime.Now.ToString("s")+" "+text+" tray="+tray.Visible+" pid="+Process.GetCurrentProcess().Id);}catch{}
  }
  void Follow(){
   if(overMenu||held)return;
   if(DateTime.UtcNow>nextCheck){
    nextCheck=DateTime.UtcNow.AddSeconds(1);
    DateTime stamp=File.GetLastWriteTimeUtc(path);
    if(stamp!=lastWrite){lastWrite=stamp;LoadOptions();}
   }
   FollowWindow(GetForegroundWindow()); } void FollowWindow(IntPtr h){
   if(h==Handle&&Visible)return;
   if(h!=lastWindow){
    lastWindow=h;match=false;uint id;
    if(h!=IntPtr.Zero&&GetWindowThreadProcessId(h,out id)!=0){
     try{using(var p=Process.GetProcessById((int)id)){match=p.ProcessName.Equals(Path.GetFileNameWithoutExtension(exe),StringComparison.OrdinalIgnoreCase)&&String.Equals(p.MainModule.FileName,exe,StringComparison.OrdinalIgnoreCase);}}catch{}
    }
   }
   RECT r;Point pt=Point.Empty;
   if(!Flag("enabled",true)||!match||IsIconic(h)||!IsWindowVisible(h)||!GetClientRect(h,out r)||!ClientToScreen(h,ref pt)||r.r<400||r.b<280){
    if(Visible)Hide();Mark("idle");return;
   }
   area=new Rectangle(pt.X,pt.Y,r.r,r.b);
   double scale=Math.Max(1,GetDpiForWindow(h)/96.0);
   size=(int)Math.Round(scale*Val("size",16,12,64));
   int side=size+(int)Math.Round(scale*12);
   int x=hasPosition?(int)Math.Round(xRatio*(r.r-side)):(int)Math.Round(12*scale);
   int y=hasPosition?(int)Math.Round(yRatio*(r.b-side)):r.b-side-(int)Math.Round(58*scale);
   var rect=new Rectangle(pt.X+Math.Max(0,Math.Min(r.r-side,x)),pt.Y+Math.Max(0,Math.Min(r.b-side,y)),side,side);
   if(Bounds!=rect){Bounds=rect;Invalidate();}
   if(!Visible){Show();SetWindowPos(Handle,new IntPtr(-1),rect.X,rect.Y,side,side,0x0010);Mark("visible "+side+" glyph="+size);}
   bool inside=Bounds.Contains(Cursor.Position);if(hover!=inside){hover=inside;OpacityForPointer();Invalidate();}
  }
  static void Symbol(Graphics g,float x,float y,float size,Color c,string kind){
   var state=g.Save();g.TranslateTransform(x,y);g.ScaleTransform(size/20f,size/20f);
   using(var pen=new Pen(c,1.65f)){
    pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
    if(kind=="star")g.DrawClosedCurve(pen,new[]{new PointF(0,-9),new PointF(2.4f,-2.4f),new PointF(9,0),new PointF(2.4f,2.4f),new PointF(0,9),new PointF(-2.4f,2.4f),new PointF(-9,0),new PointF(-2.4f,-2.4f)},.25f,FillMode.Winding);
    else if(kind=="photo"){g.DrawRectangle(pen,-8,-7,16,14);g.DrawEllipse(pen,-5,-4,3,3);g.DrawLines(pen,new[]{new Point(-7,5),new Point(-2,1),new Point(1,3),new Point(5,-1),new Point(8,2)});}
    else{g.DrawPolygon(pen,new[]{new Point(-9,-3),new Point(-4,-8),new Point(4,-8),new Point(9,-3),new Point(0,8)});g.DrawLine(pen,-8,-3,8,-3);g.DrawLines(pen,new[]{new Point(-4,-8),new Point(-3,-3),new Point(0,8),new Point(3,-3),new Point(4,-8)});}
   }g.Restore(state);
  }
  protected override void OnPaint(PaintEventArgs e){
   base.OnPaint(e);var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
   bool dark=Str("tone","auto")=="dark"||(Str("tone","auto")=="auto"&&night);
   var ink=dark?Color.FromArgb(232,234,241):Color.FromArgb(45,49,57);
   var bg=dark?(hover?Color.FromArgb(68,70,79):Color.FromArgb(40,42,49)):(hover?Color.FromArgb(222,225,233):Color.FromArgb(244,245,248));
   using(var b=new SolidBrush(bg))g.FillEllipse(b,0,0,Width-1,Height-1);
   Symbol(g,Width/2f,Height/2f,size,ink,Str("shape","prism"));
  }
  protected override void OnMouseEnter(EventArgs e){base.OnMouseEnter(e);hover=true;OpacityForPointer();Invalidate();}
  protected override void OnMouseLeave(EventArgs e){base.OnMouseLeave(e);hover=false;OpacityForPointer();Invalidate();}
  protected override void OnMouseDown(MouseEventArgs e){
   base.OnMouseDown(e);if(e.Button!=MouseButtons.Left)return;
   held=true;moved=false;start=Cursor.Position;original=Location;Capture=true;OpacityForPointer();
   if(e.Clicks>=2&&Act("double")!="none"){single.Stop();moved=true;held=false;Capture=false;ActionFromEntry(Act("double"));}
  }
  protected override void OnMouseMove(MouseEventArgs e){
   base.OnMouseMove(e);if(!held||!Flag("drag",false))return;
   int dx=Cursor.Position.X-start.X,dy=Cursor.Position.Y-start.Y;
   if(!moved&&Math.Abs(dx)+Math.Abs(dy)<6)return;
   moved=true;single.Stop();
   Location=new Point(Math.Max(area.Left,Math.Min(area.Right-Width,original.X+dx)),Math.Max(area.Top,Math.Min(area.Bottom-Height,original.Y+dy)));
  }
  protected override void OnMouseCaptureChanged(EventArgs e){
   base.OnMouseCaptureChanged(e);
   if(held&&!Capture&&Control.MouseButtons!=MouseButtons.Left)BeginInvoke(new Action(()=>{if(!Capture)held=false;}));
  }
  protected override void OnMouseUp(MouseEventArgs e){
   base.OnMouseUp(e);
   if(e.Button==MouseButtons.Left){
    if(!held)return;held=false;Capture=false;
    if(moved){
     xRatio=(Left-area.Left)/(double)Math.Max(1,area.Width-Width);yRatio=(Top-area.Top)/(double)Math.Max(1,area.Height-Height);hasPosition=true;
     if(Flag("remember",true))File.WriteAllText(position,json.Serialize(new{x=xRatio,y=yRatio}));return;
    }
    if(Act("double")=="none")ActionFromEntry(Act("left"));else single.Start();
   }else if(e.Button==MouseButtons.Right)ActionFromEntry(Act("right"));else if(e.Button==MouseButtons.Middle)ActionFromEntry(Act("middle"));
  }
  protected override void OnMouseWheel(MouseEventArgs e){if(DateTime.UtcNow.Subtract(lastWheel).TotalMilliseconds<350)return;lastWheel=DateTime.UtcNow;ActionFromEntry(Act(e.Delta>0?"up":"down"));}
  protected override void WndProc(ref Message m){if(m.Msg==0x21){m.Result=(IntPtr)3;return;}base.WndProc(ref m);}
 }
}

