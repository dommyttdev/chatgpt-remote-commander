[CmdletBinding(SupportsShouldProcess,ConfirmImpact='High')]param()
$ErrorActionPreference='Stop'
$entry=Join-Path (Split-Path $PSScriptRoot) 'src\gateway-proxy.mjs'
function Get-VerifiedProxy {
 $l=@(Get-NetTCPConnection -State Listen -LocalPort 18765)
 if($l.Count -ne 1){throw 'Ambiguous listener'}
 $p=Get-CimInstance Win32_Process -Filter "ProcessId=$($l[0].OwningProcess)"
 if($p.Name -ne 'node.exe' -or $p.CommandLine -notmatch ('^(?:"[^"]+node\.exe"|\S*node\.exe)\s+"?'+[regex]::Escape($entry)+'"?$')){throw 'Not the staged proxy'}
 $p
}
$p=Get-VerifiedProxy
if($PSCmdlet.ShouldProcess("Staged proxy PID $($p.ProcessId)",'Terminate process tree')){
 $q=Get-VerifiedProxy
 if($q.ProcessId -ne $p.ProcessId -or $q.CreationDate -ne $p.CreationDate){throw 'Process changed'}
 & "$env:SystemRoot\System32\taskkill.exe" /PID $q.ProcessId /T /F
 if($LASTEXITCODE){throw 'Termination failed'}
}
