$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class FiveMWindow {
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window, out Rect rect);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr window, ref Point point);
}
'@

$window = [FiveMWindow]::GetForegroundWindow()
if ($window -eq [IntPtr]::Zero) { throw 'No foreground window' }
$processIdValue = [uint32]0
[FiveMWindow]::GetWindowThreadProcessId($window, [ref]$processIdValue) | Out-Null
$process = [Diagnostics.Process]::GetProcessById([int]$processIdValue)
if ($process.ProcessName -notlike 'FiveM*') { throw 'Bring the FiveM game window to the foreground before capture' }
$rect = [FiveMWindow+Rect]::new()
$point = [FiveMWindow+Point]::new()
if (-not [FiveMWindow]::GetClientRect($window, [ref]$rect)) { throw 'Cannot read the FiveM client area' }
if (-not [FiveMWindow]::ClientToScreen($window, [ref]$point)) { throw 'Cannot locate the FiveM client area' }
$width = $rect.Right - $rect.Left
$height = $rect.Bottom - $rect.Top
if ($width -lt 1 -or $height -lt 1 -or $width -gt 7680 -or $height -gt 4320) { throw 'Invalid FiveM window dimensions' }
$bitmap = [Drawing.Bitmap]::new($width, $height)
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$stream = [IO.MemoryStream]::new()
try {
  $graphics.CopyFromScreen($point.X, $point.Y, 0, 0, $bitmap.Size)
  $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
  [Console]::Out.Write([Convert]::ToBase64String($stream.ToArray()))
}
finally {
  $stream.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
}
