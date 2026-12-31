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
 [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(Point point);
 [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd,uint flags);
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
 public static bool Active(long handle) { return GetForegroundWindow().ToInt64()==handle && IsWindowVisible(new IntPtr(handle)) && !IsIconic(new IntPtr(handle)); }
 private static bool Unobscured(System.Windows.Rect rect,IntPtr hwnd) {
  // Foreground focus alone does not rule out a topmost window covering the
  // editor. Check the visible hit target at both ends and the middle of a line.
  foreach(double fraction in new double[]{0.05,0.5,0.95}) {
   var hit=WindowFromPoint(new Point((int)Math.Floor(rect.X+rect.Width*fraction),(int)Math.Floor(rect.Y+rect.Height/2)));
   if(hit==IntPtr.Zero || GetAncestor(hit,2)!=hwnd)return false;
  }
  return true;
 }
 private static readonly Regex Private = new Regex(@"^(?:FRI(?:$|\s*·)|Day\s*·|Codex\b|ChatGPT\b)|password|mật khẩu|sign[ -]?in|đăng nhập|payment|thanh toán|1password|bitwarden|keepass|lastpass|incognito|inprivate|private browsing",RegexOptions.IgnoreCase);
 private static string EditSession(AutomationElement element,uint pid,long hwnd,string fallback) {
  // Rich chat editors can replace their focused DOM/AX node after each edit.
  // Keep the edit baseline only for a uniquely named input under the SAME
  // live parent. A different conversation/container must start a new baseline.
  // Geometry is still checked against the current physical controlId below.
  try {
   var current=element.Current;string id=current.AutomationId;
   if(String.IsNullOrEmpty(id) || id.Length>160)return fallback;
   var parent=TreeWalker.RawViewWalker.GetParent(element);if(parent==null)return fallback;
   var owner=parent.Current;
   if(owner.ProcessId!=(int)pid || owner.ControlType==ControlType.Document || owner.ControlType==ControlType.Window)return fallback;
   // Some Chromium versions omit this raw-view group from FindAll results.
   // Inspect only sibling metadata (bounded); never read sibling text.
   var sibling=TreeWalker.RawViewWalker.GetFirstChild(parent);int matches=0,count=0;
   while(sibling!=null && count++<16) {
    if(sibling.Current.AutomationId==id)matches++;
    sibling=TreeWalker.RawViewWalker.GetNextSibling(sibling);
   }
   if(sibling!=null || matches!=1)return fallback;
   return pid+":"+hwnd+":editor:"+String.Join(".",parent.GetRuntimeId())+":"+current.ControlType.Id+":"+id;
  } catch { return fallback; }
 }
 public static object Probe(long handle,string needle,bool capture,string[] excluded,int ownProcess,bool testFixture,bool typedOnly,string expectedControl,int rangeStart) {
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
  string text="", kind="none", controlId="", editSessionId="";int caret=-1; bool editable=false, sensitive=false; var rects=new List<double[]>();
  try {
   var element=AutomationElement.FocusedElement;
   if(element!=null) {
    var current=element.Current;
    sensitive=current.IsPassword || Regex.IsMatch(current.Name??"",@"password|mật khẩu|verification code|one.time.password|\botp\b",RegexOptions.IgnoreCase);
    if(!sensitive && current.ProcessId==(int)pid) {
     controlId=pid+":"+String.Join(".",element.GetRuntimeId());
     object pattern, valuePattern;
     bool writableValue=element.TryGetCurrentPattern(ValuePattern.Pattern,out valuePattern) && !((ValuePattern)valuePattern).Current.IsReadOnly;
     if(element.TryGetCurrentPattern(TextPattern.Pattern,out pattern)) {
      var provider=(TextPattern)pattern;
      editable=writableValue || Object.Equals(provider.DocumentRange.GetAttributeValue(TextPattern.IsReadOnlyAttribute),false);
      if(typedOnly) {
       // A writable, focused text provider is the boundary. Never inspect the
       // surrounding chat history or infer an input field from a screenshot.
       if(editable && current.HasKeyboardFocus && !current.IsOffscreen) {
        editSessionId=EditSession(element,pid,handle,controlId);
        var document=provider.DocumentRange;var selections=provider.GetSelection();
        text=document.GetText(12001)??"";kind="edit";
        if(text.Length<=12000 && selections.Length==1 && selections[0].CompareEndpoints(TextPatternRangeEndpoint.Start,selections[0],TextPatternRangeEndpoint.End)==0) {
         var prefix=document.Clone();prefix.MoveEndpointByRange(TextPatternRangeEndpoint.End,selections[0],TextPatternRangeEndpoint.Start);
         caret=(prefix.GetText(12001)??"").Length;
        }
        if(text.Length>12000){text="";caret=-1;kind="too-large";}
        if(!String.IsNullOrEmpty(needle) && expectedControl==controlId && rangeStart>=0 && rangeStart+needle.Length<=text.Length && text.Substring(rangeStart,needle.Length)==needle) {
         var search=document.Clone();
         for(int attempt=0;attempt<32;attempt++) {
          var located=search.FindText(needle,false,false);if(located==null)break;
          var prefix=document.Clone();prefix.MoveEndpointByRange(TextPatternRangeEndpoint.End,located,TextPatternRangeEndpoint.Start);
          int offset=(prefix.GetText(12001)??"").Length;
          if(offset==rangeStart) {
           var clip=current.BoundingRectangle;
           foreach(var r in located.GetBoundingRectangles()) {
            if(r.Width>0 && r.Height>0 && r.X>=Math.Max(bounds.Left,clip.Left)-1 && r.Y>=Math.Max(bounds.Top,clip.Top)-1 && r.Right<=Math.Min(bounds.Right,clip.Right)+1 && r.Bottom<=Math.Min(bounds.Bottom,clip.Bottom)+1 && Unobscured(r,hwnd))rects.Add(new double[]{r.X,r.Y,r.Width,r.Height});
            else {rects.Clear();break;}
           }
           break;
          }
          if(offset>rangeStart)break;
          search.MoveEndpointByRange(TextPatternRangeEndpoint.Start,located,TextPatternRangeEndpoint.End);
         }
        }
       }
      } else {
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
      }
     } else if(!typedOnly && element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)) {
      text=((ValuePattern)pattern).Current.Value??"";editable=!((ValuePattern)pattern).Current.IsReadOnly;kind="value";
     }
    }
   }
  } catch { kind="unavailable"; sensitive=true; }
  if(!Active(handle))return new { active=false };
  string png=null;int width=0,height=0;
  if(capture && !sensitive && !typedOnly) {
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
  return new { active=true, hwnd=handle.ToString(), processId=pid, process=process, title=title, sensitive=sensitive, text=text.Length<=12000?text:"", editable=editable, controlId=controlId, editSessionId=editSessionId, caret=caret, kind=kind, rects=rects, bounds=new double[]{bounds.Left,bounds.Top,bounds.Right-bounds.Left,bounds.Bottom-bounds.Top}, png=png, width=width, height=height };
 }
}
'@
while ($null -ne ($requestLine = [Console]::ReadLine())) {
 try {
  if ($requestLine.Length -gt 8000) { throw 'Request too large' }
  $request = $requestLine | ConvertFrom-Json
  $result = [FriInlineReader]::Probe([long]$request.hwnd, [string]$request.needle, [bool]$request.capture, [string[]]$request.excluded, [int]$request.ownProcess, [bool]$request.testFixture, [bool]$request.typedOnly, [string]$request.expectedControl, [int]$request.rangeStart)
  [Console]::WriteLine(($result | ConvertTo-Json -Depth 6 -Compress))
 } catch { [Console]::WriteLine('{"active":false,"error":"reader-unavailable"}') }
}
