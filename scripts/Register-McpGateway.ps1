[CmdletBinding(SupportsShouldProcess,ConfirmImpact='High')]param()
$ErrorActionPreference='Stop'
$name='Dommy Desktop MCP Gateway'
if(Get-ScheduledTask | Where-Object TaskName -eq $name){throw 'Existing task protected; migration required'}
$script=Join-Path $PSScriptRoot 'Start-McpGateway.ps1'
$user=[Security.Principal.WindowsIdentity]::GetCurrent().Name
$a=New-ScheduledTaskAction -Execute "$PSHOME\powershell.exe" -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -File "'+$script+'"')
$t=New-ScheduledTaskTrigger -AtLogOn -User $user
$s=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([timespan]::Zero)
if($PSCmdlet.ShouldProcess($name,'Register logon task')){Register-ScheduledTask -TaskName $name -Action $a -Trigger $t -Settings $s -User $user -RunLevel Limited}
