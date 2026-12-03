param()
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type -ReferencedAssemblies UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Windows.Automation;
using System.Windows.Automation.Text;
public static class FriInlineReader {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out Rect rectangle);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint process);
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
 public static bool Active(long handle) { return GetForegroundWindow().ToInt64()==handle && IsWindowVisible(new IntPtr(handle)) && !IsIconic(new IntPtr(handle)); }
 public static object Probe(long handle,string needle) {
  var hwnd=new IntPtr(handle);
  if(!Active(handle))return new { active=false };
  Rect bounds; if(!GetWindowRect(hwnd,out bounds))return new { active=false };
  uint pid; GetWindowThreadProcessId(hwnd,out pid);
  string text="", kind="none"; bool editable=false, sensitive=false; double[][] rects=new double[0][];
  try {
   var element=AutomationElement.FocusedElement;
   if(element!=null && element.Current.ProcessId==(int)pid) {
    var current=element.Current;
    sensitive=current.IsPassword || (current.Name??"").ToLowerInvariant().Contains("password");
    if(!sensitive) {
     object pattern;
     if(element.TryGetCurrentPattern(TextPattern.Pattern,out pattern)) {
      var provider=(TextPattern)pattern;
      var selected=provider.GetSelection();
      var range=selected.Length>0 && !String.IsNullOrWhiteSpace(selected[0].GetText(1201))?selected[0]:provider.DocumentRange;
      text=range.GetText(1201)??"";kind="text";
      object value;
      editable=current.ControlType==ControlType.Edit || element.TryGetCurrentPattern(ValuePattern.Pattern,out value) && !((ValuePattern)value).Current.IsReadOnly;
      if(!String.IsNullOrEmpty(needle))range=range.FindText(needle,false,false);
      if(range!=null) {
       var rectangles=range.GetBoundingRectangles();rects=new double[rectangles.Length][];
       for(int i=0;i<rectangles.Length;i++)rects[i]=new double[]{rectangles[i].X,rectangles[i].Y,rectangles[i].Width,rectangles[i].Height};
      }
     } else if(element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)) {
      text=((ValuePattern)pattern).Current.Value??"";editable=!((ValuePattern)pattern).Current.IsReadOnly;kind="value";
      // ValuePattern has no character geometry. Never fake an exact underline.
     }
    }
   }
  } catch { kind="unavailable"; }
  if(!Active(handle))return new { active=false };
  return new { active=true, hwnd=handle.ToString(), processId=pid, sensitive=sensitive, text=text.Length<=1200?text:"", editable=editable, kind=kind, rects=rects, bounds=new double[]{bounds.Left,bounds.Top,bounds.Right-bounds.Left,bounds.Bottom-bounds.Top} };
 }
}
'@
while ($null -ne ($requestLine = [Console]::ReadLine())) {
 try {
  if ($requestLine.Length -gt 5000) { throw 'Request too large' }
  $request = $requestLine | ConvertFrom-Json
  $result = [FriInlineReader]::Probe([long]$request.hwnd, [string]$request.needle)
  [Console]::WriteLine(($result | ConvertTo-Json -Depth 6 -Compress))
 } catch { [Console]::WriteLine('{"active":false,"error":"reader-unavailable"}') }
}
