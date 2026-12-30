using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Text;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Diagnostics;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Dict = System.Collections.Generic.Dictionary<string,object>;

public partial class AstraStudio {
 [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
 [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
 static string folder,home,node,entry;
 static DateTime lastConfig;
 sealed class StudioForm:Form { public void SetMaxArea(Rectangle value){MaximizedBounds=value;} } static void FrameCommand(StudioForm f,string op){
  if(f.IsDisposed)return;
  if(op=="close"){f.Close();return;}
  if(op=="min"){f.WindowState=FormWindowState.Minimized;return;}
  if(op=="max"){
   if(f.WindowState==FormWindowState.Maximized)f.WindowState=FormWindowState.Normal;
   else{
    var sc=Screen.FromControl(f);
    var w=sc.WorkingArea;
    f.SetMaxArea(new Rectangle(w.Left-sc.Bounds.Left,w.Top-sc.Bounds.Top,w.Width,w.Height));
    f.WindowState=FormWindowState.Maximized;
   }
   return;
  }
  if(op!="move"&&!new[]{"n","s","w","e","ne","nw","se","sw"}.Contains(op))return;
  if(Control.MouseButtons!=MouseButtons.Left)return;
  var origin=Cursor.Position;
  if(f.WindowState==FormWindowState.Maximized){
   if(op!="move")return;
   double fraction=(double)(origin.X-f.Left)/f.Width;
   f.WindowState=FormWindowState.Normal;
   f.Location=new Point(origin.X-(int)(fraction*f.Width),origin.Y-30);
  }
  var r=f.Bounds;
  var drag=new Timer{Interval=10};
  drag.Tick+=delegate{
   if(f.IsDisposed||Control.MouseButtons!=MouseButtons.Left){drag.Stop();drag.Dispose();return;}
   var pos=Cursor.Position;
   int dx=pos.X-origin.X,dy=pos.Y-origin.Y;
   if(op=="move"){f.Location=new Point(r.Left+dx,r.Top+dy);return;}
   int l=r.Left,t=r.Top,b=r.Bottom,x=r.Right;
   if(op.Contains("w"))l=Math.Min(r.Right-f.MinimumSize.Width,r.Left+dx);
   if(op.Contains("n"))t=Math.Min(r.Bottom-f.MinimumSize.Height,r.Top+dy);
   if(op.Contains("e"))x=Math.Max(r.Left+f.MinimumSize.Width,r.Right+dx);
   if(op.Contains("s"))b=Math.Max(r.Top+f.MinimumSize.Height,r.Bottom+dy);
   f.Bounds=Rectangle.FromLTRB(l,t,x,b);
  };
  drag.Start();
 }
 static Form form;
 static WebView2 web;
 static bool pending,busy;
 static Timer poll;
 static DateTime due=DateTime.MaxValue;
 static JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=64000000};
 public static string Health="starting";
 public static string Folder {get{return folder;}}
 public static void Start(string dir,bool wait){
  SetThreadDpiAwarenessContext(new IntPtr(-4));
  EnsureUI();folder=dir;home=Path.GetDirectoryName(dir);
  entry=new Uri(Path.Combine(dir,"index.html")).AbsoluteUri;
  node=json.Deserialize<Dict>(File.ReadAllText(Path.Combine(dir,"paths.json")))["node"].ToString();
  CoreWebView2Environment.SetLoaderDllFolderPath(dir);
  pending=wait;
  poll=new Timer{Interval=1700};
  DateTime lastSignal=DateTime.UtcNow;
  poll.Tick+=delegate{
   if(busy)return;
   if(web!=null&&web.CoreWebView2!=null&&form!=null&&form.WindowState!=FormWindowState.Minimized){
    var time=File.GetLastWriteTimeUtc(Path.Combine(home,"config.json"));
    if(time!=lastConfig){lastConfig=time;Refresh();return;}
   }
   if(pending)return;
   if(entryView!=null)entryView.RulesTick();if(busy)return;
   try{
    string signal=Path.Combine(home,"studio-ended.txt");
    var stamp=File.GetLastWriteTimeUtc(signal);
    if(stamp>lastSignal){
     string key=File.ReadAllText(signal).Trim();lastSignal=stamp;
     Run(new Dict{{"cmd","ended"},{"key",key}});return;
    }
   }catch{}
   if(DateTime.UtcNow>=due){
   if(!Entry.CodexAlive()){due=DateTime.UtcNow.AddSeconds(25);return;}
   due=DateTime.UtcNow.AddSeconds(30);Run(new Dict{{"cmd","tick"}});}};
  poll.Start();SetTime();Health="ready";
 }
 static void SetTime(){
  due=DateTime.MaxValue;
  try{
   var db=json.Deserialize<Dict>(File.ReadAllText(Path.Combine(home,"studio.json")));
   if((bool)db["auto"] && !File.ReadAllText(Path.Combine(home,"config.json")).Contains("\"advance\": true")){due=new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc).AddMilliseconds(Convert.ToDouble(db["next"]));if(due<DateTime.UtcNow)due=DateTime.UtcNow.AddSeconds(10);}
  }catch{}
 }
 public static void Switched(){pending=false;SetTime();if(web!=null)Refresh();}
 public static void Stop(){StopEntry();if(poll!=null)poll.Stop();if(form!=null)form.Close();}
 static void Fail(string message){
  Health=message;
  if(form==null&&entryView!=null)entryView.Hint(message);
  try{if(web!=null&&web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{error=message}));}catch{}
 }
 public static void Refresh(){if(!busy)Run(new Dict{{"cmd","list"}});}
 static void EnsureUI(){if(!(System.Threading.SynchronizationContext.Current is WindowsFormsSynchronizationContext))System.Threading.SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());} public static async void Open(){EnsureUI();
  if(form!=null){if(form.WindowState==FormWindowState.Minimized)form.WindowState=FormWindowState.Normal;form.Activate();Refresh();return;}
  try{
   SetThreadDpiAwarenessContext(new IntPtr(-4));
   var area=Screen.FromPoint(Cursor.Position).WorkingArea;
   var f=new StudioForm{FormBorderStyle=FormBorderStyle.None,Text="群星龙王   /   壁纸工作台",BackColor=Color.FromArgb(16,19,27),StartPosition=FormStartPosition.Manual,AutoScaleMode=AutoScaleMode.None,Location=new Point(area.Left+8,area.Top+8)};
   form=f;lastConfig=File.GetLastWriteTimeUtc(Path.Combine(home,"config.json"));
   double scale=Math.Max(1,GetDpiForWindow(f.Handle)/96.0);
   int w=Math.Min(area.Width-32,(int)Math.Round(1420*scale));
   int h=Math.Min(area.Height-32,(int)Math.Round(910*scale));
   f.MinimumSize=new Size(Math.Min(w,(int)(880*scale)),Math.Min(h,(int)(580*scale)));
   f.Bounds=new Rectangle(area.Left+(area.Width-w)/2,area.Top+(area.Height-h)/2,w,h);
   var v=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=Color.FromArgb(16,19,27),AllowExternalDrop=true};
   web=v; f.Controls.Add(v); f.FormClosed+=delegate{if(form==f){form=null;web=null;}v.Dispose();};
   f.Show();f.Activate();
   var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(home,"StudioWebView"));
   if(v.IsDisposed)return;
   await v.EnsureCoreWebView2Async(env);var core=v.CoreWebView2;
   core.Settings.AreDevToolsEnabled=false;core.Settings.AreDefaultContextMenusEnabled=false;
   core.Settings.AreHostObjectsAllowed=false;core.Settings.IsStatusBarEnabled=false;
   core.NavigationStarting+=(s,e)=>{if(e.Uri!=entry)e.Cancel=true;};
   core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
   core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
   core.WebMessageReceived+=(s,e)=>{
    if(e.Source!=entry)return;
    try{
     var req=json.Deserialize<Dict>(e.WebMessageAsJson);string cmd=(string)req["cmd"];req.Remove("paths");
     if(cmd=="frame"){
      string op=req["op"] as string;
      f.BeginInvoke(new Action(()=>FrameCommand(f,op)));return;
     }
     if(cmd=="wall"){File.WriteAllText(Path.Combine(home,"studio-wall.txt"),DateTime.Now.ToString("s")+" "+req["value"]+" border="+f.FormBorderStyle+" dpi="+GetDpiForWindow(f.Handle));return;}
     if(cmd=="report"){Health=req["value"].ToString()+" dpi="+GetDpiForWindow(f.Handle)+" pixels="+v.ClientSize.Width+"x"+v.ClientSize.Height;File.WriteAllText(Path.Combine(home,"studio-status.txt"),DateTime.Now.ToString("s")+" "+Health);return;}
     if(cmd=="pick"){
      using(var dial=new OpenFileDialog{Multiselect=true,Filter="图片和视频|*.jpg;*.jpeg;*.png;*.webp;*.mp4;*.webm;*.mov;*.mkv",Title="添加本地壁纸",RestoreDirectory=true}){
       if(dial.ShowDialog(f)!=DialogResult.OK){Refresh();return;}req["paths"]=dial.FileNames;}
     }else if(cmd=="folder"){
      using(var pick=new FolderBrowserDialog{Description="选择壁纸文件夹（扫描四层子目录）",ShowNewFolderButton=false}){
       if(pick.ShowDialog(f)!=DialogResult.OK){Refresh();return;}req["paths"]=new[]{pick.SelectedPath};}
     }else if(cmd=="drop"){
      req["paths"]=e.AdditionalObjects.OfType<CoreWebView2File>().Select(o=>o.Path).ToArray();req["cmd"]="pick";
     }
     Run(req);
    }catch(Exception ex){Fail(ex.Message);}
   };
   f.Resize+=delegate{
    if(v.IsDisposed||v.CoreWebView2==null)return;
    core.PostWebMessageAsJson(json.Serialize(new{windowState=f.WindowState.ToString()}));
   };
   core.Navigate(entry);
  }catch(Exception e){Fail(e.ToString());if(form!=null)form.Close();}
 }
 static string Invoke(string command){
  var enc=new UTF8Encoding(false);
  var pinfo=new ProcessStartInfo(node,"\""+Path.Combine(folder,"engine.mjs")+"\""){
   UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=folder,
   RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=enc,StandardErrorEncoding=enc};
  using(var p=Process.Start(pinfo)){
   var stdout=p.StandardOutput.ReadToEndAsync();var stderr=p.StandardError.ReadToEndAsync();
   var data=enc.GetBytes(command);p.StandardInput.BaseStream.Write(data,0,data.Length);p.StandardInput.Close();
   if(!p.WaitForExit(180000)){p.Kill();throw new Exception("素材处理超时，请换一个文件。");}
   if(p.ExitCode!=0)throw new Exception(stderr.Result.Substring(0,Math.Min(300,stderr.Result.Length)));
   return stdout.Result;
  }
 }
 static bool Active(string name){try{using(var m=System.Threading.Mutex.OpenExisting(@"Local\AstraCodexGlass_"+name+"_v1"))return true;}catch{return false;}}
 static async void Run(Dict req){EnsureUI();
  if(busy){if((string)req["cmd"]!="list")Fail("正在处理上一项，请稍后再试。");return;}busy=true;
  try{
   req["pending"]=pending;var text=json.Serialize(req);
   var raw=await Task.Run(()=>Invoke(text));
   var body=json.Deserialize<Dict>(raw);
   if(body.ContainsKey("error")){Fail(body["error"].ToString());return;}
   if(entryView!=null){
    entryView.UpdateTheme(((Dict)body["cfg"])["theme"].ToString());
    if((string)req["cmd"]=="entry")entryView.LoadOptions();
   }
   lastConfig=File.GetLastWriteTimeUtc(Path.Combine(home,"config.json"));SetTime();body["pending"]=pending;body["watch"]=Active("WatchInPkg")||Active("ActiveSession");
   if(web!=null&&web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson(json.Serialize(body));
  }catch(Exception e){Fail(e.ToString());}finally{busy=false;}
 }
}




