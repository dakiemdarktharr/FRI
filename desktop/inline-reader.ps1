param()
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase, System.Drawing
Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase, System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;
using System.Windows.Automation;
using System.Windows.Automation.Text;
public static class FriInlineReader {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out Rect rectangle);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint process);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hwnd,StringBuilder text,int count);
 [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd,IntPtr dc,uint flags);
 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
 public static bool Active(long handle) { return GetForegroundWindow().ToInt64()==handle && IsWindowVisible(new IntPtr(handle)) && !IsIconic(new IntPtr(handle)); }
 private static readonly Regex Private = new Regex(@"^(?:FRI(?:$|\s*·)|Day\s*·|Codex\b|ChatGPT\b)|password|mật khẩu|sign[ -]?in|đăng nhập|payment|thanh toán|1password|bitwarden|keepass|lastpass|incognito|inprivate|private browsing",RegexOptions.IgnoreCase);
 public static object Probe(long handle,string needle,bool capture,string[] excluded,int ownProcess,bool testFixture) {
  // All returned geometry is physical pixels, converted to Electron DIPs once.
  SetThreadDpiAwarenessContext(new IntPtr(-4));
  if(handle==0)handle=GetForegroundWindow().ToInt64();
  var hwnd=new IntPtr(handle);
  if(handle==0 || !Active(handle))return new { active=false };
  Rect bounds; if(!GetWindowRect(hwnd,out bounds))return new { active=false };
  uint pid; GetWindowThreadProcessId(hwnd,out pid);
  var name=new StringBuilder(1024);GetWindowText(hwnd,name,name.Capacity);
  string title=name.ToString(), process="";
  try { process=Process.GetProcessById((int)pid).ProcessName; } catch { return new { active=false }; }
  bool ownFixture=testFixture && pid==ownProcess && title.StartsWith("Day test ");
  if((!ownFixture && (Private.IsMatch(title) || Private.IsMatch(process) || pid==ownProcess)) || Array.Exists(excluded ?? new string[0],p=>String.Equals(p,process,StringComparison.OrdinalIgnoreCase)))return new { active=false, blocked=true };
  string text="", kind="none"; bool editable=false, sensitive=false; var rects=new List<double[]>();
  try {
   var element=AutomationElement.FocusedElement;
   if(element!=null) {
    var current=element.Current;
    sensitive=current.IsPassword || Regex.IsMatch(current.Name??"",@"password|mật khẩu|verification code|one.time.password|otp",RegexOptions.IgnoreCase);
    if(!sensitive && current.ProcessId==(int)pid) {
     object pattern;
     if(element.TryGetCurrentPattern(TextPattern.Pattern,out pattern)) {
      var provider=(TextPattern)pattern;
      // No selection is needed. Read only the provider's visible ranges.
      var ranges=provider.GetVisibleRanges();
      if(ranges.Length==0)ranges=new []{provider.DocumentRange};
      var parts=new List<string>();int count=0;
      foreach(var visible in ranges) {
       var part=visible.GetText(12001)??"";
       if(count+part.Length>12000)break;
       count+=part.Length;parts.Add(part);
       if(!String.IsNullOrEmpty(needle)) {
        var located=visible.FindText(needle,false,false);
        if(located!=null)foreach(var r in located.GetBoundingRectangles()) {
         if(r.Width>0 && r.Height>0 && r.X>=bounds.Left && r.Y>=bounds.Top && r.Right<=bounds.Right+1 && r.Bottom<=bounds.Bottom+1)rects.Add(new double[]{r.X,r.Y,r.Width,r.Height});
        }
       }
      }
      text=String.Join("\n",parts.ToArray());kind="text";
      object value;
      editable=current.ControlType==ControlType.Edit || element.TryGetCurrentPattern(ValuePattern.Pattern,out value) && !((ValuePattern)value).Current.IsReadOnly;
     } else if(element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)) {
      text=((ValuePattern)pattern).Current.Value??"";editable=!((ValuePattern)pattern).Current.IsReadOnly;kind="value";
     }
    }
   }
  } catch { kind="unavailable"; sensitive=true; }
  if(!Active(handle))return new { active=false };
  string png=null;int width=0,height=0;
  if(capture && !sensitive) {
   int w=bounds.Right-bounds.Left,h=bounds.Bottom-bounds.Top;
   if(w>0 && h>0 && (long)w*h<=24000000) {
    using(var bitmap=new Bitmap(w,h,PixelFormat.Format24bppRgb)) {
     bool ok;
     using(var graphics=Graphics.FromImage(bitmap)) {
      graphics.Clear(Color.White);var dc=graphics.GetHdc();
      try { ok=PrintWindow(hwnd,dc,2); } finally { graphics.ReleaseHdc(dc); }
     }
     if(ok && Active(handle)) {
      double scale=Math.Min(1.0,1600.0/Math.Max(w,h));width=(int)Math.Round(w*scale);height=(int)Math.Round(h*scale);
      using(var resized=new Bitmap(bitmap,width,height))using(var stream=new MemoryStream()) { resized.Save(stream,ImageFormat.Png);png=Convert.ToBase64String(stream.ToArray()); }
     }
    }
   }
  }
  if(!Active(handle))return new { active=false };
  return new { active=true, hwnd=handle.ToString(), processId=pid, process=process, title=title, sensitive=sensitive, text=text.Length<=12000?text:"", editable=editable, kind=kind, rects=rects, bounds=new double[]{bounds.Left,bounds.Top,bounds.Right-bounds.Left,bounds.Bottom-bounds.Top}, png=png, width=width, height=height };
 }
}
'@
while ($null -ne ($requestLine = [Console]::ReadLine())) {
 try {
  if ($requestLine.Length -gt 8000) { throw 'Request too large' }
  $request = $requestLine | ConvertFrom-Json
  $result = [FriInlineReader]::Probe([long]$request.hwnd, [string]$request.needle, [bool]$request.capture, [string[]]$request.excluded, [int]$request.ownProcess, [bool]$request.testFixture)
  [Console]::WriteLine(($result | ConvertTo-Json -Depth 6 -Compress))
 } catch { [Console]::WriteLine('{"active":false,"error":"reader-unavailable"}') }
}
