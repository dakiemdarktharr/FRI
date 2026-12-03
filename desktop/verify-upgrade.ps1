param(
  [Parameter(Mandatory=$true)][string]$Before,
  [Parameter(Mandatory=$true)][string]$After,
  [string]$BeforeVersion='0.1.9',
  [string]$AfterVersion='0.2.0',
  [string]$TestRoot='D:\FRI-work\installer-check',
  [switch]$ExtendedNativeChecks
)
$ErrorActionPreference='Stop'
function Assert-NoReparseAncestor([string]$PathToCheck){
  $current=[IO.Path]::GetFullPath($PathToCheck)
  while($current){
    if(Test-Path -LiteralPath $current){$item=Get-Item -LiteralPath $current -Force;if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw "Refusing installer test through a reparse point: $current"}}
    $parent=Split-Path -Path $current -Parent;if($parent -eq $current){break};$current=$parent
  }
}
$workspace = [IO.Path]::GetFullPath('D:\FRI-work\')
$root = [IO.Path]::GetFullPath($TestRoot)
if (-not $root.StartsWith($workspace,[StringComparison]::OrdinalIgnoreCase)) { throw 'Installer test must remain in D:\FRI-work.' }
Assert-NoReparseAncestor $root
$install = Join-Path $root 'FRI'
$profile = Join-Path $root 'profile'
if (Test-Path -LiteralPath $install) { throw 'Use a fresh test directory; this script does not delete pre-existing application folders.' }
$registered = @(Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\* -ErrorAction SilentlyContinue | Where-Object PSChildName -eq 'a5c099da-0d7f-522d-acec-f6e5539502b6')
if($registered.Count){throw 'An existing FRI installation is registered. Refusing to replace it during an isolated test.'}
New-Item -ItemType Directory -Force -Path $root,$profile | Out-Null
$exe = Join-Path $install 'FRI.exe'
$installed = $false
try {
  $first=Start-Process -FilePath (Resolve-Path -LiteralPath $Before) -ArgumentList @('/S','/currentuser',"/D=$install") -WindowStyle Hidden -Wait -PassThru
  if($first.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $exe)){throw 'Initial installation failed.'}
  $installed=$true
  & node "$PSScriptRoot/upgrade-probe.cjs" $exe $profile seed $BeforeVersion
  if($LASTEXITCODE -ne 0){throw 'Initial installed app probe failed.'}
  $obsolete=Join-Path $install 'obsolete-upgrade-test.txt'
  Set-Content -LiteralPath $obsolete -Value 'Test-only obsolete application file'
  $second=Start-Process -FilePath (Resolve-Path -LiteralPath $After) -ArgumentList @('/S','/currentuser',"/D=$install") -WindowStyle Hidden -Wait -PassThru
  if($second.ExitCode -ne 0){throw 'Upgrade installation failed.'}
  if(Test-Path -LiteralPath $obsolete){throw 'Old application file was not removed.'}
  & node "$PSScriptRoot/upgrade-probe.cjs" $exe $profile verify $AfterVersion
  if($LASTEXITCODE -ne 0){throw 'Upgraded app did not preserve its data.'}
  $nativeChecks=$null
  if($ExtendedNativeChecks){
    $priorTestExe=$env:FRI_TEST_EXE
    try{
      $env:FRI_TEST_EXE=$exe
      $nativeLog=Join-Path $root 'installed-native-tests.tap'
      & node --test --test-reporter=tap --test-concurrency=1 "$PSScriptRoot/desktop.test.cjs" "$PSScriptRoot/source-review.test.cjs" "$PSScriptRoot/day.integration.test.cjs" "$PSScriptRoot/keyboard.test.cjs" "$PSScriptRoot/brand.test.cjs" "$PSScriptRoot/source-image.test.cjs" "$PSScriptRoot/spotify-native.test.cjs" "$PSScriptRoot/inline.integration.test.cjs" 2>&1 | Out-File -LiteralPath $nativeLog -Encoding utf8
      $nativeExit=$LASTEXITCODE
      $nativeChecks=[ordered]@{exitCode=$nativeExit;evidence=$nativeLog;syntheticProfilesOnly=$true}
      if($nativeExit -ne 0){throw "Installed native smoke failed. Inspect $nativeLog"}
    }finally{if($null -eq $priorTestExe){Remove-Item Env:FRI_TEST_EXE -ErrorAction SilentlyContinue}else{$env:FRI_TEST_EXE=$priorTestExe}}
  }
  $entries=@(Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\* | Where-Object PSChildName -eq 'a5c099da-0d7f-522d-acec-f6e5539502b6')
  if($entries.Count -ne 1 -or $entries[0].DisplayVersion -ne $AfterVersion){throw 'Expected one registered new version.'}
  $receipt=[ordered]@{date=(Get-Date -Format o);from=$BeforeVersion;to=$AfterVersion;installPath=$install;oldFilesRemoved=$true;registryEntries=$entries.Count;calendarPreserved=$true;settingsPreserved=$true;installerExitCodes=@($first.ExitCode,$second.ExitCode);installedAsarSha256=(Get-FileHash -LiteralPath (Join-Path $install 'resources/app.asar') -Algorithm SHA256).Hash;nativeChecks=$nativeChecks}
  $receipt | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $root 'receipt.json')
  $receipt | ConvertTo-Json -Depth 5
} finally {
  if($installed){
    $resolved=[IO.Path]::GetFullPath($install)
    if(-not $resolved.StartsWith($root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected uninstall path.'}
    Assert-NoReparseAncestor $resolved
    $entry=@(Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\* -ErrorAction SilentlyContinue | Where-Object PSChildName -eq 'a5c099da-0d7f-522d-acec-f6e5539502b6')
    if($entry.Count -eq 1 -and $entry[0].UninstallString.StartsWith('"'+(Join-Path $resolved 'Uninstall FRI.exe')+'"',[StringComparison]::OrdinalIgnoreCase)){
      $uninstaller=Join-Path $resolved 'Uninstall FRI.exe'
      if(Test-Path -LiteralPath $uninstaller){Start-Process -FilePath $uninstaller -ArgumentList '/S','/currentuser' -WindowStyle Hidden -Wait | Out-Null}
    }
  }
}
