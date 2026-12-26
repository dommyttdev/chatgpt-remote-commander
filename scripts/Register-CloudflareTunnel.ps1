[CmdletBinding(SupportsShouldProcess,ConfirmImpact='High')]
param()
﻿$ErrorActionPreference='Stop'
$n='Dommy Desktop MCP Tunnel'
$exe='C:\Program Files (x86)\cloudflared\cloudflared.exe'
$key=Join-Path (Split-Path $PSScriptRoot -Parent) 'runtime\tunnel.token'
if(!(Test-Path $exe -PathType Leaf) -or !(Test-Path $key -PathType Leaf)){throw 'Missing tunnel prerequisites'}
if (Get-ScheduledTask | Where-Object TaskName -eq $n) {throw 'Task already exists; refusing to overwrite'}
if (!$PSCmdlet.ShouldProcess($n,'Register logon task')) {return}
$u=[Security.Principal.WindowsIdentity]::GetCurrent().Name
$a=New-ScheduledTaskAction -Execute $exe -Argument ('tunnel run --token-file "'+$key+'"')
$t=New-ScheduledTaskTrigger -AtLogOn -User $u
$p=New-ScheduledTaskPrincipal -UserId $u -LogonType Interactive -RunLevel Limited
$s=New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([timespan]::Zero) -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $n -Action $a -Trigger $t -Principal $p -Settings $s
